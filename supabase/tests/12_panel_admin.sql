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

-- ===== MFA: códigos de respaldo =====
select test.login(:'c1');
select test.throws('select public.fn_generar_codigos_respaldo()', 'NO_AUTORIZADO', 'un cliente no genera códigos de respaldo');
select test.login(:'ad');
select test.throws('select public.fn_generar_codigos_respaldo()', 'NO_AUTORIZADO', 'un administrador sin MFA (aal1) tampoco');
select test.login(:'ad', 'aal2');
select public.fn_generar_codigos_respaldo() as codigos \gset
select test.eq((select count(distinct c)::text from unnest(:'codigos'::text[]) c where c ~ '^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$'), '8', 'se generan 8 códigos distintos con formato xxxx-xxxx-xxxx');
select test.eq(public.fn_codigos_respaldo_restantes()::text, '8', 'quedan 8 códigos disponibles');
select test.throws($$select hash from public.admin_codigos_respaldo$$, 'permission denied', 'las huellas de los códigos no se pueden leer por la API');
select (:'codigos'::text[])[1] as cod1 \gset
select public.fn_generar_codigos_respaldo() as codigos2 \gset
select test.eq(public.fn_codigos_respaldo_restantes()::text, '8', 'regenerar deja 8 y descarta los anteriores');

-- Recuperación (sin MFA, solo contraseña + código)
select test.root();
insert into auth.mfa_factors (user_id, status) values (:'ad', 'verified');
select (:'codigos2'::text[])[1] as bueno \gset
select test.login(:'c1');
select test.throws(format('select public.fn_recuperar_mfa(%L)', :'bueno'), 'NO_AUTORIZADO', 'un cliente no puede recuperar MFA');
select test.login(:'ad');
select test.eq(public.fn_recuperar_mfa(:'cod1')::text, 'false', 'un código viejo (invalidado al regenerar) no sirve');
select test.eq(public.fn_recuperar_mfa('0000-0000-0000')::text, 'false', 'un código inventado no sirve');
select test.root();
select test.ok(exists (select 1 from auth.mfa_factors where user_id = :'ad'), 'y no toca la verificación existente');
select test.login(:'ad');
select test.eq(public.fn_recuperar_mfa(:'bueno')::text, 'true', 'el código correcto reinicia la verificación');
select test.root();
select test.ok(not exists (select 1 from auth.mfa_factors where user_id = :'ad'), 'el factor anterior se eliminó para registrar uno nuevo');
select test.login(:'ad');
select test.eq(public.fn_recuperar_mfa(:'bueno')::text, 'false', 'un código se usa una sola vez');
select public.fn_recuperar_mfa('1111-1111-1111'), public.fn_recuperar_mfa('2222-2222-2222');
select test.throws($$select public.fn_recuperar_mfa('4444-4444-4444')$$, 'DEMASIADOS_INTENTOS', 'después de 5 fallos en una hora se bloquea el intento');

-- ===== Equipo =====
select test.login(:'c1');
select test.throws(format('select public.fn_dar_admin(%L, true, %L)', :'c2', 'quiero ser admin'), 'NO_AUTORIZADO', 'un cliente no se nombra administrador');
select test.login(:'ad', 'aal2');
select test.throws(format('select public.fn_dar_admin(%L, true, %L)', :'c2', 'ok'), 'MOTIVO_REQUERIDO', 'dar acceso exige motivo');
select test.throws(format('select public.fn_dar_admin(%L, true, %L)', :'ad', 'a mí mismo'), 'ACCION_SOBRE_SI_MISMO', 'nadie se cambia su propio acceso');
select test.throws(format('select public.fn_dar_admin(%L, true, %L)', :'c2', 'nueva integrante'), 'MFA_REQUERIDO', 'solo se da acceso a quien ya activó la verificación en dos pasos');
select test.root();
insert into auth.mfa_factors (user_id, status) values (:'c2', 'verified');
select test.login(:'ad', 'aal2');
select public.fn_dar_admin(:'c2', true, 'Nueva integrante del equipo');
select test.root();
select test.ok((select es_admin from public.perfiles where id = :'c2'), 'queda marcada como administradora');
select test.login(:'c2', 'aal2');
select test.ok(private.es_admin(), 'y con MFA ya opera como administradora');
select public.fn_dar_admin(:'ad', false, 'Prueba de baja cruzada');
select test.login(:'ad', 'aal2');
select test.ok(not private.es_admin(), 'el acceso retirado deja de funcionar');
select test.root();
insert into auth.mfa_factors (user_id, status) values (:'ad', 'verified');   -- el administrador volvió a registrar su verificación
select test.login(:'c2', 'aal2');
select public.fn_dar_admin(:'ad', true, 'Se restituye el acceso');
select test.login(:'ad', 'aal2');
select test.ok(private.es_admin(), 'se puede restituir');
select public.fn_dar_admin(:'c2', false, 'Fin de la prueba de equipo');
select test.root();
select test.eq((select count(*)::text from public.auditoria where accion in ('dar_admin', 'quitar_admin')), '4', 'cada cambio de acceso quedó en la auditoría');

-- ===== Bloqueo =====
select test.aceptado(:'p1', 100000) as pbl \gset
select test.login(:'c1');
select test.throws(format('select public.fn_bloquear_cuenta(%L, true, %L)', :'p1', 'intento'), 'NO_AUTORIZADO', 'un cliente no bloquea cuentas');
select test.login(:'ad', 'aal2');
select test.throws(format('select public.fn_bloquear_cuenta(%L, true, %L)', :'p1', 'x'), 'MOTIVO_REQUERIDO', 'bloquear exige motivo');
select test.throws(format('select public.fn_bloquear_cuenta(%L, true, %L)', :'ad', 'a mí mismo'), 'ACCION_SOBRE_SI_MISMO', 'no se puede bloquear a sí mismo');
select test.eq(public.fn_bloquear_cuenta(:'p1', true, 'Denuncias reiteradas de clientes')::text, '1', 'bloquear avisa a la otra parte de cada trabajo activo');
select test.root();
select test.eq((select estado::text from public.perfiles where id = :'p1'), 'bloqueado', 'la cuenta queda bloqueada');
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'p1'), 'suspendido', 'un profesional aprobado pasa a suspendido');
select test.eq((select estado::text from public.pedidos where id = :'pbl'), 'aceptado', 'el pedido NO se cancela solo');
select test.eq((select retenido_gs::text from public.billeteras where profesional_id = :'p1'), '10000', 'y la comisión retenida no se mueve');
select test.login(:'c1');
select test.eq((select count(*)::text from public.notificaciones where tipo = 'pedido_pausado_cuenta'), '1', 'el cliente recibió el aviso del pedido');
select test.login(:'p1');
select test.throws(format('select public.fn_responder_resena(%L, %L)', gen_random_uuid(), 'hola'), 'CUENTA_BLOQUEADA', 'una cuenta bloqueada no opera con las funciones de la plataforma');
select test.login(:'ad', 'aal2');
select test.throws(format('select public.fn_bloquear_cuenta(%L, true, %L)', :'p1', 'otra vez bloqueo'), 'ESTADO_INVALIDO', 'no se bloquea dos veces');
select public.fn_bloquear_cuenta(:'p1', false, 'Revisado: se levanta el bloqueo');
select test.root();
select test.eq((select estado::text from public.perfiles where id = :'p1'), 'activo', 'desbloquear devuelve el acceso');
select test.eq((select estado_verificacion::text from public.profesionales where perfil_id = :'p1'), 'suspendido', 'el perfil profesional se reactiva aparte (decisión explícita)');

-- ===== Usuarios =====
select test.login(:'c1');
select test.eq((select count(*)::text from public.fn_buscar_usuarios()), '0', 'un cliente no lista usuarios');
select test.throws(format('select public.fn_ficha_usuario(%L)', :'p1'), 'NO_AUTORIZADO', 'ni abre fichas');
select test.login(:'ad', 'aal2');
select test.ok((select count(*) >= 5 from public.fn_buscar_usuarios()), 'el administrador lista usuarios');
select test.eq((select count(*)::text from public.fn_buscar_usuarios(p_rol => 'profesional') where not es_profesional), '0', 'el filtro por rol funciona');
select test.eq((select count(*)::text from public.fn_buscar_usuarios(p_texto => 'zzzz-no-existe')), '0', 'una búsqueda sin resultados devuelve vacío');
select test.eq((select count(*)::text from public.fn_buscar_usuarios(p_texto => '%')), '0', 'el comodín % se trata como texto, no como patrón');
select test.eq((select (public.fn_ficha_usuario(:'p1') -> 'profesional' ->> 'verificacion')), 'suspendido', 'la ficha muestra al profesional y su estado');
select test.throws(format('select public.fn_ficha_usuario(%L)', gen_random_uuid()), 'USUARIO_NO_EXISTE', 'una ficha inexistente da error claro');

-- ===== Catálogo =====
select test.login(:'c1');
select test.throws($$select public.fn_guardar_categoria(null, 'Jardinería', 'jardineria-x', null, 10, true)$$, 'NO_AUTORIZADO', 'un cliente no edita el catálogo');
select test.login(:'ad', 'aal2');
select public.fn_guardar_categoria(null, 'Mascotas', 'mascotas-prueba', 'Cuidado a domicilio', 120, true) as cat \gset
select test.throws($$select public.fn_guardar_categoria(null, 'Mascotas 2', 'mascotas-prueba', null, 10, true)$$, 'SLUG_REPETIDO', 'no se repite el identificador');
select test.throws($$select public.fn_guardar_categoria(null, 'Mal', 'Con Espacios', null, 10, true)$$, 'SLUG_INVALIDO', 'el identificador solo admite minúsculas, números y guiones');
select public.fn_guardar_categoria(:'cat', 'Mascotas y animales', 'mascotas-prueba', 'Cuidado a domicilio', 120, false);
select public.fn_guardar_servicio(null, :'cat', 'Paseo de perros', 'paseo-de-perros-prueba', null, true) as srv \gset
select public.fn_guardar_servicio(:'srv', :'cat', 'Paseo de perros', 'paseo-de-perros-prueba', 'Paseos de 30 minutos', false);
select public.fn_guardar_ciudad(null, (select id from public.departamentos limit 1), 'Ciudad de Prueba', 'ciudad-de-prueba', true) as ciu \gset
select test.root();
select test.eq((select activo::text from public.categorias where id = :'cat'), 'false', 'la categoría se pausa en vez de borrarse');
select test.eq((select count(*)::text from public.auditoria where accion in ('crear_categoria', 'editar_categoria', 'crear_servicio', 'editar_servicio', 'crear_ciudad')), '5', 'cada cambio de catálogo queda auditado');
select test.login(:'ad', 'aal2');
select test.throws(format('select public.fn_guardar_servicio(null, %L, %L, %L, null, true)', gen_random_uuid(), 'Servicio huérfano', 'huerfano'), 'CATALOGO_NO_EXISTE', 'un servicio exige una categoría real');

-- ===== Dashboard =====
select test.login(:'c1');
select test.throws('select public.fn_dashboard()', 'NO_AUTORIZADO', 'un cliente no ve el dashboard');
select test.login(:'ad', 'aal2');
select test.ok(public.fn_dashboard() ? 'mes' and public.fn_dashboard() ? 'anterior' and public.fn_dashboard() ? 'ciudades', 'el dashboard devuelve mes actual, anterior y ciudades');
select test.ok((public.fn_dashboard() -> 'mes' ->> 'creados')::int >= 1, 'cuenta los pedidos del mes');
select test.eq((select count(*)::text from public.fn_verificar_ledger()), '0', 'el libro sigue íntegro');
select test.anon();
select test.throws('select public.fn_dashboard()', 'permission denied', 'anónimo no ejecuta funciones del panel');
select test.throws('select public.fn_buscar_usuarios()', 'permission denied', 'ni la búsqueda de usuarios');
rollback;
