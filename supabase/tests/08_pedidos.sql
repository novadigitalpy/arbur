\set c1 'c1111111-1111-1111-1111-111111111111'
\set c2 'c2222222-2222-2222-2222-222222222222'
\set p1 'b1111111-1111-1111-1111-111111111111'
\set p2 'b2222222-2222-2222-2222-222222222222'
\set p3 'b3333333-3333-3333-3333-333333333333'
\set p6 'b6666666-6666-6666-6666-666666666666'
\set ad 'ad000000-0000-0000-0000-000000000001'
begin;

-- ===== Datos: pro en OTRA ciudad (Asunción), saldos iniciales =====
select test.root();
insert into auth.users (id, email, raw_user_meta_data) values (:'p6', 'pro6@test.py', '{"nombre":"Rosa","telefono":"0986666666"}');
insert into public.profesionales (perfil_id, nombre_publico, estado_verificacion) values (:'p6', 'Rosa Asunción', 'aprobado');
insert into public.profesional_servicios (profesional_id, servicio_id, titulo, precio_desde_gs)
  values (:'p6', (select id from public.servicios where slug = 'detailing-y-pulido'), 'Detailing Asunción', 300000);
insert into public.profesional_cobertura (profesional_id, ciudad_id) values (:'p6', (select id from public.ciudades where slug = 'asuncion'));
select private.mover(p, 'ajuste_admin', 500000, 0, null, null, 'saldo de prueba', 'k8-' || p, :'ad') from unnest(array[:'p1', :'p2', :'p6']::uuid[]) p;
select set_config('t.srv', (select id::text from public.servicios where slug = 'detailing-y-pulido'), false);
select set_config('t.cde', (select id::text from public.ciudades where slug = 'ciudad-del-este'), false);

-- ===== Crear pedido abierto =====
select test.login(:'c1');
select test.throws($$insert into public.pedidos (cliente_id, servicio_id, direccion_id, ciudad_id, descripcion) values ('c1111111-1111-1111-1111-111111111111', current_setting('t.srv')::uuid, 'd1000000-0000-0000-0000-000000000001', current_setting('t.cde')::uuid, 'Llamame al 0981 123 456 para el pulido')$$,
                   'CONTACTO_BLOQUEADO', 'el pedido no puede incluir teléfonos');
select test.throws($$insert into public.pedidos (cliente_id, servicio_id, direccion_id, ciudad_id, descripcion) values ('c1111111-1111-1111-1111-111111111111', current_setting('t.srv')::uuid, 'd1000000-0000-0000-0000-000000000001', current_setting('t.cde')::uuid, 'Escribime por whatsapp para coordinar el trabajo')$$,
                   'CONTACTO_BLOQUEADO', 'ni pedir contacto por WhatsApp');
create temp table ped as select test.nuevo_pedido(:'c1') as id;
grant all on ped to public;
select test.eq((select estado::text from public.pedidos where id = (select id from ped)), 'abierto', 'el pedido nace abierto');

-- Avisos a profesionales de la zona (no al de otra ciudad ni al pendiente)
select test.login(:'p1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'pedido_nuevo'), '1', 'p1 (zona y servicio) recibe el aviso del pedido nuevo');
select test.eq((select count(*)::text from public.pedidos), '1', 'p1 ve el pedido de su zona');
select test.eq((select count(*)::text from public.perfiles where id = :'c1'), '0', 'p1 NO ve el perfil (teléfono) del cliente antes de aceptar');
select test.eq((select count(*)::text from public.direcciones), '0', 'p1 NO ve la dirección exacta antes de aceptar');
select test.login(:'p6');
select test.eq((select count(*)::text from public.pedidos), '0', 'un profesional de otra ciudad NO ve el pedido');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'pedido_nuevo'), '0', 'ni recibe el aviso');
select test.throws($$select public.fn_enviar_cotizacion((select id from ped), 100000)$$, 'FUERA_DE_ZONA', 'y no puede cotizar (fuera de zona)');
select test.login(:'p3');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'pedido_nuevo'), '0', 'un profesional sin verificar no recibe avisos');
select test.throws($$select public.fn_enviar_cotizacion((select id from ped), 100000)$$, 'PROFESIONAL_NO_APROBADO', 'ni puede cotizar');

-- ===== Estimación de comisión =====
select test.login(:'p1');
select test.eq((select comision_gs::text from public.fn_estimar_comision(current_setting('t.srv')::uuid, 200000)), '20000', 'la estimación coincide con la comisión real (10 %)');
select test.anon();
select test.throws($$select * from public.fn_estimar_comision(current_setting('t.srv')::uuid, 200000)$$, 'permission denied', 'anónimo no estima comisiones');

-- ===== Cotizar =====
select test.login(:'p1');
select test.throws($$select public.fn_enviar_cotizacion((select id from ped), 200000, 'Llamame al 0981 111 222')$$, 'CONTACTO_BLOQUEADO', 'la cotización no puede llevar teléfonos');
select test.throws($$select public.fn_enviar_cotizacion((select id from ped), 0)$$, 'MONTO_INVALIDO', 'monto cero rechazado');
select test.throws($$select public.fn_enviar_cotizacion((select id from ped), 2000000000)$$, 'SALDO_INSUFICIENTE', 'un monto exorbitante no se puede cotizar (la comisión no alcanza el saldo)');
select public.fn_enviar_cotizacion((select id from ped), 200000, 'Incluye lavado completo y pulido.');
select test.throws($$select public.fn_enviar_cotizacion((select id from ped), 210000)$$, 'COTIZACION_YA_ENVIADA', 'una sola cotización vigente por profesional');
select test.login(:'p2');
select public.fn_enviar_cotizacion((select id from ped), 180000);
select test.login(:'c1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'cotizacion_nueva'), '2', 'el cliente recibió 2 avisos de cotización nueva');
select test.eq((select count(*)::text from public.cotizaciones), '2', 'el cliente ve las 2 cotizaciones');
select test.eq((select estado::text from public.pedidos where id = (select id from ped)), 'con_cotizaciones', 'el pedido pasa a con_cotizaciones');
select test.login(:'c2');
select test.eq((select count(*)::text from public.cotizaciones), '0', 'otro cliente NO ve cotizaciones ajenas');
select test.throws($$select public.fn_aceptar_cotizacion((select id from public.cotizaciones limit 1))$$, 'COTIZACION_NO_EXISTE', 'otro cliente no puede aceptar (ni ve la cotización)');
select test.login(:'p2');
select test.eq((select count(*)::text from public.cotizaciones), '1', 'un profesional solo ve su propia cotización');

-- ===== Aceptar: retiene comisión, libera contacto =====
select test.login(:'p1');
select set_config('t.cot1', (select id::text from public.cotizaciones where profesional_id = :'p1'), false);
select test.login(:'c1');
select public.fn_aceptar_cotizacion(current_setting('t.cot1')::uuid);
select test.eq((select estado::text from public.pedidos where id = (select id from ped)), 'aceptado', 'pedido aceptado');
select test.eq((select count(*)::text from public.cotizaciones where estado = 'rechazada'), '1', 'la otra cotización queda rechazada');
select test.eq((select telefono from public.perfiles where id = :'p1'), '0983111111', 'el cliente ve el teléfono del profesional elegido');
select test.eq((select count(*)::text from public.perfiles where id = :'p2'), '0', 'y NO el de quien no fue elegido');
select test.login(:'p1');
select test.eq((select retenido_gs::text from public.billeteras where profesional_id = :'p1'), '20000', 'se retuvo la comisión (10 % de 200.000)');
select test.eq((select telefono from public.perfiles where id = :'c1'), '0981111111', 'el profesional elegido ahora ve el teléfono del cliente');
select test.eq((select count(*)::text from public.direcciones), '1', 'y la dirección exacta');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'cotizacion_aceptada'), '1', 'recibió el aviso de aceptación');
select test.login(:'p2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'cotizacion_rechazada'), '1', 'el no elegido recibió el aviso');
select test.eq((select count(*)::text from public.direcciones), '0', 'el no elegido sigue sin ver la dirección');
select test.eq((select count(*)::text from public.perfiles where id = :'c1'), '0', 'ni el teléfono del cliente');

-- ===== Ejecución =====
select test.login(:'c1');
select test.throws($$select public.fn_iniciar_pedido((select id from ped))$$, 'NO_AUTORIZADO', 'el cliente no inicia el trabajo');
select test.throws($$select public.fn_completar_pedido((select id from ped))$$, 'ESTADO_INVALIDO', 'no se completa un pedido solo aceptado');
select test.login(:'p1');
select public.fn_iniciar_pedido((select id from ped));
select test.throws($$select public.fn_aceptar_cotizacion(current_setting('t.cot1')::uuid)$$, 'NO_AUTORIZADO', 'el profesional no puede aceptarse a sí mismo');
select public.fn_marcar_terminado((select id from ped));
select test.login(:'p2');
select test.throws($$select public.fn_marcar_terminado((select id from ped))$$, 'NO_AUTORIZADO', 'otro profesional no puede marcar terminado');
select test.login(:'c1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'trabajo_terminado'), '1', 'el cliente recibió el aviso de trabajo terminado');
select public.fn_completar_pedido((select id from ped));
select test.eq((select estado::text from public.pedidos where id = (select id from ped)), 'completado', 'el cliente confirma: completado');
select test.throws($$select public.fn_cancelar_pedido((select id from ped))$$, 'ESTADO_INVALIDO', 'un pedido completado no se cancela');
select test.login(:'p1');
select test.eq((select retenido_gs::text from public.billeteras where profesional_id = :'p1'), '0', 'la retención se convirtió en comisión cobrada');
select test.eq((select saldo_gs::text from public.billeteras where profesional_id = :'p1'), '480000', 'saldo final = 500.000 - 20.000');
select test.eq((select count(*)::text from public.pedidos_estados where pedido_id = (select id from ped)), '6', 'historial de estados completo (alta + 5 transiciones)');

-- ===== Cancelar libera la retención; saldo insuficiente al aceptar =====
select test.login(:'c1');
create temp table ped2 as select test.nuevo_pedido(:'c1') as id;
grant all on ped2 to public;
select test.login(:'p2');
select public.fn_enviar_cotizacion((select id from ped2), 300000);
select test.root();
select private.mover(:'p2', 'ajuste_admin', -(select saldo_gs from public.billeteras where profesional_id = :'p2'), 0, null, null, 'vacía billetera', 'k8-vaciar', :'ad');
select test.login(:'c1');
select test.throws($$select public.fn_aceptar_cotizacion((select id from public.cotizaciones where pedido_id = (select id from ped2)))$$, 'SALDO_INSUFICIENTE', 'sin saldo del profesional, la aceptación falla');
select test.eq((select estado::text from public.pedidos where id = (select id from ped2)), 'con_cotizaciones', 'y el pedido sigue abierto (todo se revirtió)');
select test.root();
select private.mover(:'p2', 'ajuste_admin', 100000, 0, null, null, 'recarga', 'k8-recarga', :'ad');
select test.login(:'c1');
select public.fn_aceptar_cotizacion((select id from public.cotizaciones where pedido_id = (select id from ped2)));
select test.login(:'p2');
select test.eq((select retenido_gs::text from public.billeteras where profesional_id = :'p2'), '30000', 'retuvo 10 % de 300.000');
select test.login(:'c1');
select public.fn_cancelar_pedido((select id from ped2), 'Ya no lo necesito');
select test.login(:'p2');
select test.eq((select retenido_gs::text from public.billeteras where profesional_id = :'p2'), '0', 'cancelar libera la retención');
select test.eq((select saldo_gs::text from public.billeteras where profesional_id = :'p2'), '100000', 'y el saldo vuelve completo');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'pedido_cancelado'), '1', 'el profesional recibió el aviso de cancelación');

-- ===== Pedido directo =====
select test.login(:'c1');
select test.throws($$insert into public.pedidos (cliente_id, servicio_id, direccion_id, ciudad_id, descripcion, modo, profesional_id) values ('c1111111-1111-1111-1111-111111111111', current_setting('t.srv')::uuid, 'd1000000-0000-0000-0000-000000000001', current_setting('t.cde')::uuid, 'Pulido completo para mi auto', 'directo', 'b3333333-3333-3333-3333-333333333333')$$,
                   'PROFESIONAL_NO_DISPONIBLE', 'no se puede pedir directo a un profesional sin verificar');
insert into public.pedidos (cliente_id, servicio_id, direccion_id, ciudad_id, descripcion, modo, profesional_id)
  values (:'c1', current_setting('t.srv')::uuid, 'd1000000-0000-0000-0000-000000000001', current_setting('t.cde')::uuid, 'Pulido completo para mi auto', 'directo', :'p1');
select test.login(:'p1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'pedido_directo'), '1', 'el profesional recibe el pedido directo');
select test.login(:'p2');
select test.eq((select count(*)::text from public.pedidos where modo = 'directo'), '0', 'otro profesional NO ve un pedido directo ajeno');
select test.throws($$select public.fn_enviar_cotizacion((select id from public.pedidos where modo = 'directo' limit 1), 100000)$$, 'PEDIDO_NO_EXISTE', 'ni puede cotizarlo');

-- ===== Límites =====
select test.login(:'c2');
select test.throws($q$do $$ begin for i in 1..12 loop insert into public.pedidos (cliente_id, servicio_id, ciudad_id, descripcion) values ('c2222222-2222-2222-2222-222222222222', current_setting('t.srv')::uuid, current_setting('t.cde')::uuid, 'Necesito un pulido completo número ' || i); end loop; end $$$q$,
                   'LIMITE_PEDIDOS_ABIERTOS', 'máximo 5 pedidos abiertos por cliente');
rollback;
