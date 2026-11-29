-- M1 · cierre · Tareas programadas y parche mínimo del esquema anterior.

-- pg_cron: expirar pedidos / vencer planes (cada 10 min) y auto-confirmar trabajos (cada 15 min).
-- Se omite si la extensión no está disponible (p. ej. Postgres local de pruebas).
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('arbur-expirar-pedidos',   '*/10 * * * *', 'select private.expirar_pedidos()');
    perform cron.schedule('arbur-autoconfirmar',     '*/15 * * * *', 'select private.autoconfirmar_pedidos()');
  else
    raise notice 'pg_cron no disponible: programar manualmente private.expirar_pedidos() y private.autoconfirmar_pedidos()';
  end if;
end $$;

-- Hallazgo M2 de la auditoría: la función del esquema anterior era ejecutable por RPC.
-- Solo se le quitan los permisos; NO se borra nada (las tablas viejas se retiran aparte, con OK de Dave).
do $$
begin
  if to_regprocedure('public.handle_new_user()') is not null then
    revoke execute on function public.handle_new_user() from public, anon, authenticated;
  end if;
end $$;
