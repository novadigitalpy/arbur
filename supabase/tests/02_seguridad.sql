\set c1 'c1111111-1111-1111-1111-111111111111'
\set c2 'c2222222-2222-2222-2222-222222222222'
\set p1 'b1111111-1111-1111-1111-111111111111'
\set p2 'b2222222-2222-2222-2222-222222222222'
\set p3 'b3333333-3333-3333-3333-333333333333'
\set ad 'ad000000-0000-0000-0000-000000000001'
begin;
create table test.ids (k text primary key, v uuid);
grant all on test.ids to public;

-- ===== Escalada de privilegios (hallazgos C1/C2 de la auditoría) =====
select test.eq((select es_admin::text from public.perfiles where id = 'c1111111-1111-1111-1111-111111111111'), 'false', 'perfil normal nace sin es_admin');
-- Alta con metadatos maliciosos: es_admin/role del registro se ignoran.
insert into auth.users (id, email, raw_user_meta_data)
values ('e1000000-0000-0000-0000-000000000001', 'hacker@test.py', '{"nombre":"Hacker","es_admin":true,"role":"admin","estado":"bloqueado"}');
select test.eq((select es_admin::text from public.perfiles where id = 'e1000000-0000-0000-0000-000000000001'), 'false', 'metadatos del registro no crean admin');

select test.login(:'c1');
select test.throws(format('update public.perfiles set es_admin = true where id = %L', :'c1'), 'permission denied', 'cliente no puede hacerse admin');
select test.throws(format('update public.perfiles set estado = ''bloqueado'' where id = %L', :'c1'), 'COLUMNA_PROTEGIDA', 'cliente no puede cambiar su estado');
select test.eq(test.rows(format('update public.perfiles set nombre = ''Hack'' where id = %L', :'c2'))::text, '0', 'cliente no puede editar el perfil de otro');
select test.eq(test.rows(format('update public.perfiles set nombre = ''Ana María'' where id = %L', :'c1'))::text, '1', 'cliente sí edita su propio perfil');
select test.eq((select count(*)::text from public.perfiles), '1', 'cliente solo ve su propio perfil');

-- Un usuario se hace profesional: no puede auto-verificarse ni inflar estadísticas.
select test.login(:'c2');
insert into public.profesionales (perfil_id, nombre_publico, estado_verificacion, calificacion_prom, resenas_total, trabajos_completados, destacado_hasta)
values (:'c2', 'Beto Pro', 'aprobado', 5, 99, 99, now() + interval '1 year');
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'c2'), 'pendiente', 'alta de profesional nace pendiente');
select test.eq((select trabajos_completados::text from public.profesionales where perfil_id = :'c2'), '0', 'estadísticas nacen en cero');
select test.ok((select destacado_hasta is null from public.profesionales where perfil_id = :'c2'), 'destacado no se auto-asigna');
select test.ok((select slug like 'beto-pro-%' from public.profesionales where perfil_id = :'c2'), 'slug generado por el sistema');
select test.throws(format('update public.profesionales set estado_verificacion = ''aprobado'' where perfil_id = %L', :'c2'), 'COLUMNA_PROTEGIDA', 'profesional no puede auto-verificarse');
select test.throws(format('update public.profesionales set trabajos_completados = 500 where perfil_id = %L', :'c2'), 'COLUMNA_PROTEGIDA', 'profesional no edita estadísticas');
select test.throws(format('update public.profesionales set destacado_hasta = now() + interval ''1 day'' where perfil_id = %L', :'c2'), 'COLUMNA_PROTEGIDA', 'profesional no se auto-destaca');
select test.eq((select count(*)::text from public.billeteras where profesional_id = :'c2'), '1', 'billetera creada automáticamente (c2)');
select test.throws(format('update public.billeteras set saldo_gs = 999999999 where profesional_id = %L', :'c2'), 'permission denied', 'nadie edita su saldo');
select test.throws(format('insert into public.movimientos (billetera_id, tipo, monto_gs, delta_saldo_gs, delta_retenido_gs, saldo_post_gs, retenido_post_gs, idempotency_key) values (%L, ''recarga'', 1, 1, 0, 1, 0, ''x'')', :'c2'), 'permission denied', 'nadie inserta movimientos');

-- ===== Visibilidad pública =====
select test.anon();
select test.eq((select count(*)::text from public.profesionales), '2', 'anon solo ve profesionales aprobados');
select test.eq((select count(*)::text from public.profesional_servicios), '2', 'anon solo ve servicios de aprobados');
select test.throws('select * from public.perfiles', 'permission denied', 'anon no lee perfiles (teléfonos)');
select test.throws('select * from public.billeteras', 'permission denied', 'anon no lee billeteras');
select test.throws('select * from public.pedidos', 'permission denied', 'anon no lee pedidos');
select test.throws(format('select public.fn_aprobar_recarga(%L)', gen_random_uuid()), 'permission denied', 'anon no ejecuta funciones de negocio');
select test.ok((select count(*) from public.categorias) >= 14, 'anon lee categorías');
select test.ok((select count(*) from public.ciudades) >= 60, 'anon lee ciudades');

-- ===== Admin: requiere MFA (aal2) =====
select test.login(:'ad', 'aal1');
select test.eq((select count(*)::text from public.perfiles), '1', 'admin SIN mfa no ve datos ajenos');
select test.throws(format('select public.fn_ajuste_admin(%L, 1000, ''prueba mfa'', ''idem-prueba-1'')', :'p1'), 'NO_AUTORIZADO', 'admin sin MFA no ajusta saldos');
select test.login(:'ad', 'aal2');
select test.ok((select count(*) from public.perfiles) >= 7, 'admin con MFA ve todos los perfiles');
select test.throws(format('update public.perfiles set es_admin = true where id = %L', :'c1'), 'permission denied', 'ni el admin asigna es_admin por la API');
update public.profesionales set estado_verificacion = 'aprobado' where perfil_id = :'p3';
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'p3'), 'aprobado', 'admin aprueba profesionales');
select test.root();
select test.ok((select count(*) from public.auditoria where accion = 'update:profesionales' and actor_id = :'ad') >= 1, 'acción de admin quedó en auditoría');
update public.profesionales set estado_verificacion = 'pendiente' where perfil_id = :'p3';

-- ===== Pedidos: campos protegidos y reglas de creación =====
select test.login(:'c1');
insert into public.pedidos (cliente_id, servicio_id, direccion_id, ciudad_id, descripcion, modo, estado, monto_acordado_gs, comision_gs)
values (:'c1', (select id from public.servicios where slug = 'detailing-y-pulido'), 'd1000000-0000-0000-0000-000000000001',
        (select id from public.ciudades where slug = 'asuncion'), 'Necesito pulido completo de mi auto', 'abierto', 'completado', 1000, 0)
returning id \gset ped_
insert into test.ids values ('pedido', :'ped_id');
select test.eq((select estado::text from public.pedidos where id = :'ped_id'), 'abierto', 'pedido nace abierto aunque se pida otro estado');
select test.ok((select monto_acordado_gs is null and comision_gs is null from public.pedidos where id = :'ped_id'), 'monto y comisión no los decide el cliente');
select test.eq((select ciudad_id::text from public.pedidos where id = :'ped_id'), (select id::text from public.ciudades where slug = 'ciudad-del-este'), 'la ciudad sale de la dirección, no del formulario');
select test.ok((select expira_en > now() from public.pedidos where id = :'ped_id'), 'pedido con vencimiento automático');
select test.throws(format('insert into public.pedidos (cliente_id, servicio_id, ciudad_id, descripcion) values (%L, (select id from public.servicios where slug=''detailing-y-pulido''), (select id from public.ciudades where slug=''asuncion''), ''Pedido a nombre de otro cliente'')', :'c2'), 'row-level security', 'no se crean pedidos a nombre de otro');
select test.throws(format('insert into public.pedidos (cliente_id, servicio_id, ciudad_id, descripcion, modo, profesional_id) values (%L, (select id from public.servicios where slug=''detailing-y-pulido''), (select id from public.ciudades where slug=''asuncion''), ''Contrato directo a un pendiente'', ''directo'', %L)', :'c1', :'c2'), 'PROFESIONAL_NO_DISPONIBLE', 'no se contrata a un profesional no aprobado');
select test.throws(format('insert into public.pedidos (cliente_id, servicio_id, ciudad_id, descripcion, fotos) values (%L, (select id from public.servicios where slug=''detailing-y-pulido''), (select id from public.ciudades where slug=''asuncion''), ''Foto que no es mía'', array[%L])', :'c1', :'c2' || '/foto.jpg'), 'RUTA_INVALIDA', 'no se referencian archivos ajenos');
select test.throws(format('update public.pedidos set estado = ''completado'' where id = %L', :'ped_id'), 'permission denied', 'cliente no cambia estado a mano');
select test.throws(format('update public.pedidos set monto_acordado_gs = 1 where id = %L', :'ped_id'), 'permission denied', 'cliente no toca montos');
select test.throws(format('delete from public.pedidos where id = %L', :'ped_id'), 'permission denied', 'nadie borra pedidos');
select test.login(:'p1');
select test.throws(format('insert into public.pedidos (cliente_id, servicio_id, ciudad_id, descripcion, modo, profesional_id) values (%L, (select id from public.servicios where slug=''detailing-y-pulido''), (select id from public.ciudades where slug=''asuncion''), ''Me contrato a mi mismo'', ''directo'', %L)', :'p1', :'p1'), 'AUTOCONTRATACION', 'no se puede auto-contratar');

-- ===== Quién ve el pedido abierto =====
select test.login(:'p1');
select test.eq((select count(*)::text from public.pedidos where id = :'ped_id'), '1', 'profesional aprobado de la zona ve el pedido abierto');
select test.login(:'p3');   -- pendiente: no ve nada
select test.eq((select count(*)::text from public.pedidos where id = :'ped_id'), '0', 'profesional pendiente no ve pedidos');
select test.login(:'c2');
select test.eq((select count(*)::text from public.pedidos where id = :'ped_id'), '0', 'otro cliente no ve el pedido');
select test.login(:'p1');
select test.eq((select count(*)::text from public.direcciones), '0', 'profesional NO ve la dirección exacta antes de aceptar');
select test.eq((select count(*)::text from public.perfiles where id = :'c1'), '0', 'profesional NO ve el teléfono del cliente antes de aceptar');

-- ===== Cotizar exige saldo (billetera prepago) =====
select test.throws(format('select public.fn_enviar_cotizacion(%L, 400000, ''Hago el trabajo'')', :'ped_id'), 'SALDO_INSUFICIENTE', 'sin saldo no se cotiza');
select test.root();
select public.fn_solicitar_recarga(1, 'x', 'x', null, null) where false;   -- (la firma existe)
update public.billeteras set saldo_gs = 100000 where profesional_id in (:'p1', :'p2');   -- fondeo directo solo para esta prueba
select test.login(:'p3');
select test.throws(format('select public.fn_enviar_cotizacion(%L, 400000)', :'ped_id'), 'PROFESIONAL_NO_APROBADO', 'pendiente no cotiza');
select test.login(:'p1');
select public.fn_enviar_cotizacion(:'ped_id', 400000, 'Hago el trabajo') as cot1 \gset
select test.throws(format('select public.fn_enviar_cotizacion(%L, 390000)', :'ped_id'), 'COTIZACION_YA_ENVIADA', 'una sola cotización activa por profesional');
select test.eq((select estado::text from public.pedidos where id = :'ped_id'), 'con_cotizaciones', 'pedido pasa a con_cotizaciones');
select test.eq((select comision_estimada_gs::text from public.cotizaciones where id = :'cot1'), '40000', 'comisión estimada 10 % de 400.000 = 40.000');
select test.login(:'p2');
select public.fn_enviar_cotizacion(:'ped_id', 380000, 'Mejor precio') as cot2 \gset
select test.eq((select count(*)::text from public.cotizaciones), '1', 'un profesional ve solo su cotización');
select test.login(:'c1');
select test.eq((select count(*)::text from public.cotizaciones), '2', 'el cliente ve todas las cotizaciones de su pedido');
select test.login(:'c2');
select test.eq((select count(*)::text from public.cotizaciones), '0', 'otro cliente no ve cotizaciones ajenas');
select test.throws(format('select public.fn_aceptar_cotizacion(%L)', :'cot1'), 'NO_AUTORIZADO', 'otro cliente no puede aceptar');

-- ===== Chat: anti-fuga antes de aceptar =====
select test.login(:'p1');
select test.throws(format('insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (%L, %L, %L, ''Escribime al 0981 123 456'')', :'ped_id', :'p1', :'p1'), 'CONTACTO_BLOQUEADO', 'bloquea teléfono con espacios');
select test.throws(format('insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (%L, %L, %L, ''mi numero 0981123456'')', :'ped_id', :'p1', :'p1'), 'CONTACTO_BLOQUEADO', 'bloquea teléfono pegado');
select test.throws(format('insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (%L, %L, %L, ''hablame por wasap'')', :'ped_id', :'p1', :'p1'), 'CONTACTO_BLOQUEADO', 'bloquea "wasap"');
select test.throws(format('insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (%L, %L, %L, ''juan.perez@gmail.com'')', :'ped_id', :'p1', :'p1'), 'CONTACTO_BLOQUEADO', 'bloquea correo');
select test.throws(format('insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (%L, %L, %L, ''mirá https://wa.me/595981123456'')', :'ped_id', :'p1', :'p1'), 'CONTACTO_BLOQUEADO', 'bloquea links');
insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (:'ped_id', :'p1', :'p1', 'Puedo hacerlo por 1.500.000 Gs. el sábado, incluye pulido');
insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (:'ped_id', :'p1', :'p1', 'El valor es 450000 y son 3 horas');
select test.ok(true, 'montos en Gs. NO se confunden con teléfonos');
select test.throws(format('insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (%L, %L, %L, ''hola'')', :'ped_id', :'p1', :'p2'), 'EMISOR_INVALIDO', 'no se suplanta al emisor');
select test.login(:'p3');
select test.throws(format('insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (%L, %L, %L, ''hola'')', :'ped_id', :'p3', :'p3'), 'HILO_INVALIDO', 'quien no cotizó no entra al chat');
select test.login(:'c2');
select test.throws(format('insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (%L, %L, %L, ''intruso'')', :'ped_id', :'p1', :'c2'), 'EMISOR_INVALIDO', 'un extraño no escribe en el chat');
select test.eq((select count(*)::text from public.mensajes), '0', 'un extraño no lee el chat');
select test.login(:'p2');
select test.eq((select count(*)::text from public.mensajes), '0', 'la competencia no lee el chat de otro cotizante');

-- ===== Aceptar libera contacto SOLO al elegido =====
select test.login(:'c1');
select public.fn_aceptar_cotizacion(:'cot1');
select test.login(:'p1');
select test.eq((select count(*)::text from public.direcciones), '1', 'tras aceptar, el elegido ve la dirección exacta');
select test.eq((select telefono from public.perfiles where id = :'c1'), '0981111111', 'tras aceptar, el elegido ve el teléfono');
select test.login(:'p2');
select test.eq((select count(*)::text from public.direcciones), '0', 'el no elegido NO ve la dirección');
select test.eq((select count(*)::text from public.perfiles where id = :'c1'), '0', 'el no elegido NO ve el teléfono');
select test.eq((select count(*)::text from public.pedidos where id = :'ped_id'), '0', 'el no elegido deja de ver el pedido');
select test.login(:'c1');
select test.eq((select telefono from public.perfiles where id = :'p1'), '0983111111', 'el cliente ve el teléfono del profesional elegido');
select test.eq((select count(*)::text from public.perfiles where id = :'p2'), '0', 'el cliente no ve datos de los no elegidos');
select test.login(:'p1');
insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values (:'ped_id', :'p1', :'p1', 'Listo, te escribo al 0983 111 111');
select test.ok(true, 'después de aceptar se puede compartir contacto');

-- ===== Reseñas: solo con pedido completado =====
select test.login(:'c1');
select test.throws(format('insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion) values (%L, %L, %L, 5)', :'ped_id', :'c1', :'p1'), 'RESENA_NO_PERMITIDA', 'no se reseña un trabajo sin completar');

-- ===== Storage privado =====
select test.root();
insert into storage.objects (bucket_id, name, owner) values
  ('verificaciones', :'p1' || '/cedula.jpg', :'p1'), ('comprobantes', :'p1' || '/pago.jpg', :'p1');
select test.login(:'p1');
select test.eq((select count(*)::text from storage.objects where bucket_id = 'verificaciones'), '1', 'dueño ve su cédula');
select test.login(:'p2');
select test.eq((select count(*)::text from storage.objects where bucket_id in ('verificaciones','comprobantes')), '0', 'otro profesional NO ve documentos ajenos');
select test.throws(format('insert into storage.objects (bucket_id, name) values (''verificaciones'', %L)', :'p1' || '/falsa.jpg'), 'row-level security', 'no se sube a la carpeta de otro');
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from storage.objects where bucket_id in ('verificaciones','comprobantes')), '2', 'admin con MFA ve documentos para verificar');
select test.anon();
select test.eq((select count(*)::text from storage.objects where bucket_id in ('verificaciones','comprobantes','pedidos-adjuntos')), '0', 'anon no ve buckets privados');
rollback;
