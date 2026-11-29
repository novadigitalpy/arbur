-- M1 · 7/9 · LEDGER Y FUNCIONES DE NEGOCIO
-- Única vía para mover dinero y cambiar el estado de un pedido tras su creación.
-- Convenciones:
--   · private.*  = internas (no expuestas por la API, no ejecutables por usuarios).
--   · public.fn_* = RPC para usuarios autenticados; cada una valida auth.uid() adentro.
--   · Errores con código legible en el mensaje (SALDO_INSUFICIENTE, NO_AUTORIZADO...).
--   · Orden de bloqueo SIEMPRE: pedido -> billetera (evita deadlocks).

-- ------------------------------------------------------------
-- Comisión: busca la config vigente (categoría > global), redondea y aplica mín/máx.
-- ------------------------------------------------------------
create function private.calcular_comision(p_servicio uuid, p_monto bigint, out pct numeric, out gs bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_cat uuid; v_cfg public.comisiones_config%rowtype;
begin
  select categoria_id into v_cat from public.servicios where id = p_servicio;
  select * into v_cfg from public.comisiones_config
   where (categoria_id = v_cat or categoria_id is null) and vigente_desde <= now()
   order by (categoria_id is not null) desc, vigente_desde desc limit 1;
  if not found then raise exception 'COMISION_NO_CONFIGURADA'; end if;
  gs := round(p_monto * v_cfg.porcentaje / 100)::bigint;
  if v_cfg.monto_min_gs is not null then gs := greatest(gs, v_cfg.monto_min_gs); end if;
  if v_cfg.monto_max_gs is not null then gs := least(gs, v_cfg.monto_max_gs); end if;
  gs := least(gs, p_monto);               -- la comisión nunca supera el trabajo
  pct := v_cfg.porcentaje;
end $$;

-- ------------------------------------------------------------
-- private.mover: ÚNICO punto que modifica billeteras. Bloquea la fila, valida,
-- actualiza el saldo, escribe el movimiento inmutable y la auditoría.
-- ------------------------------------------------------------
create function private.mover(
  p_pro uuid, p_tipo public.tipo_movimiento, p_delta_saldo bigint, p_delta_ret bigint,
  p_pedido uuid, p_recarga uuid, p_motivo text, p_key text, p_actor uuid)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_b public.billeteras%rowtype; v_saldo bigint; v_ret bigint; v_id uuid;
begin
  if p_key is null or length(p_key) = 0 then raise exception 'IDEMPOTENCY_KEY_REQUERIDA'; end if;
  select * into v_b from public.billeteras where profesional_id = p_pro for update;
  if not found then raise exception 'BILLETERA_NO_EXISTE'; end if;
  v_saldo := v_b.saldo_gs + p_delta_saldo;
  v_ret   := v_b.retenido_gs + p_delta_ret;
  if v_saldo < 0 then raise exception 'SALDO_INSUFICIENTE'; end if;
  if v_ret   < 0 then raise exception 'RETENIDO_INSUFICIENTE'; end if;

  update public.billeteras set saldo_gs = v_saldo, retenido_gs = v_ret where profesional_id = p_pro;
  insert into public.movimientos (billetera_id, tipo, monto_gs, delta_saldo_gs, delta_retenido_gs,
                                  saldo_post_gs, retenido_post_gs, pedido_id, recarga_id, motivo,
                                  idempotency_key, creado_por)
  values (p_pro, p_tipo, greatest(abs(p_delta_saldo), abs(p_delta_ret)), p_delta_saldo, p_delta_ret,
          v_saldo, v_ret, p_pedido, p_recarga, p_motivo, p_key, p_actor)
  returning id into v_id;

  insert into public.auditoria (actor_id, accion, entidad, entidad_id, despues)
  values (p_actor, 'movimiento:' || p_tipo, 'billeteras', p_pro::text,
          jsonb_build_object('movimiento_id', v_id, 'delta_saldo_gs', p_delta_saldo,
                             'delta_retenido_gs', p_delta_ret, 'pedido_id', p_pedido,
                             'recarga_id', p_recarga, 'motivo', p_motivo));
  return v_id;
end $$;
revoke execute on function private.mover(uuid, public.tipo_movimiento, bigint, bigint, uuid, uuid, text, text, uuid)
  from public, anon, authenticated;

-- ------------------------------------------------------------
-- Cotizaciones
-- ------------------------------------------------------------
create function public.fn_enviar_cotizacion(p_pedido_id uuid, p_monto_gs bigint, p_mensaje text default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := private.uid_activo();
  v_p public.pedidos%rowtype; v_pct numeric; v_com bigint; v_saldo bigint; v_id uuid;
begin
  if p_monto_gs is null or p_monto_gs <= 0 then raise exception 'MONTO_INVALIDO'; end if;
  select * into v_p from public.pedidos where id = p_pedido_id for update;
  if not found then raise exception 'PEDIDO_NO_EXISTE'; end if;
  if v_p.estado not in ('abierto', 'con_cotizaciones') then raise exception 'PEDIDO_NO_ABIERTO'; end if;
  if v_p.expira_en is not null and v_p.expira_en < now() then raise exception 'PEDIDO_EXPIRADO'; end if;
  if v_p.cliente_id = v_uid then raise exception 'AUTOCONTRATACION'; end if;
  if not exists (select 1 from public.profesionales where perfil_id = v_uid and estado_verificacion = 'aprobado') then
    raise exception 'PROFESIONAL_NO_APROBADO'; end if;
  if v_p.modo = 'directo' and v_p.profesional_id is distinct from v_uid then raise exception 'NO_AUTORIZADO'; end if;
  if v_p.modo = 'abierto' and not private.pedido_en_mi_zona(v_p.ciudad_id, v_p.servicio_id) then
    raise exception 'FUERA_DE_ZONA'; end if;

  select c.pct, c.gs into v_pct, v_com from private.calcular_comision(v_p.servicio_id, p_monto_gs) c;
  select saldo_gs into v_saldo from public.billeteras where profesional_id = v_uid;
  if coalesce(v_saldo, 0) < v_com then raise exception 'SALDO_INSUFICIENTE'; end if;

  begin
    insert into public.cotizaciones (pedido_id, profesional_id, monto_gs, comision_estimada_gs, mensaje, valida_hasta)
    values (p_pedido_id, v_uid, p_monto_gs, v_com, p_mensaje,
            now() + make_interval(hours => private.config_num('horas_vigencia_cotizacion', 72)::int))
    returning id into v_id;
  exception when unique_violation then raise exception 'COTIZACION_YA_ENVIADA';
  end;

  if v_p.estado = 'abierto' then
    update public.pedidos set estado = 'con_cotizaciones' where id = p_pedido_id;
  end if;
  return v_id;
end $$;

create function public.fn_retirar_cotizacion(p_cotizacion_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo();
begin
  update public.cotizaciones set estado = 'retirada'
   where id = p_cotizacion_id and profesional_id = v_uid and estado = 'enviada';
  if not found then raise exception 'COTIZACION_NO_VIGENTE'; end if;
end $$;

-- ------------------------------------------------------------
-- Aceptar cotización = RETENER la comisión (A: billetera prepago)
-- ------------------------------------------------------------
create function public.fn_aceptar_cotizacion(p_cotizacion_id uuid, p_idem text default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := private.uid_activo();
  c public.cotizaciones%rowtype; p public.pedidos%rowtype; v_pct numeric; v_com bigint;
begin
  select * into c from public.cotizaciones where id = p_cotizacion_id for update;
  if not found then raise exception 'COTIZACION_NO_EXISTE'; end if;
  select * into p from public.pedidos where id = c.pedido_id for update;
  if p.cliente_id <> v_uid then raise exception 'NO_AUTORIZADO'; end if;

  -- Reintento idempotente: ya se aceptó esta misma cotización.
  if p.cotizacion_aceptada_id = c.id then return p.id; end if;

  if p.estado not in ('abierto', 'con_cotizaciones') then raise exception 'PEDIDO_NO_ACEPTABLE'; end if;
  if c.estado <> 'enviada' then raise exception 'COTIZACION_NO_VIGENTE'; end if;
  if c.valida_hasta < now() then raise exception 'COTIZACION_VENCIDA'; end if;
  if p.expira_en is not null and p.expira_en < now() then raise exception 'PEDIDO_EXPIRADO'; end if;
  if not exists (select 1 from public.profesionales
                 where perfil_id = c.profesional_id and estado_verificacion = 'aprobado') then
    raise exception 'PROFESIONAL_NO_APROBADO'; end if;

  select x.pct, x.gs into v_pct, v_com from private.calcular_comision(p.servicio_id, c.monto_gs) x;
  if v_com > 0 then
    -- Si no alcanza el saldo, mover() falla y TODO se revierte (se avisa al profesional que recargue).
    perform private.mover(c.profesional_id, 'retencion', -v_com, v_com, p.id, null, null,
                          coalesce(p_idem, 'retencion:' || p.id), v_uid);
  end if;

  update public.cotizaciones set estado = 'aceptada' where id = c.id;
  update public.cotizaciones set estado = 'rechazada'
   where pedido_id = p.id and id <> c.id and estado = 'enviada';
  update public.pedidos
     set estado = 'aceptado', profesional_id = c.profesional_id, monto_acordado_gs = c.monto_gs,
         comision_pct = v_pct, comision_gs = v_com, cotizacion_aceptada_id = c.id, expira_en = null
   where id = p.id;
  return p.id;
end $$;

-- ------------------------------------------------------------
-- Ejecución del trabajo
-- ------------------------------------------------------------
create function public.fn_iniciar_pedido(p_pedido_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); p public.pedidos%rowtype;
begin
  select * into p from public.pedidos where id = p_pedido_id for update;
  if not found or p.profesional_id is distinct from v_uid then raise exception 'NO_AUTORIZADO'; end if;
  if p.estado <> 'aceptado' then raise exception 'ESTADO_INVALIDO'; end if;
  update public.pedidos set estado = 'en_curso' where id = p.id;
end $$;

create function public.fn_marcar_terminado(p_pedido_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); p public.pedidos%rowtype;
begin
  select * into p from public.pedidos where id = p_pedido_id for update;
  if not found or p.profesional_id is distinct from v_uid then raise exception 'NO_AUTORIZADO'; end if;
  if p.estado = 'terminado_por_pro' then return; end if;
  if p.estado not in ('aceptado', 'en_curso') then raise exception 'ESTADO_INVALIDO'; end if;
  update public.pedidos
     set estado = 'terminado_por_pro', terminado_en = now(),
         autoconfirma_en = now() + make_interval(hours => private.config_num('horas_autoconfirmacion', 48)::int)
   where id = p.id;
end $$;

-- Núcleo de cierre: la retención se convierte en comisión cobrada.
create function private.completar(p_pedido uuid, p_actor uuid, p_desde_disputa boolean default false)
returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.pedidos%rowtype;
begin
  select * into p from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'PEDIDO_NO_EXISTE'; end if;
  if p.estado = 'completado' then return; end if;
  if not (p.estado = 'terminado_por_pro' or (p_desde_disputa and p.estado = 'en_disputa')) then
    raise exception 'ESTADO_INVALIDO'; end if;
  if p.comision_gs > 0 then
    perform private.mover(p.profesional_id, 'comision', 0, -p.comision_gs, p.id, null, null,
                          'comision:' || p.id, p_actor);
  end if;
  update public.pedidos set estado = 'completado', completado_en = now() where id = p.id;
  update public.profesionales set trabajos_completados = trabajos_completados + 1
   where perfil_id = p.profesional_id;
end $$;

-- El cliente confirma (o un admin cierra una disputa a favor del cobro).
create function public.fn_completar_pedido(p_pedido_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); v_cliente uuid; v_admin boolean := private.es_admin();
begin
  select cliente_id into v_cliente from public.pedidos where id = p_pedido_id;
  if v_cliente is null then raise exception 'PEDIDO_NO_EXISTE'; end if;
  if v_cliente <> v_uid and not v_admin then raise exception 'NO_AUTORIZADO'; end if;
  perform private.completar(p_pedido_id, v_uid, v_admin);
end $$;

-- ------------------------------------------------------------
-- Cancelar = LIBERAR la retención
-- ------------------------------------------------------------
create function public.fn_cancelar_pedido(p_pedido_id uuid, p_motivo text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); p public.pedidos%rowtype; v_admin boolean := private.es_admin();
begin
  select * into p from public.pedidos where id = p_pedido_id for update;
  if not found then raise exception 'PEDIDO_NO_EXISTE'; end if;
  if p.estado = 'cancelado' then return; end if;                       -- idempotente
  if p.estado in ('completado', 'expirado') then raise exception 'ESTADO_INVALIDO'; end if;

  if not v_admin then
    if p.cliente_id = v_uid then
      if p.estado not in ('abierto', 'con_cotizaciones', 'aceptado', 'en_curso') then
        raise exception 'ESTADO_INVALIDO'; end if;
    elsif p.profesional_id = v_uid then
      if p.estado not in ('aceptado', 'en_curso') then raise exception 'ESTADO_INVALIDO'; end if;
    else
      raise exception 'NO_AUTORIZADO';
    end if;
  end if;

  perform set_config('arbur.motivo', coalesce(p_motivo, ''), true);
  if p.estado in ('aceptado', 'en_curso', 'terminado_por_pro', 'en_disputa') and coalesce(p.comision_gs, 0) > 0 then
    perform private.mover(p.profesional_id, 'liberacion', p.comision_gs, -p.comision_gs, p.id, null,
                          p_motivo, 'liberacion:' || p.id, v_uid);
  end if;
  update public.cotizaciones set estado = 'rechazada' where pedido_id = p.id and estado = 'enviada';
  update public.pedidos set estado = 'cancelado' where id = p.id;
end $$;

-- Reembolso de comisión (admin), p. ej. tras resolver un reclamo a favor del profesional.
create function public.fn_reembolso(p_pedido_id uuid, p_motivo text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); p public.pedidos%rowtype;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if p_motivo is null or length(trim(p_motivo)) < 5 then raise exception 'MOTIVO_REQUERIDO'; end if;
  select * into p from public.pedidos where id = p_pedido_id for update;
  if not found or p.estado <> 'completado' or coalesce(p.comision_gs, 0) = 0 then
    raise exception 'ESTADO_INVALIDO'; end if;
  if exists (select 1 from public.movimientos where idempotency_key = 'reembolso:' || p.id) then
    raise exception 'YA_REEMBOLSADO'; end if;
  return private.mover(p.profesional_id, 'reembolso', p.comision_gs, 0, p.id, null, p_motivo,
                       'reembolso:' || p.id, v_uid);
end $$;

-- ------------------------------------------------------------
-- Recargas (MVP: comprobante + aprobación del admin)
-- ------------------------------------------------------------
create function public.fn_solicitar_recarga(p_monto_gs bigint, p_metodo text, p_comprobante_path text,
                                            p_idem text default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); v_id uuid;
begin
  if not exists (select 1 from public.profesionales where perfil_id = v_uid) then
    raise exception 'NO_ES_PROFESIONAL'; end if;
  if p_monto_gs is null or p_monto_gs < private.config_num('recarga_minima_gs', 50000) then
    raise exception 'MONTO_MENOR_AL_MINIMO'; end if;
  if p_metodo is null or length(trim(p_metodo)) = 0 then raise exception 'METODO_REQUERIDO'; end if;
  if p_comprobante_path is null or p_comprobante_path not like (v_uid::text || '/%') then
    raise exception 'COMPROBANTE_INVALIDO'; end if;
  if p_idem is not null then
    select id into v_id from public.recargas where profesional_id = v_uid and idempotency_key = p_idem;
    if found then return v_id; end if;
  end if;
  insert into public.recargas (profesional_id, monto_gs, metodo, comprobante_path, idempotency_key)
  values (v_uid, p_monto_gs, trim(p_metodo), p_comprobante_path, p_idem) returning id into v_id;
  return v_id;
end $$;

create function public.fn_aprobar_recarga(p_recarga_id uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); r public.recargas%rowtype;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  select * into r from public.recargas where id = p_recarga_id for update;
  if not found then raise exception 'RECARGA_NO_EXISTE'; end if;
  if r.estado = 'aprobada' then
    return (select id from public.movimientos where idempotency_key = 'recarga:' || r.id);   -- idempotente
  end if;
  if r.estado <> 'pendiente' then raise exception 'ESTADO_INVALIDO'; end if;
  update public.recargas set estado = 'aprobada', revisado_por = v_uid, revisado_en = now() where id = r.id;
  return private.mover(r.profesional_id, 'recarga', r.monto_gs, 0, null, r.id, null, 'recarga:' || r.id, v_uid);
end $$;

create function public.fn_rechazar_recarga(p_recarga_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo();
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if p_motivo is null or length(trim(p_motivo)) < 3 then raise exception 'MOTIVO_REQUERIDO'; end if;
  update public.recargas set estado = 'rechazada', motivo_rechazo = p_motivo, revisado_por = v_uid, revisado_en = now()
   where id = p_recarga_id and estado = 'pendiente';
  if not found then raise exception 'ESTADO_INVALIDO'; end if;
end $$;

-- ------------------------------------------------------------
-- D: planes y destacados (se pagan desde la billetera)
-- ------------------------------------------------------------
create function public.fn_comprar_plan(p_plan_id uuid, p_idem text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_uid uuid := private.uid_activo(); pl public.planes%rowtype;
  v_key text := coalesce(p_idem, gen_random_uuid()::text);
  v_mov uuid; v_desde timestamptz; v_hasta timestamptz; v_sus uuid;
begin
  if p_idem is not null then
    select id into v_mov from public.movimientos where idempotency_key = 'plan:' || p_idem;
    if found then return (select id from public.suscripciones where movimiento_id = v_mov); end if;
  end if;
  if not exists (select 1 from public.profesionales where perfil_id = v_uid and estado_verificacion = 'aprobado') then
    raise exception 'PROFESIONAL_NO_APROBADO'; end if;
  select * into pl from public.planes where id = p_plan_id and activo;
  if not found then raise exception 'PLAN_NO_DISPONIBLE'; end if;

  v_mov := private.mover(v_uid, 'suscripcion', -pl.precio_gs, 0, null, null, pl.nombre, 'plan:' || v_key, v_uid);
  -- Si ya tiene un plan vigente, el nuevo período se suma al final.
  select greatest(now(), coalesce(max(hasta), now())) into v_desde
    from public.suscripciones where profesional_id = v_uid and estado = 'activa';
  v_hasta := v_desde + make_interval(days => pl.duracion_dias);
  insert into public.suscripciones (profesional_id, plan_id, desde, hasta, movimiento_id)
  values (v_uid, pl.id, v_desde, v_hasta, v_mov) returning id into v_sus;
  if coalesce((pl.beneficios ->> 'destacado')::boolean, false) then
    update public.profesionales set destacado_hasta = v_hasta where perfil_id = v_uid;
  end if;
  return v_sus;
end $$;

-- ------------------------------------------------------------
-- Ajuste manual (admin) con motivo obligatorio
-- ------------------------------------------------------------
create function public.fn_ajuste_admin(p_profesional_id uuid, p_delta_gs bigint, p_motivo text, p_idem text)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); v_id uuid;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if p_motivo is null or length(trim(p_motivo)) < 5 then raise exception 'MOTIVO_REQUERIDO'; end if;
  if p_delta_gs is null or p_delta_gs = 0 then raise exception 'MONTO_INVALIDO'; end if;
  if p_idem is null or length(p_idem) < 8 then raise exception 'IDEMPOTENCY_KEY_REQUERIDA'; end if;
  select id into v_id from public.movimientos where idempotency_key = 'ajuste:' || p_idem;
  if found then return v_id; end if;
  return private.mover(p_profesional_id, 'ajuste_admin', p_delta_gs, 0, null, null, p_motivo,
                       'ajuste:' || p_idem, v_uid);
end $$;

-- ------------------------------------------------------------
-- Tareas programadas (pg_cron, ver migración siguiente). Solo las ejecuta el sistema.
-- ------------------------------------------------------------
create function private.expirar_pedidos() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  update public.cotizaciones set estado = 'expirada'
   where estado = 'enviada' and (valida_hasta < now()
     or pedido_id in (select id from public.pedidos
                      where estado in ('abierto', 'con_cotizaciones') and expira_en < now()));
  with e as (update public.pedidos set estado = 'expirado'
              where estado in ('abierto', 'con_cotizaciones') and expira_en < now() returning 1)
  select count(*) into n from e;
  update public.suscripciones set estado = 'vencida' where estado = 'activa' and hasta < now();
  return n;
end $$;

create function private.autoconfirmar_pedidos() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n integer := 0;
begin
  for r in select id from public.pedidos
            where estado = 'terminado_por_pro' and autoconfirma_en <= now()
            order by autoconfirma_en limit 200 for update skip locked
  loop
    perform set_config('arbur.motivo', 'Auto-confirmación sin reclamo', true);
    perform private.completar(r.id, null, false);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function private.expirar_pedidos(), private.autoconfirmar_pedidos(),
                           private.completar(uuid, uuid, boolean)
  from public, anon, authenticated;

-- RPC para usuarios: solo autenticados (cada función valida auth.uid()).
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.fn_enviar_cotizacion(uuid, bigint, text), public.fn_retirar_cotizacion(uuid),
  public.fn_aceptar_cotizacion(uuid, text), public.fn_iniciar_pedido(uuid),
  public.fn_marcar_terminado(uuid), public.fn_completar_pedido(uuid),
  public.fn_cancelar_pedido(uuid, text), public.fn_reembolso(uuid, text),
  public.fn_solicitar_recarga(bigint, text, text, text), public.fn_aprobar_recarga(uuid),
  public.fn_rechazar_recarga(uuid, text), public.fn_comprar_plan(uuid, text),
  public.fn_ajuste_admin(uuid, bigint, text, text)
to authenticated;
