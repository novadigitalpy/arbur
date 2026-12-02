-- M4 · Pedidos y cotizaciones: refuerzos de seguridad, límites anti-abuso y avisos dentro de la app.
-- Qué cambia: 3 triggers de protección (filtro anti-fuga en pedidos y cotizaciones, límites) y 4 de avisos.
-- Qué NO cambia: ni tablas, ni columnas, ni las funciones del ledger (fn_*), que ya estaban probadas desde M1.
-- Revertir: ver el bloque "REVERTIR" al final.

-- ---------- 1) Filtro anti-fuga también en el pedido y en la cotización ----------
-- La descripción del pedido la ven TODOS los profesionales de la zona y el mensaje de la cotización circula
-- antes de aceptar: sin este filtro se podían pasar teléfonos y esquivar la comisión.
create function private.trg_filtrar_contacto() returns trigger
language plpgsql set search_path = public, extensions, pg_temp as $$
begin
  -- if anidados: PL/pgSQL no garantiza cortocircuito y `new.mensaje` no existe en pedidos.
  if tg_table_name = 'pedidos' then
    if private.contiene_contacto(new.descripcion) then
      raise exception 'CONTACTO_BLOQUEADO' using errcode = '23514'; end if;
  else
    if private.contiene_contacto(new.mensaje) then
      raise exception 'CONTACTO_BLOQUEADO' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
create trigger pedidos_filtrar_contacto before insert on public.pedidos
  for each row execute function private.trg_filtrar_contacto();
create trigger cotizaciones_filtrar_contacto before insert on public.cotizaciones
  for each row execute function private.trg_filtrar_contacto();

-- ---------- 2) Límites contra abuso ----------
create function private.trg_limites_pedidos() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_table_name = 'pedidos' then
    if (select count(*) from public.pedidos where cliente_id = new.cliente_id and estado in ('abierto', 'con_cotizaciones'))
         >= private.config_num('max_pedidos_abiertos', 5) then
      raise exception 'LIMITE_PEDIDOS_ABIERTOS' using errcode = '54000'; end if;
    if (select count(*) from public.pedidos where cliente_id = new.cliente_id and creado_en > now() - interval '24 hours')
         >= private.config_num('max_pedidos_por_dia', 10) then
      raise exception 'LIMITE_PEDIDOS_DIA' using errcode = '54000'; end if;
  else
    if (select count(*) from public.cotizaciones where profesional_id = new.profesional_id and creado_en > now() - interval '24 hours')
         >= private.config_num('max_cotizaciones_por_dia', 30) then
      raise exception 'LIMITE_COTIZACIONES_DIA' using errcode = '54000'; end if;
    if new.monto_gs > 100000000 then raise exception 'MONTO_INVALIDO' using errcode = '23514'; end if;
  end if;
  return new;
end $$;
create trigger pedidos_limites before insert on public.pedidos
  for each row execute function private.trg_limites_pedidos();
create trigger cotizaciones_limites before insert on public.cotizaciones
  for each row execute function private.trg_limites_pedidos();

insert into public.configuracion (clave, valor, descripcion) values
  ('max_pedidos_abiertos',     '5',  'Pedidos abiertos a la vez por cliente'),
  ('max_pedidos_por_dia',      '10', 'Pedidos creados por cliente en 24 horas'),
  ('max_cotizaciones_por_dia', '30', 'Cotizaciones enviadas por profesional en 24 horas')
on conflict (clave) do nothing;

-- ---------- 3) Avisos dentro de la app ----------
create function private.avisar(p_perfil uuid, p_tipo text, p_titulo text, p_cuerpo text, p_url text) returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url) values (p_perfil, p_tipo, p_titulo, p_cuerpo, p_url)
$$;
revoke execute on function private.avisar(uuid, text, text, text, text) from public, anon, authenticated;

create function private.trg_avisos_pedido_nuevo() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_srv text;
begin
  select nombre into v_srv from public.servicios where id = new.servicio_id;
  if new.modo = 'directo' then
    perform private.avisar(new.profesional_id, 'pedido_directo', 'Te pidieron una cotización', v_srv, '/pro/pedidos/' || new.id);
  else
    -- Profesionales de la zona que ofrecen el servicio (tope 50, los mejor posicionados primero).
    insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
    select pr.perfil_id, 'pedido_nuevo', 'Nuevo pedido en tu zona', v_srv, '/pro/pedidos/' || new.id
    from public.profesionales pr
    where pr.estado_verificacion = 'aprobado' and pr.visible and pr.perfil_id <> new.cliente_id
      and exists (select 1 from public.profesional_cobertura c where c.profesional_id = pr.perfil_id and c.ciudad_id = new.ciudad_id)
      and exists (select 1 from public.profesional_servicios s where s.profesional_id = pr.perfil_id and s.servicio_id = new.servicio_id and s.activo)
    order by pr.calificacion_prom desc, pr.creado_en
    limit 50;
  end if;
  return new;
end $$;
create trigger pedidos_avisos_nuevo after insert on public.pedidos
  for each row execute function private.trg_avisos_pedido_nuevo();

create function private.trg_avisos_cotizacion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cliente uuid; v_nombre text;
begin
  begin
    select cliente_id into v_cliente from public.pedidos where id = new.pedido_id;
    select nombre_publico into v_nombre from public.profesionales where perfil_id = new.profesional_id;
    perform private.avisar(v_cliente, 'cotizacion_nueva', 'Recibiste una cotización', v_nombre, '/cliente/pedidos/' || new.pedido_id);
  end;
  return new;
end $$;
create trigger cotizaciones_avisos after insert on public.cotizaciones
  for each row execute function private.trg_avisos_cotizacion();

create function private.trg_avisos_estado_pedido() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.estado is not distinct from old.estado then return new; end if;
  if new.estado = 'aceptado' then
    perform private.avisar(new.profesional_id, 'cotizacion_aceptada', '¡Aceptaron tu cotización!', 'Ya podés ver el contacto y la dirección.', '/pro/pedidos/' || new.id);
    -- A quienes cotizaron y no fueron elegidos.
    insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
    select c.profesional_id, 'cotizacion_rechazada', 'El cliente eligió a otro profesional', null, '/pro/pedidos/' || new.id
    from public.cotizaciones c where c.pedido_id = new.id and c.estado = 'rechazada';
  elsif new.estado = 'terminado_por_pro' then
    perform private.avisar(new.cliente_id, 'trabajo_terminado', 'El profesional terminó el trabajo', 'Confirmá si está todo bien.', '/cliente/pedidos/' || new.id);
  elsif new.estado = 'completado' then
    perform private.avisar(new.profesional_id, 'trabajo_completado', 'El cliente confirmó el trabajo', null, '/pro/pedidos/' || new.id);
  elsif new.estado = 'cancelado' then
    -- Se avisa a la otra parte (si cancela el cliente, al profesional elegido; si cancela el profesional, al cliente).
    if new.profesional_id is not null and new.profesional_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid) then
      perform private.avisar(new.profesional_id, 'pedido_cancelado', 'Se canceló un trabajo', null, '/pro/pedidos/' || new.id);
    elsif new.cliente_id <> coalesce((select auth.uid()), '00000000-0000-0000-0000-000000000000'::uuid) then
      perform private.avisar(new.cliente_id, 'pedido_cancelado', 'El profesional canceló el trabajo', null, '/cliente/pedidos/' || new.id);
    end if;
  end if;
  return new;
end $$;
create trigger pedidos_avisos_estado after update of estado on public.pedidos
  for each row execute function private.trg_avisos_estado_pedido();

-- REVERTIR (manual): drop trigger pedidos_filtrar_contacto, cotizaciones_filtrar_contacto, pedidos_limites, cotizaciones_limites,
--   pedidos_avisos_nuevo, cotizaciones_avisos, pedidos_avisos_estado; drop function private.trg_filtrar_contacto(), trg_limites_pedidos(),
--   trg_avisos_pedido_nuevo(), trg_avisos_cotizacion(), trg_avisos_estado_pedido(), private.avisar(...);
--   delete from configuracion where clave in ('max_pedidos_abiertos','max_pedidos_por_dia','max_cotizaciones_por_dia').
