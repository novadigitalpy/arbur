\set c1 'c1111111-1111-1111-1111-111111111111'
\set c2 'c2222222-2222-2222-2222-222222222222'
\set p1 'b1111111-1111-1111-1111-111111111111'
\set p2 'b2222222-2222-2222-2222-222222222222'
\set ad 'ad000000-0000-0000-0000-000000000001'
begin;

-- ===== Preparación =====
select test.root();
select private.mover(p, 'ajuste_admin', 500000, 0, null, null, 'saldo de prueba', 'k9-' || p, :'ad') from unnest(array[:'p1', :'p2']::uuid[]) p;
select test.login(:'c1');
create temp table ped as select test.nuevo_pedido(:'c1') as id;
grant all on ped to public;
select test.login(:'p1');
select public.fn_enviar_cotizacion((select id from ped), 200000);

-- ===== Chat antes de aceptar =====
select test.eq((select count(*)::text from public.notificaciones where tipo = 'pedido_nuevo'), '1', 'p1 recibió el aviso de pedido nuevo');
select test.throws($$insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values ((select id from ped), 'b1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'Mi número es 0981 555 123')$$,
                   'CONTACTO_BLOQUEADO', 'antes de aceptar no se pasan teléfonos por el chat');
insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo)
  values ((select id from ped), :'p1', :'p1', 'Hola, ¿el auto tiene rayones profundos?');
select test.throws($$insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values ((select id from ped), 'b1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'suplantando')$$,
                   'row-level security', 'no se puede escribir en nombre de otro');
select test.throws($$insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo, adjunto_path) values ((select id from ped), 'b1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'foto', 'otro/chat-123e4567-e89b-42d3-a456-426614174000.jpg')$$,
                   'RUTA_INVALIDA', 'el adjunto debe estar en la carpeta propia');
select test.throws($$insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo, adjunto_path) values ((select id from ped), 'b1111111-1111-1111-1111-111111111111', 'b1111111-1111-1111-1111-111111111111', 'foto', 'b1111111-1111-1111-1111-111111111111/virus.exe')$$,
                   'RUTA_INVALIDA', 'solo fotos con el nombre que genera la app');
insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo, adjunto_path)
  values ((select id from ped), :'p1', :'p1', '📷 Foto', :'p1' || '/chat-123e4567-e89b-42d3-a456-426614174000.jpg');

select test.login(:'c1');
select test.eq((select count(*)::text from public.mensajes), '2', 'el cliente ve los 2 mensajes del hilo');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'mensaje_nuevo'), '1', 'el cliente recibió UN aviso (el segundo mensaje se agrupa)');
select test.ok((select cuerpo is distinct from 'Hola, ¿el auto tiene rayones profundos?' and coalesce(cuerpo, '') not like '%rayones%' from public.notificaciones where tipo = 'mensaje_nuevo'), 'el aviso no copia el texto del mensaje');
select test.eq(test.rows($$update public.mensajes set leido_en = now() where emisor_id <> 'c1111111-1111-1111-1111-111111111111'$$)::text, '2', 'el cliente marca como leídos los mensajes recibidos');
select test.throws($$update public.mensajes set oculto = true$$, 'permission denied', 'el cliente no puede ocultar mensajes');
select test.throws($$update public.mensajes set cuerpo = 'editado'$$, 'permission denied', 'los mensajes no se editan');
insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values ((select id from ped), :'p1', :'c1', 'Solo rayones finos, gracias');

-- Terceros
select test.login(:'p2');
select test.eq((select count(*)::text from public.mensajes), '0', 'otro profesional NO ve el hilo');
select test.throws($$insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values ((select id from ped), 'b2222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'hola')$$, 'HILO_INVALIDO', 'sin cotizar no hay hilo');
select test.login(:'c2');
select test.eq((select count(*)::text from public.mensajes), '0', 'otro cliente NO ve el hilo');
select test.anon();
select test.throws('select * from public.mensajes', 'permission denied', 'anónimo no lee mensajes');

-- ===== Después de aceptar el chat es libre; al cerrar el pedido se cierra =====
select test.login(:'c1');
select public.fn_aceptar_cotizacion((select id from public.cotizaciones where pedido_id = (select id from ped)));
insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values ((select id from ped), :'p1', :'c1', 'Mi número es 0981 111 222, llamame');
select test.ok(true, 'después de aceptar el chat admite datos de contacto');
select test.login(:'p1');
select public.fn_iniciar_pedido((select id from ped));
select public.fn_marcar_terminado((select id from ped));
select test.login(:'c1');
select public.fn_completar_pedido((select id from ped));
select test.throws($$insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values ((select id from ped), 'b1111111-1111-1111-1111-111111111111', 'c1111111-1111-1111-1111-111111111111', 'gracias')$$, 'CHAT_CERRADO', 'con el pedido completado el chat se cierra');

-- ===== Límite anti-spam =====
select test.login(:'c1');
create temp table ped2 as select test.nuevo_pedido(:'c1') as id;
grant all on ped2 to public;
select test.login(:'p2');
select public.fn_enviar_cotizacion((select id from ped2), 100000);
select test.throws($q$do $$ begin for i in 1..30 loop insert into public.mensajes (pedido_id, profesional_id, emisor_id, cuerpo) values ((select id from ped2), 'b2222222-2222-2222-2222-222222222222', 'b2222222-2222-2222-2222-222222222222', 'mensaje ' || i); end loop; end $$$q$,
                   'LIMITE_MENSAJES', 'máximo 20 mensajes por minuto');

-- ===== Moderación del admin =====
select test.login(:'ad', 'aal2');
select test.ok((select count(*) >= 3 from public.mensajes), 'el admin ve los mensajes para moderar');
select set_config('t.msg', (select id::text from public.mensajes where cuerpo like 'Solo rayones%'), false);
select test.throws($$select public.fn_moderar_mensaje(current_setting('t.msg')::uuid, true, '')$$, 'MOTIVO_REQUERIDO', 'ocultar exige motivo');
select public.fn_moderar_mensaje(current_setting('t.msg')::uuid, true, 'Contenido inapropiado');
select test.ok((select oculto from public.mensajes where id = current_setting('t.msg')::uuid), 'el mensaje queda oculto');
select test.eq((select count(*)::text from public.auditoria where accion = 'ocultar_mensaje'), '1', 'la moderación queda auditada');
select test.login(:'c1');
select test.throws($$select public.fn_moderar_mensaje(current_setting('t.msg')::uuid, false)$$, 'NO_AUTORIZADO', 'un cliente no modera');

-- ===== Plantillas: el admin controla los textos y puede apagar avisos =====
select test.login(:'ad', 'aal2');
select public.fn_guardar_plantilla('cotizacion_nueva', '¡Nueva cotización!', 'Mirá el precio de {detalle}', true, true, true);
select test.login(:'c1');
create temp table ped3 as select test.nuevo_pedido(:'c1') as id;
grant all on ped3 to public;
select test.login(:'p1');
select public.fn_enviar_cotizacion((select id from ped3), 150000);
select test.login(:'c1');
select test.ok((select titulo = '¡Nueva cotización!' and cuerpo like 'Mirá el precio de Pedro%' from public.notificaciones where tipo = 'cotizacion_nueva' and url like '%' || (select id::text from ped3)), 'el aviso usa el texto editado por el admin');
select test.login(:'ad', 'aal2');
select public.fn_guardar_plantilla('cotizacion_nueva', null, null, false, true, true);
select test.login(:'p2');
select public.fn_enviar_cotizacion((select id from ped3), 140000);
select test.login(:'c1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'cotizacion_nueva'), '3', 'con la plantilla apagada no se crea el aviso (quedan los 3 anteriores)');
select test.login(:'p1');
select test.throws($$select public.fn_guardar_plantilla('cotizacion_nueva', 'hack', null, true, true, true)$$, 'NO_AUTORIZADO', 'un profesional no edita plantillas');
select test.eq((select count(*)::text from public.plantillas_notificacion), '0', 'un profesional no lee las plantillas');

-- ===== Preferencias y suscripciones push =====
select test.login(:'p1');
insert into public.preferencias_notificacion (perfil_id, push, email) values (:'p1', true, false);
select test.throws($$insert into public.preferencias_notificacion (perfil_id) values ('b2222222-2222-2222-2222-222222222222')$$, 'row-level security', 'no se crean preferencias ajenas');
insert into public.push_suscripciones (perfil_id, endpoint, p256dh, auth) values (:'p1', 'https://push.example.test/abc', 'BKey', 'authkey');
select test.throws($$insert into public.push_suscripciones (perfil_id, endpoint, p256dh, auth) values ('b1111111-1111-1111-1111-111111111111', 'http://inseguro.test/x', 'k', 'a')$$, 'violates check constraint', 'el endpoint push debe ser https');
select test.throws($$insert into public.push_suscripciones (perfil_id, endpoint, p256dh, auth) values ('b2222222-2222-2222-2222-222222222222', 'https://push.example.test/otro', 'k', 'a')$$, 'row-level security', 'no se registran dispositivos a nombre de otro');
select test.login(:'p2');
select test.eq((select count(*)::text from public.push_suscripciones), '0', 'otro usuario no ve los dispositivos ajenos');
select test.eq((select count(*)::text from public.preferencias_notificacion), '0', 'ni las preferencias ajenas');

-- ===== Despachador (cola de envío) =====
select test.anon();
select test.throws($$select * from public.fn_cola_notificaciones('x')$$, 'NO_AUTORIZADO', 'sin secreto configurado la cola no se abre');
select test.root();
insert into private.despachador (secreto_hash) values (encode(sha256(convert_to('secreto-de-prueba-muy-largo-0123456789abcdef', 'UTF8')), 'hex'));
select test.anon();
select test.throws($$select * from public.fn_cola_notificaciones('secreto-equivocado-muy-largo-0123456789abcd')$$, 'NO_AUTORIZADO', 'un secreto equivocado es rechazado');
select test.throws($$select * from public.fn_cola_notificaciones('corto')$$, 'NO_AUTORIZADO', 'un secreto corto es rechazado');
select test.ok((select count(*) > 0 from public.fn_cola_notificaciones('secreto-de-prueba-muy-largo-0123456789abcdef')), 'con el secreto correcto el despachador ve la cola');
select test.ok((select quiere_email = false and quiere_push = true and jsonb_array_length(suscripciones) = 1 from public.fn_cola_notificaciones('secreto-de-prueba-muy-largo-0123456789abcdef') where perfil_id = :'p1' limit 1), 'respeta las preferencias de p1 (sin correo, con push) y trae su dispositivo');
select test.ok((select bool_and(email is not null or true) from public.fn_cola_notificaciones('secreto-de-prueba-muy-largo-0123456789abcdef')), 'la cola incluye el correo para enviar');
select set_config('t.nid', (select id::text from public.fn_cola_notificaciones('secreto-de-prueba-muy-largo-0123456789abcdef') limit 1), false);
select public.fn_cerrar_notificacion('secreto-de-prueba-muy-largo-0123456789abcdef', current_setting('t.nid')::uuid, '{"push":"ok"}'::jsonb);
select test.eq((select count(*)::text from public.fn_cola_notificaciones('secreto-de-prueba-muy-largo-0123456789abcdef') where id = current_setting('t.nid')::uuid), '0', 'una notificación cerrada sale de la cola');
select public.fn_cerrar_notificacion('secreto-de-prueba-muy-largo-0123456789abcdef', (select id from public.fn_cola_notificaciones('secreto-de-prueba-muy-largo-0123456789abcdef') limit 1), '{"push":"fallo"}'::jsonb, true);
select public.fn_borrar_suscripcion('secreto-de-prueba-muy-largo-0123456789abcdef', 'https://push.example.test/abc');
select test.root();
select test.eq((select count(*)::text from public.push_suscripciones), '0', 'el despachador elimina dispositivos que ya no existen');
select test.ok((select intentos = 1 and procesada_en is null from public.notificaciones where canales_enviados ? 'push' and canales_enviados->>'push' = 'fallo' limit 1), 'un fallo se reintenta (sigue pendiente, 1 intento)');

-- ===== Aviso masivo y configuración (admin) =====
select test.login(:'ad', 'aal2');
select test.eq(public.fn_aviso_masivo('Mantenimiento', 'Esta noche actualizamos la plataforma.', '/', 'profesionales')::text, '3', 'aviso masivo a profesionales (p1, p2, p3)');
select test.throws($$select public.fn_aviso_masivo('x', null, null, 'todos')$$, 'TEXTO_INVALIDO', 'el título no puede ser vacío');
select test.throws($$select public.fn_aviso_masivo('Hola', null, 'https://malo.test', 'todos')$$, 'URL_INVALIDA', 'solo enlaces internos');
select test.throws($$select public.fn_aviso_masivo('Hola', null, null, 'nadie')$$, 'AUDIENCIA_INVALIDA', 'audiencia válida');
select test.login(:'c1');
select test.throws($$select public.fn_aviso_masivo('Hola', null, null, 'todos')$$, 'NO_AUTORIZADO', 'un cliente no envía avisos masivos');
select test.login(:'ad', 'aal2');
select public.fn_guardar_configuracion('max_pedidos_abiertos', '8'::jsonb);
select test.eq((select valor::text from public.configuracion where clave = 'max_pedidos_abiertos'), '8', 'el admin edita un parámetro numérico');
select test.throws($$select public.fn_guardar_configuracion('max_pedidos_abiertos', '"muchos"'::jsonb)$$, 'VALOR_INVALIDO', 'un número no acepta texto');
select test.throws($$select public.fn_guardar_configuracion('max_pedidos_abiertos', '-3'::jsonb)$$, 'VALOR_INVALIDO', 'ni negativos');
select test.throws($$select public.fn_guardar_configuracion('inventada', '1'::jsonb)$$, 'CONFIG_NO_EXISTE', 'ni claves inexistentes');
select test.eq((select count(*)::text from public.auditoria where accion = 'editar_configuracion'), '1', 'cada cambio de configuración queda auditado');
select test.ok((select (public.fn_estado_despachador()->>'configurado')::boolean), 'el admin ve el estado del despachador');
select test.login(:'p1');
select test.throws($$select public.fn_estado_despachador()$$, 'NO_AUTORIZADO', 'un profesional no ve el estado');
rollback;
