-- M6 · Billetera, recargas, planes y comisiones: anti-fraude, avisos y control del administrador.
-- Qué cambia: fn_solicitar_recarga (ahora exige referencia única, método habilitado y ruta de comprobante), avisos de
--   recargas/saldo bajo/planes, etiqueta pública de plan, funciones de administración (planes, comisiones, integridad, resumen).
-- Qué NO cambia: private.mover y el libro de movimientos inmutable. Revertir: ver bloque "REVERTIR" al final.

-- ---------- 1) Configuración editable ----------
insert into public.configuracion (clave, valor, descripcion) values
  ('recarga_cuentas', '[
     {"metodo":"Transferencia bancaria","titular":"(COMPLETAR: titular de la cuenta de Arburt)","cuenta":"(COMPLETAR: banco y número de cuenta)","detalle":"Enviá el monto exacto y guardá el comprobante."},
     {"metodo":"Billetera móvil","titular":"(COMPLETAR: titular)","cuenta":"(COMPLETAR: número o alias)","detalle":"Enviá el monto exacto y guardá el comprobante."}
   ]'::jsonb, 'Cuentas donde los profesionales envían sus recargas (se muestran en la pantalla de recarga)'),
  ('recarga_maxima_gs',          '20000000', 'Recarga máxima por solicitud (Gs.)'),
  ('max_recargas_pendientes',    '3',        'Recargas pendientes de revisión por profesional'),
  ('horas_meta_recarga',         '24',       'Horas en las que el equipo se compromete a revisar una recarga'),
  ('dias_aviso_vencimiento_plan','3',        'Días antes del vencimiento en que se avisa al profesional')
on conflict (clave) do nothing;

insert into public.plantillas_notificacion (tipo, nombre, titulo, cuerpo, canal_email) values
  ('recarga_pendiente', 'Recarga para revisar (al admin)',    'Nueva recarga para revisar', '{detalle}', true),
  ('recarga_aprobada',  'Recarga acreditada (al profesional)', 'Tu recarga fue acreditada', '{detalle}', true),
  ('recarga_rechazada', 'Recarga rechazada (al profesional)',  'No pudimos acreditar tu recarga', '{detalle}', true),
  ('saldo_bajo',        'Saldo bajo (al profesional)',         'Tu saldo está bajo', 'Recargá para poder seguir cotizando.', true),
  ('plan_por_vencer',   'Plan por vencer (al profesional)',    'Tu plan está por vencer', '{detalle}', true)
on conflict (tipo) do nothing;

-- ---------- 2) Recargas: referencia única, método habilitado, ruta y límites ----------
create unique index recargas_ref_unica_idx on public.recargas (lower(metodo), lower(ref_externa))
  where ref_externa is not null and estado <> 'rechazada';

drop function public.fn_solicitar_recarga(bigint, text, text, text);
create function public.fn_solicitar_recarga(p_monto_gs bigint, p_metodo text, p_comprobante_path text,
                                            p_idem text default null, p_referencia text default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); v_id uuid; v_ref text := btrim(coalesce(p_referencia, '')); v_nombre text;
begin
  if not exists (select 1 from public.profesionales where perfil_id = v_uid) then
    raise exception 'NO_ES_PROFESIONAL'; end if;
  if p_monto_gs is null or p_monto_gs < private.config_num('recarga_minima_gs', 50000) then
    raise exception 'MONTO_MENOR_AL_MINIMO'; end if;
  if p_monto_gs > private.config_num('recarga_maxima_gs', 20000000) then raise exception 'MONTO_MAYOR_AL_MAXIMO'; end if;
  -- El método tiene que ser uno de los habilitados por el administrador.
  if p_metodo is null or not exists (select 1 from public.configuracion c, jsonb_array_elements(c.valor) m
                                      where c.clave = 'recarga_cuentas' and lower(m ->> 'metodo') = lower(btrim(p_metodo))) then
    raise exception 'METODO_REQUERIDO'; end if;
  if p_comprobante_path is null or p_comprobante_path !~ ('^' || v_uid::text || '/recarga-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then
    raise exception 'COMPROBANTE_INVALIDO'; end if;
  if v_ref !~ '^[A-Za-z0-9][A-Za-z0-9 ./-]{3,39}$' then raise exception 'REFERENCIA_REQUERIDA'; end if;
  if p_idem is not null then
    select id into v_id from public.recargas where profesional_id = v_uid and idempotency_key = p_idem;
    if found then return v_id; end if;
  end if;
  if (select count(*) from public.recargas where profesional_id = v_uid and estado = 'pendiente')
       >= private.config_num('max_recargas_pendientes', 3) then raise exception 'DEMASIADAS_PENDIENTES'; end if;
  begin
    insert into public.recargas (profesional_id, monto_gs, metodo, comprobante_path, idempotency_key, ref_externa)
    values (v_uid, p_monto_gs, (select m ->> 'metodo' from public.configuracion c, jsonb_array_elements(c.valor) m
                                where c.clave = 'recarga_cuentas' and lower(m ->> 'metodo') = lower(btrim(p_metodo)) limit 1),
            p_comprobante_path, p_idem, v_ref)
    returning id into v_id;
  exception when unique_violation then raise exception 'REFERENCIA_REPETIDA';
  end;
  select nombre_publico into v_nombre from public.profesionales where perfil_id = v_uid;
  insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
  select id, 'recarga_pendiente', 'Nueva recarga para revisar',
         v_nombre || ' · ' || replace(to_char(p_monto_gs, 'FM999,999,999,999'), ',', '.') || ' Gs.', '/admin/recargas'
  from public.perfiles where es_admin and estado = 'activo';
  return v_id;
end $$;
revoke execute on function public.fn_solicitar_recarga(bigint, text, text, text, text) from public, anon;
grant execute on function public.fn_solicitar_recarga(bigint, text, text, text, text) to authenticated;

create or replace function public.fn_aprobar_recarga(p_recarga_id uuid) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); r public.recargas%rowtype; v_mov uuid;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  select * into r from public.recargas where id = p_recarga_id for update;
  if not found then raise exception 'RECARGA_NO_EXISTE'; end if;
  if r.estado = 'aprobada' then
    return (select id from public.movimientos where idempotency_key = 'recarga:' || r.id);   -- idempotente
  end if;
  if r.estado <> 'pendiente' then raise exception 'ESTADO_INVALIDO'; end if;
  update public.recargas set estado = 'aprobada', revisado_por = v_uid, revisado_en = now() where id = r.id;
  v_mov := private.mover(r.profesional_id, 'recarga', r.monto_gs, 0, null, r.id, null, 'recarga:' || r.id, v_uid);
  perform private.avisar(r.profesional_id, 'recarga_aprobada', 'Tu recarga fue acreditada',
                         '+' || replace(to_char(r.monto_gs, 'FM999,999,999,999'), ',', '.') || ' Gs. ya están en tu billetera.', '/pro/billetera');
  return v_mov;
end $$;

create or replace function public.fn_rechazar_recarga(p_recarga_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); v_pro uuid;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO'; end if;
  if p_motivo is null or length(trim(p_motivo)) < 3 then raise exception 'MOTIVO_REQUERIDO'; end if;
  update public.recargas set estado = 'rechazada', motivo_rechazo = left(trim(p_motivo), 300), revisado_por = v_uid, revisado_en = now()
   where id = p_recarga_id and estado = 'pendiente' returning profesional_id into v_pro;
  if not found then raise exception 'ESTADO_INVALIDO'; end if;
  perform private.avisar(v_pro, 'recarga_rechazada', 'No pudimos acreditar tu recarga', left(trim(p_motivo), 300), '/pro/billetera');
end $$;

-- Los comprobantes pagados no se borran (evidencia): el dueño solo borra los que no están en una recarga.
drop policy "docs_borrar" on storage.objects;
create policy "docs_borrar" on storage.objects for delete to authenticated
  using (bucket_id in ('verificaciones', 'comprobantes') and (
    (bucket_id = 'verificaciones' and (select private.es_admin()))
    or ((storage.foldername(name))[1] = (select auth.uid())::text
        and not exists (select 1 from public.verificaciones v where v.path = name and v.estado = 'aprobado')
        and not exists (select 1 from public.recargas r where r.comprobante_path = name))));

-- ---------- 3) Saldo bajo ----------
create function private.trg_saldo_bajo() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_umbral bigint := private.config_num('alerta_saldo_bajo_gs', 20000);
begin
  if new.saldo_gs < v_umbral and old.saldo_gs >= v_umbral
     and exists (select 1 from public.profesionales where perfil_id = new.profesional_id and estado_verificacion = 'aprobado') then
    perform private.avisar(new.profesional_id, 'saldo_bajo', 'Tu saldo está bajo', null, '/pro/billetera');
  end if;
  return new;
end $$;
create trigger billeteras_saldo_bajo after update of saldo_gs on public.billeteras
  for each row execute function private.trg_saldo_bajo();

-- ---------- 4) Planes: etiqueta pública, compra y vencimientos ----------
create table public.profesional_plan_publico (
  profesional_id  uuid primary key references public.profesionales(perfil_id) on delete cascade,
  etiqueta        text not null,
  hasta           timestamptz not null
);
alter table public.profesional_plan_publico enable row level security;
create policy plan_publico_leer on public.profesional_plan_publico for select to anon, authenticated using (hasta > now());
grant select on public.profesional_plan_publico to anon, authenticated;

alter table public.suscripciones add column aviso_vencimiento_en timestamptz;

create or replace function public.fn_comprar_plan(p_plan_id uuid, p_idem text default null) returns uuid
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
  select greatest(now(), coalesce(max(hasta), now())) into v_desde
    from public.suscripciones where profesional_id = v_uid and estado = 'activa';
  v_hasta := v_desde + make_interval(days => pl.duracion_dias);
  insert into public.suscripciones (profesional_id, plan_id, desde, hasta, movimiento_id)
  values (v_uid, pl.id, v_desde, v_hasta, v_mov) returning id into v_sus;
  if coalesce((pl.beneficios ->> 'destacado')::boolean, false) then
    update public.profesionales set destacado_hasta = v_hasta where perfil_id = v_uid;
  end if;
  insert into public.profesional_plan_publico (profesional_id, etiqueta, hasta)
  values (v_uid, coalesce(nullif(pl.beneficios ->> 'etiqueta', ''), pl.nombre), v_hasta)
  on conflict (profesional_id) do update
    set etiqueta = case when excluded.hasta >= public.profesional_plan_publico.hasta then excluded.etiqueta else public.profesional_plan_publico.etiqueta end,
        hasta = greatest(excluded.hasta, public.profesional_plan_publico.hasta);
  return v_sus;
end $$;

create function private.avisos_planes() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n integer := 0; v_dias integer := private.config_num('dias_aviso_vencimiento_plan', 3)::int;
begin
  for r in
    update public.suscripciones s set aviso_vencimiento_en = now()
     where s.estado = 'activa' and s.aviso_vencimiento_en is null
       and s.hasta between now() and now() + make_interval(days => v_dias)
       and not exists (select 1 from public.suscripciones s2 where s2.profesional_id = s.profesional_id and s2.estado = 'activa' and s2.hasta > s.hasta)
     returning s.profesional_id, s.hasta
  loop
    perform private.avisar(r.profesional_id, 'plan_por_vencer', 'Tu plan está por vencer',
                           'Vence el ' || to_char(r.hasta at time zone 'America/Asuncion', 'DD/MM') || '. Renovalo para seguir destacado.', '/pro/planes');
    n := n + 1;
  end loop;
  delete from public.profesional_plan_publico where hasta < now();
  return n;
end $$;
revoke execute on function private.avisos_planes() from public, anon, authenticated;

do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('arbur-avisos-planes', '0 12 * * *', 'select private.avisos_planes()');
  else
    raise notice 'pg_cron no disponible: programar manualmente private.avisos_planes() una vez por día';
  end if;
end $$;

-- Los profesionales con plan Pro reciben primero los avisos de pedidos nuevos (beneficio "prioridad_avisos").
create or replace function private.trg_avisos_pedido_nuevo() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_srv text; r record;
begin
  select nombre into v_srv from public.servicios where id = new.servicio_id;
  if new.modo = 'directo' then
    perform private.avisar(new.profesional_id, 'pedido_directo', 'Te pidieron una cotización', v_srv, '/pro/pedidos/' || new.id);
  else
    for r in
      select pr.perfil_id from public.profesionales pr
      where pr.estado_verificacion = 'aprobado' and pr.visible and pr.perfil_id <> new.cliente_id
        and exists (select 1 from public.profesional_cobertura c where c.profesional_id = pr.perfil_id and c.ciudad_id = new.ciudad_id)
        and exists (select 1 from public.profesional_servicios s where s.profesional_id = pr.perfil_id and s.servicio_id = new.servicio_id and s.activo)
      order by exists (select 1 from public.suscripciones su join public.planes pl on pl.id = su.plan_id
                        where su.profesional_id = pr.perfil_id and su.estado = 'activa' and su.hasta > now()
                          and coalesce((pl.beneficios ->> 'prioridad_avisos')::boolean, false)) desc,
               pr.calificacion_prom desc, pr.creado_en
      limit 50
    loop
      perform private.avisar(r.perfil_id, 'pedido_nuevo', 'Nuevo pedido en tu zona', v_srv, '/pro/pedidos/' || new.id);
    end loop;
  end if;
  return new;
end $$;

-- ---------- 5) Control del administrador ----------
create function public.fn_guardar_plan(p_id uuid, p_nombre text, p_slug text, p_precio_gs bigint, p_duracion_dias integer,
                                       p_beneficios jsonb, p_activo boolean) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_antes jsonb; k text;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_nombre, ''))) < 2 or char_length(p_nombre) > 60 then raise exception 'NOMBRE_INVALIDO' using errcode = '23514'; end if;
  if p_slug !~ '^[a-z0-9-]{2,40}$' then raise exception 'SLUG_INVALIDO' using errcode = '23514'; end if;
  if p_precio_gs is null or p_precio_gs < 0 or p_precio_gs > 100000000 then raise exception 'PRECIO_INVALIDO' using errcode = '23514'; end if;
  if p_duracion_dias is null or p_duracion_dias < 1 or p_duracion_dias > 366 then raise exception 'DURACION_INVALIDA' using errcode = '23514'; end if;
  if jsonb_typeof(coalesce(p_beneficios, '{}'::jsonb)) <> 'object' then raise exception 'BENEFICIOS_INVALIDOS' using errcode = '23514'; end if;
  for k in select jsonb_object_keys(coalesce(p_beneficios, '{}'::jsonb)) loop
    if k not in ('destacado', 'etiqueta', 'insignia', 'fotos_extra', 'prioridad_avisos') then raise exception 'BENEFICIOS_INVALIDOS' using errcode = '23514'; end if;
  end loop;
  if p_id is null then
    insert into public.planes (nombre, slug, precio_gs, duracion_dias, beneficios, activo)
    values (btrim(p_nombre), p_slug, p_precio_gs, p_duracion_dias, coalesce(p_beneficios, '{}'::jsonb), coalesce(p_activo, true)) returning id into v_id;
  else
    select to_jsonb(t) into v_antes from public.planes t where id = p_id;
    if v_antes is null then raise exception 'PLAN_NO_EXISTE' using errcode = '23514'; end if;
    update public.planes set nombre = btrim(p_nombre), slug = p_slug, precio_gs = p_precio_gs, duracion_dias = p_duracion_dias,
           beneficios = coalesce(p_beneficios, '{}'::jsonb), activo = coalesce(p_activo, true) where id = p_id;
    v_id := p_id;
  end if;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values (auth.uid(), case when p_id is null then 'crear_plan' else 'editar_plan' end, 'planes', v_id::text, v_antes,
          jsonb_build_object('nombre', p_nombre, 'precio_gs', p_precio_gs, 'duracion_dias', p_duracion_dias, 'activo', p_activo, 'beneficios', p_beneficios));
  return v_id;
end $$;

-- Las comisiones se versionan: cada cambio es una fila nueva con vigencia desde ahora (el historial no se pisa).
create function public.fn_guardar_comision(p_categoria text, p_porcentaje numeric, p_min_gs bigint, p_max_gs bigint) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cat uuid; v_id uuid;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if p_porcentaje is null or p_porcentaje < 0 or p_porcentaje > 50 then raise exception 'PORCENTAJE_INVALIDO' using errcode = '23514'; end if;
  if p_min_gs is not null and p_min_gs < 0 or p_max_gs is not null and p_max_gs < 0 or (p_min_gs is not null and p_max_gs is not null and p_min_gs > p_max_gs) then
    raise exception 'LIMITES_INVALIDOS' using errcode = '23514'; end if;
  if p_categoria is not null then
    select id into v_cat from public.categorias where slug = p_categoria;
    if v_cat is null then raise exception 'CATEGORIA_INVALIDA' using errcode = '23514'; end if;
  end if;
  insert into public.comisiones_config (categoria_id, porcentaje, monto_min_gs, monto_max_gs, vigente_desde, creado_por)
  values (v_cat, p_porcentaje, p_min_gs, p_max_gs, clock_timestamp(), auth.uid()) returning id into v_id;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, despues)
  values (auth.uid(), 'cambiar_comision', 'comisiones_config', v_id::text,
          jsonb_build_object('categoria', p_categoria, 'porcentaje', p_porcentaje, 'min', p_min_gs, 'max', p_max_gs));
  return v_id;
end $$;

-- Control de integridad: los movimientos de cada billetera tienen que sumar exactamente su saldo y su retenido.
create function public.fn_verificar_ledger()
returns table (profesional_id uuid, nombre text, saldo_gs bigint, saldo_calculado bigint, retenido_gs bigint, retenido_calculado bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select b.profesional_id, p.nombre_publico, b.saldo_gs, coalesce(m.s, 0)::bigint, b.retenido_gs, coalesce(m.r, 0)::bigint
  from public.billeteras b
  join public.profesionales p on p.perfil_id = b.profesional_id
  left join (select billetera_id, sum(delta_saldo_gs) s, sum(delta_retenido_gs) r from public.movimientos group by billetera_id) m
         on m.billetera_id = b.profesional_id
  where private.es_admin() and (b.saldo_gs <> coalesce(m.s, 0) or b.retenido_gs <> coalesce(m.r, 0))
$$;

create function public.fn_resumen_financiero() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_mes timestamptz := date_trunc('month', now());
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  return jsonb_build_object(
    'saldos_total_gs', coalesce((select sum(saldo_gs) from public.billeteras), 0),
    'retenido_total_gs', coalesce((select sum(retenido_gs) from public.billeteras), 0),
    'recargas_pendientes', (select count(*) from public.recargas where estado = 'pendiente'),
    'recargas_pendientes_gs', coalesce((select sum(monto_gs) from public.recargas where estado = 'pendiente'), 0),
    'recargas_mes_gs', coalesce((select sum(monto_gs) from public.movimientos where tipo = 'recarga' and creado_en >= v_mes), 0),
    'comisiones_mes_gs', coalesce((select sum(monto_gs) from public.movimientos where tipo = 'comision' and creado_en >= v_mes), 0),
    'planes_mes_gs', coalesce((select sum(monto_gs) from public.movimientos where tipo = 'suscripcion' and creado_en >= v_mes), 0),
    'reembolsos_mes_gs', coalesce((select sum(monto_gs) from public.movimientos where tipo = 'reembolso' and creado_en >= v_mes), 0),
    'planes_activos', (select count(*) from public.suscripciones where estado = 'activa' and hasta > now()));
end $$;

revoke execute on function public.fn_guardar_plan(uuid, text, text, bigint, integer, jsonb, boolean), public.fn_guardar_comision(text, numeric, bigint, bigint),
  public.fn_verificar_ledger(), public.fn_resumen_financiero() from public, anon;
grant execute on function public.fn_guardar_plan(uuid, text, text, bigint, integer, jsonb, boolean), public.fn_guardar_comision(text, numeric, bigint, bigint),
  public.fn_verificar_ledger(), public.fn_resumen_financiero() to authenticated;

-- REVERTIR (manual): drop las funciones fn_guardar_plan/comision, fn_verificar_ledger, fn_resumen_financiero, private.avisos_planes (y su cron),
--   trigger billeteras_saldo_bajo, tabla profesional_plan_publico, columna suscripciones.aviso_vencimiento_en, índice recargas_ref_unica_idx;
--   restaurar fn_solicitar_recarga(bigint,text,text,text), fn_aprobar/rechazar_recarga, fn_comprar_plan, trg_avisos_pedido_nuevo
--   y la política docs_borrar de las migraciones anteriores; delete de las claves de configuración y plantillas agregadas.
