-- M1 · corrección posterior (hallazgo del advisor `function_search_path_mutable` en Supabase real).
-- Tres funciones NO definer quedaron sin search_path fijo. No cambia su comportamiento.
alter function private.es_rol_api() set search_path = public, pg_temp;
alter function private.transicion_valida(public.estado_pedido, public.estado_pedido) set search_path = public, pg_temp;
alter function private.trg_inmutable() set search_path = public, pg_temp;
