\set c1 'c1111111-1111-1111-1111-111111111111'
\set c2 'c2222222-2222-2222-2222-222222222222'
\set p1 'b1111111-1111-1111-1111-111111111111'
\set p2 'b2222222-2222-2222-2222-222222222222'
\set ad 'ad000000-0000-0000-0000-000000000001'
begin;

select test.root();
-- Ayudantes de prueba: llevan un pedido de c1 con p1 hasta "aceptado" o "completado".
create function test.aceptado(p_pro uuid, p_monto bigint) returns uuid language plpgsql as $$
declare v uuid; c uuid;
begin
  perform test.login('c1111111-1111-1111-1111-111111111111'); v := test.nuevo_pedido('c1111111-1111-1111-1111-111111111111');
  perform test.login(p_pro); c := public.fn_enviar_cotizacion(v, p_monto);
  perform test.login('c1111111-1111-1111-1111-111111111111'); perform public.fn_aceptar_cotizacion(c);
  return v;
end $$;
create function test.completado(p_pro uuid, p_monto bigint) returns uuid language plpgsql as $$
declare v uuid;
begin
  v := test.aceptado(p_pro, p_monto);
  perform test.login(p_pro); perform public.fn_iniciar_pedido(v); perform public.fn_marcar_terminado(v);
  perform test.login('c1111111-1111-1111-1111-111111111111'); perform public.fn_completar_pedido(v);
  return v;
end $$;
grant execute on function test.aceptado(uuid, bigint), test.completado(uuid, bigint) to public;
update public.configuracion set valor = '100' where clave = 'max_pedidos_por_dia';
select private.mover(p, 'ajuste_admin', 500000, 0, null, null, 'saldo de prueba', 'k11-' || p, :'ad') from unnest(array[:'p1', :'p2']::uuid[]) p;

-- ===== Chequeos de salud =====
select test.root();
update public.configuracion set valor = 'true' where clave = 'alertas_sistema_activas';
select test.eq(private.ejecutar_chequeos()::text, '0', 'sin problemas, ningún chequeo falla');
select test.login(:'c1');
select test.eq((select count(*)::text from public.fn_estado_sistema()), '0', 'un cliente no ve el estado del sistema');
select test.throws('select public.fn_chequear_ahora()', 'NO_AUTORIZADO', 'ni lo ejecuta');
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.fn_estado_sistema()), '4', 'el administrador ve los 4 chequeos');
select test.ok((select bool_and(ok) from public.fn_estado_sistema()), 'todos en verde');
-- Se corrompe a propósito el saldo de una billetera (como dueño): el libro debe detectarlo y avisar
select test.root();
update public.billeteras set saldo_gs = saldo_gs + 777 where profesional_id = :'p1';
select test.eq(private.ejecutar_chequeos()::text, '1', 'una diferencia entre saldo y movimientos se detecta');
select test.login(:'ad', 'aal2');
select test.eq((select ok::text from public.fn_estado_sistema() where clave = 'libro'), 'false', 'el chequeo del libro queda en rojo');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'alerta_sistema'), '1', 'el administrador recibe la alerta');
select test.root();
select private.ejecutar_chequeos();
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'alerta_sistema'), '1', 'la misma alerta no se repite durante 6 horas');
select test.root();
update public.billeteras set saldo_gs = saldo_gs - 777 where profesional_id = :'p1';
select test.eq(private.ejecutar_chequeos()::text, '0', 'corregida la diferencia, vuelve a verde');
-- Recarga atrasada
insert into public.recargas (profesional_id, monto_gs, metodo, ref_externa, comprobante_path, estado, creado_en)
  values (:'p1', 100000, 'transferencia', 'ATRASADA-1', :'p1' || '/comprobante-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa.jpg', 'pendiente', now() - interval '30 hours');
select test.eq(private.ejecutar_chequeos()::text, '1', 'una recarga pendiente más allá de la meta se marca');
update public.configuracion set valor = 'false' where clave = 'alertas_sistema_activas';
delete from public.notificaciones where tipo = 'alerta_sistema';
select private.ejecutar_chequeos();
select test.eq((select count(*)::text from public.notificaciones where tipo = 'alerta_sistema'), '0', 'con las alertas apagadas se registra pero no se avisa');

-- ===== Archivado de auditoría =====
select test.root();
insert into public.auditoria (actor_id, accion, entidad, entidad_id, creado_en) values (:'ad', 'prueba_vieja', 'perfiles', 'x', now() - interval '3 years'), (:'ad', 'prueba_vieja', 'perfiles', 'y', now() - interval '2 years 1 month');
select test.throws($$delete from public.auditoria where accion = 'prueba_vieja'$$, 'LEDGER_INMUTABLE', 'ni el dueño borra auditoría por fuera del procedimiento');
select test.login(:'c1');
select test.throws($$select public.fn_archivar_auditoria(now() - interval '3 years')$$, 'NO_AUTORIZADO', 'un cliente no archiva');
select test.login(:'ad', 'aal2');
select test.throws($$select public.fn_archivar_auditoria(now() - interval '1 year')$$, 'RETENCION_NO_CUMPLIDA', 'no se archiva nada más nuevo que 2 años');
select test.eq(public.fn_archivar_auditoria(now() - interval '2 years')::text, '2', 'se archivan las filas con más de 2 años');
select test.root();
select test.eq((select count(*)::text from public.auditoria where accion = 'prueba_vieja'), '0', 'ya no están en la auditoría en línea');
select test.eq((select count(*)::text from public.auditoria_archivo where accion = 'prueba_vieja'), '2', 'quedaron en el archivo');
select test.eq((select count(*)::text from public.auditoria where accion = 'archivar_auditoria'), '1', 'y el archivado mismo quedó auditado');
select test.throws($$update public.auditoria_archivo set accion = 'x'$$, 'LEDGER_INMUTABLE', 'el archivo también es inmutable');
select test.login(:'c1');
select test.throws($$delete from public.auditoria$$, 'permission denied', 'la API no borra auditoría');

-- ===== Mis datos y baja =====
select test.login(:'c1');
select test.eq((public.fn_exportar_mis_datos() -> 'perfil' ->> 'id'), :'c1', 'cada persona exporta sus propios datos');
select test.ok(not (public.fn_exportar_mis_datos() -> 'perfil' ? 'es_admin'), 'la exportación no incluye marcas internas de administración');
select test.ok((public.fn_exportar_mis_datos() ->> 'correo') is not null, 'incluye su correo');
select public.fn_solicitar_baja('Ya no uso la plataforma') as sol \gset
select test.throws($$select public.fn_solicitar_baja('otra vez')$$, 'SOLICITUD_YA_ABIERTA', 'una sola solicitud abierta');
select test.login(:'c2');
select test.eq((select count(*)::text from public.solicitudes_privacidad), '0', 'otra persona no ve la solicitud');
select test.throws(format('select public.fn_atender_solicitud(%L, %L)', :'sol', 'intento sin permiso de nadie'), 'NO_AUTORIZADO', 'ni la atiende');
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'solicitud_privacidad'), '1', 'el administrador recibe el aviso');
select test.throws(format('select public.fn_atender_solicitud(%L, %L)', :'sol', 'corto'), 'RESOLUCION_REQUERIDA', 'atender exige explicar');
select public.fn_atender_solicitud(:'sol', 'Se informó a la persona qué datos se conservan por obligación legal.');
select test.login(:'c1');
select test.eq((select estado from public.solicitudes_privacidad where id = :'sol'), 'atendida', 'la persona ve que fue atendida');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'solicitud_atendida'), '1', 'y recibe el aviso');
select test.login(:'ad', 'aal2');
select test.throws($$select public.fn_solicitar_baja()$$, 'ES_ADMINISTRADOR', 'un administrador no se da de baja por este camino');
select test.root();
select test.eq((select valor::text from public.configuracion where clave = 'min_profesionales_oleada'), '5', 'mínimo de profesionales para promocionar una ciudad: 5');
rollback;
