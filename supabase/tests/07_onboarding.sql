\set c1 'c1111111-1111-1111-1111-111111111111'
\set p1 'b1111111-1111-1111-1111-111111111111'
\set p3 'b3333333-3333-3333-3333-333333333333'
\set ad 'ad000000-0000-0000-0000-000000000001'
begin;

-- ===== Enviar verificación: exige perfil completo =====
select test.login(:'p3');
select test.throws('select public.fn_enviar_verificacion()', 'PERFIL_INCOMPLETO', 'perfil incompleto no se puede enviar a revisión');
select test.throws('select public.fn_enviar_verificacion()', 'foto', 'el error indica qué falta (foto)');

-- Completa el perfil como lo haría el profesional (por la API, con RLS)
update public.profesionales set foto_path = :'p3' || '/avatar.jpg',
  descripcion = 'Pintor con diez años de experiencia en casas y comercios' where perfil_id = :'p3';
select test.throws($q$update public.profesionales set foto_path = 'otro-usuario/avatar.jpg' where perfil_id = 'b3333333-3333-3333-3333-333333333333'$q$,
                   'RUTA_INVALIDA', 'la foto debe estar en la carpeta propia');
select test.throws('select public.fn_enviar_verificacion()', 'cedula_frente', 'sin cédula no se puede enviar');
insert into public.verificaciones (profesional_id, tipo, path) values
  (:'p3', 'cedula_frente', :'p3' || '/cf.jpg'), (:'p3', 'cedula_dorso', :'p3' || '/cd.jpg');
select test.throws('select public.fn_enviar_verificacion()', 'selfie', 'sin selfie no se puede enviar');
select test.throws($q$insert into public.verificaciones (profesional_id, tipo, path) values ('b3333333-3333-3333-3333-333333333333', 'selfie', 'otro/selfie.jpg')$q$,
                   'RUTA_INVALIDA', 'el documento debe estar en la carpeta propia');
select test.throws($q$insert into public.verificaciones (profesional_id, tipo, path) values ('b3333333-3333-3333-3333-333333333333', 'cedula_frente', 'b3333333-3333-3333-3333-333333333333/otra.jpg')$q$,
                   'duplicate key', 'un solo documento vigente por tipo');
insert into public.verificaciones (profesional_id, tipo, path) values (:'p3', 'selfie', :'p3' || '/se.jpg');
select test.eq((select estado::text from public.verificaciones where tipo = 'selfie'), 'pendiente', 'el documento nace pendiente aunque el cliente intente otra cosa');

-- El profesional no puede aprobarse solo
select test.throws($q$update public.profesionales set estado_verificacion = 'aprobado' where perfil_id = 'b3333333-3333-3333-3333-333333333333'$q$, 'COLUMNA_PROTEGIDA', 'no puede aprobarse a sí mismo');
select test.throws($q$update public.profesionales set fundador = true where perfil_id = 'b3333333-3333-3333-3333-333333333333'$q$, 'COLUMNA_PROTEGIDA', 'no puede darse la insignia de fundador');
select test.throws($q$update public.profesionales set insignia_antecedentes = true where perfil_id = 'b3333333-3333-3333-3333-333333333333'$q$, 'COLUMNA_PROTEGIDA', 'no puede darse la insignia de antecedentes');
select test.eq(test.rows($q$update public.verificaciones set estado = 'aprobado' where profesional_id = 'b3333333-3333-3333-3333-333333333333'$q$)::text, '0', 'no puede aprobar sus documentos (RLS: 0 filas)');

-- Otro profesional no ve ni envía por él
select test.login(:'p1');
select test.eq((select count(*)::text from public.verificaciones), '0', 'otro profesional no ve documentos ajenos');
select test.throws('select public.fn_enviar_verificacion()', 'ESTADO_INVALIDO', 'un profesional ya aprobado no reenvía');
select test.login(:'c1');
select test.throws('select public.fn_enviar_verificacion()', 'PROFESIONAL_NO_EXISTE', 'un cliente no es profesional');
select test.anon();
select test.throws('select public.fn_enviar_verificacion()', 'permission denied', 'anónimo no puede ejecutar fn_enviar_verificacion');

-- Envío correcto
select test.login(:'p3');
select public.fn_enviar_verificacion();
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'p3'), 'en_revision', 'queda en revisión');
select test.throws($q$insert into public.verificaciones (profesional_id, tipo, path) values ('b3333333-3333-3333-3333-333333333333', 'antecedentes', 'b3333333-3333-3333-3333-333333333333/a.pdf')$q$, 'row-level security', 'en revisión ya no puede subir documentos');
select test.throws('select public.fn_enviar_verificacion()', 'ESTADO_INVALIDO', 'no se envía dos veces');

-- ===== Admin resuelve =====
select test.login(:'c1');
select test.throws($q$select public.fn_resolver_verificacion('b3333333-3333-3333-3333-333333333333', true)$q$, 'NO_AUTORIZADO', 'un cliente no resuelve');
select test.login(:'p3');
select test.throws($q$select public.fn_resolver_verificacion('b3333333-3333-3333-3333-333333333333', true)$q$, 'NO_AUTORIZADO', 'el propio profesional no se aprueba por la función');
select test.login(:'ad', 'aal1');
select test.throws($q$select public.fn_resolver_verificacion('b3333333-3333-3333-3333-333333333333', true)$q$, 'NO_AUTORIZADO', 'admin SIN MFA no puede resolver');
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'verificacion_pendiente'), '1', 'el admin recibió la notificación de revisión pendiente');
select test.throws($q$select public.fn_resolver_verificacion('b3333333-3333-3333-3333-333333333333', false, 'no')$q$, 'MOTIVO_REQUERIDO', 'rechazar exige un motivo claro');
select public.fn_resolver_verificacion(:'p3', false, 'La foto de la cédula está borrosa');
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'p3'), 'rechazado', 'rechazado');
select test.eq((select count(*)::text from public.verificaciones where estado = 'rechazado' and motivo_rechazo like '%borrosa%'), '3', 'los 3 documentos quedan rechazados con el motivo');
select test.throws($q$select public.fn_resolver_verificacion('b3333333-3333-3333-3333-333333333333', true)$q$, 'ESTADO_INVALIDO', 'solo se resuelve lo que está en revisión');
select test.eq((select count(*)::text from public.auditoria where accion = 'rechazar_verificacion'), '1', 'queda auditoría del rechazo');

-- El profesional ve el motivo, reemplaza los documentos y vuelve a enviar
select test.login(:'p3');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'verificacion_rechazada'), '1', 'el profesional recibió el motivo');
select test.eq(test.rows($q$delete from public.verificaciones where estado = 'rechazado'$q$)::text, '3', 'puede borrar los documentos rechazados');
insert into public.verificaciones (profesional_id, tipo, path) values
  (:'p3', 'cedula_frente', :'p3' || '/cf2.jpg'), (:'p3', 'cedula_dorso', :'p3' || '/cd2.jpg'), (:'p3', 'selfie', :'p3' || '/se2.jpg'),
  (:'p3', 'antecedentes', :'p3' || '/ant.pdf');
select public.fn_enviar_verificacion();

select test.login(:'ad', 'aal2');
select public.fn_registrar_vista_documentos(:'p3');
select test.eq((select count(*)::text from public.auditoria where accion = 'ver_documentos'), '1', 'ver documentos deja auditoría');
select public.fn_resolver_verificacion(:'p3', true);
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'p3'), 'aprobado', 'aprobado');
select test.ok((select insignia_antecedentes from public.profesionales where perfil_id = :'p3'), 'insignia de antecedentes por documento aprobado');
select test.ok((select bool_and(purgar_desde is not null and estado = 'aprobado') from public.verificaciones where profesional_id = :'p3'), 'documentos aprobados quedan programados para purga');
select test.eq((select count(*)::text from public.fn_documentos_a_purgar()), '0', 'todavía no vencieron');
select test.root();
update public.verificaciones set purgar_desde = now() - interval '1 day' where profesional_id = :'p3';
select test.login(:'ad', 'aal2');
select test.eq((select count(*)::text from public.fn_documentos_a_purgar()), '4', 'vencidos: 4 archivos a borrar');
select test.eq(public.fn_marcar_purgados(array(select id from public.fn_documentos_a_purgar()))::text, '4', 'se marcan como purgados');
select test.eq((select count(*)::text from public.fn_documentos_a_purgar()), '0', 'ya no quedan pendientes de purga');
select test.login(:'p3');
select test.eq((select count(*)::text from public.fn_documentos_a_purgar()), '0', 'un profesional no obtiene la lista de purga');

-- Suspender / reactivar
select test.login(:'ad', 'aal2');
select test.throws($q$select public.fn_suspender_profesional('b3333333-3333-3333-3333-333333333333', true, '')$q$, 'MOTIVO_REQUERIDO', 'suspender exige motivo');
select public.fn_suspender_profesional(:'p3', true, 'Reclamos reiterados de clientes');
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'p3'), 'suspendido', 'suspendido');
select test.anon();
select test.eq((select count(*)::text from public.profesionales where perfil_id = :'p3'), '0', 'un suspendido deja de verse en público');
select test.login(:'ad', 'aal2');
select public.fn_suspender_profesional(:'p3', false);
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'p3'), 'aprobado', 'reactivado');

-- ===== Invitaciones de fundadores =====
select test.login(:'c1');
select test.throws($q$select public.fn_crear_invitacion('ciudad-del-este', 'automotriz', 3, 'x')$q$, 'NO_AUTORIZADO', 'solo admin crea invitaciones');
select test.login(:'ad', 'aal2');
create temp table inv as select public.fn_crear_invitacion('ciudad-del-este', 'automotriz', 1, 'Primeros 3 de CDE') as codigo;
grant all on inv to public;
select test.ok((select codigo ~ '^[A-F0-9]{10}$' from inv), 'el código tiene formato válido y no adivinable');
select test.throws($q$select public.fn_crear_invitacion('no-existe')$q$, 'CIUDAD_INVALIDA', 'ciudad inexistente rechazada');
select test.anon();
select test.eq((select ciudad || '/' || categoria from public.fn_validar_invitacion((select codigo from inv))), 'Ciudad del Este/Automotriz', 'anónimo ve a qué ciudad/categoría invita el código');
select test.eq((select count(*)::text from public.fn_validar_invitacion('ZZZZZZZZZZ')), '0', 'código falso: nada');
select test.eq((select count(*)::text from public.fn_validar_invitacion('%')), '0', 'comodines no funcionan');
select test.throws('select * from public.invitaciones', 'permission denied', 'anónimo no lista invitaciones');
select test.login(:'p1');
select test.eq((select count(*)::text from public.invitaciones), '0', 'un profesional no ve la lista de invitaciones');
select public.fn_canjear_invitacion((select codigo from inv));
select test.ok((select fundador from public.profesionales where perfil_id = :'p1'), 'canjear marca al profesional como fundador');
select public.fn_canjear_invitacion((select codigo from inv));
select test.login(:'p3');
select test.throws($q$select public.fn_canjear_invitacion((select codigo from inv))$q$, 'INVITACION_INVALIDA', 'un código de 1 uso no se reutiliza');
select test.login(:'c1');
select test.throws($q$select public.fn_canjear_invitacion('0000000000')$q$, 'PROFESIONAL_NO_EXISTE', 'un cliente no canjea invitaciones');
select test.login(:'ad', 'aal2');
select test.eq((select usos::text from public.invitaciones), '1', 'el contador de usos sube una sola vez (idempotente)');

-- ===== Límites =====
select test.login(:'p1');
select test.throws($q$do $$ begin for i in 1..30 loop insert into public.fotos_trabajos (profesional_id, path) values ('b1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111/f' || i || '.jpg'); end loop; end $$$q$, 'DEMASIADOS_ARCHIVOS', 'máximo 24 fotos de trabajos');
select test.throws($q$insert into public.fotos_trabajos (profesional_id, path) values ('b1111111-1111-1111-1111-111111111111', 'b3333333-3333-3333-3333-333333333333/robada.jpg')$q$, 'RUTA_INVALIDA', 'la foto de un trabajo debe estar en la carpeta propia');
rollback;
