-- PREFLIGHT de producción: SOLO LECTURA (select). Pegalo en el SQL Editor de Supabase del proyecto de producción y guardá el resultado.
-- No lee datos personales: solo estructura y conteos.

-- 1) Tablas del esquema public y cuántas filas aproximadas tienen
select c.relname as tabla, c.relrowsecurity as rls, c.reltuples::bigint as filas_aprox
from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1;

-- 2) Conteos exactos de lo que se migra (esquema anterior)
select (select count(*) from auth.users) as usuarios,
       (select count(*) from public.profiles) as profiles,
       (select count(*) from public.professional_profiles) as professional_profiles,
       (select count(*) from public.professional_services) as professional_services,
       (select count(*) from public.categories) as categories,
       (select count(*) from public.services) as services;

-- 3) Objetos que podrían chocar con las migraciones nuevas (si devuelve filas, hay que revisarlos ANTES)
select 'tabla ya existe' as problema, c.relname as objeto from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relkind = 'r'
   and c.relname in ('perfiles','profesionales','pedidos','cotizaciones','movimientos','billeteras','resenas','reclamos','mensajes','notificaciones','auditoria','configuracion','departamentos','ciudades','categorias','servicios')
union all
select 'esquema private ya existe', nspname from pg_namespace where nspname = 'private';

-- 4) Extensiones: deben estar disponibles (pg_trgm, pg_cron) y se habilitan desde Database → Extensions
select name, default_version, installed_version from pg_available_extensions where name in ('pg_trgm', 'pg_cron', 'pgcrypto', 'unaccent', 'citext') order by 1;

-- 5) Triggers sobre auth.users (el viejo se reemplaza) y funciones expuestas del esquema anterior
select tgname as trigger, pg_get_triggerdef(oid) as definicion from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal;
select p.proname as funcion, p.prosecdef as definer from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' order by 1;

-- 6) Buckets de Storage existentes
select id, public from storage.buckets order by 1;

-- 7) Usuarios que quedarían sin teléfono/nombre y administradores existentes (la migración nunca crea administradores)
select count(*) filter (where raw_user_meta_data ->> 'full_name' is null) as sin_nombre, count(*) as total from auth.users;
