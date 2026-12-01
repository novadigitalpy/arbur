-- ============================================================
-- SEED DE DESARROLLO — SOLO para el proyecto arbur-dev. NUNCA en producción.
-- Crea usuarios de prueba que pueden iniciar sesión (email + contraseña) y datos mínimos.
-- Reemplazar __PASSWORD__ por la contraseña (está en .env.dev-users.local, fuera de Git).
-- Idempotente: se puede volver a ejecutar.
-- ============================================================
do $$
declare
  pw  text := '__PASSWORD__';
  cde uuid; srv uuid; u record;
  ids uuid[] := array[
    'de000000-0000-0000-0000-000000000001', 'de000000-0000-0000-0000-000000000002',
    'de000000-0000-0000-0000-000000000003', 'de000000-0000-0000-0000-000000000004',
    'de000000-0000-0000-0000-000000000005', 'de000000-0000-0000-0000-000000000006']::uuid[];
begin
  if pw like '%PASSWORD%' then raise exception 'Falta reemplazar __PASSWORD__'; end if;
  select id into cde from public.ciudades  where slug = 'ciudad-del-este';
  select id into srv from public.servicios where slug = 'detailing-y-pulido';

  for u in select * from (values
    (1, 'admin@arbur-dev.test',    'Dave',  'Admin',     '0981000001'),
    (2, 'cliente1@arbur-dev.test', 'Ana',   'Cliente',   '0981000002'),
    (3, 'cliente2@arbur-dev.test', 'Beto',  'Cliente',   '0981000003'),
    (4, 'pro1@arbur-dev.test',     'Pedro', 'Detailing', '0981000004'),
    (5, 'pro2@arbur-dev.test',     'Pablo', 'Auto',      '0981000005'),
    (6, 'pro3@arbur-dev.test',     'Pilar', 'Pendiente', '0981000006')
  ) as t(n, email, nombre, apellido, tel)
  loop
    if not exists (select 1 from auth.users where email = u.email) then
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, recovery_token, email_change_token_new, email_change)
      values (
        '00000000-0000-0000-0000-000000000000', ids[u.n], 'authenticated', 'authenticated', u.email,
        extensions.crypt(pw, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}',
        jsonb_build_object('nombre', u.nombre, 'apellido', u.apellido, 'telefono', u.tel),
        now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), ids[u.n], ids[u.n]::text,
              jsonb_build_object('sub', ids[u.n]::text, 'email', u.email, 'email_verified', true, 'phone_verified', false),
              'email', now(), now(), now());
    end if;
  end loop;

  -- Roles y datos (el trigger de alta ya creó los perfiles).
  update public.perfiles set es_admin = true where id = ids[1];

  insert into public.profesionales (perfil_id, nombre_publico, descripcion, estado_verificacion) values
    (ids[4], 'Pedro Detailing', 'Lavado y pulido a domicilio',  'aprobado'),
    (ids[5], 'Pablo Auto',      'Servicio automotriz integral', 'aprobado'),
    (ids[6], 'Pilar Pendiente', 'Todavía sin verificar',        'pendiente')
  on conflict (perfil_id) do nothing;

  insert into public.profesional_servicios (profesional_id, servicio_id, titulo, precio_desde_gs)
  select p, srv, 'Detailing completo', 450000 from unnest(array[ids[4], ids[5], ids[6]]) p
  where not exists (select 1 from public.profesional_servicios x where x.profesional_id = p);

  insert into public.profesional_cobertura (profesional_id, ciudad_id)
  select p, cde from unnest(array[ids[4], ids[5], ids[6]]) p on conflict do nothing;

  insert into public.direcciones (perfil_id, alias, ciudad_id, calle, referencia, es_principal)
  select ids[2], 'Casa', cde, 'Av. Secreta 123', 'Portón verde', true
  where not exists (select 1 from public.direcciones where perfil_id = ids[2]);

  -- Saldo inicial para poder probar cotizaciones (ajuste con clave idempotente).
  if not exists (select 1 from public.movimientos where idempotency_key = 'seed-dev-pro1') then
    perform private.mover(ids[4], 'ajuste_admin', 200000, 0, null, null, 'Saldo inicial de desarrollo', 'seed-dev-pro1', ids[1]);
  end if;
  if not exists (select 1 from public.movimientos where idempotency_key = 'seed-dev-pro2') then
    perform private.mover(ids[5], 'ajuste_admin', 200000, 0, null, null, 'Saldo inicial de desarrollo', 'seed-dev-pro2', ids[1]);
  end if;
end $$;

-- ---- M2: profesionales extra para probar el sitio público (solo desarrollo) ----
-- Ciudad del Este / Automotriz llega a 3 (listado activo); Asunción / Limpieza queda con 1 ("estamos sumando").
do $$
declare
  pw text := '__PASSWORD__'; cde uuid; asu uuid; srv_pulido uuid; srv_limp uuid; u record;
  ids uuid[] := array['de000000-0000-0000-0000-000000000007', 'de000000-0000-0000-0000-000000000008']::uuid[];
begin
  if pw like '%PASSWORD%' then raise exception 'Falta reemplazar __PASSWORD__'; end if;
  select id into cde from public.ciudades where slug = 'ciudad-del-este';
  select id into asu from public.ciudades where slug = 'asuncion';
  select id into srv_pulido from public.servicios where slug = 'detailing-y-pulido';
  select id into srv_limp from public.servicios where slug = 'limpieza-post-obra';

  for u in select * from (values
    (1, 'pro4@arbur-dev.test', 'Paulo', 'Pulido',   '0981000007'),
    (2, 'pro5@arbur-dev.test', 'Lucía', 'Limpieza', '0981000008')
  ) as t(n, email, nombre, apellido, tel)
  loop
    if not exists (select 1 from auth.users where email = u.email) then
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
      values ('00000000-0000-0000-0000-000000000000', ids[u.n], 'authenticated', 'authenticated', u.email,
        extensions.crypt(pw, extensions.gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}',
        jsonb_build_object('nombre', u.nombre, 'apellido', u.apellido, 'telefono', u.tel), now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), ids[u.n], ids[u.n]::text,
        jsonb_build_object('sub', ids[u.n]::text, 'email', u.email, 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now());
    end if;
  end loop;

  insert into public.profesionales (perfil_id, nombre_publico, descripcion, estado_verificacion) values
    (ids[1], 'Paulo Pulido',  'Pulido y cuidado de pintura automotriz',  'aprobado'),
    (ids[2], 'Lucía Limpieza', 'Limpieza profunda de casas y obras',     'aprobado')
  on conflict (perfil_id) do nothing;

  insert into public.profesional_servicios (profesional_id, servicio_id, titulo, precio_desde_gs)
  select ids[1], srv_pulido, 'Pulido completo', 380000
  where not exists (select 1 from public.profesional_servicios x where x.profesional_id = ids[1]);
  insert into public.profesional_servicios (profesional_id, servicio_id, titulo, precio_desde_gs)
  select ids[2], srv_limp, 'Limpieza post obra', 250000
  where not exists (select 1 from public.profesional_servicios x where x.profesional_id = ids[2]);

  insert into public.profesional_cobertura (profesional_id, ciudad_id) values (ids[1], cde), (ids[2], asu) on conflict do nothing;
end $$;
