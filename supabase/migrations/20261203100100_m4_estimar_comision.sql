-- M4 · El profesional ve cuánto se le retendrá ANTES de cotizar (una sola fuente de verdad: la misma regla del ledger).
create function public.fn_estimar_comision(p_servicio_id uuid, p_monto_gs bigint)
returns table (porcentaje numeric, comision_gs bigint)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.pct, c.gs from private.calcular_comision(p_servicio_id, p_monto_gs) c
  where auth.uid() is not null and p_monto_gs > 0 and p_monto_gs <= 100000000
$$;
revoke execute on function public.fn_estimar_comision(uuid, bigint) from public, anon;
grant execute on function public.fn_estimar_comision(uuid, bigint) to authenticated;
-- REVERTIR: drop function public.fn_estimar_comision(uuid, bigint);
