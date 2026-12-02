-- M7 · Reseñas, reputación y reclamos.
-- Qué cambia: reglas de reseñas (plazo, edición, respuesta, filtro de contacto), recálculo automático de calificación y total
--   del profesional (antes NADA lo recalculaba), denuncias y moderación, reclamos con línea de tiempo y resolución con efecto en el libro.
-- Qué NO cambia: private.mover / libro de movimientos. Revertir: ver bloque "REVERTIR" al final.

-- ---------- 1) Configuración y plantillas ----------
insert into public.configuracion (clave, valor, descripcion) values
  ('dias_plazo_resena',          '30', 'Días desde que se completa el trabajo para dejar una reseña'),
  ('horas_edicion_resena',       '48', 'Horas para editar una reseña (una sola vez)'),
  ('horas_edicion_respuesta',    '24', 'Horas para editar la respuesta del profesional a una reseña'),
  ('dias_recordatorio_resena',   '3',  'Días después de completar para recordar al cliente que deje su reseña'),
  ('max_reclamos_por_mes',       '3',  'Reclamos que una persona puede abrir por mes'),
  ('dias_plazo_reclamo',         '7',  'Días después de completado el trabajo en que todavía se puede reclamar'),
  ('horas_meta_reclamo',         '72', 'Horas en las que el equipo se compromete a responder un reclamo')
on conflict (clave) do nothing;

insert into public.plantillas_notificacion (tipo, nombre, titulo, cuerpo, canal_email) values
  ('resena_pendiente',    'Pedir la reseña (al cliente)',            '¿Cómo te fue?', 'Contanos cómo fue el trabajo: tu opinión ayuda a otros clientes.', true),
  ('resena_recordatorio', 'Recordatorio de reseña (al cliente)',     'Todavía podés dejar tu reseña', 'Te lleva un minuto y ayuda al profesional y a otros clientes.', true),
  ('resena_nueva',        'Reseña recibida (al profesional)',        'Recibiste una reseña', '{detalle}', true),
  ('resena_respondida',   'Respuesta a una reseña (al cliente)',     'El profesional respondió tu reseña', '', false),
  ('resena_denunciada',   'Reseña denunciada (al admin)',            'Una reseña fue denunciada', '{detalle}', true),
  ('resena_oculta',       'Reseña oculta (al profesional)',          'Se ocultó una reseña', '{detalle}', true),
  ('denuncia_resuelta',   'Denuncia resuelta (al profesional)',      'Revisamos tu denuncia', '{detalle}', true),
  ('reclamo_nuevo',       'Reclamo nuevo',                            'Se abrió un reclamo', '{detalle}', true),
  ('reclamo_actualizado', 'Novedad en un reclamo',                    'Novedad en tu reclamo', '{detalle}', true),
  ('reclamo_resuelto',    'Reclamo resuelto',                         'Tu reclamo fue resuelto', '{detalle}', true)
on conflict (tipo) do nothing;

-- ---------- 2) Reseñas ----------
alter table public.resenas
  add column mostrar_nombre   boolean not null default false,
  add column editada_en       timestamptz,
  add column respuesta_en     timestamptz,
  add column moderacion_motivo text,
  add column moderada_por     uuid references public.perfiles(id);
create index resenas_moderada_por_idx on public.resenas (moderada_por);

-- Las reseñas se cambian SOLO con las funciones de abajo (editar, responder, moderar).
revoke update on public.resenas from authenticated;
revoke update (respuesta_pro, visible) on public.resenas from authenticated;

create or replace function private.trg_resenas_antes() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_completado timestamptz;
begin
  if tg_op = 'INSERT' then
    if not private.resena_permitida(new.pedido_id, new.cliente_id, new.profesional_id) then
      raise exception 'RESENA_NO_PERMITIDA' using errcode = '42501'; end if;
    select completado_en into v_completado from public.pedidos where id = new.pedido_id;
    if private.es_rol_api() and v_completado < now() - make_interval(days => private.config_num('dias_plazo_resena', 30)::int) then
      raise exception 'PLAZO_RESENA_VENCIDO' using errcode = '23514'; end if;
    if private.contiene_contacto(new.comentario) then raise exception 'CONTACTO_BLOQUEADO' using errcode = '23514'; end if;
    new.respuesta_pro := null; new.respuesta_en := null; new.editada_en := null;
    new.visible := true; new.moderacion_motivo := null; new.moderada_por := null;
  elsif private.es_rol_api() and not private.es_admin() then
    raise exception 'COLUMNA_PROTEGIDA: resena' using errcode = '42501';
  end if;
  return new;
end $$;

-- Calificación y total del profesional: se recalculan solos (solo reseñas visibles).
create function private.recalcular_calificacion(p_pro uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.profesionales set
    calificacion_prom = coalesce((select round(avg(calificacion)::numeric, 2) from public.resenas where profesional_id = p_pro and visible), 0),
    resenas_total = (select count(*) from public.resenas where profesional_id = p_pro and visible)
  where perfil_id = p_pro;
end $$;
revoke execute on function private.recalcular_calificacion(uuid) from public, anon, authenticated;

create function private.trg_resenas_despues() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then perform private.recalcular_calificacion(old.profesional_id); return old; end if;
  perform private.recalcular_calificacion(new.profesional_id);
  if tg_op = 'INSERT' then
    perform private.avisar(new.profesional_id, 'resena_nueva', 'Recibiste una reseña',
                           new.calificacion || ' estrella' || case when new.calificacion = 1 then '' else 's' end, '/pro/resenas');
  end if;
  return new;
end $$;
create trigger resenas_despues after insert or update of calificacion, visible or delete on public.resenas
  for each row execute function private.trg_resenas_despues();

-- Recalcula lo que ya existía (los promedios nunca se habían calculado).
select private.recalcular_calificacion(perfil_id) from public.profesionales;

-- Aviso al cliente cuando se completa el trabajo: "¿Cómo te fue?"
create function private.trg_resena_pendiente() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.estado = 'completado' and old.estado is distinct from 'completado' then
    perform private.avisar(new.cliente_id, 'resena_pendiente', '¿Cómo te fue?', null, '/cliente/pedidos/' || new.id);
  end if;
  return new;
end $$;
create trigger pedidos_resena_pendiente after update of estado on public.pedidos
  for each row execute function private.trg_resena_pendiente();

create function private.recordatorios_resena() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; n integer := 0;
begin
  for r in
    select p.id, p.cliente_id from public.pedidos p
     where p.estado = 'completado'
       and p.completado_en <= now() - make_interval(days => private.config_num('dias_recordatorio_resena', 3)::int)
       and p.completado_en > now() - make_interval(days => private.config_num('dias_plazo_resena', 30)::int)
       and not exists (select 1 from public.resenas x where x.pedido_id = p.id)
       and not exists (select 1 from public.notificaciones nt where nt.perfil_id = p.cliente_id and nt.tipo = 'resena_recordatorio' and nt.url = '/cliente/pedidos/' || p.id)
     limit 500
  loop
    perform private.avisar(r.cliente_id, 'resena_recordatorio', 'Todavía podés dejar tu reseña', null, '/cliente/pedidos/' || r.id);
    n := n + 1;
  end loop;
  return n;
end $$;
revoke execute on function private.recordatorios_resena() from public, anon, authenticated;

do $$
begin
  if to_regnamespace('cron') is not null then
    perform cron.schedule('arbur-recordatorios-resena', '0 13 * * *', 'select private.recordatorios_resena()');
  else
    raise notice 'pg_cron no disponible: programar manualmente private.recordatorios_resena() una vez por día';
  end if;
end $$;

create function public.fn_editar_resena(p_resena uuid, p_calificacion integer, p_comentario text, p_mostrar_nombre boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); r public.resenas%rowtype;
begin
  select * into r from public.resenas where id = p_resena for update;
  if not found or r.cliente_id <> v_uid then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if r.editada_en is not null or not r.visible
     or r.creado_en < now() - make_interval(hours => private.config_num('horas_edicion_resena', 48)::int) then
    raise exception 'EDICION_NO_PERMITIDA' using errcode = '23514'; end if;
  if p_calificacion not between 1 and 5 then raise exception 'CALIFICACION_INVALIDA' using errcode = '23514'; end if;
  if char_length(coalesce(p_comentario, '')) > 1500 then raise exception 'TEXTO_DEMASIADO_LARGO' using errcode = '23514'; end if;
  if private.contiene_contacto(p_comentario) then raise exception 'CONTACTO_BLOQUEADO' using errcode = '23514'; end if;
  update public.resenas set calificacion = p_calificacion, comentario = nullif(btrim(coalesce(p_comentario, '')), ''),
         mostrar_nombre = coalesce(p_mostrar_nombre, false), editada_en = now() where id = p_resena;
end $$;

create function public.fn_responder_resena(p_resena uuid, p_texto text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); r public.resenas%rowtype; v_texto text := btrim(coalesce(p_texto, ''));
begin
  select * into r from public.resenas where id = p_resena for update;
  if not found or r.profesional_id <> v_uid then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if not r.visible then raise exception 'EDICION_NO_PERMITIDA' using errcode = '23514'; end if;
  if r.respuesta_en is not null and r.respuesta_en < now() - make_interval(hours => private.config_num('horas_edicion_respuesta', 24)::int) then
    raise exception 'EDICION_NO_PERMITIDA' using errcode = '23514'; end if;
  if char_length(v_texto) < 2 or char_length(v_texto) > 1500 then raise exception 'TEXTO_INVALIDO' using errcode = '23514'; end if;
  if private.contiene_contacto(v_texto) then raise exception 'CONTACTO_BLOQUEADO' using errcode = '23514'; end if;
  update public.resenas set respuesta_pro = v_texto, respuesta_en = coalesce(respuesta_en, now()) where id = p_resena;
  if r.respuesta_en is null then
    perform private.avisar(r.cliente_id, 'resena_respondida', 'El profesional respondió tu reseña', null, '/cliente/pedidos/' || r.pedido_id);
  end if;
end $$;

-- ---------- 3) Denuncias y moderación de reseñas ----------
create table public.resenas_reportes (
  id            uuid primary key default gen_random_uuid(),
  resena_id     uuid not null references public.resenas(id) on delete cascade,
  reportado_por uuid not null references public.perfiles(id),
  motivo        text not null check (motivo in ('insultos', 'datos_personales', 'no_corresponde', 'spam', 'otro')),
  detalle       text check (char_length(detalle) <= 500),
  estado        text not null default 'abierto' check (estado in ('abierto', 'resuelto')),
  resolucion    text,
  resuelto_por  uuid references public.perfiles(id),
  creado_en     timestamptz not null default now(),
  resuelto_en   timestamptz
);
create unique index resenas_reportes_uno_abierto_idx on public.resenas_reportes (resena_id) where estado = 'abierto';
create index resenas_reportes_por_idx on public.resenas_reportes (reportado_por);
create index resenas_reportes_resuelto_idx on public.resenas_reportes (resuelto_por);
alter table public.resenas_reportes enable row level security;
create policy reportes_leer on public.resenas_reportes for select to authenticated
  using (reportado_por = (select auth.uid()) or (select private.es_admin()));
grant select on public.resenas_reportes to authenticated;

create function public.fn_denunciar_resena(p_resena uuid, p_motivo text, p_detalle text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); r public.resenas%rowtype; v_id uuid;
begin
  select * into r from public.resenas where id = p_resena;
  if not found or r.profesional_id <> v_uid then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if (select count(*) from public.resenas_reportes where reportado_por = v_uid and estado = 'abierto') >= 5 then
    raise exception 'DEMASIADAS_DENUNCIAS' using errcode = '54000'; end if;
  begin
    insert into public.resenas_reportes (resena_id, reportado_por, motivo, detalle)
    values (p_resena, v_uid, p_motivo, left(nullif(btrim(coalesce(p_detalle, '')), ''), 500)) returning id into v_id;
  exception when unique_violation then raise exception 'DENUNCIA_YA_ABIERTA' using errcode = '23505';
            when check_violation then raise exception 'MOTIVO_INVALIDO' using errcode = '23514';
  end;
  insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
  select id, 'resena_denunciada', 'Una reseña fue denunciada', 'Motivo: ' || replace(p_motivo, '_', ' '), '/admin/resenas' from public.perfiles where es_admin and estado = 'activo';
  return v_id;
end $$;

create function public.fn_moderar_resena(p_resena uuid, p_ocultar boolean, p_motivo text default null) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.resenas%rowtype;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if p_ocultar and char_length(btrim(coalesce(p_motivo, ''))) < 5 then raise exception 'MOTIVO_REQUERIDO' using errcode = '23514'; end if;
  select * into r from public.resenas where id = p_resena for update;
  if not found then raise exception 'RESENA_NO_EXISTE' using errcode = '23514'; end if;
  update public.resenas set visible = not p_ocultar, moderacion_motivo = case when p_ocultar then left(btrim(p_motivo), 300) end,
         moderada_por = (select auth.uid()) where id = p_resena;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values (auth.uid(), case when p_ocultar then 'ocultar_resena' else 'mostrar_resena' end, 'resenas', p_resena::text,
          jsonb_build_object('visible', r.visible), jsonb_build_object('visible', not p_ocultar, 'motivo', p_motivo));
  if p_ocultar then
    perform private.avisar(r.profesional_id, 'resena_oculta', 'Se ocultó una reseña', left(btrim(p_motivo), 300), '/pro/resenas');
  end if;
end $$;

create function public.fn_resolver_denuncia(p_reporte uuid, p_ocultar boolean, p_motivo text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare rp public.resenas_reportes%rowtype;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_motivo, ''))) < 5 then raise exception 'MOTIVO_REQUERIDO' using errcode = '23514'; end if;
  select * into rp from public.resenas_reportes where id = p_reporte for update;
  if not found or rp.estado <> 'abierto' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
  if p_ocultar then perform public.fn_moderar_resena(rp.resena_id, true, p_motivo); end if;
  update public.resenas_reportes set estado = 'resuelto', resolucion = left(btrim(p_motivo), 300), resuelto_por = (select auth.uid()), resuelto_en = now() where id = p_reporte;
  perform private.avisar(rp.reportado_por, 'denuncia_resuelta', 'Revisamos tu denuncia',
                         (case when p_ocultar then 'Se ocultó la reseña. ' else 'La reseña se mantiene. ' end) || left(btrim(p_motivo), 300), '/pro/resenas');
end $$;

create function public.fn_alertas_resenas()
returns table (cliente_id uuid, profesional_id uuid, nombre_profesional text, cantidad bigint, promedio numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.cliente_id, r.profesional_id, p.nombre_publico, count(*), round(avg(r.calificacion), 2)
  from public.resenas r join public.profesionales p on p.perfil_id = r.profesional_id
  where private.es_admin()
  group by r.cliente_id, r.profesional_id, p.nombre_publico
  having count(*) >= 3
  order by count(*) desc
$$;

-- Lectura pública: solo reseñas visibles de un perfil público; el nombre aparece únicamente si el cliente lo eligió.
create function public.fn_resenas_publicas(p_slug text, p_limite integer default 10, p_offset integer default 0)
returns table (id uuid, calificacion smallint, comentario text, respuesta_pro text, creado_en timestamptz, servicio text, nombre_cliente text, total bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select r.id, r.calificacion, r.comentario, r.respuesta_pro, r.creado_en, s.nombre,
         case when r.mostrar_nombre then nullif(btrim(c.nombre), '') end, count(*) over ()
  from public.resenas r
  join public.profesionales p on p.perfil_id = r.profesional_id and p.slug = p_slug and p.estado_verificacion = 'aprobado' and p.visible
  join public.pedidos pe on pe.id = r.pedido_id
  join public.servicios s on s.id = pe.servicio_id
  join public.perfiles c on c.id = r.cliente_id
  where r.visible
  order by r.creado_en desc
  limit greatest(1, least(coalesce(p_limite, 10), 50)) offset greatest(0, coalesce(p_offset, 0))
$$;

create function public.fn_resumen_resenas(p_slug text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('total', count(*), 'promedio', coalesce(round(avg(r.calificacion), 2), 0),
    'd1', count(*) filter (where r.calificacion = 1), 'd2', count(*) filter (where r.calificacion = 2),
    'd3', count(*) filter (where r.calificacion = 3), 'd4', count(*) filter (where r.calificacion = 4),
    'd5', count(*) filter (where r.calificacion = 5))
  from public.resenas r
  join public.profesionales p on p.perfil_id = r.profesional_id and p.slug = p_slug and p.estado_verificacion = 'aprobado' and p.visible
  where r.visible
$$;

-- ---------- 4) Reclamos ----------
alter table public.reclamos
  add constraint reclamos_motivo_chk check (motivo in ('no_se_presento', 'trabajo_mal_hecho', 'cobro_distinto', 'mal_trato', 'otro')),
  add column resultado   text check (resultado in ('cancelar_pedido', 'completar_pedido', 'reembolsar_comision', 'sin_cambios')),
  add column fotos       text[] not null default '{}' check (cardinality(fotos) <= 3),
  add column tomado_por  uuid references public.perfiles(id),
  add column tomado_en   timestamptz;
create index reclamos_tomado_por_idx on public.reclamos (tomado_por);
create unique index reclamos_uno_abierto_idx on public.reclamos (pedido_id) where estado in ('abierto', 'en_revision');
-- Un reclamo se abre y se resuelve SOLO con funciones (así el pedido y el dinero siempre quedan coherentes).
revoke insert, update on public.reclamos from authenticated;

create table public.reclamos_mensajes (
  id          uuid primary key default gen_random_uuid(),
  reclamo_id  uuid not null references public.reclamos(id) on delete cascade,
  autor_id    uuid not null references public.perfiles(id),
  rol         text not null check (rol in ('cliente', 'profesional', 'admin')),
  cuerpo      text not null check (char_length(cuerpo) between 1 and 2000),
  fotos       text[] not null default '{}' check (cardinality(fotos) <= 3),
  creado_en   timestamptz not null default now()
);
create index reclamos_mensajes_reclamo_idx on public.reclamos_mensajes (reclamo_id, creado_en);
create index reclamos_mensajes_autor_idx on public.reclamos_mensajes (autor_id);
alter table public.reclamos_mensajes enable row level security;
create policy rec_msg_leer on public.reclamos_mensajes for select to authenticated using (
  (select private.es_admin()) or exists (select 1 from public.reclamos r where r.id = reclamo_id));       -- RLS de reclamos decide
grant select on public.reclamos_mensajes to authenticated;

-- Fotos de reclamos: bucket privado (dueño + partes del reclamo + admin).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reclamos', 'reclamos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']) on conflict (id) do nothing;
create policy "reclamos_subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'reclamos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "reclamos_leer" on storage.objects for select to authenticated
  using (bucket_id = 'reclamos' and (
    (storage.foldername(name))[1] = (select auth.uid())::text or (select private.es_admin())
    or exists (select 1 from public.reclamos r where name = any (r.fotos))
    or exists (select 1 from public.reclamos_mensajes m where name = any (m.fotos))));
create policy "reclamos_borrar_sin_usar" on storage.objects for delete to authenticated
  using (bucket_id = 'reclamos' and (storage.foldername(name))[1] = (select auth.uid())::text
         and not exists (select 1 from public.reclamos r where name = any (r.fotos))
         and not exists (select 1 from public.reclamos_mensajes m where name = any (m.fotos)));

create function private.fotos_reclamo_validas(p_uid uuid, p_fotos text[]) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select coalesce(cardinality(p_fotos), 0) <= 3
     and not exists (select 1 from unnest(coalesce(p_fotos, '{}')) f where f !~ ('^' || p_uid::text || '/reclamo-[0-9a-f-]{36}\.(jpg|png|webp)$'))
$$;

create function public.fn_abrir_reclamo(p_pedido uuid, p_motivo text, p_descripcion text, p_fotos text[] default '{}') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); p public.pedidos%rowtype; v_otro uuid; v_id uuid; v_desc text := btrim(coalesce(p_descripcion, ''));
begin
  select * into p from public.pedidos where id = p_pedido for update;
  if not found then raise exception 'PEDIDO_NO_EXISTE'; end if;
  if v_uid = p.cliente_id then v_otro := p.profesional_id;
  elsif v_uid = p.profesional_id then v_otro := p.cliente_id;
  else raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if exists (select 1 from public.reclamos where pedido_id = p_pedido and estado in ('abierto', 'en_revision')) then
    raise exception 'RECLAMO_YA_ABIERTO' using errcode = '23505'; end if;
  if not (p.estado in ('aceptado', 'en_curso', 'terminado_por_pro')
          or (p.estado = 'completado' and p.completado_en >= now() - make_interval(days => private.config_num('dias_plazo_reclamo', 7)::int))) then
    raise exception 'RECLAMO_NO_PERMITIDO' using errcode = '23514'; end if;
  if (select count(*) from public.reclamos where creado_por = v_uid and creado_en >= now() - interval '30 days')
       >= private.config_num('max_reclamos_por_mes', 3) then raise exception 'LIMITE_RECLAMOS' using errcode = '54000'; end if;
  if p_motivo not in ('no_se_presento', 'trabajo_mal_hecho', 'cobro_distinto', 'mal_trato', 'otro') then raise exception 'MOTIVO_INVALIDO' using errcode = '23514'; end if;
  if char_length(v_desc) < 10 or char_length(v_desc) > 2000 then raise exception 'DESCRIPCION_REQUERIDA' using errcode = '23514'; end if;
  if not private.fotos_reclamo_validas(v_uid, p_fotos) then raise exception 'RUTA_INVALIDA' using errcode = '23514'; end if;

  insert into public.reclamos (pedido_id, creado_por, motivo, descripcion, fotos) values (p_pedido, v_uid, p_motivo, v_desc, coalesce(p_fotos, '{}')) returning id into v_id;
  if p.estado in ('aceptado', 'en_curso', 'terminado_por_pro') then
    perform set_config('arbur.motivo', 'Reclamo abierto', true);
    update public.pedidos set estado = 'en_disputa' where id = p_pedido;       -- congela la comisión y la auto-confirmación
  end if;
  perform private.avisar(v_otro, 'reclamo_nuevo', 'Se abrió un reclamo sobre un trabajo', 'Podés responder y aportar tu versión.',
                         case when v_otro = p.cliente_id then '/cliente/pedidos/' || p_pedido || '/reclamo' else '/pro/pedidos/' || p_pedido || '/reclamo' end);
  insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
  select id, 'reclamo_nuevo', 'Se abrió un reclamo', replace(p_motivo, '_', ' '), '/admin/reclamos/' || v_id from public.perfiles where es_admin and estado = 'activo';
  return v_id;
end $$;

create function public.fn_responder_reclamo(p_reclamo uuid, p_cuerpo text, p_fotos text[] default '{}') returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); r public.reclamos%rowtype; p public.pedidos%rowtype; v_rol text; v_id uuid; v_txt text := btrim(coalesce(p_cuerpo, ''));
begin
  select * into r from public.reclamos where id = p_reclamo for update;
  if not found then raise exception 'RECLAMO_NO_EXISTE'; end if;
  select * into p from public.pedidos where id = r.pedido_id;
  if private.es_admin() then v_rol := 'admin';
  elsif v_uid = p.cliente_id then v_rol := 'cliente';
  elsif v_uid = p.profesional_id then v_rol := 'profesional';
  else raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if r.estado not in ('abierto', 'en_revision') then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
  if char_length(v_txt) < 2 or char_length(v_txt) > 2000 then raise exception 'TEXTO_INVALIDO' using errcode = '23514'; end if;
  if not private.fotos_reclamo_validas(v_uid, p_fotos) then raise exception 'RUTA_INVALIDA' using errcode = '23514'; end if;
  if (select count(*) from public.reclamos_mensajes where reclamo_id = p_reclamo) >= 40 then raise exception 'DEMASIADOS_MENSAJES' using errcode = '54000'; end if;
  insert into public.reclamos_mensajes (reclamo_id, autor_id, rol, cuerpo, fotos) values (p_reclamo, v_uid, v_rol, v_txt, coalesce(p_fotos, '{}')) returning id into v_id;
  if v_rol = 'admin' then
    perform private.avisar(p.cliente_id, 'reclamo_actualizado', 'Novedad en tu reclamo', 'El equipo de Arburt escribió en el reclamo.', '/cliente/pedidos/' || p.id || '/reclamo');
    perform private.avisar(p.profesional_id, 'reclamo_actualizado', 'Novedad en tu reclamo', 'El equipo de Arburt escribió en el reclamo.', '/pro/pedidos/' || p.id || '/reclamo');
  else
    insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
    select id, 'reclamo_actualizado', 'Respuesta en un reclamo', v_rol, '/admin/reclamos/' || p_reclamo from public.perfiles where es_admin and estado = 'activo';
  end if;
  return v_id;
end $$;

create function public.fn_tomar_reclamo(p_reclamo uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare p public.pedidos%rowtype; r public.reclamos%rowtype;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  select * into r from public.reclamos where id = p_reclamo for update;
  if not found or r.estado <> 'abierto' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
  update public.reclamos set estado = 'en_revision', tomado_por = (select auth.uid()), tomado_en = now() where id = p_reclamo;
  select * into p from public.pedidos where id = r.pedido_id;
  perform private.avisar(p.cliente_id, 'reclamo_actualizado', 'Estamos revisando tu reclamo', null, '/cliente/pedidos/' || p.id || '/reclamo');
  perform private.avisar(p.profesional_id, 'reclamo_actualizado', 'Estamos revisando el reclamo', null, '/pro/pedidos/' || p.id || '/reclamo');
end $$;

-- Resolver = decidir qué pasa con el pedido y la comisión, usando SIEMPRE las funciones del libro.
create function public.fn_resolver_reclamo(p_reclamo uuid, p_resultado text, p_resolucion text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.reclamos%rowtype; p public.pedidos%rowtype; v_txt text := btrim(coalesce(p_resolucion, ''));
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if char_length(v_txt) < 10 then raise exception 'RESOLUCION_REQUERIDA' using errcode = '23514'; end if;
  select * into r from public.reclamos where id = p_reclamo for update;
  if not found or r.estado not in ('abierto', 'en_revision') then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
  select * into p from public.pedidos where id = r.pedido_id for update;

  if p_resultado = 'cancelar_pedido' then
    if p.estado <> 'en_disputa' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    perform public.fn_cancelar_pedido(p.id, 'Reclamo resuelto: ' || left(v_txt, 120));
  elsif p_resultado = 'completar_pedido' then
    if p.estado <> 'en_disputa' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    perform set_config('arbur.motivo', 'Reclamo resuelto: se completa el trabajo', true);
    perform public.fn_completar_pedido(p.id);
  elsif p_resultado = 'reembolsar_comision' then
    if p.estado <> 'completado' or coalesce(p.comision_gs, 0) = 0 then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    perform public.fn_reembolso(p.id, 'Reclamo: ' || left(v_txt, 200));
  elsif p_resultado = 'sin_cambios' then
    if p.estado = 'en_disputa' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;   -- un trabajo en disputa tiene que cerrarse
  else
    raise exception 'RESULTADO_INVALIDO' using errcode = '23514';
  end if;

  update public.reclamos set estado = (case when p_resultado = 'sin_cambios' then 'rechazado' else 'resuelto' end)::public.estado_reclamo, resultado = p_resultado,
         resolucion = left(v_txt, 1000), resuelto_por = (select auth.uid()), resuelto_en = now() where id = p_reclamo;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, despues)
  values (auth.uid(), 'resolver_reclamo', 'reclamos', p_reclamo::text, jsonb_build_object('resultado', p_resultado, 'resolucion', v_txt, 'pedido_id', p.id));
  perform private.avisar(p.cliente_id, 'reclamo_resuelto', 'Tu reclamo fue resuelto', left(v_txt, 300), '/cliente/pedidos/' || p.id || '/reclamo');
  perform private.avisar(p.profesional_id, 'reclamo_resuelto', 'El reclamo fue resuelto', left(v_txt, 300), '/pro/pedidos/' || p.id || '/reclamo');
end $$;

revoke execute on function public.fn_editar_resena(uuid, integer, text, boolean), public.fn_responder_resena(uuid, text),
  public.fn_denunciar_resena(uuid, text, text), public.fn_moderar_resena(uuid, boolean, text), public.fn_resolver_denuncia(uuid, boolean, text),
  public.fn_alertas_resenas(), public.fn_abrir_reclamo(uuid, text, text, text[]), public.fn_responder_reclamo(uuid, text, text[]),
  public.fn_tomar_reclamo(uuid), public.fn_resolver_reclamo(uuid, text, text), public.fn_resenas_publicas(text, integer, integer),
  public.fn_resumen_resenas(text) from public, anon;
grant execute on function public.fn_editar_resena(uuid, integer, text, boolean), public.fn_responder_resena(uuid, text),
  public.fn_denunciar_resena(uuid, text, text), public.fn_moderar_resena(uuid, boolean, text), public.fn_resolver_denuncia(uuid, boolean, text),
  public.fn_alertas_resenas(), public.fn_abrir_reclamo(uuid, text, text, text[]), public.fn_responder_reclamo(uuid, text, text[]),
  public.fn_tomar_reclamo(uuid), public.fn_resolver_reclamo(uuid, text, text) to authenticated;
grant execute on function public.fn_resenas_publicas(text, integer, integer), public.fn_resumen_resenas(text) to anon, authenticated;

-- REVERTIR (manual): drop las funciones fn_* de M7, tablas resenas_reportes y reclamos_mensajes, triggers resenas_despues y pedidos_resena_pendiente,
--   private.recalcular_calificacion / recordatorios_resena / fotos_reclamo_validas (y su cron), columnas nuevas de resenas y reclamos, índices,
--   políticas del bucket 'reclamos'; restaurar private.trg_resenas_antes() y los permisos de update/insert de M1.
