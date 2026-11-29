-- M1 · 8/9 · RLS en TODAS las tablas de `public` + permisos por columna.
-- Capas de defensa: (1) GRANT mínimo por tabla/columna, (2) RLS por fila, (3) triggers.
-- Convención: (select auth.uid()) envuelto para que Postgres lo evalúe una vez por consulta.

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public'
  loop execute format('alter table public.%I enable row level security', t); end loop;
end $$;

alter table public.comisiones_config alter column creado_por set default auth.uid();

-- ---------- permisos por columna (más estrictos que la tabla entera) ----------
revoke update on public.perfiles, public.notificaciones, public.mensajes, public.resenas,
                 public.reclamos, public.verificaciones from authenticated;
grant update (nombre, apellido, telefono, foto_path, estado) on public.perfiles to authenticated;  -- es_admin NUNCA
grant update (leida)                  on public.notificaciones to authenticated;
grant update (leido_en)               on public.mensajes       to authenticated;
grant update (respuesta_pro, visible) on public.resenas        to authenticated;
grant update (estado, resolucion)     on public.reclamos       to authenticated;
grant update (estado, motivo_rechazo) on public.verificaciones to authenticated;

-- ---------- catálogo y geografía: lectura pública, escritura admin ----------
-- Nota de rendimiento: las políticas de escritura se separan por comando (INSERT/UPDATE/DELETE)
-- en vez de `for all`, para que SELECT tenga UNA sola política permisiva por tabla.
create function pg_temp.politicas_admin(p_tabla text) returns void language plpgsql as $f$
begin
  execute format('create policy %I on public.%I for insert to authenticated with check ((select private.es_admin()))', p_tabla || '_admin_ins', p_tabla);
  execute format('create policy %I on public.%I for update to authenticated using ((select private.es_admin())) with check ((select private.es_admin()))', p_tabla || '_admin_upd', p_tabla);
  execute format('create policy %I on public.%I for delete to authenticated using ((select private.es_admin()))', p_tabla || '_admin_del', p_tabla);
end $f$;

do $$
declare t text;
begin
  foreach t in array array['departamentos', 'ciudades', 'zonas', 'categorias', 'servicios']
  loop
    execute format('create policy %I on public.%I for select to anon, authenticated using (true)', t || '_leer', t);
    perform pg_temp.politicas_admin(t);
  end loop;
end $$;

create policy comisiones_leer on public.comisiones_config for select to authenticated
  using ((select private.es_admin())
         or exists (select 1 from public.profesionales p where p.perfil_id = (select auth.uid())));
create policy comisiones_agregar on public.comisiones_config for insert to authenticated
  with check ((select private.es_admin()));

-- ---------- personas ----------
create policy perfiles_leer on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or (select private.es_admin()) or (select private.contacto_liberado_con(id)));
create policy perfiles_editar on public.perfiles for update to authenticated
  using (id = (select auth.uid()) or (select private.es_admin()))
  with check (id = (select auth.uid()) or (select private.es_admin()));

create policy direcciones_leer on public.direcciones for select to authenticated
  using (perfil_id = (select auth.uid()) or (select private.es_admin()) or (select private.direccion_liberada(id)));
create policy direcciones_escribir_ins on public.direcciones for insert to authenticated
  with check (perfil_id = (select auth.uid()));
create policy direcciones_escribir_upd on public.direcciones for update to authenticated
  using (perfil_id = (select auth.uid())) with check (perfil_id = (select auth.uid()));
create policy direcciones_escribir_del on public.direcciones for delete to authenticated
  using (perfil_id = (select auth.uid()));

create policy profesionales_leer on public.profesionales for select to anon, authenticated
  using ((estado_verificacion = 'aprobado' and visible) or perfil_id = (select auth.uid())
         or (select private.es_admin()));
create policy profesionales_crear on public.profesionales for insert to authenticated
  with check (perfil_id = (select auth.uid()) and (select private.cuenta_activa()));
create policy profesionales_editar on public.profesionales for update to authenticated
  using (perfil_id = (select auth.uid()) or (select private.es_admin()))
  with check (perfil_id = (select auth.uid()) or (select private.es_admin()));

create policy prof_servicios_leer on public.profesional_servicios for select to anon, authenticated
  using ((activo and (select private.profesional_publico(profesional_id)))
         or profesional_id = (select auth.uid()) or (select private.es_admin()));
create policy prof_servicios_escribir_ins on public.profesional_servicios for insert to authenticated
  with check (profesional_id = (select auth.uid()));
create policy prof_servicios_escribir_upd on public.profesional_servicios for update to authenticated
  using (profesional_id = (select auth.uid())) with check (profesional_id = (select auth.uid()));
create policy prof_servicios_escribir_del on public.profesional_servicios for delete to authenticated
  using (profesional_id = (select auth.uid()));

create policy cobertura_leer on public.profesional_cobertura for select to anon, authenticated
  using ((select private.profesional_publico(profesional_id))
         or profesional_id = (select auth.uid()) or (select private.es_admin()));
create policy cobertura_escribir_ins on public.profesional_cobertura for insert to authenticated
  with check (profesional_id = (select auth.uid()));
create policy cobertura_escribir_upd on public.profesional_cobertura for update to authenticated
  using (profesional_id = (select auth.uid())) with check (profesional_id = (select auth.uid()));
create policy cobertura_escribir_del on public.profesional_cobertura for delete to authenticated
  using (profesional_id = (select auth.uid()));

create policy fotos_leer on public.fotos_trabajos for select to anon, authenticated
  using ((select private.profesional_publico(profesional_id))
         or profesional_id = (select auth.uid()) or (select private.es_admin()));
create policy fotos_escribir_ins on public.fotos_trabajos for insert to authenticated
  with check (profesional_id = (select auth.uid()));
create policy fotos_escribir_upd on public.fotos_trabajos for update to authenticated
  using (profesional_id = (select auth.uid())) with check (profesional_id = (select auth.uid()));
create policy fotos_escribir_del on public.fotos_trabajos for delete to authenticated
  using (profesional_id = (select auth.uid()));

create policy verificaciones_leer on public.verificaciones for select to authenticated
  using (profesional_id = (select auth.uid()) or (select private.es_admin()));
create policy verificaciones_subir on public.verificaciones for insert to authenticated
  with check (profesional_id = (select auth.uid()));
create policy verificaciones_revisar on public.verificaciones for update to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));

-- ---------- pedidos ----------
create policy pedidos_leer on public.pedidos for select to authenticated
  using (cliente_id = (select auth.uid())
         or profesional_id = (select auth.uid())
         or (select private.es_pro_del_pedido(id))
         or (select private.es_admin())
         or (estado in ('abierto', 'con_cotizaciones') and modo = 'abierto'
             and (select private.pedido_en_mi_zona(ciudad_id, servicio_id))));
create policy pedidos_crear on public.pedidos for insert to authenticated
  with check (cliente_id = (select auth.uid()) and (select private.cuenta_activa()));

create policy cotizaciones_leer on public.cotizaciones for select to authenticated
  using (profesional_id = (select auth.uid()) or (select private.es_cliente_de(pedido_id))
         or (select private.es_admin()));

create policy pedidos_estados_leer on public.pedidos_estados for select to authenticated
  using ((select private.es_cliente_de(pedido_id)) or (select private.es_pro_del_pedido(pedido_id))
         or (select private.es_admin()));

create policy mensajes_leer on public.mensajes for select to authenticated
  using ((select private.es_cliente_de(pedido_id)) or profesional_id = (select auth.uid())
         or (select private.es_admin()));
create policy mensajes_enviar on public.mensajes for insert to authenticated
  with check (emisor_id = (select auth.uid()) and (select private.cuenta_activa())
              and ((select private.es_cliente_de(pedido_id)) or profesional_id = (select auth.uid())));
create policy mensajes_marcar_leido on public.mensajes for update to authenticated
  using (emisor_id <> (select auth.uid())
         and ((select private.es_cliente_de(pedido_id)) or profesional_id = (select auth.uid())))
  with check (emisor_id <> (select auth.uid()));

create policy resenas_leer on public.resenas for select to anon, authenticated
  using (visible or cliente_id = (select auth.uid()) or profesional_id = (select auth.uid())
         or (select private.es_admin()));
create policy resenas_crear on public.resenas for insert to authenticated
  with check (cliente_id = (select auth.uid()) and (select private.cuenta_activa()));
create policy resenas_responder on public.resenas for update to authenticated
  using (profesional_id = (select auth.uid()) or (select private.es_admin()))
  with check (profesional_id = (select auth.uid()) or (select private.es_admin()));

create policy reclamos_leer on public.reclamos for select to authenticated
  using (creado_por = (select auth.uid()) or (select private.es_cliente_de(pedido_id))
         or (select private.es_pro_del_pedido(pedido_id)) or (select private.es_admin()));
create policy reclamos_crear on public.reclamos for insert to authenticated
  with check (creado_por = (select auth.uid()) and (select private.cuenta_activa())
              and ((select private.es_cliente_de(pedido_id)) or (select private.es_pro_del_pedido(pedido_id))));
create policy reclamos_resolver on public.reclamos for update to authenticated
  using ((select private.es_admin())) with check ((select private.es_admin()));

-- ---------- dinero: SOLO lectura de lo propio; escribir = fn_* ----------
create policy billeteras_leer on public.billeteras for select to authenticated
  using (profesional_id = (select auth.uid()) or (select private.es_admin()));
create policy movimientos_leer on public.movimientos for select to authenticated
  using (billetera_id = (select auth.uid()) or (select private.es_admin()));
create policy recargas_leer on public.recargas for select to authenticated
  using (profesional_id = (select auth.uid()) or (select private.es_admin()));
create policy suscripciones_leer on public.suscripciones for select to authenticated
  using (profesional_id = (select auth.uid()) or (select private.es_admin()));

create policy planes_leer on public.planes for select to anon, authenticated
  using (activo or (select private.es_admin()));
select pg_temp.politicas_admin('planes');

-- ---------- sistema ----------
create policy notificaciones_leer on public.notificaciones for select to authenticated
  using (perfil_id = (select auth.uid()));
create policy notificaciones_marcar on public.notificaciones for update to authenticated
  using (perfil_id = (select auth.uid())) with check (perfil_id = (select auth.uid()));

create policy configuracion_leer on public.configuracion for select to authenticated using (true);
select pg_temp.politicas_admin('configuracion');

create policy auditoria_leer on public.auditoria for select to authenticated
  using ((select private.es_admin()));
