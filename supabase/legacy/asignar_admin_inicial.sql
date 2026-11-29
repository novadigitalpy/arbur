-- Asigna el PRIMER administrador. Ejecutar en el SQL Editor de Supabase (rol postgres).
-- 1) Cambiá el email por el tuyo. 2) Ejecutá. 3) Activá MFA en tu cuenta (el panel admin exige aal2).
update public.perfiles
   set es_admin = true
 where id = (select id from auth.users where email = 'CAMBIAR-POR-TU-EMAIL@ejemplo.com');
-- Verificación: debe devolver 1 fila.
select p.id, u.email, p.es_admin from public.perfiles p join auth.users u on u.id = p.id where p.es_admin;
