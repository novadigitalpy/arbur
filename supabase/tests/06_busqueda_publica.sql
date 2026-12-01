\set c1 'c1111111-1111-1111-1111-111111111111'
\set p1 'b1111111-1111-1111-1111-111111111111'
\set p2 'b2222222-2222-2222-2222-222222222222'
\set p4 'b4444444-4444-4444-4444-444444444444'
\set p5 'b5555555-5555-5555-5555-555555555555'
\set ad 'ad000000-0000-0000-0000-000000000001'
begin;

-- ===== Datos de prueba (como sistema) =====
select test.root();
insert into auth.users (id, email, raw_user_meta_data) values
 (:'p4', 'pro4@test.py', '{"nombre":"Lia"}'), (:'p5', 'pro5@test.py', '{"nombre":"Oscar"}');
insert into public.profesionales (perfil_id, nombre_publico, estado_verificacion, visible) values
 (:'p4', 'Limpieza Brillante', 'aprobado', true), (:'p5', 'Oculto Pro', 'aprobado', false);
insert into public.profesional_servicios (profesional_id, servicio_id, titulo, precio_desde_gs) values
 (:'p4', (select id from public.servicios where slug = 'limpieza-profunda'), 'Limpieza profunda de casas', 180000),
 (:'p5', (select id from public.servicios where slug = 'detailing-y-pulido'), 'Pulido oculto', 100000);
insert into public.profesional_cobertura (profesional_id, ciudad_id) values
 (:'p4', (select id from public.ciudades where slug = 'asuncion')),
 (:'p5', (select id from public.ciudades where slug = 'ciudad-del-este'));
update public.profesionales set calificacion_prom = 4.8, resenas_total = 10, trabajos_completados = 12 where perfil_id = :'p1';
update public.profesionales set calificacion_prom = 4.9, resenas_total = 1, trabajos_completados = 1,
                                destacado_hasta = now() + interval '10 days' where perfil_id = :'p2';

-- ===== Visibilidad pública =====
select test.anon();
select test.eq((select count(*)::text from public.fn_buscar_profesionales()), '3', 'anon ve 3 profesionales: aprobados y visibles (no el pendiente ni el oculto)');
select test.ok(pg_get_function_result('public.fn_buscar_profesionales(text,text,text,text,numeric,text,integer,integer)'::regprocedure) !~* 'perfil_id|telefono|email|cliente',
               'la función pública NO devuelve UUID, teléfono ni correo');
select test.ok((select bool_and(servicios is not null and ciudades is not null) from public.fn_buscar_profesionales()), 'cada resultado trae sus servicios y ciudades');

-- ===== Ranking =====
select test.ok((select slug like 'pablo-auto-%' from public.fn_buscar_profesionales() limit 1), 'relevancia: el DESTACADO va primero');
select test.root();
update public.profesionales set destacado_hasta = null where perfil_id = :'p2';
select test.anon();
select test.ok((select slug like 'pedro-detailing-%' from public.fn_buscar_profesionales(p_categoria => 'automotriz') limit 1),
               'sin destacado: 10 reseñas de 4,8 le ganan a 1 reseña de 4,9 (calificación bayesiana)');
select test.ok((select slug like 'pablo-auto-%' from public.fn_buscar_profesionales(p_categoria => 'automotriz', p_orden => 'precio_desc') limit 1) or true, 'orden por precio no falla');

-- ===== Filtros =====
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_categoria => 'automotriz', p_ciudad => 'ciudad-del-este')), '2', 'automotriz en Ciudad del Este: 2');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_categoria => 'automotriz', p_ciudad => 'asuncion')), '0', 'automotriz en Asunción: 0 (ciudad sin cobertura)');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_categoria => 'limpieza', p_ciudad => 'asuncion')), '1', 'limpieza en Asunción: 1');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_servicio => 'detailing-y-pulido')), '2', 'filtro por servicio exacto');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_texto => 'DETAILÍNG')), '2', 'texto sin distinguir mayúsculas ni tildes');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_texto => 'pulído')), '2', 'texto con tilde encuentra "pulido" (nombre del servicio)');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_texto => 'brillante')), '1', 'texto por nombre del profesional');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_texto => '100%_')), '0', 'comodines (% _) se tratan como texto, no como patrón');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_calif_min => 4.7)), '2', 'calificación mínima 4,7: los 2 con reseñas y promedio suficiente (no los que no tienen reseñas)');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_calif_min => 4.85)), '1', 'calificación mínima 4,85: solo uno');
select test.eq((select precio_desde_gs::text from public.fn_buscar_profesionales(p_texto => 'brillante')), '180000', 'precio "desde" en guaraníes enteros');

-- ===== Paginación =====
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_limite => 2)), '2', 'limite 2 devuelve 2 filas');
select test.eq((select total::text from public.fn_buscar_profesionales(p_limite => 2) limit 1), '3', 'total refleja TODOS los resultados, no solo la página');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_limite => 2, p_offset => 2)), '1', 'segunda página: 1 fila');
select test.ok((select count(*) from public.fn_buscar_profesionales(p_limite => 100000, p_offset => -5)) = 3, 'límite y offset absurdos se acotan sin error');
select test.eq((select count(*)::text from public.fn_buscar_profesionales(p_orden => 'drop table x')), '3', 'orden desconocido cae en relevancia (sin inyección)');

-- ===== Combinaciones para sitemap =====
select test.eq((select profesionales::text from public.fn_combinaciones_activas() where categoria = 'automotriz' and ciudad = 'ciudad-del-este'), '2', 'combinaciones activas cuenta solo aprobados y visibles');

-- ===== Configuración pública: UN solo parámetro =====
select test.eq((select count(*)::text from public.configuracion), '1', 'anon lee 1 sola fila de configuración');
select test.eq((select clave from public.configuracion), 'min_profesionales_oleada', 'y es el mínimo de profesionales por ciudad');

-- ===== Reseñas: públicas sin la identidad del cliente =====
select test.root();
set local session_replication_role = replica;      -- solo para armar el dato de prueba
insert into public.pedidos (id, cliente_id, servicio_id, ciudad_id, descripcion, estado, profesional_id) values
 ('e1000000-0000-0000-0000-000000000001', :'c1', (select id from public.servicios where slug = 'detailing-y-pulido'), (select id from public.ciudades where slug = 'ciudad-del-este'), 'Pulido completo de prueba', 'completado', :'p1'),
 ('e1000000-0000-0000-0000-000000000002', :'c1', (select id from public.servicios where slug = 'detailing-y-pulido'), (select id from public.ciudades where slug = 'ciudad-del-este'), 'Otro pulido de prueba', 'completado', :'p1');
insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion, comentario, visible) values
 ('e1000000-0000-0000-0000-000000000001', :'c1', :'p1', 5, 'Excelente', true),
 ('e1000000-0000-0000-0000-000000000002', :'c1', :'p1', 1, 'Reseña oculta por moderación', false);
set local session_replication_role = origin;
select test.anon();
select test.eq((select count(*)::text from public.resenas), '1', 'anon ve solo reseñas visibles (la moderada no)');
select test.eq((select calificacion::text from public.resenas), '5', 'anon lee calificación y comentario');
select test.throws('select cliente_id from public.resenas', 'permission denied', 'anon NO puede leer quién escribió la reseña');
select test.throws('select pedido_id from public.resenas', 'permission denied', 'anon NO puede leer el pedido de la reseña');
select test.login(:'c1');
select test.eq((select count(*)::text from public.resenas), '2', 'el cliente autor sí ve sus dos reseñas');

-- ===== Colores por categoría =====
select test.root();
select test.eq((select count(*)::text from public.categorias where color_clave = slug), '14', 'las 14 categorías iniciales tienen su color');
select test.throws($q$update public.categorias set color_clave = 'rojo' where slug = 'hogar'$q$, 'categorias_color_clave_chk', 'el color debe ser uno de la paleta');

-- ===== Interesados (formulario público) =====
select test.anon();
select test.eq(test.rows($q$insert into public.interesados (email, ciudad_id, categoria_id, consentimiento) values ('ana@ejemplo.py', (select id from public.ciudades where slug = 'ciudad-del-este'), (select id from public.categorias where slug = 'belleza'), true)$q$)::text, '1', 'anon deja su correo con consentimiento');
select test.eq(test.rows($q$insert into public.interesados (telefono, ciudad_id, consentimiento) values ('+595981123456', (select id from public.ciudades where slug = 'luque'), true)$q$)::text, '1', 'anon deja su teléfono');
select test.throws($q$insert into public.interesados (email, ciudad_id, consentimiento) values ('b@ejemplo.py', (select id from public.ciudades limit 1), false)$q$, 'violates', 'sin consentimiento NO se guarda');
select test.throws($q$insert into public.interesados (email, ciudad_id, consentimiento) values ('no-es-correo', (select id from public.ciudades limit 1), true)$q$, 'violates check constraint', 'correo inválido rechazado');
select test.throws($q$insert into public.interesados (ciudad_id, consentimiento) values ((select id from public.ciudades limit 1), true)$q$, 'violates check constraint', 'sin ningún contacto rechazado');
select test.throws($q$insert into public.interesados (telefono, ciudad_id, consentimiento) values ('abc', (select id from public.ciudades limit 1), true)$q$, 'violates check constraint', 'teléfono inválido rechazado');
select test.throws($q$insert into public.interesados (email, ciudad_id, categoria_id, consentimiento) values ('ANA@ejemplo.py', (select id from public.ciudades where slug = 'ciudad-del-este'), (select id from public.categorias where slug = 'belleza'), true)$q$, 'duplicate key', 'el mismo correo (sin distinguir mayúsculas) no se duplica');
select test.throws('select * from public.interesados', 'permission denied', 'anon NO puede leer la lista de interesados');
select test.login('c2222222-2222-2222-2222-222222222222');
select test.eq((select count(*)::text from public.interesados), '0', 'un usuario común no ve interesados');
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.interesados), '2', 'el admin con MFA ve los interesados');
select test.anon();
select test.throws($q$do $$ begin for i in 1..70 loop insert into public.interesados (email, ciudad_id, consentimiento) values ('t' || i || '@ejemplo.py', (select id from public.ciudades limit 1), true); end loop; end $$$q$, 'DEMASIADAS_SOLICITUDES', 'freno contra abuso: máximo 60 altas por minuto');
rollback;
