-- M3 · Onboarding del profesional, verificación de identidad e invitaciones de fundadores.
-- Qué cambia: columnas nuevas (insignia, fundador, purga de documentos), tabla de invitaciones, funciones fn_* de
--   verificación y límites de archivos. Qué NO cambia: ninguna tabla pierde datos ni columnas.
-- Revertir: ver bloque "REVERTIR" al final.

-- ---------- 1) Columnas ----------
alter table public.profesionales
  add column insignia_antecedentes boolean not null default false,   -- antecedentes verificados por un admin
  add column fundador              boolean not null default false;   -- llegó con una invitación de fundador
alter table public.verificaciones
  add column purgar_desde timestamptz,                               -- desde cuándo se puede borrar la imagen
  add column purgado_en   timestamptz;                               -- cuándo se borró el archivo (queda el registro)

insert into public.configuracion (clave, valor, descripcion) values
  ('dias_retencion_documentos', '30', 'Días que se conservan las imágenes de cédula/selfie tras aprobar (revisión legal pendiente)')
on conflict (clave) do nothing;

-- ---------- 2) Un documento vigente por tipo, límites y reemplazo ----------
create unique index verificaciones_un_vigente_idx on public.verificaciones (profesional_id, tipo)
  where estado in ('pendiente', 'aprobado') and tipo <> 'certificado';

create function private.trg_limite_archivos() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'verificaciones' and
     (select count(*) from public.verificaciones where profesional_id = new.profesional_id) >= 20 then
    raise exception 'DEMASIADOS_ARCHIVOS' using errcode = '54000';
  end if;
  if tg_table_name = 'fotos_trabajos' then
    if (select count(*) from public.fotos_trabajos where profesional_id = new.profesional_id) >= 24 then
      raise exception 'DEMASIADOS_ARCHIVOS' using errcode = '54000'; end if;
    if new.path not like (new.profesional_id::text || '/%') then
      raise exception 'RUTA_INVALIDA' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
create trigger verificaciones_limite before insert on public.verificaciones
  for each row execute function private.trg_limite_archivos();
create trigger fotos_trabajos_limite before insert on public.fotos_trabajos
  for each row execute function private.trg_limite_archivos();

-- Solo se suben documentos mientras el perfil está pendiente o rechazado (no durante la revisión ni después).
drop policy verificaciones_subir on public.verificaciones;
create policy verificaciones_subir on public.verificaciones for insert to authenticated
  with check (profesional_id = (select auth.uid())
              and exists (select 1 from public.profesionales p where p.perfil_id = (select auth.uid())
                          and p.estado_verificacion in ('pendiente', 'rechazado')));
grant delete on public.verificaciones to authenticated;
create policy verificaciones_borrar on public.verificaciones for delete to authenticated
  using (profesional_id = (select auth.uid()) and estado <> 'aprobado'
         and exists (select 1 from public.profesionales p where p.perfil_id = (select auth.uid())
                     and p.estado_verificacion in ('pendiente', 'rechazado')));

-- Storage: el dueño borra sus archivos no aprobados; el admin puede purgar vencidos.
create policy "docs_borrar" on storage.objects for delete to authenticated
  using (bucket_id in ('verificaciones', 'comprobantes') and (
    (select private.es_admin())
    or ((storage.foldername(name))[1] = (select auth.uid())::text
        and not exists (select 1 from public.verificaciones v where v.path = name and v.estado = 'aprobado'))));

-- ---------- 3) Columnas protegidas y ruta de foto ----------
create or replace function private.trg_profesionales_antes() returns trigger
language plpgsql set search_path = public, extensions, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.slug := private.slugify(new.nombre_publico) || '-' || substr(replace(new.perfil_id::text, '-', ''), 1, 6);
    if private.es_rol_api() then
      new.estado_verificacion := 'pendiente';
      new.destacado_hasta := null;
      new.calificacion_prom := 0; new.resenas_total := 0;
      new.trabajos_completados := 0; new.tiempo_resp_prom_min := null;
      new.insignia_antecedentes := false; new.fundador := false;
      if new.foto_path is not null and new.foto_path not like (new.perfil_id::text || '/%') then
        raise exception 'RUTA_INVALIDA' using errcode = '23514'; end if;
    end if;
  elsif private.es_rol_api() then
    if new.calificacion_prom is distinct from old.calificacion_prom
       or new.resenas_total is distinct from old.resenas_total
       or new.trabajos_completados is distinct from old.trabajos_completados
       or new.tiempo_resp_prom_min is distinct from old.tiempo_resp_prom_min
       or new.perfil_id is distinct from old.perfil_id then
      raise exception 'COLUMNA_PROTEGIDA: estadisticas' using errcode = '42501';
    end if;
    -- Insignias e invitación: solo las escriben las funciones de verificación (security definer), nunca la API.
    if new.insignia_antecedentes is distinct from old.insignia_antecedentes
       or new.fundador is distinct from old.fundador then
      raise exception 'COLUMNA_PROTEGIDA: insignias' using errcode = '42501';
    end if;
    if (new.estado_verificacion is distinct from old.estado_verificacion
        or new.destacado_hasta is distinct from old.destacado_hasta
        or new.slug is distinct from old.slug) and not private.es_admin() then
      raise exception 'COLUMNA_PROTEGIDA: verificacion' using errcode = '42501';
    end if;
    if new.foto_path is distinct from old.foto_path and new.foto_path is not null
       and new.foto_path not like (new.perfil_id::text || '/%') then
      raise exception 'RUTA_INVALIDA' using errcode = '23514'; end if;
  end if;
  return new;
end $$;

-- ---------- 4) Invitaciones de fundadores ----------
create table public.invitaciones (
  id            uuid primary key default gen_random_uuid(),
  codigo        text not null unique check (codigo ~ '^[A-F0-9]{10}$'),
  ciudad_id     uuid references public.ciudades(id),
  categoria_id  uuid references public.categorias(id),
  usos_max      integer not null default 1 check (usos_max between 1 and 1000),
  usos          integer not null default 0 check (usos >= 0),
  activa        boolean not null default true,
  nota          text check (char_length(nota) <= 200),
  creado_por    uuid references public.perfiles(id) default auth.uid(),
  creado_en     timestamptz not null default now(),
  check (usos <= usos_max)
);
create index invitaciones_ciudad_idx on public.invitaciones (ciudad_id);
create index invitaciones_categoria_idx on public.invitaciones (categoria_id);
create index invitaciones_creado_por_idx on public.invitaciones (creado_por);

create table public.invitaciones_canjes (
  invitacion_id   uuid not null references public.invitaciones(id) on delete cascade,
  profesional_id  uuid primary key references public.profesionales(perfil_id) on delete cascade,
  creado_en       timestamptz not null default now()
);
create index invitaciones_canjes_inv_idx on public.invitaciones_canjes (invitacion_id);

alter table public.invitaciones enable row level security;
alter table public.invitaciones_canjes enable row level security;
create policy invitaciones_admin_leer on public.invitaciones for select to authenticated using ((select private.es_admin()));
create policy invitaciones_admin_editar on public.invitaciones for update to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));
create policy canjes_admin_leer on public.invitaciones_canjes for select to authenticated using ((select private.es_admin()));
grant select on public.invitaciones, public.invitaciones_canjes to authenticated;
grant update (activa, nota, usos_max) on public.invitaciones to authenticated;   -- crear = fn_crear_invitacion

-- ---------- 5) Funciones ----------
create function public.fn_crear_invitacion(p_ciudad text default null, p_categoria text default null,
                                           p_usos_max integer default 1, p_nota text default null)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ciudad uuid; v_cat uuid; v_codigo text;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if p_ciudad is not null then select id into v_ciudad from public.ciudades where slug = p_ciudad;
    if v_ciudad is null then raise exception 'CIUDAD_INVALIDA' using errcode = '23514'; end if; end if;
  if p_categoria is not null then select id into v_cat from public.categorias where slug = p_categoria;
    if v_cat is null then raise exception 'CATEGORIA_INVALIDA' using errcode = '23514'; end if; end if;
  v_codigo := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.invitaciones (codigo, ciudad_id, categoria_id, usos_max, nota)
  values (v_codigo, v_ciudad, v_cat, greatest(1, least(coalesce(p_usos_max, 1), 1000)), left(p_nota, 200));
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, despues)
  values (auth.uid(), 'crear_invitacion', 'invitaciones', v_codigo, jsonb_build_object('ciudad', p_ciudad, 'categoria', p_categoria));
  return v_codigo;
end $$;

-- Pública: para mostrar "Te invitaron a ser fundador en X". Solo devuelve ciudad/categoría de un código vigente.
create function public.fn_validar_invitacion(p_codigo text)
returns table (ciudad text, categoria text) language sql stable security definer set search_path = public, pg_temp as $$
  select c.nombre, k.nombre
  from public.invitaciones i
  left join public.ciudades c on c.id = i.ciudad_id
  left join public.categorias k on k.id = i.categoria_id
  where upper(trim(p_codigo)) ~ '^[A-F0-9]{10}$' and i.codigo = upper(trim(p_codigo)) and i.activa and i.usos < i.usos_max
$$;

create function public.fn_canjear_invitacion(p_codigo text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_inv uuid;
begin
  if v_uid is null then raise exception 'NO_AUTENTICADO' using errcode = '28000'; end if;
  if not exists (select 1 from public.profesionales where perfil_id = v_uid) then
    raise exception 'PROFESIONAL_NO_EXISTE' using errcode = '23514'; end if;
  if exists (select 1 from public.invitaciones_canjes where profesional_id = v_uid) then return; end if;
  update public.invitaciones set usos = usos + 1
   where codigo = upper(trim(p_codigo)) and activa and usos < usos_max returning id into v_inv;
  if v_inv is null then raise exception 'INVITACION_INVALIDA' using errcode = '23514'; end if;
  insert into public.invitaciones_canjes (invitacion_id, profesional_id) values (v_inv, v_uid);
  update public.profesionales set fundador = true where perfil_id = v_uid;
end $$;

create function public.fn_enviar_verificacion() returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_pro public.profesionales; v_faltan text[] := '{}';
begin
  if v_uid is null then raise exception 'NO_AUTENTICADO' using errcode = '28000'; end if;
  select * into v_pro from public.profesionales where perfil_id = v_uid for update;
  if not found then raise exception 'PROFESIONAL_NO_EXISTE' using errcode = '23514'; end if;
  if not exists (select 1 from public.perfiles where id = v_uid and estado = 'activo') then
    raise exception 'CUENTA_BLOQUEADA' using errcode = '42501'; end if;
  if v_pro.estado_verificacion not in ('pendiente', 'rechazado') then
    raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;

  if coalesce((select telefono from public.perfiles where id = v_uid), '') = '' then v_faltan := array_append(v_faltan, 'telefono'); end if;
  if v_pro.foto_path is null then v_faltan := array_append(v_faltan, 'foto'); end if;
  if char_length(coalesce(v_pro.descripcion, '')) < 20 then v_faltan := array_append(v_faltan, 'descripcion'); end if;
  if not exists (select 1 from public.profesional_servicios where profesional_id = v_uid and activo) then v_faltan := array_append(v_faltan, 'servicios'); end if;
  if not exists (select 1 from public.profesional_cobertura where profesional_id = v_uid) then v_faltan := array_append(v_faltan, 'zonas'); end if;
  if not exists (select 1 from public.verificaciones where profesional_id = v_uid and tipo = 'cedula_frente' and estado in ('pendiente','aprobado')) then v_faltan := array_append(v_faltan, 'cedula_frente'); end if;
  if not exists (select 1 from public.verificaciones where profesional_id = v_uid and tipo = 'cedula_dorso' and estado in ('pendiente','aprobado')) then v_faltan := array_append(v_faltan, 'cedula_dorso'); end if;
  if not exists (select 1 from public.verificaciones where profesional_id = v_uid and tipo = 'selfie' and estado in ('pendiente','aprobado')) then v_faltan := array_append(v_faltan, 'selfie'); end if;
  if array_length(v_faltan, 1) > 0 then
    raise exception 'PERFIL_INCOMPLETO: %', array_to_string(v_faltan, ',') using errcode = '23514'; end if;

  update public.profesionales set estado_verificacion = 'en_revision' where perfil_id = v_uid;
  insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
  select id, 'verificacion_pendiente', 'Nueva verificación para revisar', v_pro.nombre_publico, '/admin/verificaciones'
  from public.perfiles where es_admin and estado = 'activo';
  insert into public.auditoria (actor_id, accion, entidad, entidad_id) values (v_uid, 'enviar_verificacion', 'profesionales', v_uid::text);
end $$;

create function public.fn_resolver_verificacion(p_profesional_id uuid, p_aprobar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_pro public.profesionales; v_dias integer := private.config_num('dias_retencion_documentos', 30)::int;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  select * into v_pro from public.profesionales where perfil_id = p_profesional_id for update;
  if not found then raise exception 'PROFESIONAL_NO_EXISTE' using errcode = '23514'; end if;
  if v_pro.estado_verificacion <> 'en_revision' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;

  if p_aprobar then
    update public.verificaciones set estado = 'aprobado', purgar_desde = now() + make_interval(days => v_dias)
     where profesional_id = p_profesional_id and estado = 'pendiente';
    update public.profesionales set estado_verificacion = 'aprobado',
      insignia_antecedentes = exists (select 1 from public.verificaciones where profesional_id = p_profesional_id and tipo = 'antecedentes' and estado = 'aprobado')
     where perfil_id = p_profesional_id;
    insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
    values (p_profesional_id, 'verificacion_aprobada', '¡Tu perfil fue verificado!', 'Ya aparecés en las búsquedas de Arburt.', '/pro');
  else
    if char_length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'MOTIVO_REQUERIDO' using errcode = '23514'; end if;
    update public.verificaciones set estado = 'rechazado', motivo_rechazo = left(trim(p_motivo), 500)
     where profesional_id = p_profesional_id and estado = 'pendiente';
    update public.profesionales set estado_verificacion = 'rechazado' where perfil_id = p_profesional_id;
    insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
    values (p_profesional_id, 'verificacion_rechazada', 'Necesitamos que corrijas tu verificación', left(trim(p_motivo), 500), '/pro/verificacion');
  end if;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values (auth.uid(), case when p_aprobar then 'aprobar_verificacion' else 'rechazar_verificacion' end, 'profesionales', p_profesional_id::text,
          jsonb_build_object('estado', v_pro.estado_verificacion), jsonb_build_object('motivo', p_motivo));
end $$;

create function public.fn_suspender_profesional(p_profesional_id uuid, p_suspender boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_estado public.estado_verificacion;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  select estado_verificacion into v_estado from public.profesionales where perfil_id = p_profesional_id for update;
  if v_estado is null then raise exception 'PROFESIONAL_NO_EXISTE' using errcode = '23514'; end if;
  if p_suspender then
    if v_estado <> 'aprobado' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    if char_length(trim(coalesce(p_motivo, ''))) < 5 then raise exception 'MOTIVO_REQUERIDO' using errcode = '23514'; end if;
    update public.profesionales set estado_verificacion = 'suspendido' where perfil_id = p_profesional_id;
    insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
    values (p_profesional_id, 'perfil_suspendido', 'Tu perfil fue suspendido', left(trim(p_motivo), 500), '/pro');
  else
    if v_estado <> 'suspendido' then raise exception 'ESTADO_INVALIDO' using errcode = '23514'; end if;
    update public.profesionales set estado_verificacion = 'aprobado' where perfil_id = p_profesional_id;
    insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
    values (p_profesional_id, 'perfil_reactivado', 'Tu perfil fue reactivado', null, '/pro');
  end if;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, despues)
  values (auth.uid(), case when p_suspender then 'suspender_profesional' else 'reactivar_profesional' end, 'profesionales', p_profesional_id::text, jsonb_build_object('motivo', p_motivo));
end $$;

-- El admin deja constancia de que miró documentos sensibles (cédula, selfie).
create function public.fn_registrar_vista_documentos(p_profesional_id uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id) values (auth.uid(), 'ver_documentos', 'profesionales', p_profesional_id::text);
end $$;

create function public.fn_documentos_a_purgar() returns table (id uuid, path text)
language sql stable security definer set search_path = public, pg_temp as $$
  select v.id, v.path from public.verificaciones v
  where private.es_admin() and v.purgar_desde <= now() and v.purgado_en is null
$$;

create function public.fn_marcar_purgados(p_ids uuid[]) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  update public.verificaciones set purgado_en = now() where id = any (p_ids) and purgar_desde <= now() and purgado_en is null;
  get diagnostics n = row_count;
  insert into public.auditoria (actor_id, accion, entidad, despues) values (auth.uid(), 'purgar_documentos', 'verificaciones', jsonb_build_object('cantidad', n));
  return n;
end $$;

-- Permisos: solo usuarios con sesión (cada función valida el rol por dentro). fn_validar_invitacion también anónimos.
revoke execute on function public.fn_crear_invitacion(text, text, integer, text), public.fn_validar_invitacion(text),
  public.fn_canjear_invitacion(text), public.fn_enviar_verificacion(), public.fn_resolver_verificacion(uuid, boolean, text),
  public.fn_suspender_profesional(uuid, boolean, text), public.fn_registrar_vista_documentos(uuid),
  public.fn_documentos_a_purgar(), public.fn_marcar_purgados(uuid[]) from public, anon;
grant execute on function public.fn_crear_invitacion(text, text, integer, text), public.fn_canjear_invitacion(text),
  public.fn_enviar_verificacion(), public.fn_resolver_verificacion(uuid, boolean, text),
  public.fn_suspender_profesional(uuid, boolean, text), public.fn_registrar_vista_documentos(uuid),
  public.fn_documentos_a_purgar(), public.fn_marcar_purgados(uuid[]) to authenticated;
grant execute on function public.fn_validar_invitacion(text) to anon, authenticated;

-- REVERTIR (manual): drop las 9 funciones fn_* de arriba, drop table invitaciones_canjes, invitaciones; drop policy docs_borrar
--   on storage.objects; drop triggers *_limite y private.trg_limite_archivos(); drop index verificaciones_un_vigente_idx;
--   alter table verificaciones drop column purgar_desde, purgado_en; alter table profesionales drop column insignia_antecedentes, fundador;
--   restaurar la política verificaciones_subir y trg_profesionales_antes de la migración 20261129100500.
