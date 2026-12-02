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

-- ===== Reseñas =====
select test.completado(:'p1', 100000) as pa \gset
select test.login(:'c1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'resena_pendiente'), '1', 'al completarse, el cliente recibe el aviso "¿Cómo te fue?"');
select test.login(:'c2');
select test.throws(format('insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion) values (%L, %L, %L, 5)', :'pa', :'c2', :'p1'), 'RESENA_NO_PERMITIDA', 'otro cliente no puede reseñar un trabajo ajeno');
select test.login(:'c1');
select test.throws(format('insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion, comentario) values (%L, %L, %L, 5, %L)', :'pa', :'c1', :'p1', 'Llamame al 0981 555 123'), 'CONTACTO_BLOQUEADO', 'la reseña no puede llevar teléfonos ni enlaces');
select test.aceptado(:'p1', 100000) as pb \gset
select test.login(:'c1');
select test.throws(format('insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion) values (%L, %L, %L, 5)', :'pb', :'c1', :'p1'), 'RESENA_NO_PERMITIDA', 'no se reseña un trabajo que no está completado');
insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion, comentario, mostrar_nombre) values (:'pa', :'c1', :'p1', 5, 'Excelente trabajo, muy prolijo', true);
select set_config('t.res', (select id::text from public.resenas where pedido_id = :'pa'), false);
select test.root();
select test.eq((select calificacion_prom::text || '/' || resenas_total from public.profesionales where perfil_id = :'p1'), '5.00/1', 'el promedio y el total del profesional se calculan solos');
select test.login(:'p1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'resena_nueva'), '1', 'el profesional recibe el aviso de la reseña nueva');

-- Plazo de 30 días
select test.completado(:'p1', 100000) as pc \gset
select test.root();
update public.pedidos set completado_en = now() - interval '31 days' where id = :'pc';
select test.login(:'c1');
select test.throws(format('insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion) values (%L, %L, %L, 4)', :'pc', :'c1', :'p1'), 'PLAZO_RESENA_VENCIDO', 'pasados 30 días ya no se puede reseñar');

-- Lectura pública: el nombre aparece solo si el cliente lo eligió
select test.anon();
select test.eq((select nombre_cliente from public.fn_resenas_publicas((select slug from public.profesionales where perfil_id = :'p1'))), 'Ana', 'público: se muestra el nombre de pila porque el cliente lo eligió');
select test.eq((select (public.fn_resumen_resenas((select slug from public.profesionales where perfil_id = :'p1')) ->> 'd5')), '1', 'público: la distribución por estrellas cuenta 1 reseña de 5');
select test.throws('select cliente_id from public.resenas', 'permission denied', 'anónimo no lee quién escribió la reseña');

-- Edición única dentro de 48 horas
select test.login(:'c2');
select test.throws(format('select public.fn_editar_resena(%L, 1, %L, false)', current_setting('t.res'), 'sabotaje'), 'NO_AUTORIZADO', 'otro cliente no edita la reseña');
select test.login(:'p1');
select test.throws(format('select public.fn_editar_resena(%L, 1, %L, false)', current_setting('t.res'), 'sabotaje'), 'NO_AUTORIZADO', 'el profesional no cambia la calificación');
select test.login(:'c1');
select public.fn_editar_resena(current_setting('t.res')::uuid, 4, 'Muy bueno, tardó un poco', false);
select test.root();
select test.eq((select calificacion_prom::text from public.profesionales where perfil_id = :'p1'), '4.00', 'al editar, el promedio se recalcula');
select test.login(:'c1');
select test.throws(format('select public.fn_editar_resena(%L, 5, %L, true)', current_setting('t.res'), 'otra vez'), 'EDICION_NO_PERMITIDA', 'solo se puede editar una vez');
select test.anon();
select test.ok((select nombre_cliente is null from public.fn_resenas_publicas((select slug from public.profesionales where perfil_id = :'p1'))), 'al editar eligió no mostrar su nombre: pasa a anónimo');

-- Respuesta del profesional
select test.login(:'p2');
select test.throws(format('select public.fn_responder_resena(%L, %L)', current_setting('t.res'), 'intruso'), 'NO_AUTORIZADO', 'otro profesional no responde reseñas ajenas');
select test.login(:'p1');
select test.throws(format('select public.fn_responder_resena(%L, %L)', current_setting('t.res'), 'Escribime al 0981 555 123'), 'CONTACTO_BLOQUEADO', 'la respuesta tampoco puede llevar teléfonos');
select public.fn_responder_resena(current_setting('t.res')::uuid, 'Gracias por tu confianza');
select public.fn_responder_resena(current_setting('t.res')::uuid, 'Gracias por tu confianza, un gusto');
select test.login(:'c1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'resena_respondida'), '1', 'el cliente recibe UN aviso de respuesta (la edición no repite)');
select test.root();
update public.resenas set respuesta_en = now() - interval '25 hours' where id = current_setting('t.res')::uuid;
select test.login(:'p1');
select test.throws(format('select public.fn_responder_resena(%L, %L)', current_setting('t.res'), 'cambio tardío'), 'EDICION_NO_PERMITIDA', 'la respuesta se edita solo 24 horas');

-- Denuncia y moderación
select test.login(:'p2');
select test.throws(format('select public.fn_denunciar_resena(%L, %L)', current_setting('t.res'), 'spam'), 'NO_AUTORIZADO', 'solo el profesional reseñado denuncia');
select test.login(:'p1');
select test.throws(format('select public.fn_denunciar_resena(%L, %L)', current_setting('t.res'), 'porque sí'), 'MOTIVO_INVALIDO', 'el motivo de la denuncia es de una lista');
select public.fn_denunciar_resena(current_setting('t.res')::uuid, 'no_corresponde', 'Ese trabajo lo hizo otra persona') as rep \gset
select test.throws(format('select public.fn_denunciar_resena(%L, %L)', current_setting('t.res'), 'spam'), 'DENUNCIA_YA_ABIERTA', 'una sola denuncia abierta por reseña');
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'resena_denunciada'), '1', 'el administrador recibe el aviso de la denuncia');
select test.throws(format('select public.fn_resolver_denuncia(%L, true, %L)', :'rep', 'ok'), 'MOTIVO_REQUERIDO', 'resolver exige explicar el motivo');
select public.fn_resolver_denuncia(:'rep', true, 'La reseña no corresponde al trabajo realizado');
select test.root();
select test.eq((select calificacion_prom::text || '/' || resenas_total from public.profesionales where perfil_id = :'p1'), '0.00/0', 'al ocultar la reseña el promedio y el total se actualizan');
select test.anon();
select test.eq((select count(*)::text from public.fn_resenas_publicas((select slug from public.profesionales where perfil_id = :'p1'))), '0', 'una reseña oculta desaparece del perfil público');
select test.login(:'p1');
select test.ok((select count(*) = 2 from public.notificaciones where tipo in ('resena_oculta', 'denuncia_resuelta')), 'el profesional recibe los dos avisos (oculta y denuncia resuelta)');
select test.login(:'c1');
select test.throws(format('select public.fn_moderar_resena(%L, false)', current_setting('t.res')), 'NO_AUTORIZADO', 'un cliente no modera');
select test.login(:'ad', 'aal2');
select public.fn_moderar_resena(current_setting('t.res')::uuid, false);
select test.root();
select test.eq((select calificacion_prom::text || '/' || resenas_total from public.profesionales where perfil_id = :'p1'), '4.00/1', 'al volver a mostrarla, vuelve a contar');

-- Alertas de patrones y recordatorios
select test.root();
set local session_replication_role = replica;
insert into public.pedidos (id, cliente_id, servicio_id, ciudad_id, descripcion, estado, profesional_id, completado_en) values
 ('e1000000-0000-0000-0000-0000000000a1', :'c1', (select id from public.servicios where slug = 'detailing-y-pulido'), (select id from public.ciudades where slug = 'ciudad-del-este'), 'Pedido de prueba uno', 'completado', :'p1', now() - interval '5 days'),
 ('e1000000-0000-0000-0000-0000000000a2', :'c1', (select id from public.servicios where slug = 'detailing-y-pulido'), (select id from public.ciudades where slug = 'ciudad-del-este'), 'Pedido de prueba dos', 'completado', :'p1', now() - interval '5 days'),
 ('e1000000-0000-0000-0000-0000000000a3', :'c1', (select id from public.servicios where slug = 'detailing-y-pulido'), (select id from public.ciudades where slug = 'ciudad-del-este'), 'Pedido de prueba tres', 'completado', :'p1', now() - interval '4 days');
insert into public.resenas (pedido_id, cliente_id, profesional_id, calificacion) values
 ('e1000000-0000-0000-0000-0000000000a1', :'c1', :'p1', 5), ('e1000000-0000-0000-0000-0000000000a2', :'c1', :'p1', 5);
set local session_replication_role = origin;
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.fn_alertas_resenas()), '1', 'el panel marca al cliente que reseñó 3 veces al mismo profesional');
select test.login(:'p1');
select test.eq((select count(*)::text from public.fn_alertas_resenas()), '0', 'un profesional no ve las alertas');
select test.root();
select test.ok(private.recordatorios_resena() >= 1, 'el proceso diario recuerda reseñar un trabajo completado hace días');
select test.eq(private.recordatorios_resena()::text, '0', 'y no repite el recordatorio');

-- ===== Reclamos =====
select test.aceptado(:'p1', 100000) as pe \gset
select test.login(:'c2');
select test.throws(format('select public.fn_abrir_reclamo(%L, %L, %L)', :'pe', 'otro', 'Intento reclamar algo que no es mío'), 'NO_AUTORIZADO', 'un tercero no abre reclamos');
select test.login(:'c1');
select test.throws(format('select public.fn_abrir_reclamo(%L, %L, %L)', :'pe', 'enojado', 'Descripción suficientemente larga'), 'MOTIVO_INVALIDO', 'el motivo es de una lista');
select test.throws(format('select public.fn_abrir_reclamo(%L, %L, %L)', :'pe', 'otro', 'corta'), 'DESCRIPCION_REQUERIDA', 'la descripción no puede ser vacía');
select test.throws(format('select public.fn_abrir_reclamo(%L, %L, %L, array[%L])', :'pe', 'otro', 'Descripción suficientemente larga', 'otro/reclamo-123e4567-e89b-42d3-a456-426614174000.jpg'), 'RUTA_INVALIDA', 'las fotos deben estar en la carpeta propia');
select public.fn_abrir_reclamo(:'pe', 'no_se_presento', 'El profesional no se presentó en el horario acordado', array[:'c1' || '/reclamo-123e4567-e89b-42d3-a456-426614174000.jpg']) as rec \gset
select test.eq((select estado::text from public.pedidos where id = :'pe'), 'en_disputa', 'el pedido pasa a "en disputa"');
select test.throws(format('select public.fn_abrir_reclamo(%L, %L, %L)', :'pe', 'otro', 'Segundo reclamo sobre el mismo trabajo'), 'RECLAMO_YA_ABIERTO', 'un solo reclamo abierto por pedido');
select test.root();
select test.eq((select retenido_gs::text from public.billeteras where profesional_id = :'p1'), '20000', 'la comisión sigue retenida durante la disputa (este pedido y otro aceptado)');
select test.eq(private.autoconfirmar_pedidos()::text, '0', 'la auto-confirmación no toca un pedido en disputa');
select test.login(:'p1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'reclamo_nuevo'), '1', 'la otra parte recibe el aviso del reclamo');
select test.throws(format('select public.fn_iniciar_pedido(%L)', :'pe'), 'ESTADO_INVALIDO', 'un pedido en disputa no avanza');
select public.fn_responder_reclamo(:'rec', 'Avisé que no podía ir ese día, el cliente no respondió');
select test.eq((select count(*)::text from public.reclamos_mensajes), '1', 'el profesional puede dar su versión');
select test.login(:'p2');
select test.eq((select count(*)::text from public.reclamos), '0', 'otro profesional no ve reclamos ajenos');
select test.eq((select count(*)::text from public.reclamos_mensajes), '0', 'ni sus mensajes');
select test.throws(format('select public.fn_responder_reclamo(%L, %L)', :'rec', 'me meto en lo que no me importa'), 'NO_AUTORIZADO', 'ni responder');
select test.login(:'c2');
select test.eq((select count(*)::text from public.reclamos), '0', 'otro cliente tampoco');
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'reclamo_nuevo'), '1', 'el administrador recibe el aviso del reclamo nuevo');
select test.login(:'p1');
select test.throws(format('select public.fn_tomar_reclamo(%L)', :'rec'), 'NO_AUTORIZADO', 'un profesional no toma reclamos');
select test.login(:'ad', 'aal2');
select public.fn_tomar_reclamo(:'rec');
select test.eq((select estado::text from public.reclamos where id = :'rec'), 'en_revision', 'el administrador toma el reclamo');
select public.fn_responder_reclamo(:'rec', 'Estamos revisando las dos versiones');
select test.throws(format('select public.fn_resolver_reclamo(%L, %L, %L)', :'rec', 'sin_cambios', 'No hay cambios para este caso, sigue igual'), 'ESTADO_INVALIDO', 'un trabajo en disputa no puede quedar "sin cambios": hay que cerrarlo');
select test.throws(format('select public.fn_resolver_reclamo(%L, %L, %L)', :'rec', 'cancelar_pedido', 'corto'), 'RESOLUCION_REQUERIDA', 'la resolución se explica');
select test.throws(format('select public.fn_resolver_reclamo(%L, %L, %L)', :'rec', 'regalar_plata', 'Resolución inventada sin sentido'), 'RESULTADO_INVALIDO', 'solo resultados conocidos');
select public.fn_resolver_reclamo(:'rec', 'cancelar_pedido', 'El profesional no se presentó: se cancela y no se cobra comisión');
select test.eq((select estado::text from public.pedidos where id = :'pe'), 'cancelado', 'resolver a favor del cliente cancela el pedido');
select test.root();
select test.eq((select retenido_gs::text from public.billeteras where profesional_id = :'p1'), '10000', 'y libera la comisión de ese pedido (queda solo la del otro aceptado)');
select test.eq((select estado::text || '/' || resultado from public.reclamos where id = :'rec'), 'resuelto/cancelar_pedido', 'el reclamo queda resuelto con su resultado');
select test.login(:'c1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'reclamo_resuelto'), '1', 'el cliente recibe la resolución');
select test.throws(format('select public.fn_responder_reclamo(%L, %L)', :'rec', 'ya está cerrado'), 'ESTADO_INVALIDO', 'un reclamo cerrado no admite mensajes');

-- Reclamo del profesional + completar a su favor (cobra la comisión)
select test.aceptado(:'p1', 200000) as pg \gset
select test.login(:'p1');
select public.fn_abrir_reclamo(:'pg', 'cobro_distinto', 'El cliente pretende pagar menos de lo acordado en la cotización') as rec2 \gset
select test.login(:'ad', 'aal2');
select public.fn_resolver_reclamo(:'rec2', 'completar_pedido', 'El trabajo se hizo según lo acordado: se completa y se cobra la comisión');
select test.root();
select test.eq((select estado::text from public.pedidos where id = :'pg'), 'completado', 'resolver a favor del profesional completa el pedido');
select test.eq((select retenido_gs::text from public.billeteras where profesional_id = :'p1'), '10000', 'la comisión de ese pedido se cobra (queda solo la del otro aceptado)');

-- Reclamo sobre un trabajo ya completado: reembolso de comisión
select test.completado(:'p1', 100000) as ph \gset
select test.root();
select set_config('t.saldo', (select saldo_gs::text from public.billeteras where profesional_id = :'p1'), false);
select test.login(:'c1');
select public.fn_abrir_reclamo(:'ph', 'trabajo_mal_hecho', 'El trabajo quedó mal terminado y hubo que rehacerlo') as rec3 \gset
select test.eq((select estado::text from public.pedidos where id = :'ph'), 'completado', 'reclamar un trabajo completado no lo reabre');
select test.login(:'ad', 'aal2');
select test.throws(format('select public.fn_resolver_reclamo(%L, %L, %L)', :'rec3', 'cancelar_pedido', 'No se puede cancelar un trabajo completado'), 'ESTADO_INVALIDO', 'no se cancela lo ya completado');
select public.fn_resolver_reclamo(:'rec3', 'reembolsar_comision', 'Se reembolsa la comisión por el trabajo mal terminado');
select test.root();
select test.eq((select saldo_gs::text from public.billeteras where profesional_id = :'p1'), (current_setting('t.saldo')::bigint + 10000)::text, 'el reembolso devuelve la comisión (10.000 Gs.) a la billetera');
select test.login(:'ad', 'aal2');
select test.throws(format('select public.fn_resolver_reclamo(%L, %L, %L)', :'rec3', 'reembolsar_comision', 'Intento reembolsar dos veces lo mismo'), 'ESTADO_INVALIDO', 'un reclamo resuelto no se vuelve a resolver (ni se reembolsa dos veces)');

-- Plazos y límites
select test.root();
select test.completado(:'p1', 100000) as pi \gset
select test.root();
update public.pedidos set completado_en = now() - interval '8 days' where id = :'pi';
select test.login(:'c1');
select test.throws(format('select public.fn_abrir_reclamo(%L, %L, %L)', :'pi', 'otro', 'Reclamo fuera del plazo de siete días'), 'RECLAMO_NO_PERMITIDO', 'pasados 7 días de completado ya no se reclama');
select test.root();
update public.configuracion set valor = '1' where clave = 'max_reclamos_por_mes';
select test.aceptado(:'p1', 100000) as pj \gset
select test.login(:'c1');
select test.throws(format('select public.fn_abrir_reclamo(%L, %L, %L)', :'pj', 'otro', 'Un reclamo más de los permitidos este mes'), 'LIMITE_RECLAMOS', 'hay un máximo de reclamos por mes');

-- Integridad del libro y permisos directos
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.fn_verificar_ledger()), '0', 'el libro sigue íntegro después de todos los reclamos');
select test.login(:'c1');
select test.throws($$update public.reclamos set estado = 'resuelto'$$, 'permission denied', 'nadie resuelve un reclamo por fuera de la función');
select test.throws($$insert into public.reclamos (pedido_id, creado_por, motivo) values ('e1000000-0000-0000-0000-0000000000a1', 'c1111111-1111-1111-1111-111111111111', 'otro')$$, 'permission denied', 'ni lo abre por fuera de la función');
select test.login(:'p1');
select test.throws($$update public.profesionales set calificacion_prom = 5 where perfil_id = 'b1111111-1111-1111-1111-111111111111'$$, 'COLUMNA_PROTEGIDA', 'el profesional no puede inflar su propio promedio');
rollback;
