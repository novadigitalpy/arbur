-- Revisión automática de TODAS las funciones SECURITY DEFINER expuestas por la API (public.*):
--   1) fijan search_path; 2) las que puede ejecutar anon están en una lista cerrada; 3) todas tienen una guarda de autorización en su cuerpo
--   (rol admin con MFA, usuario activo, dueño por auth.uid(), secreto del despachador o tope global), salvo lecturas públicas aprobadas.
-- Si alguien agrega una función definer sin guarda, este test falla: obliga a decidirlo a propósito.
begin;
select test.root();

-- Lecturas públicas aprobadas (solo devuelven datos públicos por diseño y filtran adentro).
create temp table _publicas (nombre text primary key);
insert into _publicas values ('fn_buscar_profesionales'), ('fn_combinaciones_activas'), ('fn_resenas_publicas'), ('fn_resumen_resenas');

create temp table _definer as
  select p.proname, p.oid, p.prosrc,
         has_function_privilege('anon', p.oid, 'EXECUTE') as anon_ejecuta,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') as auth_ejecuta
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef;

select test.ok((select count(*) from _definer) >= 60, 'se revisan las funciones definer de public (' || (select count(*) from _definer) || ')');
select test.eq((select coalesce(string_agg(d.proname, ', '), '') from _definer d join pg_proc p on p.oid = d.oid
                where not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')),
               '', 'toda función definer pública fija search_path');
select test.eq((select coalesce(string_agg(proname, ', ' order by proname), '') from _definer
                where anon_ejecuta and proname not in ('fn_buscar_profesionales', 'fn_combinaciones_activas', 'fn_validar_invitacion', 'fn_cola_notificaciones',
                                                       'fn_cerrar_notificacion', 'fn_borrar_suscripcion', 'fn_resenas_publicas', 'fn_resumen_resenas')),
               '', 'anon solo ejecuta la lista cerrada de funciones públicas');
select test.eq((select coalesce(string_agg(proname, ', ' order by proname), '') from _definer
                where anon_ejecuta and proname in ('fn_cola_notificaciones', 'fn_cerrar_notificacion', 'fn_borrar_suscripcion') and prosrc !~ 'verificar_despachador'),
               '', 'las 3 funciones del despachador que ve anon exigen el secreto');
select test.eq((select coalesce(string_agg(proname, ', ' order by proname), '') from _definer
                where proname = 'fn_validar_invitacion' and prosrc !~ 'dentro_del_tope'),
               '', 'fn_validar_invitacion tiene tope global contra fuerza bruta');
-- Guarda obligatoria en el cuerpo de toda función definer pública que no sea una lectura pública aprobada.
select test.eq((select coalesce(string_agg(proname, ', ' order by proname), '') from _definer
                where (auth_ejecuta or anon_ejecuta)
                  and proname not in (select nombre from _publicas)
                  and prosrc !~ '(private\.es_admin\(\)|private\.uid_activo\(\)|auth\.uid\(\)|verificar_despachador|dentro_del_tope)'),
               '', 'toda función definer pública tiene guarda de autorización en su cuerpo');
-- Las que modifican dinero nunca llaman a private.mover sin pasar por una guarda de rol/dueño.
select test.eq((select coalesce(string_agg(proname, ', ' order by proname), '') from _definer
                where prosrc ~ 'private\.mover\(' and prosrc !~ '(private\.es_admin\(\)|private\.uid_activo\(\)|auth\.uid\(\))'),
               '', 'toda función que mueve dinero valida quién la llama');
-- Ninguna función definer pública se puede ejecutar por PUBLIC (solo roles concretos).
select test.eq((select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                where n.nspname = 'public' and p.prosecdef
                  and exists (select 1 from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a where a.grantee = 0 and a.privilege_type = 'EXECUTE')),
               '0', 'ninguna función definer pública es ejecutable por PUBLIC');
-- El esquema private no se expone: anon y authenticated no pueden ejecutar helpers que mueven dinero ni escriben.
select test.ok(not has_function_privilege('anon', 'private.dentro_del_tope(text, integer)', 'EXECUTE')
               and not has_function_privilege('authenticated', 'private.dentro_del_tope(text, integer)', 'EXECUTE'), 'el contador de topes no es ejecutable por la API');
select test.ok(not has_function_privilege('anon', 'private.verificar_despachador(text)', 'EXECUTE'), 'verificar_despachador no es ejecutable por la API');
select test.ok(position('pg_sleep' in (select prosrc from pg_proc where proname = 'verificar_despachador')) = 0, 'verificar_despachador ya no retiene conexiones con pg_sleep');
rollback;
