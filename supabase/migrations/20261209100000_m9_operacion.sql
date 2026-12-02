-- M9 · Operación y lanzamiento.
-- Qué cambia: chequeos automáticos de salud (libro de movimientos, cola de avisos, recargas y reclamos atrasados) con alerta a los administradores;
--   archivado controlado de la auditoría (>= 2 años); exportar mis datos y solicitar la baja; mínimo de profesionales por oleada = 5.
-- Qué NO cambia: private.mover / libro / RLS existente. La auditoría y el libro siguen siendo inmutables para toda la API.
-- Revertir: ver bloque "REVERTIR" al final.

-- ---------- 1) Configuración y plantillas ----------
update public.configuracion set valor = '5' where clave = 'min_profesionales_oleada';
insert into public.configuracion (clave, valor, descripcion) values
  ('alertas_sistema_activas',  'true', 'Si es true, los chequeos automáticos avisan a los administradores cuando algo falla'),
  ('retencion_auditoria_anios', '2',   'Años que se conserva la auditoría en línea antes de poder archivarse')
on conflict (clave) do nothing;

insert into public.plantillas_notificacion (tipo, nombre, titulo, cuerpo, canal_email) values
  ('alerta_sistema',        'Alerta del sistema (al admin)',   'Alerta del sistema', '{detalle}', true),
  ('solicitud_privacidad',  'Pedido de baja (al admin)',       'Nuevo pedido de baja de cuenta', '{detalle}', true),
  ('solicitud_atendida',    'Pedido de baja atendido',         'Atendimos tu pedido', '{detalle}', true)
on conflict (tipo) do nothing;

-- ---------- 2) Chequeos de salud ----------
create table public.chequeos_sistema (
  id         bigint generated always as identity primary key,
  clave      text not null,
  ok         boolean not null,
  detalle    text,
  creado_en  timestamptz not null default now()
);
create index chequeos_sistema_clave_idx on public.chequeos_sistema (clave, creado_en desc);
alter table public.chequeos_sistema enable row level security;
create policy chequeos_leer on public.chequeos_sistema for select to authenticated using ((select private.es_admin()));
grant select on public.chequeos_sistema to authenticated;

create function private.ejecutar_chequeos() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_alertar boolean := coalesce((select valor::text from public.configuracion where clave = 'alertas_sistema_activas'), 'true') = 'true';
  r record; v_fallos integer := 0; v_n bigint;
begin
  for r in
    select 'libro' as clave,
           (select count(*) from public.billeteras b left join (select billetera_id, sum(delta_saldo_gs) s, sum(delta_retenido_gs) rr from public.movimientos group by billetera_id) m on m.billetera_id = b.profesional_id
             where b.saldo_gs <> coalesce(m.s, 0) or b.retenido_gs <> coalesce(m.rr, 0)) as n,
           'billeteras con diferencia entre el saldo y la suma de sus movimientos' as texto
    union all
    select 'cola_avisos', (select count(*) from public.notificaciones where procesada_en is null and intentos < 3 and creado_en < now() - interval '15 minutes' and creado_en > now() - interval '2 days'),
           'avisos esperando más de 15 minutos (¿está corriendo el despachador?)'
    union all
    select 'recargas', (select count(*) from public.recargas where estado = 'pendiente' and creado_en < now() - make_interval(hours => private.config_num('horas_meta_recarga', 24)::int)),
           'recargas pendientes que pasaron la meta de revisión'
    union all
    select 'reclamos', (select count(*) from public.reclamos where estado in ('abierto', 'en_revision') and creado_en < now() - make_interval(hours => private.config_num('horas_meta_reclamo', 72)::int)),
           'reclamos que pasaron la meta de respuesta'
  loop
    v_n := r.n;
    insert into public.chequeos_sistema (clave, ok, detalle) values (r.clave, v_n = 0, case when v_n = 0 then null else v_n || ' ' || r.texto end);
    if v_n > 0 then
      v_fallos := v_fallos + 1;
      if v_alertar and not exists (select 1 from public.notificaciones where tipo = 'alerta_sistema' and cuerpo like r.clave || ':%' and creado_en > now() - interval '6 hours') then
        insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
        select id, 'alerta_sistema', 'Alerta del sistema', r.clave || ': ' || v_n || ' ' || r.texto, case when r.clave = 'libro' then '/admin/finanzas' when r.clave = 'recargas' then '/admin/recargas' when r.clave = 'reclamos' then '/admin/reclamos' else '/admin' end
        from public.perfiles where es_admin and estado = 'activo';
      end if;
    end if;
  end loop;
  delete from public.chequeos_sistema where creado_en < now() - interval '14 days';
  return v_fallos;
end $$;
revoke execute on function private.ejecutar_chequeos() from public, anon, authenticated;

do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('arbur-chequeos-sistema', '*/15 * * * *', 'select private.ejecutar_chequeos()');
  else
    raise notice 'pg_cron no disponible: programar manualmente private.ejecutar_chequeos() cada 15 minutos';
  end if;
end $$;

create function public.fn_estado_sistema() returns table (clave text, ok boolean, detalle text, creado_en timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select distinct on (c.clave) c.clave, c.ok, c.detalle, c.creado_en
  from public.chequeos_sistema c where private.es_admin() order by c.clave, c.id desc
$$;

create function public.fn_chequear_ahora() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  return private.ejecutar_chequeos();
end $$;

-- ---------- 3) Archivado controlado de la auditoría ----------
create table public.auditoria_archivo (like public.auditoria including defaults);
alter table public.auditoria_archivo add column archivado_en timestamptz not null default now();
alter table public.auditoria_archivo add primary key (id);
alter table public.auditoria_archivo enable row level security;
create policy auditoria_archivo_leer on public.auditoria_archivo for select to authenticated using ((select private.es_admin()));
grant select on public.auditoria_archivo to authenticated;
create trigger auditoria_archivo_inmutable before update or delete on public.auditoria_archivo
  for each row execute function private.trg_inmutable();

-- Solo una función con permisos del dueño (no la API) puede borrar auditoría, y solo mientras archiva.
create or replace function private.trg_inmutable() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'auditoria' and tg_op = 'DELETE' and not private.es_rol_api() and current_setting('arbur.archivando', true) = 'on' then
    return old;
  end if;
  raise exception 'LEDGER_INMUTABLE: % no permitido en %', tg_op, tg_table_name using errcode = '42501';
end $$;

create function public.fn_archivar_auditoria(p_hasta timestamptz) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_anios integer := private.config_num('retencion_auditoria_anios', 2)::integer; n integer;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if p_hasta is null or p_hasta > now() - make_interval(years => v_anios) then raise exception 'RETENCION_NO_CUMPLIDA' using errcode = '23514'; end if;
  insert into public.auditoria_archivo (id, actor_id, accion, entidad, entidad_id, antes, despues, ip, creado_en)
    select id, actor_id, accion, entidad, entidad_id, antes, despues, ip, creado_en from public.auditoria where creado_en < p_hasta on conflict do nothing;
  perform set_config('arbur.archivando', 'on', true);
  delete from public.auditoria a where a.creado_en < p_hasta and exists (select 1 from public.auditoria_archivo x where x.id = a.id);
  get diagnostics n = row_count;
  perform set_config('arbur.archivando', 'off', true);
  insert into public.auditoria (actor_id, accion, entidad, despues) values ((select auth.uid()), 'archivar_auditoria', 'auditoria', jsonb_build_object('hasta', p_hasta, 'filas', n));
  return n;
end $$;

-- ---------- 4) Derechos sobre los datos personales ----------
create table public.solicitudes_privacidad (
  id           uuid primary key default gen_random_uuid(),
  perfil_id    uuid not null references public.perfiles(id),
  motivo       text check (char_length(motivo) <= 500),
  estado       text not null default 'pendiente' check (estado in ('pendiente', 'atendida')),
  nota         text,
  atendida_por uuid references public.perfiles(id),
  atendida_en  timestamptz,
  creado_en    timestamptz not null default now()
);
create unique index solicitudes_privacidad_una_abierta_idx on public.solicitudes_privacidad (perfil_id) where estado = 'pendiente';
create index solicitudes_privacidad_atendida_por_idx on public.solicitudes_privacidad (atendida_por);
alter table public.solicitudes_privacidad enable row level security;
create policy solicitudes_privacidad_leer on public.solicitudes_privacidad for select to authenticated
  using (perfil_id = (select auth.uid()) or (select private.es_admin()));
grant select on public.solicitudes_privacidad to authenticated;

create function public.fn_exportar_mis_datos() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid := private.uid_activo();
begin
  return jsonb_build_object(
    'generado_en', now(),
    'perfil', (select to_jsonb(p) - 'es_admin' from public.perfiles p where p.id = v),
    'correo', (select email from auth.users where id = v),
    'direcciones', coalesce((select jsonb_agg(to_jsonb(d)) from public.direcciones d where d.perfil_id = v), '[]'),
    'perfil_profesional', (select to_jsonb(x) from public.profesionales x where x.perfil_id = v),
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'estado', p.estado, 'descripcion', p.descripcion, 'monto_acordado_gs', p.monto_acordado_gs, 'creado_en', p.creado_en,
                                  'como', case when p.cliente_id = v then 'cliente' else 'profesional' end)) from public.pedidos p where p.cliente_id = v or p.profesional_id = v), '[]'),
    'cotizaciones', coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'pedido_id', c.pedido_id, 'monto_gs', c.monto_gs, 'mensaje', c.mensaje, 'estado', c.estado, 'creado_en', c.creado_en)) from public.cotizaciones c where c.profesional_id = v), '[]'),
    'resenas_escritas', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'calificacion', r.calificacion, 'comentario', r.comentario, 'creado_en', r.creado_en)) from public.resenas r where r.cliente_id = v), '[]'),
    'mensajes_enviados', coalesce((select jsonb_agg(jsonb_build_object('pedido_id', m.pedido_id, 'cuerpo', m.cuerpo, 'creado_en', m.creado_en)) from public.mensajes m where m.emisor_id = v), '[]'),
    'reclamos_abiertos_por_mi', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'motivo', r.motivo, 'descripcion', r.descripcion, 'estado', r.estado, 'creado_en', r.creado_en)) from public.reclamos r where r.creado_por = v), '[]'),
    'movimientos', coalesce((select jsonb_agg(jsonb_build_object('tipo', mv.tipo, 'monto_gs', mv.monto_gs, 'creado_en', mv.creado_en)) from public.movimientos mv where mv.billetera_id = v), '[]'),
    'avisos', coalesce((select jsonb_agg(jsonb_build_object('tipo', n.tipo, 'titulo', n.titulo, 'cuerpo', n.cuerpo, 'creado_en', n.creado_en)) from (select * from public.notificaciones where perfil_id = v order by creado_en desc limit 500) n), '[]')
  );
end $$;

create function public.fn_solicitar_baja(p_motivo text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v uuid := private.uid_activo(); v_id uuid;
begin
  if exists (select 1 from public.perfiles where id = v and es_admin) then raise exception 'ES_ADMINISTRADOR' using errcode = '23514'; end if;
  begin
    insert into public.solicitudes_privacidad (perfil_id, motivo) values (v, left(nullif(btrim(coalesce(p_motivo, '')), ''), 500)) returning id into v_id;
  exception when unique_violation then raise exception 'SOLICITUD_YA_ABIERTA' using errcode = '23505';
  end;
  insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
  select id, 'solicitud_privacidad', 'Nuevo pedido de baja de cuenta', 'Hay una solicitud pendiente de revisión.', '/admin/privacidad' from public.perfiles where es_admin and estado = 'activo';
  return v_id;
end $$;

-- La baja no borra datos sola: hay obligaciones (libro de movimientos, reclamos abiertos, plazos legales). La atiende una persona del equipo con una nota.
create function public.fn_atender_solicitud(p_id uuid, p_nota text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.solicitudes_privacidad%rowtype; v_nota text := btrim(coalesce(p_nota, ''));
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if char_length(v_nota) < 10 then raise exception 'RESOLUCION_REQUERIDA' using errcode = '23514'; end if;
  select * into s from public.solicitudes_privacidad where id = p_id for update;
  if not found or s.estado <> 'pendiente' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
  update public.solicitudes_privacidad set estado = 'atendida', nota = left(v_nota, 1000), atendida_por = (select auth.uid()), atendida_en = now() where id = p_id;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, despues) values ((select auth.uid()), 'atender_baja', 'solicitudes_privacidad', p_id::text, jsonb_build_object('nota', v_nota));
  perform private.avisar(s.perfil_id, 'solicitud_atendida', 'Atendimos tu pedido', left(v_nota, 300), '/cuenta');
end $$;

-- ---------- 5) Permisos ----------
revoke execute on function public.fn_estado_sistema(), public.fn_chequear_ahora(), public.fn_archivar_auditoria(timestamptz),
  public.fn_exportar_mis_datos(), public.fn_solicitar_baja(text), public.fn_atender_solicitud(uuid, text) from public, anon;
grant execute on function public.fn_estado_sistema(), public.fn_chequear_ahora(), public.fn_archivar_auditoria(timestamptz),
  public.fn_exportar_mis_datos(), public.fn_solicitar_baja(text), public.fn_atender_solicitud(uuid, text) to authenticated;

-- REVERTIR (manual): drop de las funciones fn_* de M9 y private.ejecutar_chequeos (y su cron), tablas chequeos_sistema, auditoria_archivo y
--   solicitudes_privacidad, claves y plantillas nuevas; restaurar private.trg_inmutable() sin la excepción de archivado; min_profesionales_oleada vuelve a 3.
