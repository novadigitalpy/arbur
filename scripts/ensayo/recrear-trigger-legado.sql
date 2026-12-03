-- SOLO PARA EL ENSAYO con una copia restaurada de producción: un pg_restore del esquema "public" NO trae los triggers que viven sobre auth.users.
-- Sin este trigger, el ensayo no probaría que la migración lo reemplaza (en producción sí existe). Se recrea tal como lo describe la auditoría M0.
-- Si la función del esquema anterior no existe, no hace nada. NUNCA se corre contra producción (ensayar.sh no lo permite).
do $$
begin
  if to_regprocedure('public.handle_new_user()') is not null
     and not exists (select 1 from pg_trigger where tgrelid = 'auth.users'::regclass and tgname = 'on_auth_user_created') then
    create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
    raise notice 'trigger legado on_auth_user_created recreado para el ensayo';
  end if;
end $$;
