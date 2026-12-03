-- VERIFICACIÓN POSTERIOR: falla (con error) si algo no está como debe. Solo lectura.
-- Uso: psql "$URL" -v ON_ERROR_STOP=1 -f scripts/ensayo/verificar-post.sql
\set ON_ERROR_STOP on
create temp table _r (ok boolean, texto text);
create function pg_temp.chk(p_ok boolean, p_texto text) returns void language plpgsql as $$
begin insert into _r values (coalesce(p_ok, false), p_texto); end $$;

-- Estructura y seguridad
select pg_temp.chk(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
    and c.relname not in ('profiles','professionals','professional_profiles','professional_services','services','categories','service_requests','reviews','professional_photos')),
  'todas las tablas nuevas tienen RLS (las del esquema anterior se excluyen)');
select pg_temp.chk(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'private')
  and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')), 'toda función de public/private fija search_path');
select pg_temp.chk(not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')
  and p.proname not in ('fn_buscar_profesionales','fn_combinaciones_activas','fn_validar_invitacion','fn_cola_notificaciones','fn_cerrar_notificacion','fn_borrar_suscripcion','fn_resenas_publicas','fn_resumen_resenas')),
  'anónimo solo ejecuta las funciones públicas permitidas');
select pg_temp.chk(not has_function_privilege('authenticated', 'private.mover(uuid, public.tipo_movimiento, bigint, bigint, uuid, uuid, text, text, uuid)', 'EXECUTE'), 'la API no puede mover dinero (private.mover)');
select pg_temp.chk(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'
  and (has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete')) and c.relname <> 'interesados'
  and c.relname not in ('profiles','professionals','professional_profiles','professional_services','services','categories','service_requests','reviews','professional_photos')),
  'anónimo solo escribe en "interesados"');

-- Datos de arranque
select pg_temp.chk((select count(*) from public.configuracion) >= 30, 'parámetros cargados (' || (select count(*) from public.configuracion) || ')');
select pg_temp.chk((select count(*) from public.departamentos) >= 18, 'departamentos cargados');
select pg_temp.chk((select count(*) from public.categorias) >= 5 and (select count(*) from public.servicios) >= 5, 'categorías y servicios cargados');
select pg_temp.chk((select count(*) from public.plantillas_notificacion) >= 30, 'plantillas de avisos cargadas');
select pg_temp.chk((select count(*) from public.comisiones_config where categoria_id is null) >= 1, 'comisión global definida');
select pg_temp.chk((select count(*) from storage.buckets where id in ('avatares','trabajos') and public) = 2
  and (select count(*) from storage.buckets where id in ('pedidos-adjuntos','verificaciones','comprobantes','reclamos') and not public) = 4, 'buckets: 2 públicos y 4 privados');
create function pg_temp.n_cron() returns integer language plpgsql as $$ declare n integer; begin
  if to_regnamespace('cron') is null then return 999; end if;
  execute $q$select count(*)::int from cron.job where jobname like 'arbur-%'$q$ into n; return n; end $$;
select pg_temp.chk(pg_temp.n_cron() >= 5, 'tareas programadas (pg_cron) creadas, o pg_cron no disponible (en producción debe estar habilitado)');

-- Migración de datos
select pg_temp.chk((select count(*) from public.perfiles) = (select count(*) from auth.users), 'cada usuario tiene su perfil');
select pg_temp.chk((select count(*) from public.perfiles where es_admin) = 0, 'la migración NO creó administradores (se asigna aparte, con MFA)');
select pg_temp.chk(not exists (select 1 from public.profesionales where estado_verificacion <> 'pendiente'), 'todo profesional migrado queda pendiente de verificación');
select pg_temp.chk((select count(*) from public.profesionales) = (select count(distinct pp.user_id) from public.professional_profiles pp join public.perfiles p on p.id = pp.user_id), 'cada perfil profesional anterior tiene su profesional nuevo (sin duplicar)');
select pg_temp.chk((select count(*) from public.profesionales) = (select count(*) from public.billeteras), 'cada profesional tiene su billetera');
select pg_temp.chk((select coalesce(sum(saldo_gs), 0) + coalesce(sum(retenido_gs), 0) from public.billeteras) = 0, 'las billeteras migradas arrancan en cero');
select pg_temp.chk((select count(*) from public.movimientos) = 0, 'el libro de movimientos arranca vacío');
select pg_temp.chk((select count(*) from public.billeteras b left join (select billetera_id, sum(delta_saldo_gs) s, sum(delta_retenido_gs) r from public.movimientos group by billetera_id) m on m.billetera_id = b.profesional_id
  where b.saldo_gs <> coalesce(m.s, 0) or b.retenido_gs <> coalesce(m.r, 0)) = 0, 'control de integridad del libro: sin diferencias');
select pg_temp.chk((select count(*) from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal and tgname = 'trg_nuevo_usuario') = 1
  and not exists (select 1 from pg_trigger where tgrelid = 'auth.users'::regclass and not tgisinternal and tgname = 'on_auth_user_created'), 'alta de usuarios: solo el trigger nuevo (el del esquema anterior ya no corre)');
select pg_temp.chk(not has_function_privilege('authenticated', 'public.handle_new_user()', 'EXECUTE') , 'la función vieja de alta no es ejecutable por la API') ;


-- Cierre del esquema anterior (C1–C5 / H2): si las tablas viejas existen, nadie de la API puede tocarlas y todas tienen RLS
select pg_temp.chk(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v') and c.relname in ('profiles','professionals','professional_profiles','professional_services','services','categories','service_requests','reviews','professional_photos','professional_profiles_public')
    and (has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE'))),
  'esquema anterior cerrado: anon y authenticated sin permisos (C1–C5)');
-- Permisos POR COLUMNA: has_table_privilege no los ve (un GRANT SELECT(columna) deja leer esa columna aunque la tabla figure cerrada).
-- has_any_column_privilege es verdadero si hay permiso a nivel de tabla O de alguna columna. Se cubren también las vistas.
select pg_temp.chk(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v') and c.relname in ('profiles','professionals','professional_profiles','professional_services','services','categories','service_requests','reviews','professional_photos','professional_profiles_public')
    and (has_any_column_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES') or has_any_column_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES'))),
  'esquema anterior cerrado también por columna: ningún permiso de columna para anon/authenticated (C1–C5)');
select pg_temp.chk(not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname in ('profiles','professionals','professional_profiles','professional_services','services','categories','service_requests','reviews','professional_photos')),
  'esquema anterior con RLS activo');
-- Storage
select pg_temp.chk((select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects') >= 13, 'políticas de Storage presentes (' || (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects') || ')');
select pg_temp.chk((select count(*) from storage.buckets where id in ('avatares','trabajos','pedidos-adjuntos','verificaciones','comprobantes','reclamos') and file_size_limit is not null and allowed_mime_types is not null) = 6, 'los 6 buckets tienen límite de tamaño y tipos permitidos');
-- Operación y límites
select pg_temp.chk(to_regprocedure('private.ejecutar_chequeos()') is not null and (select valor::text from public.configuracion where clave = 'alertas_sistema_activas') = 'true', 'chequeos del sistema presentes y con alertas activas');
select pg_temp.chk((select valor::text from public.configuracion where clave = 'min_profesionales_oleada') = '5', 'mínimo de profesionales por oleada = 5');
select pg_temp.chk((select prosrc from pg_proc where proname = 'fn_validar_invitacion' and pronamespace = 'public'::regnamespace) ~ 'dentro_del_tope', 'la validación pública de invitaciones tiene tope global');
select pg_temp.chk((select prosrc from pg_proc where proname = 'verificar_despachador' and pronamespace = 'private'::regnamespace) !~ 'pg_sleep', 'el verificador del despachador no retiene conexiones');
select pg_temp.chk(not has_table_privilege('anon', 'public.admin_codigos_respaldo', 'SELECT') and not has_table_privilege('authenticated', 'public.admin_codigos_respaldo', 'SELECT'), 'los códigos de respaldo MFA no son legibles por la API');

select case when ok then 'ok   - ' else 'FALLO - ' end || texto as resultado from _r order by ok, texto;
do $$ begin if exists (select 1 from _r where not ok) then raise exception 'VERIFICACIÓN POSTERIOR CON FALLOS (ver arriba)'; end if; end $$;
