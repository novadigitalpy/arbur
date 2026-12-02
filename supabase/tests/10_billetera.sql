\set c1 'c1111111-1111-1111-1111-111111111111'
\set p1 'b1111111-1111-1111-1111-111111111111'
\set p2 'b2222222-2222-2222-2222-222222222222'
\set ad 'ad000000-0000-0000-0000-000000000001'
\set f1 '/recarga-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1.jpg'
\set f2 '/recarga-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2.jpg'
\set f3 '/recarga-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3.png'
\set f4 '/recarga-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4.pdf'
\set f5 '/recarga-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa5.jpg'
begin;

-- ===== Recargas: validaciones anti-fraude =====
select test.login(:'p1');
select test.throws(format('select public.fn_solicitar_recarga(100000, %L, %L, null, %L)', 'Efectivo en la esquina', :'p1' || :'f1', 'REF-1001'), 'METODO_REQUERIDO', 'solo métodos habilitados por el administrador');
select test.throws(format('select public.fn_solicitar_recarga(100000, %L, %L, null, %L)', 'Transferencia bancaria', :'p1' || '/cualquiera.jpg', 'REF-1001'), 'COMPROBANTE_INVALIDO', 'la ruta del comprobante debe ser la generada por la app');
select test.throws(format('select public.fn_solicitar_recarga(100000, %L, %L, null, %L)', 'Transferencia bancaria', :'p2' || :'f1', 'REF-1001'), 'COMPROBANTE_INVALIDO', 'ni en la carpeta de otro');
select test.throws(format('select public.fn_solicitar_recarga(100000, %L, %L)', 'Transferencia bancaria', :'p1' || :'f1'), 'REFERENCIA_REQUERIDA', 'el número de operación es obligatorio');
select test.throws(format('select public.fn_solicitar_recarga(100000, %L, %L, null, %L)', 'Transferencia bancaria', :'p1' || :'f1', '1'), 'REFERENCIA_REQUERIDA', 'y debe tener un formato razonable');
select test.throws(format('select public.fn_solicitar_recarga(50000000, %L, %L, null, %L)', 'Transferencia bancaria', :'p1' || :'f1', 'REF-1001'), 'MONTO_MAYOR_AL_MAXIMO', 'hay un máximo por recarga');
select public.fn_solicitar_recarga(100000, 'transferencia BANCARIA', :'p1' || :'f1', 'idem-1', 'REF-1001') as r1 \gset
select test.eq((select metodo from public.recargas where id = :'r1'), 'Transferencia bancaria', 'el método se guarda con el nombre oficial');
select test.eq(public.fn_solicitar_recarga(100000, 'Transferencia bancaria', :'p1' || :'f1', 'idem-1', 'REF-1001')::text, :'r1', 'un doble toque no duplica la recarga');
select test.login(:'p2');
select test.throws(format('select public.fn_solicitar_recarga(100000, %L, %L, null, %L)', 'Transferencia bancaria', :'p2' || :'f2', 'ref-1001'), 'REFERENCIA_REPETIDA', 'el mismo número de operación no se reutiliza (ni en otra cuenta)');
select public.fn_solicitar_recarga(100000, 'Billetera móvil', :'p2' || :'f2', null, 'REF-1001') as r2 \gset
select test.ok(true, 'la misma referencia en OTRO método sí se admite');

-- Un método pausado desde el panel no admite recargas nuevas (sin borrarlo)
select test.root();
update public.configuracion set valor = (select jsonb_agg(case when m ->> 'metodo' = 'Billetera móvil' then m || '{"activo":false}'::jsonb else m end) from jsonb_array_elements(valor) m) where clave = 'recarga_cuentas';
select test.login(:'p2');
select test.throws(format('select public.fn_solicitar_recarga(100000, %L, %L, null, %L)', 'Billetera móvil', :'p2' || '/recarga-ffffffff-ffff-4fff-8fff-ffffffffffff.jpg', 'REF-9999'), 'METODO_REQUERIDO', 'un método pausado por el administrador no admite recargas');
select test.root();
update public.configuracion set valor = (select jsonb_agg(m || '{"activo":true}'::jsonb) from jsonb_array_elements(valor) m) where clave = 'recarga_cuentas';

-- Máximo de recargas pendientes
select test.login(:'p1');
select public.fn_solicitar_recarga(60000, 'Transferencia bancaria', :'p1' || :'f3', null, 'REF-1002');
select public.fn_solicitar_recarga(60000, 'Transferencia bancaria', :'p1' || :'f4', null, 'REF-1003');
select test.throws(format('select public.fn_solicitar_recarga(60000, %L, %L, null, %L)', 'Transferencia bancaria', :'p1' || :'f5', 'REF-1004'), 'DEMASIADAS_PENDIENTES', 'máximo 3 recargas pendientes por profesional');

-- Privacidad
select test.login(:'p2');
select test.eq((select count(*)::text from public.recargas), '1', 'un profesional solo ve sus propias recargas');
select test.login(:'c1');
select test.eq((select count(*)::text from public.recargas), '0', 'un cliente no ve recargas');

-- ===== Admin: avisos, aprobar, rechazar =====
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'recarga_pendiente'), '4', 'el administrador recibe un aviso por cada recarga nueva');
select test.eq((select count(*)::text from public.recargas where estado = 'pendiente'), '4', 'la cola muestra las 4 pendientes');
select public.fn_aprobar_recarga(:'r1');
select public.fn_rechazar_recarga(:'r2', 'El número de operación no figura en el extracto');
select test.login(:'p1');
select test.eq((select saldo_gs::text from public.billeteras where profesional_id = :'p1'), '100000', 'aprobada: se acreditaron 100.000 Gs.');
select test.ok((select cuerpo like '+100.000 Gs.%' from public.notificaciones where tipo = 'recarga_aprobada'), 'el profesional recibe el aviso de acreditación con el monto en Gs.');
select test.login(:'p2');
select test.eq((select motivo_rechazo from public.recargas where id = :'r2'), 'El número de operación no figura en el extracto', 'el profesional ve el motivo del rechazo');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'recarga_rechazada'), '1', 'y recibe el aviso');
select public.fn_solicitar_recarga(100000, 'Billetera móvil', :'p2' || :'f2', null, 'REF-1001');
select test.ok(true, 'tras un rechazo, la misma referencia puede volver a usarse (corregida)');

-- Los comprobantes ya presentados no se pueden borrar
select test.root();
insert into storage.buckets (id, name, public) values ('comprobantes', 'comprobantes', false) on conflict do nothing;
insert into storage.objects (bucket_id, name, owner) values ('comprobantes', :'p1' || :'f1', :'p1'), ('comprobantes', :'p1' || '/recarga-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg', :'p1');
select test.login(:'p1');
select test.eq(test.rows(format('delete from storage.objects where bucket_id = ''comprobantes'' and name = %L', :'p1' || :'f1'))::text, '0', 'el comprobante de una recarga presentada NO se puede borrar');
select test.eq(test.rows(format('delete from storage.objects where bucket_id = ''comprobantes'' and name = %L', :'p1' || '/recarga-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb.jpg'))::text, '1', 'uno que nunca se presentó sí se puede borrar');

-- ===== Saldo bajo =====
select test.root();
select private.mover(:'p2', 'ajuste_admin', 30000, 0, null, null, 'saldo de prueba', 'k10-p2', :'ad');
select private.mover(:'p2', 'ajuste_admin', -15000, 0, null, null, 'baja a 15.000', 'k10-p2-b', :'ad');
select test.login(:'p2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'saldo_bajo'), '1', 'al bajar de 20.000 Gs. se avisa del saldo bajo');
select test.root();
select private.mover(:'p2', 'ajuste_admin', -5000, 0, null, null, 'sigue bajando', 'k10-p2-c', :'ad');
select test.login(:'p2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'saldo_bajo'), '1', 'no se repite mientras siga por debajo');

-- ===== Planes =====
select test.root();
select private.mover(:'p1', 'ajuste_admin', 200000, 0, null, null, 'saldo para planes', 'k10-p1-pl', :'ad');
select test.login(:'p2');
select test.throws($$select public.fn_comprar_plan((select id from public.planes where slug = 'destacado'))$$, 'SALDO_INSUFICIENTE', 'sin saldo no se compra un plan');
select test.login(:'p1');
select public.fn_comprar_plan((select id from public.planes where slug = 'destacado'), 'plan-idem-1') as s1 \gset
select test.eq(public.fn_comprar_plan((select id from public.planes where slug = 'destacado'), 'plan-idem-1')::text, :'s1', 'comprar con la misma clave no cobra dos veces');
select test.eq((select saldo_gs::text from public.billeteras where profesional_id = :'p1'), '201000', 'se descontaron 99.000 Gs. (100.000 + 200.000 - 99.000)');
select test.anon();
select test.eq((select etiqueta from public.profesional_plan_publico where profesional_id = :'p1'), 'Destacado', 'la etiqueta del plan es pública');
select test.ok((select destacado from public.fn_buscar_profesionales(p_categoria => 'automotriz') where slug like 'pedro-%'), 'con plan, aparece como destacado en la búsqueda');
select test.login(:'p1');
select test.throws($$update public.profesional_plan_publico set etiqueta = 'Hackeado'$$, 'permission denied', 'nadie edita la etiqueta a mano');
select test.login(:'p2');
select test.throws($$insert into public.profesional_plan_publico (profesional_id, etiqueta, hasta) values ('b2222222-2222-2222-2222-222222222222', 'Pro', now() + interval '1 year')$$, 'permission denied', 'ni se la regala');

-- Vencimientos
select test.root();
update public.suscripciones set hasta = now() + interval '2 days' where profesional_id = :'p1';
update public.profesional_plan_publico set hasta = now() + interval '2 days' where profesional_id = :'p1';
select test.eq(private.avisos_planes()::text, '1', 'el proceso diario avisa de un plan que vence en 2 días');
select test.eq(private.avisos_planes()::text, '0', 'y no repite el aviso');
update public.profesional_plan_publico set hasta = now() - interval '1 day' where profesional_id = :'p1';
select private.avisos_planes();
select test.eq((select count(*)::text from public.profesional_plan_publico), '0', 'un plan vencido pierde la etiqueta pública');

-- ===== Planes (admin) =====
select test.login(:'p1');
select test.throws($$select public.fn_guardar_plan(null, 'Hack', 'hack', 1, 30, '{}'::jsonb, true)$$, 'NO_AUTORIZADO', 'un profesional no crea planes');
select test.login(:'ad', 'aal1');
select test.throws($$select public.fn_guardar_plan(null, 'Sin MFA', 'sin-mfa', 1, 30, '{}'::jsonb, true)$$, 'NO_AUTORIZADO', 'el admin sin MFA no crea planes');
select test.login(:'ad', 'aal2');
select public.fn_guardar_plan(null, 'Premium', 'premium', 299000, 30, '{"destacado":true,"etiqueta":"Premium","prioridad_avisos":true}'::jsonb, true) as pl \gset
select test.eq((select precio_gs::text from public.planes where id = :'pl'), '299000', 'el admin crea un plan');
select public.fn_guardar_plan(:'pl', 'Premium', 'premium', 250000, 30, '{"destacado":true,"etiqueta":"Premium"}'::jsonb, true);
select test.eq((select precio_gs::text from public.planes where id = :'pl'), '250000', 'y lo edita');
select test.throws($$select public.fn_guardar_plan(null, 'X', 'bad slug!', 1, 30, '{}'::jsonb, true)$$, 'NOMBRE_INVALIDO', 'nombre demasiado corto');
select test.throws($$select public.fn_guardar_plan(null, 'Plan raro', 'Bad Slug', 1000, 30, '{}'::jsonb, true)$$, 'SLUG_INVALIDO', 'slug inválido');
select test.throws($$select public.fn_guardar_plan(null, 'Plan raro', 'plan-raro', -5, 30, '{}'::jsonb, true)$$, 'PRECIO_INVALIDO', 'precio negativo');
select test.throws($$select public.fn_guardar_plan(null, 'Plan raro', 'plan-raro', 1000, 0, '{}'::jsonb, true)$$, 'DURACION_INVALIDA', 'duración inválida');
select test.throws($$select public.fn_guardar_plan(null, 'Plan raro', 'plan-raro', 1000, 30, '{"es_admin":true}'::jsonb, true)$$, 'BENEFICIOS_INVALIDOS', 'solo beneficios conocidos');
select test.ok((select count(*) >= 2 from public.auditoria where accion in ('crear_plan', 'editar_plan')), 'los cambios de planes quedan auditados');
select public.fn_guardar_plan(:'pl', 'Premium', 'premium', 250000, 30, '{"destacado":true}'::jsonb, false);
select test.login(:'p2');
select test.eq((select count(*)::text from public.planes where slug = 'premium'), '0', 'un plan apagado no se ofrece a los profesionales');

-- ===== Comisiones versionadas =====
select test.login(:'ad', 'aal2');
select test.eq((select comision_gs::text from public.fn_estimar_comision((select id from public.servicios where slug = 'detailing-y-pulido'), 200000)), '20000', 'comisión inicial: 10 % de 200.000');
-- (dentro de una misma transacción de prueba la vigencia "ahora" no avanza: se retroceden las versiones para ordenarlas)
select test.root();
update public.comisiones_config set vigente_desde = now() - interval '1 hour' where categoria_id is null;
select test.login(:'ad', 'aal2');
select public.fn_guardar_comision(null, 12.5, null, null);
select test.root();
update public.comisiones_config set vigente_desde = now() - interval '30 minutes' where porcentaje = 12.5;
select test.login(:'ad', 'aal2');
select test.eq((select comision_gs::text from public.fn_estimar_comision((select id from public.servicios where slug = 'detailing-y-pulido'), 200000)), '25000', 'el nuevo porcentaje global (12,5 %) se aplica enseguida');
select public.fn_guardar_comision('automotriz', 8, 5000, 40000);
select test.root();
update public.comisiones_config set vigente_desde = now() - interval '10 minutes' where porcentaje = 8;
select test.login(:'ad', 'aal2');
select test.eq((select comision_gs::text from public.fn_estimar_comision((select id from public.servicios where slug = 'detailing-y-pulido'), 200000)), '16000', 'la comisión de la categoría (8 %) manda sobre la global');
select test.eq((select count(*)::text from public.comisiones_config where categoria_id is null), '2', 'el historial se conserva (2 versiones globales)');
select test.throws($$select public.fn_guardar_comision(null, 80, null, null)$$, 'PORCENTAJE_INVALIDO', 'porcentaje fuera de rango');
select test.throws($$select public.fn_guardar_comision(null, 10, 50000, 1000)$$, 'LIMITES_INVALIDOS', 'mínimo mayor que el máximo');
select test.throws($$select public.fn_guardar_comision('inventada', 10, null, null)$$, 'CATEGORIA_INVALIDA', 'categoría inexistente');
select test.throws($$update public.comisiones_config set porcentaje = 99$$, 'permission denied', 'las versiones anteriores no se editan');
select test.login(:'p1');
select test.throws($$select public.fn_guardar_comision(null, 1, null, null)$$, 'NO_AUTORIZADO', 'un profesional no cambia comisiones');

-- ===== Integridad del libro y resumen =====
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.fn_verificar_ledger()), '0', 'el libro está íntegro: los movimientos suman los saldos');
select test.root();
update public.billeteras set saldo_gs = saldo_gs + 1 where profesional_id = :'p1';       -- manipulación fuera del ledger
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.fn_verificar_ledger() where profesional_id = :'p1'), '1', 'una billetera tocada a mano se detecta');
select test.ok((select (public.fn_resumen_financiero() ->> 'saldos_total_gs')::bigint > 0), 'el resumen financiero informa los saldos');
select test.ok((select public.fn_resumen_financiero() ? 'comisiones_mes_gs'), 'y las comisiones del mes');
select test.login(:'p1');
select test.eq((select count(*)::text from public.fn_verificar_ledger()), '0', 'un profesional no obtiene el informe de integridad');
select test.throws($$select public.fn_resumen_financiero()$$, 'NO_AUTORIZADO', 'ni el resumen financiero');
select test.throws($$update public.movimientos set monto_gs = 1$$, 'permission denied', 'los movimientos siguen siendo inmutables');

-- ===== Facturación: pendiente, pero preparada =====
select test.login(:'ad', 'aal2');
select test.eq((select valor ->> 'estado' from public.configuracion where clave = 'datos_fiscales'), 'pendiente', 'los datos fiscales (RUC) nacen como pendientes');
select test.eq((select valor::text from public.configuracion where clave = 'facturacion_habilitada'), 'false', 'la facturación está deshabilitada hasta tener RUC');
select public.fn_guardar_configuracion('datos_fiscales', '{"razon_social":"Arburt S.A.","ruc":"80012345-6","estado":"completo"}'::jsonb);
select test.eq((select valor ->> 'ruc' from public.configuracion where clave = 'datos_fiscales'), '80012345-6', 'el admin carga el RUC cuando lo tenga');
select test.login(:'p1');
select test.throws($$select public.fn_guardar_configuracion('datos_fiscales', '{}'::jsonb)$$, 'NO_AUTORIZADO', 'un profesional no toca los datos fiscales');
rollback;
