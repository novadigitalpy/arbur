\set c1 'c1111111-1111-1111-1111-111111111111'
\set p1 'b1111111-1111-1111-1111-111111111111'
\set p2 'b2222222-2222-2222-2222-222222222222'
\set ad 'ad000000-0000-0000-0000-000000000001'
begin;

create function test.saldo(p uuid) returns text language sql as $$
  select saldo_gs || '/' || retenido_gs from public.billeteras where profesional_id = p $$;

-- ===== A. Recarga con comprobante + aprobación del admin =====
select test.login(:'p1');
select test.throws(format('select public.fn_solicitar_recarga(1000, ''Transferencia bancaria'', %L)', :'p1' || '/recarga-123e4567-e89b-42d3-a456-426614174000.jpg'), 'MONTO_MENOR_AL_MINIMO', 'recarga bajo el mínimo');
select test.throws(format('select public.fn_solicitar_recarga(100000, ''Transferencia bancaria'', %L)', :'p2' || '/recarga-123e4567-e89b-42d3-a456-426614174000.jpg'), 'COMPROBANTE_INVALIDO', 'comprobante de otra carpeta');
select public.fn_solicitar_recarga(100000, 'Transferencia bancaria', :'p1' || '/recarga-123e4567-e89b-42d3-a456-426614174000.jpg', 'idem-recarga-1', 'REF-0001') as rec1 \gset
select test.eq(public.fn_solicitar_recarga(100000, 'Transferencia bancaria', :'p1' || '/recarga-123e4567-e89b-42d3-a456-426614174000.jpg', 'idem-recarga-1', 'REF-0001')::text, :'rec1', 'reintento de recarga no duplica');
select test.eq(test.saldo(:'p1'), '0/0', 'recarga pendiente no acredita saldo');
select test.throws(format('select public.fn_aprobar_recarga(%L)', :'rec1'), 'NO_AUTORIZADO', 'profesional no aprueba su propia recarga');
select test.login(:'ad', 'aal2');
select public.fn_aprobar_recarga(:'rec1') as mov1 \gset
select test.root();
select test.eq(test.saldo(:'p1'), '100000/0', 'recarga aprobada acredita 100.000 Gs.');
select test.login(:'ad', 'aal2');
select test.eq(public.fn_aprobar_recarga(:'rec1')::text, :'mov1', 'aprobar dos veces es idempotente');
select test.root();
select test.eq(test.saldo(:'p1'), '100000/0', 'segunda aprobación no duplica el saldo');
select test.login(:'p1');
select public.fn_solicitar_recarga(50000, 'Billetera móvil', :'p1' || '/recarga-223e4567-e89b-42d3-a456-426614174000.jpg', null, 'REF-0002') as rec2 \gset
select test.login(:'ad', 'aal2');
select test.throws(format('select public.fn_rechazar_recarga(%L, '''')', :'rec2'), 'MOTIVO_REQUERIDO', 'rechazo exige motivo');
select public.fn_rechazar_recarga(:'rec2', 'Comprobante ilegible');
select test.throws(format('select public.fn_aprobar_recarga(%L)', :'rec2'), 'ESTADO_INVALIDO', 'recarga rechazada no se aprueba después');
-- p2 recibe saldo por ajuste administrativo (motivo obligatorio, idempotente).
select test.throws(format('select public.fn_ajuste_admin(%L, 100000, ''x'', ''ajuste-p2-0001'')', :'p2'), 'MOTIVO_REQUERIDO', 'ajuste exige motivo');
select public.fn_ajuste_admin(:'p2', 100000, 'Bonificación de lanzamiento', 'ajuste-p2-0001') as aj \gset
select test.eq(public.fn_ajuste_admin(:'p2', 100000, 'Bonificación de lanzamiento', 'ajuste-p2-0001')::text, :'aj', 'ajuste idempotente');
select test.root();
select test.eq(test.saldo(:'p2'), '100000/0', 'ajuste acreditado una sola vez');

-- ===== B. Cotizar, aceptar = retener =====
select test.login(:'c1');
select test.nuevo_pedido(:'c1') as ped1 \gset
select test.login(:'p1');
select public.fn_enviar_cotizacion(:'ped1', 400000, 'Pulido y lavado completo') as cot1 \gset
select test.login(:'p2');
select public.fn_enviar_cotizacion(:'ped1', 380000, 'Mejor precio') as cot2 \gset
select test.login(:'c1');
select test.eq(public.fn_aceptar_cotizacion(:'cot1')::text, :'ped1', 'cliente acepta cotización');
select test.root();
select test.eq(test.saldo(:'p1'), '60000/40000', 'aceptar RETIENE la comisión (40.000 de 400.000)');
select test.eq(test.saldo(:'p2'), '100000/0', 'el no elegido no pierde saldo');
select test.eq((select estado::text from public.cotizaciones where id = :'cot2'), 'rechazada', 'la otra cotización se rechaza');
select test.eq((select estado::text || '|' || monto_acordado_gs || '|' || comision_gs || '|' || comision_pct from public.pedidos where id = :'ped1'),
               'aceptado|400000|40000|10.00', 'pedido congela monto y comisión');
select test.login(:'c1');
select test.eq(public.fn_aceptar_cotizacion(:'cot1')::text, :'ped1', 'reintento de aceptar no falla');
select test.root();
select test.eq(test.saldo(:'p1'), '60000/40000', 'reintento de aceptar NO retiene dos veces');
select test.login(:'c1');
select test.throws(format('select public.fn_aceptar_cotizacion(%L)', :'cot2'), 'PEDIDO_NO_ACEPTABLE', 'no se acepta una segunda cotización');
select test.throws(format('select public.fn_completar_pedido(%L)', :'ped1'), 'ESTADO_INVALIDO', 'no se completa antes de que el profesional termine');

-- ===== C. Ejecución y cobro de comisión =====
select test.login(:'p1');
select test.throws(format('select public.fn_completar_pedido(%L)', :'ped1'), 'NO_AUTORIZADO', 'el profesional no se autoconfirma el trabajo');
select public.fn_iniciar_pedido(:'ped1');
select public.fn_marcar_terminado(:'ped1');
select test.root();
select test.ok((select autoconfirma_en > now() + interval '47 hours' from public.pedidos where id = :'ped1'), 'auto-confirmación a las 48 h');
select test.eq(test.saldo(:'p1'), '60000/40000', 'terminar todavía no cobra');
select test.login(:'c1');
select public.fn_completar_pedido(:'ped1');
select public.fn_completar_pedido(:'ped1');
select test.root();
select test.eq(test.saldo(:'p1'), '60000/0', 'completar convierte la retención en comisión cobrada');
select test.eq((select count(*)::text from public.movimientos where pedido_id = :'ped1' and tipo = 'comision'), '1', 'comisión cobrada una sola vez');
select test.eq((select trabajos_completados::text from public.profesionales where perfil_id = :'p1'), '1', 'suma un trabajo completado');
select test.eq((select count(*)::text from public.pedidos_estados where pedido_id = :'ped1'), '6', 'historial completo de estados');

-- Reseña: solo del cliente, solo una, solo con pedido completado.
select test.login(:'c1');
insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion, comentario)
values (:'ped1', :'c1', :'p1', 5, 'Excelente trabajo');
select test.throws(format('insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion) values (%L, %L, %L, 1)', :'ped1', :'c1', :'p1'), 'duplicate key', 'una sola reseña por pedido');
select test.throws(format('update public.resenas set calificacion = 1 where pedido_id = %L', :'ped1'), 'permission denied', 'el cliente no edita su reseña');
select test.login(:'p1');
select public.fn_responder_resena((select id from public.resenas where pedido_id = :'ped1'), 'Gracias, un placer');
select test.throws(format('update public.resenas set calificacion = 5, comentario = ''falso'' where pedido_id = %L', :'ped1'), 'permission denied', 'el profesional no edita la calificación');
select test.eq((select respuesta_pro from public.resenas where pedido_id = :'ped1'), 'Gracias, un placer', 'el profesional responde');

-- ===== D. Cancelar = liberar la retención =====
select test.login(:'c1');
select test.nuevo_pedido(:'c1') as ped2 \gset
select test.login(:'p1');
select public.fn_enviar_cotizacion(:'ped2', 200000) as cot3 \gset
select test.login(:'c1');
select public.fn_aceptar_cotizacion(:'cot3');
select test.root();
select test.eq(test.saldo(:'p1'), '40000/20000', 'retención del segundo pedido');
select test.login(:'c1');
select public.fn_cancelar_pedido(:'ped2', 'Ya no lo necesito');
select public.fn_cancelar_pedido(:'ped2', 'Ya no lo necesito');
select test.root();
select test.eq(test.saldo(:'p1'), '60000/0', 'cancelar LIBERA la retención (idempotente)');
select test.login(:'c1');
select test.throws(format('select public.fn_completar_pedido(%L)', :'ped2'), 'ESTADO_INVALIDO', 'un pedido cancelado no se completa');
select test.root();
select test.throws(format('update public.pedidos set estado = ''abierto'' where id = %L', :'ped1'), 'TRANSICION_INVALIDA', 'completado es final');
select test.throws(format('update public.pedidos set estado = ''completado'' where id = %L', :'ped2'), 'TRANSICION_INVALIDA', 'cancelado no pasa a completado');

-- ===== E. Saldo insuficiente al aceptar: todo o nada =====
select test.login(:'c1');
select test.nuevo_pedido(:'c1') as ped3 \gset
select test.login(:'p1');
select public.fn_enviar_cotizacion(:'ped3', 100000) as cot4 \gset
select test.login(:'ad', 'aal2');
select public.fn_ajuste_admin(:'p1', -55000, 'Cobro de multa de prueba', 'ajuste-p1-neg-1');
select test.throws(format('select public.fn_ajuste_admin(%L, -999999, ''Ajuste imposible'', ''ajuste-p1-neg-2'')', :'p1'), 'SALDO_INSUFICIENTE', 'ajuste admin no deja saldo negativo');
select test.login(:'c1');
select test.throws(format('select public.fn_aceptar_cotizacion(%L)', :'cot4'), 'SALDO_INSUFICIENTE', 'sin saldo no se puede aceptar');
select test.root();
select test.eq((select estado::text from public.pedidos where id = :'ped3'), 'con_cotizaciones', 'pedido sin cambios tras el rechazo');
select test.eq((select estado::text from public.cotizaciones where id = :'cot4'), 'enviada', 'cotización intacta tras el rechazo');
select test.eq(test.saldo(:'p1'), '5000/0', 'saldo intacto tras el rechazo');
select test.login(:'ad', 'aal2');
select public.fn_ajuste_admin(:'p1', 55000, 'Devolución de multa de prueba', 'ajuste-p1-pos-1');
select test.login(:'c1');
select public.fn_aceptar_cotizacion(:'cot4');
select test.root();
select test.eq(test.saldo(:'p1'), '50000/10000', 'tras recargar, la aceptación funciona');
select test.login(:'p1');
select public.fn_cancelar_pedido(:'ped3', 'No llego a la fecha');
select test.root();
select test.eq(test.saldo(:'p1'), '60000/0', 'el profesional también puede cancelar y se libera');

-- ===== F. Comisión mínima y comisión congelada =====
select test.login(:'c1');
select test.nuevo_pedido(:'c1') as ped4 \gset
select test.login(:'p1');
select public.fn_enviar_cotizacion(:'ped4', 20000) as cot5 \gset
select test.eq((select comision_estimada_gs::text from public.cotizaciones where id = :'cot5'), '5000', 'comisión mínima de 5.000 Gs.');
select test.login(:'c1');
select public.fn_cancelar_pedido(:'ped4');
select test.eq((select estado::text from public.cotizaciones where id = :'cot5'), 'rechazada', 'cancelar rechaza cotizaciones pendientes');

select test.nuevo_pedido(:'c1') as ped5 \gset
select test.login(:'p1');
select public.fn_enviar_cotizacion(:'ped5', 100000) as cot6 \gset
select test.login(:'c1');
select public.fn_aceptar_cotizacion(:'cot6');
select test.login(:'ad', 'aal2');
insert into public.comisiones_config (porcentaje, monto_min_gs) values (15, 5000);
select test.root();
select test.eq((select comision_gs::text from public.pedidos where id = :'ped5'), '10000', 'cambiar la comisión NO altera pedidos ya aceptados');
select test.eq((select count(*)::text from public.comisiones_config where categoria_id is null), '2', 'el historial de comisiones se conserva');
select test.login(:'c1');
select test.nuevo_pedido(:'c1') as ped6 \gset
select test.login(:'p1');
select public.fn_enviar_cotizacion(:'ped6', 100000) as cot7 \gset
select test.eq((select comision_estimada_gs::text from public.cotizaciones where id = :'cot7'), '15000', 'los pedidos nuevos usan la comisión nueva (15 %)');

-- ===== G. Auto-confirmación y expiración (tareas programadas) =====
select public.fn_iniciar_pedido(:'ped5');
select public.fn_marcar_terminado(:'ped5');
select test.root();
update public.pedidos set autoconfirma_en = now() - interval '1 hour' where id = :'ped5';
select test.eq(private.autoconfirmar_pedidos()::text, '1', 'auto-confirmación procesa 1 pedido vencido');
select test.eq((select estado::text from public.pedidos where id = :'ped5'), 'completado', 'pedido sin reclamo se completa solo');
select test.eq(test.saldo(:'p1'), '50000/0', 'auto-confirmación cobra la comisión congelada (10.000)');
select test.eq(private.autoconfirmar_pedidos()::text, '0', 'segunda corrida no hace nada');
update public.pedidos set expira_en = now() - interval '1 hour' where id = :'ped6';
select test.eq(private.expirar_pedidos()::text, '1', 'expira 1 pedido sin aceptar');
select test.eq((select estado::text from public.pedidos where id = :'ped6'), 'expirado', 'pedido expirado');
select test.eq((select estado::text from public.cotizaciones where id = :'cot7'), 'expirada', 'su cotización también expira');
select test.login(:'c1');
select test.throws(format('select public.fn_aceptar_cotizacion(%L)', :'cot7'), 'PEDIDO_NO_ACEPTABLE', 'no se acepta una cotización de un pedido expirado');

-- ===== H. Planes y destacados (se pagan con la billetera) =====
select test.login(:'p1');
select test.throws(format('select public.fn_comprar_plan(%L)', (select id from public.planes where slug = 'destacado')), 'SALDO_INSUFICIENTE', 'sin saldo no se compra plan');
select test.login(:'p2');
select public.fn_comprar_plan((select id from public.planes where slug = 'destacado'), 'plan-p2-idem-1') as sus1 \gset
select test.eq(public.fn_comprar_plan((select id from public.planes where slug = 'destacado'), 'plan-p2-idem-1')::text, :'sus1', 'reintento de compra no cobra dos veces');
select test.root();
select test.eq(test.saldo(:'p2'), '1000/0', 'plan Destacado descuenta 99.000 Gs.');
select test.ok((select destacado_hasta between now() + interval '29 days' and now() + interval '31 days' from public.profesionales where perfil_id = :'p2'), 'destacado por 30 días');

-- ===== I. Reembolso =====
select test.login(:'ad', 'aal2');
select test.throws(format('select public.fn_reembolso(%L, ''x'')', :'ped1'), 'MOTIVO_REQUERIDO', 'reembolso exige motivo');
select public.fn_reembolso(:'ped1', 'Reclamo resuelto a favor del profesional');
select test.throws(format('select public.fn_reembolso(%L, ''Segundo intento'')', :'ped1'), 'YA_REEMBOLSADO', 'no se reembolsa dos veces');
select test.root();
select test.eq(test.saldo(:'p1'), '90000/0', 'reembolso devuelve la comisión (40.000)');

-- ===== J. Invariantes del libro mayor =====
select test.eq((select count(*)::text from public.billeteras b
                 where b.saldo_gs <> coalesce((select sum(delta_saldo_gs) from public.movimientos m where m.billetera_id = b.profesional_id), 0)
                    or b.retenido_gs <> coalesce((select sum(delta_retenido_gs) from public.movimientos m where m.billetera_id = b.profesional_id), 0)),
               '0', 'INVARIANTE: suma de movimientos = saldo y retenido de CADA billetera');
select test.eq((select count(*)::text from public.billeteras b
                 where row(b.saldo_gs, b.retenido_gs) is distinct from
                       (select row(saldo_post_gs, retenido_post_gs) from public.movimientos m
                         where m.billetera_id = b.profesional_id order by creado_en desc, id desc limit 1)
                   and exists (select 1 from public.movimientos m where m.billetera_id = b.profesional_id)),
               '0', 'INVARIANTE: el último saldo_post coincide con el saldo actual');
select test.eq((select count(*)::text from public.movimientos m
                 where m.saldo_post_gs < 0 or m.retenido_post_gs < 0), '0', 'ningún movimiento dejó saldo negativo');
select test.ok((select count(*) from public.auditoria where accion like 'movimiento:%') = (select count(*) from public.movimientos), 'cada movimiento de dinero tiene su auditoría');
select test.throws('update public.movimientos set monto_gs = 1', 'LEDGER_INMUTABLE', 'movimientos no se modifican (ni como superusuario)');
select test.throws('delete from public.movimientos', 'LEDGER_INMUTABLE', 'movimientos no se borran');
select test.throws('truncate public.movimientos cascade', 'LEDGER_INMUTABLE', 'movimientos no se truncan');
select test.throws('update public.auditoria set accion = ''x''', 'LEDGER_INMUTABLE', 'la auditoría es inmutable');
select test.throws(format('update public.billeteras set saldo_gs = -1 where profesional_id = %L', :'p1'), 'violates check constraint', 'constraint: saldo >= 0');
rollback;
