-- M5 · Chat por pedido y notificaciones (en la app, push y correo).
-- Qué cambia: reglas extra del chat (cierre, límite, rutas de adjuntos, moderación), tiempo real para `mensajes`,
--   preferencias, suscripciones push, plantillas editables por el admin, cola de envío y funciones de administración.
-- Qué NO cambia: el esquema del ledger, pedidos y cotizaciones (M1/M4). Revertir: ver bloque "REVERTIR" al final.

-- ---------- 1) Chat ----------
alter table public.mensajes add column oculto boolean not null default false, add column oculto_motivo text;

insert into public.configuracion (clave, valor, descripcion) values
  ('max_mensajes_por_minuto', '20', 'Mensajes de chat por persona por minuto (anti-spam)'),
  ('minutos_agrupar_avisos',  '10', 'Ventana para no repetir avisos de "pedido nuevo" y "mensaje nuevo" a la misma persona')
on conflict (clave) do nothing;

create or replace function private.trg_mensajes_antes() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_estado public.estado_pedido; v_cliente uuid;
begin
  if tg_op = 'INSERT' then
    v_estado := private.estado_de(new.pedido_id);
    v_cliente := private.cliente_de(new.pedido_id);
    if v_estado is null then raise exception 'PEDIDO_NO_EXISTE' using errcode = '23503'; end if;
    if not private.hilo_valido(new.pedido_id, new.profesional_id) then
      raise exception 'HILO_INVALIDO' using errcode = '23514'; end if;
    if new.emisor_id not in (v_cliente, new.profesional_id) then
      raise exception 'EMISOR_INVALIDO' using errcode = '42501'; end if;
    -- El chat se cierra cuando el pedido termina o se cancela.
    if v_estado in ('completado', 'cancelado', 'expirado') then
      raise exception 'CHAT_CERRADO' using errcode = '23514'; end if;
    if (select count(*) from public.mensajes where emisor_id = new.emisor_id and creado_en > now() - interval '1 minute')
         >= private.config_num('max_mensajes_por_minuto', 20) then
      raise exception 'LIMITE_MENSAJES' using errcode = '54000'; end if;
    -- Adjuntos: solo fotos en la carpeta del emisor, con el nombre que genera la app.
    if new.adjunto_path is not null and new.adjunto_path !~ ('^' || new.emisor_id::text || '/chat-[0-9a-f-]{36}\.(jpg|png|webp)$') then
      raise exception 'RUTA_INVALIDA' using errcode = '23514'; end if;
    new.leido_en := null; new.filtrado := false; new.oculto := false; new.oculto_motivo := null;
    -- Antes de aceptar no se comparten teléfonos, correos ni links.
    if v_estado in ('abierto', 'con_cotizaciones') and private.contiene_contacto(new.cuerpo) then
      raise exception 'CONTACTO_BLOQUEADO' using errcode = '23514'; end if;
  elsif private.es_rol_api() then
    if new.cuerpo is distinct from old.cuerpo or new.emisor_id is distinct from old.emisor_id
       or new.pedido_id is distinct from old.pedido_id or new.profesional_id is distinct from old.profesional_id
       or new.adjunto_path is distinct from old.adjunto_path or new.filtrado is distinct from old.filtrado
       or new.oculto is distinct from old.oculto or new.oculto_motivo is distinct from old.oculto_motivo
       or new.creado_en is distinct from old.creado_en then
      raise exception 'COLUMNA_PROTEGIDA: mensaje' using errcode = '42501'; end if;
  end if;
  return new;
end $$;

-- Tiempo real: los cambios de `mensajes` se emiten respetando RLS (cada persona recibe solo sus hilos).
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mensajes') then
    alter publication supabase_realtime add table public.mensajes;
  end if;
end $$;

-- ---------- 2) Preferencias, suscripciones push y plantillas ----------
create table public.preferencias_notificacion (
  perfil_id       uuid primary key references public.perfiles(id) on delete cascade,
  push            boolean not null default true,
  email           boolean not null default true,
  silenciados     text[] not null default '{}',
  actualizado_en  timestamptz not null default now()
);
create table public.push_suscripciones (
  id         uuid primary key default gen_random_uuid(),
  perfil_id  uuid not null references public.perfiles(id) on delete cascade,
  endpoint   text not null unique check (char_length(endpoint) <= 1000 and endpoint like 'https://%'),
  p256dh     text not null check (char_length(p256dh) <= 200),
  auth       text not null check (char_length(auth) <= 100),
  agente     text check (char_length(agente) <= 200),
  creado_en  timestamptz not null default now()
);
create index push_suscripciones_perfil_idx on public.push_suscripciones (perfil_id);
create table public.plantillas_notificacion (
  tipo            text primary key,
  nombre          text not null,
  titulo          text,
  cuerpo          text,
  activa          boolean not null default true,
  canal_push      boolean not null default true,
  canal_email     boolean not null default true,
  actualizado_en  timestamptz not null default now()
);
alter table public.preferencias_notificacion enable row level security;
alter table public.push_suscripciones enable row level security;
alter table public.plantillas_notificacion enable row level security;
create policy pref_leer on public.preferencias_notificacion for select to authenticated using (perfil_id = (select auth.uid()));
create policy pref_crear on public.preferencias_notificacion for insert to authenticated with check (perfil_id = (select auth.uid()));
create policy pref_editar on public.preferencias_notificacion for update to authenticated
  using (perfil_id = (select auth.uid())) with check (perfil_id = (select auth.uid()));
create policy push_leer on public.push_suscripciones for select to authenticated using (perfil_id = (select auth.uid()));
create policy push_crear on public.push_suscripciones for insert to authenticated with check (perfil_id = (select auth.uid()));
create policy push_borrar on public.push_suscripciones for delete to authenticated using (perfil_id = (select auth.uid()));
create policy plantillas_leer on public.plantillas_notificacion for select to authenticated using ((select private.es_admin()));
grant select, insert, update on public.preferencias_notificacion to authenticated;
grant select, insert, delete on public.push_suscripciones to authenticated;
grant select on public.plantillas_notificacion to authenticated;

insert into public.plantillas_notificacion (tipo, nombre, titulo, cuerpo, canal_email) values
  ('pedido_nuevo',          'Pedido nuevo en la zona del profesional', 'Nuevo pedido en tu zona', '{detalle}', true),
  ('pedido_directo',        'Pedido dirigido a un profesional',        'Te pidieron una cotización', '{detalle}', true),
  ('cotizacion_nueva',      'Cotización recibida (al cliente)',         'Recibiste una cotización', '{detalle}', true),
  ('cotizacion_aceptada',   'Cotización aceptada (al profesional)',     '¡Aceptaron tu cotización!', 'Ya podés ver el contacto y la dirección.', true),
  ('cotizacion_rechazada',  'Cotización no elegida (al profesional)',   'El cliente eligió a otro profesional', '', false),
  ('trabajo_terminado',     'Trabajo terminado (al cliente)',           'El profesional terminó el trabajo', 'Confirmá si está todo bien.', true),
  ('trabajo_completado',    'Trabajo confirmado (al profesional)',      'El cliente confirmó el trabajo', '', true),
  ('pedido_cancelado',      'Pedido cancelado',                         'Se canceló un trabajo', '', true),
  ('mensaje_nuevo',         'Mensaje nuevo en el chat',                 'Tenés un mensaje nuevo', 'Entrá para leerlo y responder.', false),
  ('verificacion_pendiente','Verificación para revisar (al admin)',     'Nueva verificación para revisar', '{detalle}', true),
  ('verificacion_aprobada', 'Perfil verificado',                        '¡Tu perfil fue verificado!', 'Ya aparecés en las búsquedas de Arburt.', true),
  ('verificacion_rechazada','Verificación con correcciones',            'Necesitamos que corrijas tu verificación', '{detalle}', true),
  ('perfil_suspendido',     'Perfil suspendido',                        'Tu perfil fue suspendido', '{detalle}', true),
  ('perfil_reactivado',     'Perfil reactivado',                        'Tu perfil fue reactivado', '', true),
  ('aviso_admin',           'Aviso general del equipo de Arburt',       null, null, true)
on conflict (tipo) do nothing;

-- ---------- 3) Cola de envío ----------
alter table public.notificaciones add column procesada_en timestamptz, add column intentos smallint not null default 0;
update public.notificaciones set procesada_en = now();            -- lo anterior a M5 no se envía fuera de la app
create index notificaciones_pendientes_idx on public.notificaciones (creado_en) where procesada_en is null;

-- Toda notificación pasa por la plantilla: el admin puede apagarla o cambiar su texto, y se evita repetir avisos.
create function private.trg_notificaciones_plantilla() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare pl public.plantillas_notificacion%rowtype; v_min integer := private.config_num('minutos_agrupar_avisos', 10)::int;
begin
  select * into pl from public.plantillas_notificacion where tipo = new.tipo;
  if found then
    if not pl.activa then return null; end if;                    -- el admin lo desactivó: no se crea
    if nullif(pl.titulo, '') is not null then new.titulo := pl.titulo; end if;
    if pl.cuerpo is not null and pl.tipo <> 'aviso_admin' then
      new.cuerpo := nullif(btrim(replace(pl.cuerpo, '{detalle}', coalesce(new.cuerpo, ''))), '');
    end if;
  end if;
  -- Agrupar: no repetir el mismo tipo a la misma persona dentro de la ventana.
  if new.tipo = 'pedido_nuevo' and exists (select 1 from public.notificaciones where perfil_id = new.perfil_id and tipo = 'pedido_nuevo'
       and creado_en > now() - make_interval(mins => v_min)) then return null; end if;
  if new.tipo = 'mensaje_nuevo' and exists (select 1 from public.notificaciones where perfil_id = new.perfil_id and tipo = 'mensaje_nuevo'
       and url = new.url and not leida and creado_en > now() - make_interval(mins => v_min)) then return null; end if;
  return new;
end $$;
create trigger notificaciones_plantilla before insert on public.notificaciones
  for each row execute function private.trg_notificaciones_plantilla();

-- Aviso de mensaje nuevo (sin el texto: los avisos nunca llevan datos de contacto).
create function private.trg_avisos_mensaje() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cliente uuid;
begin
  v_cliente := private.cliente_de(new.pedido_id);
  if new.emisor_id = v_cliente then
    perform private.avisar(new.profesional_id, 'mensaje_nuevo', 'Tenés un mensaje nuevo', null, '/pro/pedidos/' || new.pedido_id || '/chat');
  else
    perform private.avisar(v_cliente, 'mensaje_nuevo', 'Tenés un mensaje nuevo', null, '/cliente/pedidos/' || new.pedido_id || '/chat/' || new.profesional_id);
  end if;
  return new;
end $$;
create trigger mensajes_avisos after insert on public.mensajes
  for each row execute function private.trg_avisos_mensaje();

-- Despachador (servicio del servidor, sin clave de servicio): se autentica con un secreto largo cuyo hash vive acá.
create table private.despachador (id boolean primary key default true check (id), secreto_hash text not null);

create function private.verificar_despachador(p_secreto text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_secreto is null or length(p_secreto) < 32
     or not exists (select 1 from private.despachador where secreto_hash = encode(sha256(convert_to(p_secreto, 'UTF8')), 'hex')) then
    perform pg_sleep(0.5);                                         -- frena la fuerza bruta
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;
end $$;
revoke execute on function private.verificar_despachador(text) from public, anon, authenticated;

create function public.fn_cola_notificaciones(p_secreto text, p_limite integer default 50)
returns table (id uuid, perfil_id uuid, tipo text, titulo text, cuerpo text, url text, email text,
               quiere_push boolean, quiere_email boolean, suscripciones jsonb)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform private.verificar_despachador(p_secreto);
  return query
  select n.id, n.perfil_id, n.tipo, n.titulo, n.cuerpo, n.url, u.email::text,
         (coalesce(pr.push, true) and coalesce(pl.canal_push, true) and not (n.tipo = any (coalesce(pr.silenciados, '{}')))),
         (coalesce(pr.email, true) and coalesce(pl.canal_email, true) and not (n.tipo = any (coalesce(pr.silenciados, '{}')))
            and u.email_confirmed_at is not null),
         coalesce((select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
                   from public.push_suscripciones s where s.perfil_id = n.perfil_id), '[]'::jsonb)
  from public.notificaciones n
  join auth.users u on u.id = n.perfil_id
  left join public.preferencias_notificacion pr on pr.perfil_id = n.perfil_id
  left join public.plantillas_notificacion pl on pl.tipo = n.tipo
  where n.procesada_en is null and n.intentos < 3 and n.creado_en > now() - interval '2 days'
  order by n.creado_en
  limit greatest(1, least(coalesce(p_limite, 50), 200));
end $$;

create function public.fn_cerrar_notificacion(p_secreto text, p_id uuid, p_resultado jsonb, p_reintentar boolean default false)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.verificar_despachador(p_secreto);
  update public.notificaciones
     set canales_enviados = canales_enviados || coalesce(p_resultado, '{}'::jsonb),
         intentos = case when p_reintentar then intentos + 1 else intentos end,
         procesada_en = case when p_reintentar and intentos + 1 < 3 then null else now() end
   where id = p_id;
end $$;

create function public.fn_borrar_suscripcion(p_secreto text, p_endpoint text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform private.verificar_despachador(p_secreto);
  delete from public.push_suscripciones where endpoint = p_endpoint;
end $$;

revoke execute on function public.fn_cola_notificaciones(text, integer), public.fn_cerrar_notificacion(text, uuid, jsonb, boolean),
  public.fn_borrar_suscripcion(text, text) from public;
grant execute on function public.fn_cola_notificaciones(text, integer), public.fn_cerrar_notificacion(text, uuid, jsonb, boolean),
  public.fn_borrar_suscripcion(text, text) to anon, authenticated;

-- ---------- 4) Control total del admin ----------
create function public.fn_configurar_despachador(p_secreto_hash text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if p_secreto_hash !~ '^[0-9a-f]{64}$' then raise exception 'HASH_INVALIDO' using errcode = '23514'; end if;
  insert into private.despachador (id, secreto_hash) values (true, p_secreto_hash)
    on conflict (id) do update set secreto_hash = excluded.secreto_hash;
  insert into public.auditoria (actor_id, accion, entidad) values (auth.uid(), 'configurar_despachador', 'notificaciones');
end $$;

create function public.fn_estado_despachador() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  return jsonb_build_object(
    'configurado', exists (select 1 from private.despachador),
    'pendientes', (select count(*) from public.notificaciones where procesada_en is null and intentos < 3 and creado_en > now() - interval '2 days'),
    'fallidas_24h', (select count(*) from public.notificaciones where intentos >= 3 and creado_en > now() - interval '24 hours'),
    'procesadas_24h', (select count(*) from public.notificaciones where procesada_en is not null and creado_en > now() - interval '24 hours'),
    'suscripciones_push', (select count(*) from public.push_suscripciones));
end $$;

create function public.fn_guardar_plantilla(p_tipo text, p_titulo text, p_cuerpo text, p_activa boolean, p_canal_push boolean, p_canal_email boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_antes jsonb;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if char_length(coalesce(p_titulo, '')) > 120 or char_length(coalesce(p_cuerpo, '')) > 500 then
    raise exception 'TEXTO_DEMASIADO_LARGO' using errcode = '23514'; end if;
  select to_jsonb(t) into v_antes from public.plantillas_notificacion t where tipo = p_tipo;
  if v_antes is null then raise exception 'PLANTILLA_NO_EXISTE' using errcode = '23514'; end if;
  update public.plantillas_notificacion set titulo = nullif(btrim(p_titulo), ''), cuerpo = nullif(btrim(p_cuerpo), ''),
         activa = p_activa, canal_push = p_canal_push, canal_email = p_canal_email, actualizado_en = now() where tipo = p_tipo;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values (auth.uid(), 'editar_plantilla', 'plantillas_notificacion', p_tipo, v_antes,
          jsonb_build_object('titulo', p_titulo, 'cuerpo', p_cuerpo, 'activa', p_activa, 'push', p_canal_push, 'email', p_canal_email));
end $$;

-- Aviso general (a todos, a profesionales o a clientes; opcionalmente de una ciudad). Tope 5.000 por envío.
create function public.fn_aviso_masivo(p_titulo text, p_cuerpo text, p_url text, p_audiencia text, p_ciudad text default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare n integer; v_ciudad uuid;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_titulo, ''))) < 3 or char_length(p_titulo) > 120 or char_length(coalesce(p_cuerpo, '')) > 500 then
    raise exception 'TEXTO_INVALIDO' using errcode = '23514'; end if;
  if p_audiencia not in ('todos', 'profesionales', 'clientes') then raise exception 'AUDIENCIA_INVALIDA' using errcode = '23514'; end if;
  if p_url is not null and p_url !~ '^/[A-Za-z0-9/_\-\?=&%.]*$' then raise exception 'URL_INVALIDA' using errcode = '23514'; end if;
  if p_ciudad is not null then select id into v_ciudad from public.ciudades where slug = p_ciudad;
    if v_ciudad is null then raise exception 'CIUDAD_INVALIDA' using errcode = '23514'; end if; end if;
  insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
  select p.id, 'aviso_admin', btrim(p_titulo), nullif(btrim(p_cuerpo), ''), p_url
  from public.perfiles p
  where p.estado = 'activo'
    and (p_audiencia = 'todos'
         or (p_audiencia = 'profesionales' and exists (select 1 from public.profesionales x where x.perfil_id = p.id))
         or (p_audiencia = 'clientes' and not exists (select 1 from public.profesionales x where x.perfil_id = p.id)))
    and (v_ciudad is null
         or exists (select 1 from public.profesional_cobertura c where c.profesional_id = p.id and c.ciudad_id = v_ciudad)
         or exists (select 1 from public.direcciones d where d.perfil_id = p.id and d.ciudad_id = v_ciudad))
  limit 5000;
  get diagnostics n = row_count;
  insert into public.auditoria (actor_id, accion, entidad, despues)
  values (auth.uid(), 'aviso_masivo', 'notificaciones', jsonb_build_object('titulo', p_titulo, 'audiencia', p_audiencia, 'ciudad', p_ciudad, 'enviados', n));
  return n;
end $$;

create function public.fn_moderar_mensaje(p_mensaje_id uuid, p_ocultar boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  if p_ocultar and char_length(btrim(coalesce(p_motivo, ''))) < 3 then raise exception 'MOTIVO_REQUERIDO' using errcode = '23514'; end if;
  update public.mensajes set oculto = p_ocultar, oculto_motivo = case when p_ocultar then left(btrim(p_motivo), 300) end where id = p_mensaje_id;
  if not found then raise exception 'MENSAJE_NO_EXISTE' using errcode = '23514'; end if;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, despues)
  values (auth.uid(), case when p_ocultar then 'ocultar_mensaje' else 'mostrar_mensaje' end, 'mensajes', p_mensaje_id::text, jsonb_build_object('motivo', p_motivo));
end $$;

-- Parámetros del sistema editables por el admin (con validación de tipo para las claves numéricas conocidas).
create function public.fn_guardar_configuracion(p_clave text, p_valor jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_antes jsonb;
begin
  if not private.es_admin() then raise exception 'NO_AUTORIZADO' using errcode = '42501'; end if;
  select valor into v_antes from public.configuracion where clave = p_clave;
  if not found then raise exception 'CONFIG_NO_EXISTE' using errcode = '23514'; end if;
  if jsonb_typeof(v_antes) = 'number' and (jsonb_typeof(p_valor) <> 'number' or (p_valor #>> '{}')::numeric < 0) then
    raise exception 'VALOR_INVALIDO' using errcode = '23514'; end if;
  if jsonb_typeof(v_antes) <> jsonb_typeof(p_valor) then raise exception 'VALOR_INVALIDO' using errcode = '23514'; end if;
  update public.configuracion set valor = p_valor, actualizado_en = now() where clave = p_clave;
  insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
  values (auth.uid(), 'editar_configuracion', 'configuracion', p_clave, v_antes, p_valor);
end $$;

revoke execute on function public.fn_configurar_despachador(text), public.fn_estado_despachador(),
  public.fn_guardar_plantilla(text, text, text, boolean, boolean, boolean), public.fn_aviso_masivo(text, text, text, text, text),
  public.fn_moderar_mensaje(uuid, boolean, text), public.fn_guardar_configuracion(text, jsonb) from public, anon;
grant execute on function public.fn_configurar_despachador(text), public.fn_estado_despachador(),
  public.fn_guardar_plantilla(text, text, text, boolean, boolean, boolean), public.fn_aviso_masivo(text, text, text, text, text),
  public.fn_moderar_mensaje(uuid, boolean, text), public.fn_guardar_configuracion(text, jsonb) to authenticated;

-- ---------- 5) Las notificaciones de M4 pasan por avisar() (así respetan plantillas y agrupación) ----------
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
      order by pr.calificacion_prom desc, pr.creado_en limit 50
    loop
      perform private.avisar(r.perfil_id, 'pedido_nuevo', 'Nuevo pedido en tu zona', v_srv, '/pro/pedidos/' || new.id);
    end loop;
  end if;
  return new;
end $$;

-- REVERTIR (manual): drop las funciones fn_* de M5 y private.verificar_despachador; drop table private.despachador, push_suscripciones,
--   preferencias_notificacion, plantillas_notificacion; drop trigger notificaciones_plantilla y mensajes_avisos (y sus funciones);
--   alter table notificaciones drop column procesada_en, intentos; alter table mensajes drop column oculto, oculto_motivo;
--   restaurar private.trg_mensajes_antes() y private.trg_avisos_pedido_nuevo() de las migraciones anteriores; alter publication supabase_realtime drop table mensajes.
