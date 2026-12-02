-- M8 · Panel de administración completo.
-- Qué cambia: códigos de respaldo y recuperación de MFA, alta/baja de administradores, bloqueo de cuentas, búsqueda y ficha de usuarios,
--   catálogo editable (categorías, servicios, ciudades) y métricas del dashboard. Todo con fn_* que validan el rol adentro y dejan auditoría.
-- Qué NO cambia: private.mover / libro de movimientos, RLS existente. Revertir: ver bloque "REVERTIR" al final.

-- ---------- 1) Configuración y plantillas ----------
insert into public.configuracion (clave, valor, descripcion) values
  ('minutos_inactividad_admin', '30', 'Minutos sin actividad para cerrar la sesión del panel de administración')
on conflict (clave) do nothing;

insert into public.plantillas_notificacion (tipo, nombre, titulo, cuerpo, canal_email) values
  ('pedido_pausado_cuenta', 'Cuenta de la otra parte bloqueada', 'Novedad con tu pedido', 'El equipo de Arburt se va a comunicar con vos para resolver este pedido.', true),
  ('admin_asignado',        'Acceso de administrador otorgado',  'Ahora sos administrador', '{detalle}', true),
  ('admin_quitado',         'Acceso de administrador retirado',  'Ya no sos administrador', '{detalle}', true),
  ('mfa_recuperada',        'Verificación en dos pasos reiniciada', 'Se reinició tu verificación en dos pasos', 'Si no fuiste vos, avisá al equipo de inmediato.', true)
on conflict (tipo) do nothing;

-- ---------- 2) MFA: códigos de respaldo ----------
create table public.admin_codigos_respaldo (
  id         uuid primary key default gen_random_uuid(),
  perfil_id  uuid not null references public.perfiles(id) on delete cascade,
  hash       text not null,
  usado_en   timestamptz,
  creado_en  timestamptz not null default now()
);
create index admin_codigos_perfil_idx on public.admin_codigos_respaldo (perfil_id, usado_en);
alter table public.admin_codigos_respaldo enable row level security;     -- sin políticas: solo las funciones tocan esta tabla
revoke all on public.admin_codigos_respaldo from anon, authenticated;

create function private.tiene_mfa(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from auth.mfa_factors f where f.user_id = p_perfil and f.status = 'verified' and f.factor_type = 'totp')
$$;
revoke execute on function private.tiene_mfa(uuid) from public, anon, authenticated;

create function private.hash_codigo(p text) returns text
language sql immutable set search_path = pg_catalog as $$
  select encode(sha256(convert_to(lower(regexp_replace(coalesce(p, ''), '[^0-9a-fA-F]', '', 'g')), 'UTF8')), 'hex')
$$;
revoke execute on function private.hash_codigo(text) from public, anon, authenticated;

-- 8 códigos de un solo uso, con formato xxxx-xxxx-xxxx. Se muestran UNA vez; se guardan solo sus huellas.
create function public.fn_generar_codigos_respaldo() returns text[]
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := (select auth.uid()); v_codigos text[] := '{}'; v_c text; i integer;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  delete from public.admin_codigos_respaldo where perfil_id = v_uid and usado_en is null;
  for i in 1..8 loop
    v_c := substr(replace(gen_random_uuid()::text, '-', ''), 1, 12);
    v_c := substr(v_c, 1, 4) || '-' || substr(v_c, 5, 4) || '-' || substr(v_c, 9, 4);
    v_codigos := array_append(v_codigos, v_c);
    insert into public.admin_codigos_respaldo (perfil_id, hash) values (v_uid, private.hash_codigo(v_c));
  end loop;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, despues)
  values (v_uid, 'generar_codigos_mfa', 'perfiles', v_uid::text, jsonb_build_object('cantidad', 8));
  return v_codigos;
end $$;

create function public.fn_codigos_respaldo_restantes() returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select case when private.es_admin() then (select count(*)::int from public.admin_codigos_respaldo where perfil_id = (select auth.uid()) and usado_en is null) else 0 end
$$;

-- Recuperación: un administrador que perdió su celular entra con contraseña (sin MFA) y un código de respaldo; se reinicia su verificación
-- y la vuelve a configurar. Devuelve false si el código no sirve (no lanza error para poder registrar el intento). Máx. 5 fallos por hora.
create function public.fn_recuperar_mfa(p_codigo text) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); v_id uuid;
begin
  if not exists (select 1 from public.perfiles where id = v_uid and es_admin) then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if (select count(*) from public.auditoria where actor_id = v_uid and accion = 'mfa_recuperacion_fallida' and creado_en >= now() - interval '1 hour') >= 5 then
    raise exception 'DEMASIADOS_INTENTOS' using errcode = '54000'; end if;
  select id into v_id from public.admin_codigos_respaldo
   where perfil_id = v_uid and usado_en is null and hash = private.hash_codigo(p_codigo) for update;
  if v_id is null then
    insert into public.auditoria (actor_id, accion, entidad, entidad_id) values (v_uid, 'mfa_recuperacion_fallida', 'perfiles', v_uid::text);
    return false;
  end if;
  update public.admin_codigos_respaldo set usado_en = now() where id = v_id;
  delete from auth.mfa_factors where user_id = v_uid;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id) values (v_uid, 'mfa_recuperada', 'perfiles', v_uid::text);
  perform private.avisar(v_uid, 'mfa_recuperada', 'Se reinició tu verificación en dos pasos', null, '/seguridad');
  return true;
end $$;

-- ---------- 3) Equipo: dar y quitar acceso de administrador ----------
create function public.fn_dar_admin(p_perfil uuid, p_dar boolean, p_motivo text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_motivo text := btrim(coalesce(p_motivo, '')); r public.perfiles%rowtype;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if char_length(v_motivo) < 5 then raise exception 'MOTIVO_REQUERIDO' using errcode = '23514'; end if;
  if p_perfil = (select auth.uid()) then raise exception 'ACCION_SOBRE_SI_MISMO' using errcode = '23514'; end if;
  select * into r from public.perfiles where id = p_perfil for update;
  if not found then raise exception 'USUARIO_NO_EXISTE' using errcode = '23514'; end if;
  if p_dar then
    if r.es_admin then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    if r.estado <> 'activo' then raise exception 'CUENTA_BLOQUEADA' using errcode = '42501'; end if;
    if not private.tiene_mfa(p_perfil) then raise exception 'MFA_REQUERIDO' using errcode = '23514'; end if;
    update public.perfiles set es_admin = true where id = p_perfil;
    perform private.avisar(p_perfil, 'admin_asignado', 'Ahora sos administrador', left(v_motivo, 300), '/admin');
  else
    if not r.es_admin then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    if (select count(*) from public.perfiles where es_admin and estado = 'activo') <= 1 then raise exception 'ULTIMO_ADMIN' using errcode = '23514'; end if;
    update public.perfiles set es_admin = false where id = p_perfil;
    perform private.avisar(p_perfil, 'admin_quitado', 'Ya no sos administrador', left(v_motivo, 300), '/cuenta');
  end if;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values ((select auth.uid()), case when p_dar then 'dar_admin' else 'quitar_admin' end, 'perfiles', p_perfil::text,
          jsonb_build_object('es_admin', r.es_admin), jsonb_build_object('es_admin', p_dar, 'motivo', v_motivo));
end $$;

-- ---------- 4) Bloquear / desbloquear cuentas ----------
-- Al bloquear: la persona pierde el acceso; un profesional aprobado pasa a "suspendido"; la otra parte de cada pedido activo recibe un aviso
-- (NADA se cancela solo y la comisión retenida no se mueve: lo resuelve el equipo). Al desbloquear, un profesional suspendido se reactiva aparte.
create function public.fn_bloquear_cuenta(p_perfil uuid, p_bloquear boolean, p_motivo text) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_motivo text := btrim(coalesce(p_motivo, '')); r public.perfiles%rowtype; p record; n integer := 0;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if char_length(v_motivo) < 5 then raise exception 'MOTIVO_REQUERIDO' using errcode = '23514'; end if;
  if p_perfil = (select auth.uid()) then raise exception 'ACCION_SOBRE_SI_MISMO' using errcode = '23514'; end if;
  select * into r from public.perfiles where id = p_perfil for update;
  if not found then raise exception 'USUARIO_NO_EXISTE' using errcode = '23514'; end if;
  if r.es_admin then raise exception 'ES_ADMINISTRADOR' using errcode = '23514'; end if;
  if p_bloquear then
    if r.estado = 'bloqueado' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    update public.perfiles set estado = 'bloqueado' where id = p_perfil;
    update public.profesionales set estado_verificacion = 'suspendido' where perfil_id = p_perfil and estado_verificacion = 'aprobado';
    for p in select id, cliente_id, profesional_id from public.pedidos
              where (cliente_id = p_perfil or profesional_id = p_perfil)
                and estado in ('aceptado', 'en_curso', 'terminado_por_pro', 'en_disputa') loop
      perform private.avisar(case when p.cliente_id = p_perfil then p.profesional_id else p.cliente_id end, 'pedido_pausado_cuenta',
                             'Novedad con tu pedido', 'El equipo de Arburt se va a comunicar con vos para resolver este pedido.',
                             case when p.cliente_id = p_perfil then '/pro/pedidos/' || p.id else '/cliente/pedidos/' || p.id end);
      n := n + 1;
    end loop;
  else
    if r.estado <> 'bloqueado' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    update public.perfiles set estado = 'activo' where id = p_perfil;
  end if;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values ((select auth.uid()), case when p_bloquear then 'bloquear_cuenta' else 'desbloquear_cuenta' end, 'perfiles', p_perfil::text,
          jsonb_build_object('estado', r.estado), jsonb_build_object('estado', case when p_bloquear then 'bloqueado' else 'activo' end, 'motivo', v_motivo, 'pedidos_avisados', n));
  return n;
end $$;

-- ---------- 5) Usuarios: búsqueda y ficha ----------
create function public.fn_buscar_usuarios(p_texto text default null, p_rol text default null, p_estado text default null, p_limite integer default 25, p_offset integer default 0)
returns table (id uuid, nombre text, apellido text, email text, telefono text, es_admin boolean, es_profesional boolean, estado text, creado_en timestamptz, total bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select p.id, p.nombre, p.apellido, u.email::text, p.telefono, p.es_admin, (pr.perfil_id is not null), p.estado::text, p.creado_en, count(*) over ()
  from public.perfiles p
  join auth.users u on u.id = p.id
  left join public.profesionales pr on pr.perfil_id = p.id
  where private.es_admin()
    and (nullif(btrim(coalesce(p_texto, '')), '') is null
         or position(lower(btrim(p_texto)) in lower(coalesce(p.nombre, '') || ' ' || coalesce(p.apellido, '') || ' ' || coalesce(p.telefono, '') || ' ' || coalesce(u.email, ''))) > 0)
    and (p_rol is null or p_rol = ''
         or (p_rol = 'admin' and p.es_admin)
         or (p_rol = 'profesional' and pr.perfil_id is not null)
         or (p_rol = 'cliente' and pr.perfil_id is null and not p.es_admin))
    and (p_estado is null or p_estado = '' or p.estado::text = p_estado)
  order by p.creado_en desc
  limit greatest(1, least(coalesce(p_limite, 25), 100)) offset greatest(0, coalesce(p_offset, 0))
$$;

create function public.fn_ficha_usuario(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  select jsonb_build_object(
    'id', p.id, 'nombre', p.nombre, 'apellido', p.apellido, 'telefono', p.telefono, 'email', u.email, 'estado', p.estado,
    'es_admin', p.es_admin, 'creado_en', p.creado_en, 'mfa', private.tiene_mfa(p.id),
    'profesional', (select jsonb_build_object('nombre_publico', pr.nombre_publico, 'slug', pr.slug, 'verificacion', pr.estado_verificacion,
                      'calificacion', pr.calificacion_prom, 'resenas', pr.resenas_total, 'trabajos', pr.trabajos_completados)
                    from public.profesionales pr where pr.perfil_id = p.id),
    'pedidos_como_cliente', (select count(*) from public.pedidos where cliente_id = p.id),
    'pedidos_como_profesional', (select count(*) from public.pedidos where profesional_id = p.id),
    'completados', (select count(*) from public.pedidos where (cliente_id = p.id or profesional_id = p.id) and estado = 'completado'),
    'reclamos', (select count(*) from public.reclamos r join public.pedidos pe on pe.id = r.pedido_id where pe.cliente_id = p.id or pe.profesional_id = p.id),
    'saldo_gs', (select saldo_gs from public.billeteras where profesional_id = p.id),
    'retenido_gs', (select retenido_gs from public.billeteras where profesional_id = p.id)
  ) into v
  from public.perfiles p join auth.users u on u.id = p.id where p.id = p_id;
  if v is null then raise exception 'USUARIO_NO_EXISTE' using errcode = '23514'; end if;
  return v;
end $$;

-- ---------- 6) Catálogo editable (nunca se borra: se pausa) ----------
create function private.validar_nombre_slug(p_nombre text, p_slug text) returns void
language plpgsql immutable set search_path = pg_catalog as $$
begin
  if char_length(btrim(coalesce(p_nombre, ''))) not between 2 and 80 then raise exception 'NOMBRE_INVALIDO' using errcode = '23514'; end if;
  if coalesce(p_slug, '') !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or char_length(p_slug) > 60 then raise exception 'SLUG_INVALIDO' using errcode = '23514'; end if;
end $$;
revoke execute on function private.validar_nombre_slug(text, text) from public, anon, authenticated;

create function public.fn_guardar_categoria(p_id uuid, p_nombre text, p_slug text, p_descripcion text, p_orden integer, p_activo boolean) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_antes jsonb;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  perform private.validar_nombre_slug(p_nombre, p_slug);
  if coalesce(p_orden, 100) not between 0 and 9999 then raise exception 'ORDEN_INVALIDO' using errcode = '23514'; end if;
  if char_length(coalesce(p_descripcion, '')) > 300 then raise exception 'TEXTO_DEMASIADO_LARGO' using errcode = '23514'; end if;
  begin
    if p_id is null then
      insert into public.categorias (nombre, slug, descripcion, orden, activo) values (btrim(p_nombre), p_slug, nullif(btrim(coalesce(p_descripcion, '')), ''), coalesce(p_orden, 100), coalesce(p_activo, true)) returning id into v_id;
    else
      select to_jsonb(c) into v_antes from public.categorias c where id = p_id for update;
      if v_antes is null then raise exception 'CATALOGO_NO_EXISTE' using errcode = '23514'; end if;
      update public.categorias set nombre = btrim(p_nombre), slug = p_slug, descripcion = nullif(btrim(coalesce(p_descripcion, '')), ''), orden = coalesce(p_orden, 100), activo = coalesce(p_activo, true) where id = p_id;
      v_id := p_id;
    end if;
  exception when unique_violation then raise exception 'SLUG_REPETIDO' using errcode = '23505';
  end;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values ((select auth.uid()), case when p_id is null then 'crear_categoria' else 'editar_categoria' end, 'categorias', v_id::text, v_antes, (select to_jsonb(c) from public.categorias c where id = v_id));
  return v_id;
end $$;

create function public.fn_guardar_servicio(p_id uuid, p_categoria_id uuid, p_nombre text, p_slug text, p_descripcion text, p_activo boolean) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_antes jsonb;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  perform private.validar_nombre_slug(p_nombre, p_slug);
  if not exists (select 1 from public.categorias where id = p_categoria_id) then raise exception 'CATALOGO_NO_EXISTE' using errcode = '23514'; end if;
  if char_length(coalesce(p_descripcion, '')) > 300 then raise exception 'TEXTO_DEMASIADO_LARGO' using errcode = '23514'; end if;
  begin
    if p_id is null then
      insert into public.servicios (categoria_id, nombre, slug, descripcion, activo) values (p_categoria_id, btrim(p_nombre), p_slug, nullif(btrim(coalesce(p_descripcion, '')), ''), coalesce(p_activo, true)) returning id into v_id;
    else
      select to_jsonb(s) into v_antes from public.servicios s where id = p_id for update;
      if v_antes is null then raise exception 'CATALOGO_NO_EXISTE' using errcode = '23514'; end if;
      update public.servicios set categoria_id = p_categoria_id, nombre = btrim(p_nombre), slug = p_slug, descripcion = nullif(btrim(coalesce(p_descripcion, '')), ''), activo = coalesce(p_activo, true) where id = p_id;
      v_id := p_id;
    end if;
  exception when unique_violation then raise exception 'SLUG_REPETIDO' using errcode = '23505';
  end;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values ((select auth.uid()), case when p_id is null then 'crear_servicio' else 'editar_servicio' end, 'servicios', v_id::text, v_antes, (select to_jsonb(s) from public.servicios s where id = v_id));
  return v_id;
end $$;

create function public.fn_guardar_ciudad(p_id uuid, p_departamento_id uuid, p_nombre text, p_slug text, p_activo boolean) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_antes jsonb;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  perform private.validar_nombre_slug(p_nombre, p_slug);
  if not exists (select 1 from public.departamentos where id = p_departamento_id) then raise exception 'CATALOGO_NO_EXISTE' using errcode = '23514'; end if;
  begin
    if p_id is null then
      insert into public.ciudades (departamento_id, nombre, slug, activo) values (p_departamento_id, btrim(p_nombre), p_slug, coalesce(p_activo, true)) returning id into v_id;
    else
      select to_jsonb(c) into v_antes from public.ciudades c where id = p_id for update;
      if v_antes is null then raise exception 'CATALOGO_NO_EXISTE' using errcode = '23514'; end if;
      update public.ciudades set departamento_id = p_departamento_id, nombre = btrim(p_nombre), slug = p_slug, activo = coalesce(p_activo, true) where id = p_id;
      v_id := p_id;
    end if;
  exception when unique_violation then raise exception 'SLUG_REPETIDO' using errcode = '23505';
  end;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values ((select auth.uid()), case when p_id is null then 'crear_ciudad' else 'editar_ciudad' end, 'ciudades', v_id::text, v_antes, (select to_jsonb(c) from public.ciudades c where id = v_id));
  return v_id;
end $$;

-- ---------- 7) Dashboard ----------
create function public.fn_dashboard() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_tz constant text := 'America/Asuncion';
  v_ini timestamptz := date_trunc('month', now() at time zone v_tz) at time zone v_tz;
  v_ant timestamptz := (date_trunc('month', now() at time zone v_tz) - interval '1 month') at time zone v_tz;
  v jsonb;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  select jsonb_build_object(
    'mes', (select jsonb_build_object(
        'creados',     count(*) filter (where creado_en >= v_ini),
        'aceptados',   count(*) filter (where creado_en >= v_ini and monto_acordado_gs is not null),
        'cancelados',  count(*) filter (where creado_en >= v_ini and estado in ('cancelado', 'expirado')),
        'completados', count(*) filter (where estado = 'completado' and completado_en >= v_ini),
        'gmv_gs',      coalesce(sum(monto_acordado_gs) filter (where estado = 'completado' and completado_en >= v_ini), 0),
        'comision_gs', coalesce(sum(comision_gs) filter (where estado = 'completado' and completado_en >= v_ini), 0)) from public.pedidos),
    'anterior', (select jsonb_build_object(
        'creados',     count(*) filter (where creado_en >= v_ant and creado_en < v_ini),
        'aceptados',   count(*) filter (where creado_en >= v_ant and creado_en < v_ini and monto_acordado_gs is not null),
        'cancelados',  count(*) filter (where creado_en >= v_ant and creado_en < v_ini and estado in ('cancelado', 'expirado')),
        'completados', count(*) filter (where estado = 'completado' and completado_en >= v_ant and completado_en < v_ini),
        'gmv_gs',      coalesce(sum(monto_acordado_gs) filter (where estado = 'completado' and completado_en >= v_ant and completado_en < v_ini), 0),
        'comision_gs', coalesce(sum(comision_gs) filter (where estado = 'completado' and completado_en >= v_ant and completado_en < v_ini), 0)) from public.pedidos),
    'profesionales_aprobados',  (select count(*) from public.profesionales where estado_verificacion = 'aprobado'),
    'profesionales_pendientes', (select count(*) from public.profesionales where estado_verificacion = 'pendiente'),
    'profesionales_activos_30d', (select count(distinct profesional_id) from public.pedidos where estado = 'completado' and completado_en >= now() - interval '30 days'),
    'clientes_total',  (select count(*) from public.perfiles p where not p.es_admin and not exists (select 1 from public.profesionales x where x.perfil_id = p.id)),
    'clientes_nuevos_mes', (select count(*) from public.perfiles p where p.creado_en >= v_ini and not p.es_admin and not exists (select 1 from public.profesionales x where x.perfil_id = p.id)),
    'reclamos_abiertos', (select count(*) from public.reclamos where estado in ('abierto', 'en_revision')),
    'reclamos_horas_prom', (select round(avg(extract(epoch from (resuelto_en - creado_en)) / 3600)::numeric, 1) from public.reclamos where resuelto_en is not null and resuelto_en >= now() - interval '90 days'),
    'recargas_pendientes', (select count(*) from public.recargas where estado = 'pendiente'),
    'denuncias_abiertas', (select count(*) from public.resenas_reportes where estado = 'abierto'),
    'saldos_gs',   (select coalesce(sum(saldo_gs), 0) from public.billeteras),
    'retenido_gs', (select coalesce(sum(retenido_gs), 0) from public.billeteras),
    'ciudades', (select coalesce(jsonb_agg(jsonb_build_object('ciudad', c.nombre, 'pedidos', x.n) order by x.n desc), '[]'::jsonb)
                 from (select ciudad_id, count(*) n from public.pedidos where creado_en >= now() - interval '30 days' group by ciudad_id order by count(*) desc limit 5) x
                 join public.ciudades c on c.id = x.ciudad_id)
  ) into v;
  return v;
end $$;

-- ---------- 8) Permisos ----------
revoke execute on function public.fn_generar_codigos_respaldo(), public.fn_codigos_respaldo_restantes(), public.fn_recuperar_mfa(text),
  public.fn_dar_admin(uuid, boolean, text), public.fn_bloquear_cuenta(uuid, boolean, text),
  public.fn_buscar_usuarios(text, text, text, integer, integer), public.fn_ficha_usuario(uuid),
  public.fn_guardar_categoria(uuid, text, text, text, integer, boolean), public.fn_guardar_servicio(uuid, uuid, text, text, text, boolean),
  public.fn_guardar_ciudad(uuid, uuid, text, text, boolean), public.fn_dashboard() from public, anon;
grant execute on function public.fn_generar_codigos_respaldo(), public.fn_codigos_respaldo_restantes(), public.fn_recuperar_mfa(text),
  public.fn_dar_admin(uuid, boolean, text), public.fn_bloquear_cuenta(uuid, boolean, text),
  public.fn_buscar_usuarios(text, text, text, integer, integer), public.fn_ficha_usuario(uuid),
  public.fn_guardar_categoria(uuid, text, text, text, integer, boolean), public.fn_guardar_servicio(uuid, uuid, text, text, text, boolean),
  public.fn_guardar_ciudad(uuid, uuid, text, text, boolean), public.fn_dashboard() to authenticated;

-- REVERTIR (manual): drop de las funciones fn_* de M8 y de private.tiene_mfa / hash_codigo / validar_nombre_slug, tabla admin_codigos_respaldo,
--   claves de configuración y plantillas nuevas. Los cambios de es_admin / estado hechos con ellas quedan en la auditoría.
