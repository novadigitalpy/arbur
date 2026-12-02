-- M6 · ajustes de cobro: cada método de recarga se puede habilitar/pausar desde el panel (sin borrarlo) y se prepara la
-- facturación (RUC) como "próximamente". Qué cambia: fn_solicitar_recarga respeta "activo"; dos claves nuevas de configuración.
-- Revertir: restaurar fn_solicitar_recarga de 20261205100000 y borrar las claves 'datos_fiscales' y 'facturacion_habilitada'.

create or replace function public.fn_solicitar_recarga(p_monto_gs bigint, p_metodo text, p_comprobante_path text,
                                            p_idem text default null, p_referencia text default null)
returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := private.uid_activo(); v_id uuid; v_ref text := btrim(coalesce(p_referencia, '')); v_nombre text;
begin
  if not exists (select 1 from public.profesionales where perfil_id = v_uid) then
    raise exception 'NO_ES_PROFESIONAL'; end if;
  if p_monto_gs is null or p_monto_gs < private.config_num('recarga_minima_gs', 50000) then
    raise exception 'MONTO_MENOR_AL_MINIMO'; end if;
  if p_monto_gs > private.config_num('recarga_maxima_gs', 20000000) then raise exception 'MONTO_MAYOR_AL_MAXIMO'; end if;
  -- El método tiene que ser uno de los habilitados por el administrador.
  if p_metodo is null or not exists (select 1 from public.configuracion c, jsonb_array_elements(c.valor) m
                                      where c.clave = 'recarga_cuentas' and lower(m ->> 'metodo') = lower(btrim(p_metodo))
                                        and coalesce((m ->> 'activo')::boolean, true)) then
    raise exception 'METODO_REQUERIDO'; end if;
  if p_comprobante_path is null or p_comprobante_path !~ ('^' || v_uid::text || '/recarga-[0-9a-f-]{36}\.(jpg|png|webp|pdf)$') then
    raise exception 'COMPROBANTE_INVALIDO'; end if;
  if v_ref !~ '^[A-Za-z0-9][A-Za-z0-9 ./-]{3,39}$' then raise exception 'REFERENCIA_REQUERIDA'; end if;
  if p_idem is not null then
    select id into v_id from public.recargas where profesional_id = v_uid and idempotency_key = p_idem;
    if found then return v_id; end if;
  end if;
  if (select count(*) from public.recargas where profesional_id = v_uid and estado = 'pendiente')
       >= private.config_num('max_recargas_pendientes', 3) then raise exception 'DEMASIADAS_PENDIENTES'; end if;
  begin
    insert into public.recargas (profesional_id, monto_gs, metodo, comprobante_path, idempotency_key, ref_externa)
    values (v_uid, p_monto_gs, (select m ->> 'metodo' from public.configuracion c, jsonb_array_elements(c.valor) m
                                where c.clave = 'recarga_cuentas' and lower(m ->> 'metodo') = lower(btrim(p_metodo))
                                  and coalesce((m ->> 'activo')::boolean, true) limit 1),
            p_comprobante_path, p_idem, v_ref)
    returning id into v_id;
  exception when unique_violation then raise exception 'REFERENCIA_REPETIDA';
  end;
  select nombre_publico into v_nombre from public.profesionales where perfil_id = v_uid;
  insert into public.notificaciones (perfil_id, tipo, titulo, cuerpo, url)
  select id, 'recarga_pendiente', 'Nueva recarga para revisar',
         v_nombre || ' · ' || replace(to_char(p_monto_gs, 'FM999,999,999,999'), ',', '.') || ' Gs.', '/admin/recargas'
  from public.perfiles where es_admin and estado = 'activo';
  return v_id;
end $$;

-- Los métodos que ya existían quedan habilitados (el administrador puede pausar cada uno desde el panel).
update public.configuracion set valor = (
  select jsonb_agg(m || jsonb_build_object('activo', coalesce((m ->> 'activo')::boolean, true)))
  from jsonb_array_elements(valor) m)
where clave = 'recarga_cuentas' and jsonb_typeof(valor) = 'array';

insert into public.configuracion (clave, valor, descripcion) values
  ('datos_fiscales', '{"razon_social":"","ruc":"","estado":"pendiente"}'::jsonb, 'Datos para la facturación de comisiones (RUC). PENDIENTE: todavía no se emiten facturas'),
  ('facturacion_habilitada', 'false'::jsonb, 'Se activará cuando haya RUC y el contador defina el tratamiento de la comisión')
on conflict (clave) do nothing;
