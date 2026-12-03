-- M10 · Cierre del esquema anterior (hallazgos C1–C5 / H2 de la auditoría M0) y endurecimiento de funciones públicas.
-- Qué cambia:
--   1) Si existen las tablas del esquema anterior (profiles, professionals, professional_profiles, professional_services, services, categories,
--      service_requests, reviews, professional_photos) y la vista professional_profiles_public: se les ACTIVA RLS y se les QUITAN todos los permisos
--      a anon/authenticated. No se borra ningún dato ni ninguna política. Con eso se cierran: C1 (role editable), C2 (is_verified editable),
--      C3 (teléfono/WhatsApp públicos), C4 (estados y reseñas manipulables) y C5 (INSERT abierto en services).
--      El sistema nuevo no lee esas tablas: usa perfiles/profesionales/pedidos/resenas. Solo las pantallas viejas /professional/* y /[id] las usaban
--      (ya están ocultas por NEXT_PUBLIC_MOSTRAR_LEGACY). La migración de datos (supabase/legacy/migrar_datos_legacy.sql) corre con el rol dueño y no se afecta.
--   2) Si las tablas no existen (arbur-dev, proyectos nuevos), este bloque no hace nada.
--   3) private.verificar_despachador: se quita pg_sleep(0.5) (un anónimo podía mantener conexiones ocupadas llamando con secretos falsos).
--      El secreto es de >= 32 caracteres aleatorios: la fuerza bruta no es viable con o sin demora.
--   4) fn_validar_invitacion (pública): tope GLOBAL de 120 consultas por minuto (si se excede devuelve vacío, sin error). El código de invitación
--      tiene 40 bits: con este tope, adivinarlo por fuerza bruta es inviable. No se limita por IP a propósito: la app llama desde el servidor
--      y todas las personas llegarían con la misma IP.
-- Revertir: ver bloque "REVERTIR" al final.

-- ---------- 1) Cierre del esquema anterior ----------
do $$
declare t text;
begin
  foreach t in array array['profiles', 'professionals', 'professional_profiles', 'professional_services', 'services', 'categories',
                           'service_requests', 'reviews', 'professional_photos'] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('revoke all on table public.%I from public, anon, authenticated', t);
    end if;
  end loop;
  if to_regclass('public.professional_profiles_public') is not null then
    execute 'revoke all on table public.professional_profiles_public from public, anon, authenticated';
  end if;
end $$;

-- ---------- 2) Despachador: sin demora que retenga conexiones ----------
create or replace function private.verificar_despachador(p_secreto text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_secreto is null or length(p_secreto) < 32
     or not exists (select 1 from private.despachador where secreto_hash = encode(sha256(convert_to(p_secreto, 'UTF8')), 'hex')) then
    raise exception 'NO_AUTORIZADO' using errcode = '42501';
  end if;
end $$;
revoke execute on function private.verificar_despachador(text) from public, anon, authenticated;

-- ---------- 3) Tope global para consultas públicas sensibles ----------
create table private.limite_global (
  clave    text not null,
  ventana  timestamptz not null,
  n        integer not null default 0,
  primary key (clave, ventana)
);
revoke all on private.limite_global from public, anon, authenticated;

-- true = se puede seguir; false = tope superado en este minuto. Las filas viejas se limpian de vez en cuando.
create function private.dentro_del_tope(p_clave text, p_max integer) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  insert into private.limite_global (clave, ventana, n) values (p_clave, date_trunc('minute', now()), 1)
    on conflict (clave, ventana) do update set n = private.limite_global.n + 1 returning n into v_n;
  if random() < 0.02 then delete from private.limite_global where ventana < now() - interval '1 day'; end if;
  return v_n <= p_max;
end $$;
revoke execute on function private.dentro_del_tope(text, integer) from public, anon, authenticated;

drop function public.fn_validar_invitacion(text);
create function public.fn_validar_invitacion(p_codigo text)
returns table (ciudad text, categoria text) language plpgsql volatile security definer set search_path = public, pg_temp as $$
begin
  if not private.dentro_del_tope('validar_invitacion', 120) then return; end if;
  return query
  select c.nombre, k.nombre
  from public.invitaciones i
  left join public.ciudades c on c.id = i.ciudad_id
  left join public.categorias k on k.id = i.categoria_id
  where upper(trim(p_codigo)) ~ '^[A-F0-9]{10}$' and i.codigo = upper(trim(p_codigo)) and i.activa and i.usos < i.usos_max;
end $$;
revoke execute on function public.fn_validar_invitacion(text) from public;
grant execute on function public.fn_validar_invitacion(text) to anon, authenticated;

-- REVERTIR (manual):
--   - Esquema anterior: grant select, insert, update, delete on las tablas listadas a authenticated (y select a anon donde correspondía) y
--     alter table ... disable row level security solo si Dave lo autoriza (reabre C1–C5).
--   - drop function public.fn_validar_invitacion(text); recrear la versión SQL "stable" de la migración M3; drop function private.dentro_del_tope(text, integer);
--     drop table private.limite_global; restaurar private.verificar_despachador con pg_sleep(0.5) de la migración M5.
