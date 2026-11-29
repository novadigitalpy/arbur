-- M1 · 6/9 · Esquema privado, helpers de seguridad y triggers de protección.
-- `private` NO está expuesto por la API: lo que vive ahí no se puede llamar por RPC.

create schema if not exists private;
grant usage on schema private to anon, authenticated, service_role;
alter default privileges in schema private revoke execute on functions from public, anon, authenticated;

-- ---------- utilidades ----------
create function private.slugify(t text) returns text
language sql immutable set search_path = public, extensions, pg_temp as $$
  select trim(both '-' from regexp_replace(lower(extensions.unaccent(coalesce(t, ''))), '[^a-z0-9]+', '-', 'g'))
$$;

create function private.config_num(p_clave text, p_defecto bigint) returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (valor #>> '{}')::bigint from public.configuracion where clave = p_clave), p_defecto)
$$;

-- ¿El rol que ejecuta es un usuario de la API (no una función interna ni service_role)?
create function private.es_rol_api() returns boolean
language sql stable as $$ select current_user in ('authenticated', 'anon') $$;

-- ---------- identidad ----------
-- Admin = flag en perfiles + cuenta activa + sesión con MFA (aal2).
create function private.es_admin() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select auth.jwt() ->> 'aal'), '') = 'aal2'
     and exists (select 1 from public.perfiles p
                 where p.id = (select auth.uid()) and p.es_admin and p.estado = 'activo')
$$;

create function private.uid_activo() returns uuid
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v uuid := (select auth.uid());
begin
  if v is null then raise exception 'NO_AUTENTICADO' using errcode = '28000'; end if;
  if not exists (select 1 from public.perfiles where id = v and estado = 'activo') then
    raise exception 'CUENTA_BLOQUEADA' using errcode = '42501';
  end if;
  return v;
end $$;

create function private.cuenta_activa() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.perfiles where id = (select auth.uid()) and estado = 'activo')
$$;

-- ---------- helpers para políticas RLS (evitan recursión entre tablas) ----------
create function private.profesional_publico(p_id uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.profesionales
                 where perfil_id = p_id and estado_verificacion = 'aprobado' and visible)
$$;

create function private.es_cliente_de(p_pedido uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pedidos where id = p_pedido and cliente_id = (select auth.uid()))
$$;

-- El profesional participa: está asignado o tiene una cotización VIVA (enviada/aceptada).
-- Una cotización rechazada, retirada o vencida deja de darle acceso al pedido.
create function private.es_pro_del_pedido(p_pedido uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pedidos where id = p_pedido and profesional_id = (select auth.uid()))
      or exists (select 1 from public.cotizaciones
                 where pedido_id = p_pedido and profesional_id = (select auth.uid())
                   and estado in ('enviada', 'aceptada'))
$$;

-- Pedido abierto en mi cobertura y para un servicio que ofrezco (profesional aprobado).
create function private.pedido_en_mi_zona(p_ciudad uuid, p_servicio uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1
    from public.profesionales pr
    join public.profesional_cobertura c on c.profesional_id = pr.perfil_id and c.ciudad_id = p_ciudad
    join public.profesional_servicios s on s.profesional_id = pr.perfil_id and s.servicio_id = p_servicio and s.activo
    where pr.perfil_id = (select auth.uid()) and pr.estado_verificacion = 'aprobado')
$$;

-- Contacto liberado: dirección exacta y teléfono solo con el pedido aceptado (o más avanzado).
create function private.contacto_liberado_con(p_perfil uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.pedidos
    where estado in ('aceptado', 'en_curso', 'terminado_por_pro', 'completado', 'en_disputa')
      and ((cliente_id = p_perfil and profesional_id = (select auth.uid()))
        or (profesional_id = p_perfil and cliente_id = (select auth.uid()))))
$$;

create function private.direccion_liberada(p_direccion uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.pedidos
    where direccion_id = p_direccion and profesional_id = (select auth.uid())
      and estado in ('aceptado', 'en_curso', 'terminado_por_pro', 'completado', 'en_disputa'))
$$;

-- Consultas puntuales que los triggers INVOKER necesitan (saltan RLS de forma acotada).
create function private.cliente_de(p_pedido uuid) returns uuid
language sql stable security definer set search_path = public, pg_temp as $$
  select cliente_id from public.pedidos where id = p_pedido
$$;

create function private.estado_de(p_pedido uuid) returns public.estado_pedido
language sql stable security definer set search_path = public, pg_temp as $$
  select estado from public.pedidos where id = p_pedido
$$;

create function private.hilo_valido(p_pedido uuid, p_pro uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pedidos where id = p_pedido and profesional_id = p_pro)
      or exists (select 1 from public.cotizaciones where pedido_id = p_pedido and profesional_id = p_pro)
$$;

create function private.resena_permitida(p_pedido uuid, p_cliente uuid, p_pro uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.pedidos
                 where id = p_pedido and estado = 'completado' and cliente_id = p_cliente and profesional_id = p_pro)
$$;

-- ---------- filtro anti-fuga de contacto (chat antes de aceptar) ----------
create function private.contiene_contacto(p_texto text) returns boolean
language plpgsql immutable set search_path = public, extensions, pg_temp as $$
declare t text := lower(extensions.unaccent(coalesce(p_texto, '')));
begin
  -- 1.500.000 es dinero, no teléfono: se normalizan los puntos de miles.
  t := regexp_replace(t, '(?<=\d)\.(?=\d{3}(\D|$))', '', 'g');
  return t ~ '\d{9,}'                                                     -- número largo seguido
      or t ~ '\m\d{2,4}[\s\-]\d{3,4}[\s\-]\d{3,4}\M'                      -- 0981 123 456
      or t ~ '\m(whats\s*app|wasap|guasap|wsp|wpp|telegram|instagram|insta|facebook|messenger|tiktok)\M'
      or t ~ '[a-z0-9._%+-]+\s*(@|\(at\)|\[at\]|\marroba\M)\s*[a-z0-9-]+'  -- correos
      or t ~ '(https?://|www\.|\m[a-z0-9-]+\.(com|net|org|py|me|link)\M)'; -- links
end $$;

-- ---------- triggers genéricos ----------
create function private.trg_actualizado() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin new.actualizado_en := now(); return new; end $$;

create trigger perfiles_actualizado before update on public.perfiles
  for each row execute function private.trg_actualizado();
create trigger profesionales_actualizado before update on public.profesionales
  for each row execute function private.trg_actualizado();
create trigger pedidos_actualizado before update on public.pedidos
  for each row execute function private.trg_actualizado();
create trigger billeteras_actualizado before update on public.billeteras
  for each row execute function private.trg_actualizado();
create trigger configuracion_actualizado before update on public.configuracion
  for each row execute function private.trg_actualizado();

-- Auditoría automática de acciones de admin (solo cuando quien actúa es admin).
create function private.trg_auditar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ref jsonb := to_jsonb(coalesce(new, old));
begin
  if private.es_admin() then
    insert into public.auditoria (actor_id, accion, entidad, entidad_id, antes, despues)
    values ((select auth.uid()), lower(tg_op) || ':' || tg_table_name, tg_table_name,
            coalesce(v_ref ->> 'id', v_ref ->> 'perfil_id', v_ref ->> 'clave'),
            case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
            case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  end if;
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['perfiles','profesionales','verificaciones','categorias','servicios',
                           'departamentos','ciudades','zonas','comisiones_config','configuracion',
                           'planes','resenas','reclamos']
  loop
    execute format('create trigger %I_auditar after insert or update or delete on public.%I
                    for each row execute function private.trg_auditar()', t, t);
  end loop;
end $$;

-- ---------- alta de usuario ----------
create function private.trg_nuevo_usuario() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_nombre text; v_apellido text; v_completo text;
begin
  v_completo := coalesce(m ->> 'nombre_completo', m ->> 'full_name', m ->> 'name');
  v_nombre   := coalesce(nullif(m ->> 'nombre', ''), nullif(m ->> 'given_name', ''), nullif(split_part(coalesce(v_completo, ''), ' ', 1), ''));
  v_apellido := coalesce(nullif(m ->> 'apellido', ''), nullif(m ->> 'family_name', ''),
                         nullif(trim(substr(coalesce(v_completo, ''), length(split_part(coalesce(v_completo, ''), ' ', 1)) + 1)), ''));
  -- es_admin y estado NUNCA salen de los metadatos del registro.
  insert into public.perfiles (id, nombre, apellido, telefono)
  values (new.id, left(v_nombre, 80), left(v_apellido, 80), left(nullif(m ->> 'telefono', ''), 30))
  on conflict (id) do nothing;
  return new;
end $$;

-- El trigger viejo (esquema anterior) se reemplaza por el nuevo.
drop trigger if exists on_auth_user_created on auth.users;
create trigger trg_nuevo_usuario after insert on auth.users
  for each row execute function private.trg_nuevo_usuario();

-- ---------- perfiles ----------
create function private.trg_perfiles_proteger() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if private.es_rol_api() then
    if new.id is distinct from old.id then
      raise exception 'COLUMNA_PROTEGIDA: id' using errcode = '42501'; end if;
    if new.es_admin is distinct from old.es_admin then
      raise exception 'COLUMNA_PROTEGIDA: es_admin' using errcode = '42501'; end if;
    if new.estado is distinct from old.estado and not private.es_admin() then
      raise exception 'COLUMNA_PROTEGIDA: estado' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
create trigger perfiles_proteger before update on public.perfiles
  for each row execute function private.trg_perfiles_proteger();

-- ---------- direcciones ----------
create function private.trg_direcciones_validar() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.zona_id is not null and not exists (
       select 1 from public.zonas z where z.id = new.zona_id and z.ciudad_id = new.ciudad_id) then
    raise exception 'ZONA_NO_PERTENECE_A_CIUDAD' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger direcciones_validar before insert or update on public.direcciones
  for each row execute function private.trg_direcciones_validar();

-- ---------- profesionales ----------
create function private.trg_profesionales_antes() returns trigger
language plpgsql set search_path = public, extensions, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.slug := private.slugify(new.nombre_publico) || '-' || substr(replace(new.perfil_id::text, '-', ''), 1, 6);
    if private.es_rol_api() then
      new.estado_verificacion := 'pendiente';
      new.destacado_hasta := null;
      new.calificacion_prom := 0; new.resenas_total := 0;
      new.trabajos_completados := 0; new.tiempo_resp_prom_min := null;
    end if;
  elsif private.es_rol_api() then
    -- Contadores y calificación: nadie los toca a mano, ni siquiera un admin.
    if new.calificacion_prom is distinct from old.calificacion_prom
       or new.resenas_total is distinct from old.resenas_total
       or new.trabajos_completados is distinct from old.trabajos_completados
       or new.tiempo_resp_prom_min is distinct from old.tiempo_resp_prom_min
       or new.perfil_id is distinct from old.perfil_id then
      raise exception 'COLUMNA_PROTEGIDA: estadisticas' using errcode = '42501';
    end if;
    -- Verificación, destacado y slug: solo admin.
    if (new.estado_verificacion is distinct from old.estado_verificacion
        or new.destacado_hasta is distinct from old.destacado_hasta
        or new.slug is distinct from old.slug) and not private.es_admin() then
      raise exception 'COLUMNA_PROTEGIDA: verificacion' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;
create trigger profesionales_antes before insert or update on public.profesionales
  for each row execute function private.trg_profesionales_antes();

create function private.trg_profesionales_billetera() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.billeteras (profesional_id) values (new.perfil_id) on conflict do nothing;
  return new;
end $$;
create trigger profesionales_billetera after insert on public.profesionales
  for each row execute function private.trg_profesionales_billetera();

-- ---------- verificaciones ----------
create function private.trg_verificaciones_antes() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if private.es_rol_api() then
      new.estado := 'pendiente'; new.revisado_por := null; new.revisado_en := null; new.motivo_rechazo := null;
      if new.path not like (new.profesional_id::text || '/%') then
        raise exception 'RUTA_INVALIDA' using errcode = '23514'; end if;
    end if;
  else
    new.profesional_id := old.profesional_id; new.tipo := old.tipo; new.path := old.path;
    if new.estado is distinct from old.estado then
      new.revisado_por := (select auth.uid()); new.revisado_en := now();
    end if;
  end if;
  return new;
end $$;
create trigger verificaciones_antes before insert or update on public.verificaciones
  for each row execute function private.trg_verificaciones_antes();

-- ---------- pedidos ----------
create function private.transicion_valida(p_de public.estado_pedido, p_a public.estado_pedido) returns boolean
language sql immutable as $$
  select case p_de
    when 'abierto'           then p_a in ('con_cotizaciones', 'aceptado', 'cancelado', 'expirado')
    when 'con_cotizaciones'  then p_a in ('aceptado', 'cancelado', 'expirado')
    when 'aceptado'          then p_a in ('en_curso', 'terminado_por_pro', 'cancelado', 'en_disputa')
    when 'en_curso'          then p_a in ('terminado_por_pro', 'cancelado', 'en_disputa')
    when 'terminado_por_pro' then p_a in ('completado', 'cancelado', 'en_disputa')
    when 'en_disputa'        then p_a in ('completado', 'cancelado')
    else false  -- completado, cancelado y expirado son finales
  end
$$;

create function private.trg_pedidos_insertar() returns trigger
language plpgsql set search_path = public, pg_temp as $$
declare v_ciudad uuid;
begin
  -- Todo lo que el cliente NO decide se fuerza a su valor inicial.
  new.estado := 'abierto';
  new.monto_acordado_gs := null; new.comision_pct := null; new.comision_gs := null;
  new.cotizacion_aceptada_id := null;
  new.terminado_en := null; new.autoconfirma_en := null; new.completado_en := null;
  new.expira_en := now() + make_interval(days => private.config_num('dias_expiracion_pedido', 7)::int);

  if not exists (select 1 from public.servicios where id = new.servicio_id and activo) then
    raise exception 'SERVICIO_INACTIVO' using errcode = '23514'; end if;

  if new.direccion_id is not null then
    select ciudad_id into v_ciudad from public.direcciones
      where id = new.direccion_id and perfil_id = new.cliente_id;
    if v_ciudad is null then raise exception 'DIRECCION_INVALIDA' using errcode = '23514'; end if;
    new.ciudad_id := v_ciudad;
  end if;

  if new.modo = 'abierto' then
    new.profesional_id := null;
  else
    if new.profesional_id = new.cliente_id then
      raise exception 'AUTOCONTRATACION' using errcode = '23514'; end if;
    if not exists (select 1 from public.profesionales
                   where perfil_id = new.profesional_id and estado_verificacion = 'aprobado' and visible) then
      raise exception 'PROFESIONAL_NO_DISPONIBLE' using errcode = '23514'; end if;
  end if;

  if exists (select 1 from unnest(new.fotos) f where f not like (new.cliente_id::text || '/%')) then
    raise exception 'RUTA_INVALIDA' using errcode = '23514'; end if;
  return new;
end $$;
create trigger pedidos_insertar before insert on public.pedidos
  for each row execute function private.trg_pedidos_insertar();

create function private.trg_pedidos_actualizar() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.estado is distinct from old.estado and not private.transicion_valida(old.estado, new.estado) then
    raise exception 'TRANSICION_INVALIDA: % -> %', old.estado, new.estado using errcode = '23514';
  end if;
  if new.cliente_id is distinct from old.cliente_id then
    raise exception 'COLUMNA_PROTEGIDA: cliente_id' using errcode = '42501'; end if;
  return new;
end $$;
create trigger pedidos_actualizar before update on public.pedidos
  for each row execute function private.trg_pedidos_actualizar();

create function private.trg_pedidos_historial() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' or new.estado is distinct from old.estado then
    insert into public.pedidos_estados (pedido_id, de, a, actor_id, motivo)
    values (new.id, case when tg_op = 'UPDATE' then old.estado end, new.estado,
            (select auth.uid()), nullif(current_setting('arbur.motivo', true), ''));
  end if;
  return new;
end $$;
create trigger pedidos_historial after insert or update of estado on public.pedidos
  for each row execute function private.trg_pedidos_historial();

-- ---------- mensajes ----------
create function private.trg_mensajes_antes() returns trigger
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
    new.leido_en := null; new.filtrado := false;
    -- Antes de aceptar no se comparten teléfonos, correos ni links.
    if v_estado in ('abierto', 'con_cotizaciones') and private.contiene_contacto(new.cuerpo) then
      raise exception 'CONTACTO_BLOQUEADO' using errcode = '23514'; end if;
  elsif private.es_rol_api() then
    if new.cuerpo is distinct from old.cuerpo or new.emisor_id is distinct from old.emisor_id
       or new.pedido_id is distinct from old.pedido_id or new.profesional_id is distinct from old.profesional_id
       or new.adjunto_path is distinct from old.adjunto_path or new.filtrado is distinct from old.filtrado
       or new.creado_en is distinct from old.creado_en then
      raise exception 'COLUMNA_PROTEGIDA: mensaje' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
create trigger mensajes_antes before insert or update on public.mensajes
  for each row execute function private.trg_mensajes_antes();

-- ---------- reseñas ----------
create function private.trg_resenas_antes() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if not private.resena_permitida(new.pedido_id, new.cliente_id, new.profesional_id) then
      raise exception 'RESENA_NO_PERMITIDA' using errcode = '42501'; end if;
    new.respuesta_pro := null; new.visible := true;
  elsif private.es_rol_api() and not private.es_admin() then
    -- El profesional solo puede escribir su respuesta.
    if new.calificacion is distinct from old.calificacion or new.comentario is distinct from old.comentario
       or new.pedido_id is distinct from old.pedido_id or new.cliente_id is distinct from old.cliente_id
       or new.profesional_id is distinct from old.profesional_id or new.visible is distinct from old.visible then
      raise exception 'COLUMNA_PROTEGIDA: resena' using errcode = '42501'; end if;
  end if;
  return new;
end $$;
create trigger resenas_antes before insert or update on public.resenas
  for each row execute function private.trg_resenas_antes();

-- ---------- reclamos ----------
create function private.trg_reclamos_antes() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    if private.es_rol_api() then
      new.estado := 'abierto'; new.resolucion := null; new.resuelto_por := null; new.resuelto_en := null;
    end if;
  elsif new.estado is distinct from old.estado and new.estado in ('resuelto', 'rechazado') then
    new.resuelto_por := (select auth.uid()); new.resuelto_en := now();
  end if;
  return new;
end $$;
create trigger reclamos_antes before insert or update on public.reclamos
  for each row execute function private.trg_reclamos_antes();

-- ---------- ledger inmutable ----------
create function private.trg_inmutable() returns trigger
language plpgsql as $$
begin raise exception 'LEDGER_INMUTABLE: % no permitido en %', tg_op, tg_table_name using errcode = '42501'; end $$;
create trigger movimientos_inmutable before update or delete on public.movimientos
  for each row execute function private.trg_inmutable();
create trigger movimientos_sin_truncate before truncate on public.movimientos
  for each statement execute function private.trg_inmutable();
create trigger auditoria_inmutable before update or delete on public.auditoria
  for each row execute function private.trg_inmutable();

-- Los helpers de `private` los ejecutan políticas y triggers con los permisos de quien consulta.
-- Son de solo lectura y `private` no está expuesto por la API. Las funciones que MUEVEN dinero
-- (private.mover, en la migración siguiente) NO reciben este permiso.
grant execute on all functions in schema private to anon, authenticated, service_role;
