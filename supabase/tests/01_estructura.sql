begin;
-- Todas las tablas de public con RLS activo (regla no negociable 1).
select test.eq((select count(*)::text from pg_tables where schemaname = 'public' and not rowsecurity),
               '0', 'ninguna tabla de public sin RLS');

-- Ningún objeto del ledger es escribible por usuarios de la API.
select test.ok(not has_table_privilege('authenticated', 'public.billeteras', 'UPDATE'),  'authenticated no puede UPDATE billeteras');
select test.ok(not has_table_privilege('authenticated', 'public.billeteras', 'INSERT'),  'authenticated no puede INSERT billeteras');
select test.ok(not has_table_privilege('authenticated', 'public.movimientos', 'INSERT'), 'authenticated no puede INSERT movimientos');
select test.ok(not has_table_privilege('authenticated', 'public.movimientos', 'DELETE'), 'authenticated no puede DELETE movimientos');
select test.ok(not has_table_privilege('authenticated', 'public.recargas', 'INSERT'),    'authenticated no puede INSERT recargas');
select test.ok(not has_table_privilege('authenticated', 'public.cotizaciones', 'INSERT'),'authenticated no puede INSERT cotizaciones');
select test.ok(not has_table_privilege('authenticated', 'public.pedidos', 'UPDATE'),     'authenticated no puede UPDATE pedidos');
select test.ok(not has_column_privilege('authenticated', 'public.perfiles', 'es_admin', 'UPDATE'), 'es_admin no es actualizable por la API');
select test.ok(not has_table_privilege('anon', 'public.perfiles', 'SELECT'), 'anon no lee perfiles');
select test.ok(not has_table_privilege('anon', 'public.billeteras', 'SELECT'), 'anon no lee billeteras');
select test.ok(not has_table_privilege('anon', 'public.pedidos', 'SELECT'), 'anon no lee pedidos');

-- Toda función SECURITY DEFINER fija search_path y nada se ejecuta como PUBLIC/anon.
-- TODA función de public/private (definer o no) fija search_path: es lo que mide el advisor
-- `function_search_path_mutable` de Supabase (antes solo se revisaban las SECURITY DEFINER).
select test.eq((select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname in ('public', 'private')
                   and not exists (select 1 from unnest(p.proconfig) c where c like 'search_path=%')),
               '0', 'toda función de public/private fija search_path');
select test.eq((select count(*)::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                 where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')
                   and p.proname not in ('fn_buscar_profesionales', 'fn_combinaciones_activas', 'fn_validar_invitacion', 'fn_cola_notificaciones', 'fn_cerrar_notificacion', 'fn_borrar_suscripcion', 'fn_resenas_publicas', 'fn_resumen_resenas')),   -- únicas funciones públicas (M2), de solo lectura
               '0', 'anon solo ejecuta solo las funciones públicas permitidas (búsqueda, combinaciones, invitación y las 3 del despachador, protegidas por secreto)');
select test.ok(not has_function_privilege('authenticated', 'private.mover(uuid, public.tipo_movimiento, bigint, bigint, uuid, uuid, text, text, uuid)', 'EXECUTE'),
               'authenticated no puede ejecutar private.mover');
select test.ok(not has_function_privilege('authenticated', 'private.completar(uuid, uuid, boolean)', 'EXECUTE'),
               'authenticated no puede ejecutar private.completar');

-- Datos de referencia.
select test.eq((select count(*)::text from public.departamentos), '18', '17 departamentos + Capital');
select test.ok((select count(*) from public.ciudades) >= 60, 'ciudades principales cargadas');
select test.eq((select count(*)::text from public.comisiones_config where categoria_id is null and porcentaje = 10), '1', 'comisión global 10 %');
select test.eq((select count(*)::text from public.planes), '2', 'planes iniciales');
rollback;
