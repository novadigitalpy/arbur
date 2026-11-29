-- Helpers de prueba + usuarios de cada rol (se confirman: los demás tests los usan y hacen rollback).
create schema test;
grant usage on schema test to public;

create function test.login(p_uid uuid, p_aal text default 'aal1') returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', p_aal)::text, true);
end $$;
create function test.anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'anon', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
end $$;
create function test.root() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create function test.ok(c boolean, msg text) returns void language plpgsql as $$
begin
  if c is not true then raise exception 'FALLO: %', msg; end if;
  raise notice 'ok   - %', msg;
end $$;
create function test.eq(a text, b text, msg text) returns void language plpgsql as $$
begin
  if a is distinct from b then raise exception 'FALLO: % (esperado %, obtenido %)', msg, b, a; end if;
  raise notice 'ok   - %', msg;
end $$;
-- Ejecuta p_sql y exige que falle con un mensaje que contenga p_frag.
create function test.throws(p_sql text, p_frag text, p_msg text) returns void language plpgsql as $$
declare v_err text;
begin
  begin execute p_sql; exception when others then v_err := sqlerrm; end;
  if v_err is null then raise exception 'FALLO: % (no lanzó error, se esperaba "%")', p_msg, p_frag; end if;
  if position(p_frag in v_err) = 0 then
    raise exception 'FALLO: % (error "%" no contiene "%")', p_msg, v_err, p_frag; end if;
  raise notice 'ok   - % [%]', p_msg, v_err;
end $$;
-- Ejecuta p_sql y devuelve cuántas filas afectó (para UPDATE/DELETE filtrados por RLS).
create function test.rows(p_sql text) returns bigint language plpgsql as $$
declare n bigint;
begin execute p_sql; get diagnostics n = row_count; return n; end $$;

create function test.nuevo_pedido(p_cliente uuid) returns uuid language plpgsql as $$
declare v uuid;
begin
  insert into public.pedidos (cliente_id, servicio_id, direccion_id, ciudad_id, descripcion)
  values (p_cliente, (select id from public.servicios where slug = 'detailing-y-pulido'),
          'd1000000-0000-0000-0000-000000000001', (select id from public.ciudades where slug = 'ciudad-del-este'),
          'Pulido completo y lavado de mi auto')
  returning id into v;
  return v;
end $$;

-- ---- usuarios (los perfiles los crea el trigger de alta) ----
insert into auth.users (id, email, raw_user_meta_data) values
 ('c1111111-1111-1111-1111-111111111111', 'cliente1@test.py', '{"nombre":"Ana","apellido":"Cliente","telefono":"0981111111"}'),
 ('c2222222-2222-2222-2222-222222222222', 'cliente2@test.py', '{"nombre":"Beto","apellido":"Cliente2","telefono":"0982222222"}'),
 ('b1111111-1111-1111-1111-111111111111', 'pro1@test.py',     '{"nombre":"Pedro","apellido":"Uno","telefono":"0983111111"}'),
 ('b2222222-2222-2222-2222-222222222222', 'pro2@test.py',     '{"nombre":"Pablo","apellido":"Dos","telefono":"0983222222"}'),
 ('b3333333-3333-3333-3333-333333333333', 'pro3@test.py',     '{"nombre":"Pilar","apellido":"Tres","telefono":"0983333333"}'),
 ('ad000000-0000-0000-0000-000000000001', 'admin@test.py',    '{"nombre":"Dave","apellido":"Admin","es_admin":true,"role":"admin"}');

update public.perfiles set es_admin = true where id = 'ad000000-0000-0000-0000-000000000001';

insert into public.profesionales (perfil_id, nombre_publico, descripcion, estado_verificacion) values
 ('b1111111-1111-1111-1111-111111111111', 'Pedro Detailing', 'Pulido y lavado a domicilio', 'aprobado'),
 ('b2222222-2222-2222-2222-222222222222', 'Pablo Auto',      'Servicio automotriz',         'aprobado'),
 ('b3333333-3333-3333-3333-333333333333', 'Pilar Pendiente', 'Todavía sin aprobar',        'pendiente');

insert into public.profesional_servicios (profesional_id, servicio_id, titulo, precio_desde_gs)
select p, (select id from public.servicios where slug = 'detailing-y-pulido'), 'Detailing completo', 450000
from unnest(array['b1111111-1111-1111-1111-111111111111','b2222222-2222-2222-2222-222222222222',
                  'b3333333-3333-3333-3333-333333333333']::uuid[]) p;
insert into public.profesional_cobertura (profesional_id, ciudad_id)
select p, (select id from public.ciudades where slug = 'ciudad-del-este')
from unnest(array['b1111111-1111-1111-1111-111111111111','b2222222-2222-2222-2222-222222222222',
                  'b3333333-3333-3333-3333-333333333333']::uuid[]) p;

insert into public.direcciones (id, perfil_id, alias, ciudad_id, calle, referencia, es_principal) values
 ('d1000000-0000-0000-0000-000000000001', 'c1111111-1111-1111-1111-111111111111', 'Casa',
  (select id from public.ciudades where slug = 'ciudad-del-este'), 'Av. Secreta 123', 'Portón verde', true);
