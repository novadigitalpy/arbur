-- SOLO arbur-dev. Deja a "Pilar Pendiente" (pro3) como al inicio para repetir scripts/e2e-onboarding-dev.mjs.
-- Los archivos de Storage no se borran desde SQL: el E2E sube archivos nuevos cada vez (no molestan).
delete from public.verificaciones where profesional_id = 'de000000-0000-0000-0000-000000000006';
delete from public.fotos_trabajos where profesional_id = 'de000000-0000-0000-0000-000000000006';
delete from public.profesional_servicios where profesional_id = 'de000000-0000-0000-0000-000000000006' and titulo <> 'Detailing completo';
delete from public.profesional_cobertura where profesional_id = 'de000000-0000-0000-0000-000000000006' and ciudad_id <> (select id from public.ciudades where slug = 'ciudad-del-este');
update public.profesionales set estado_verificacion = 'pendiente', foto_path = null, insignia_antecedentes = false, fundador = false,
  descripcion = 'Todavía sin verificar' where perfil_id = 'de000000-0000-0000-0000-000000000006';
delete from public.notificaciones where perfil_id = 'de000000-0000-0000-0000-000000000006';
-- (opcional) para que scripts/e2e-dev.mjs vuelva a probar "cliente2 crea su perfil profesional":
-- delete from public.profesionales where perfil_id = 'de000000-0000-0000-0000-000000000003';
