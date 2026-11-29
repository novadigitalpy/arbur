-- SOLO arbur-dev. Deja los usuarios de prueba como los crea seed_dev.sql, para repetir scripts/e2e-dev.mjs.
-- (cliente2 vuelve a ser solo cliente: la prueba E2E lo convierte en profesional.)
delete from public.profesionales where perfil_id = 'de000000-0000-0000-0000-000000000003';
