-- ============================================================
-- MIGRACIÓN DE DATOS: esquema anterior -> esquema nuevo (M1)
-- Ejecutar UNA vez en producción DESPUÉS de aplicar las migraciones.
-- Es IDEMPOTENTE: correrla de nuevo no duplica nada. No borra ni modifica las tablas viejas.
-- Qué copia:
--   profiles (+ auth.users)        -> perfiles
--   professional_profiles          -> profesionales (+ billetera por trigger) + cobertura (ciudad por nombre)
--   professional_services          -> profesional_servicios (precio en Gs. enteros)
-- Qué NO copia (a propósito): la foto (era una URL externa, no un archivo de Storage), y no
-- aprueba a nadie: todo profesional migrado queda 'pendiente' hasta que un admin lo verifique.
-- ============================================================
begin;

-- 1) Perfiles para TODOS los usuarios existentes (es_admin siempre false; el primer admin se asigna aparte).
insert into public.perfiles (id, nombre, apellido, telefono)
select u.id,
       left(nullif(split_part(nombre_completo, ' ', 1), ''), 80),
       left(nullif(trim(substr(nombre_completo, length(split_part(nombre_completo, ' ', 1)) + 1)), ''), 80),
       left(coalesce(lp.phone, u.raw_user_meta_data ->> 'phone'), 30)
from auth.users u
left join public.profiles lp on lp.id = u.id
cross join lateral (select coalesce(lp.full_name, u.raw_user_meta_data ->> 'full_name', '') as nombre_completo) n
on conflict (id) do nothing;

-- 2) Profesionales (un perfil profesional por usuario, como exigía el esquema anterior).
insert into public.profesionales (perfil_id, nombre_publico, descripcion, visible)
select pp.user_id,
       left(coalesce(nullif(trim(pp.business_name), ''), nullif(trim(pp.professional_name), ''), 'Profesional'), 80),
       left(pp.description, 2000),
       coalesce(pp.is_available, true)
from public.professional_profiles pp
join public.perfiles p on p.id = pp.user_id
on conflict (perfil_id) do nothing;

-- 3) Cobertura: se resuelve por NOMBRE de ciudad (corrige errores de carga como departamento
--    "Itapúa" con ciudad "Ciudad del Este", que en realidad es Alto Paraná).
insert into public.profesional_cobertura (profesional_id, ciudad_id)
select pp.user_id, c.id
from public.professional_profiles pp
join public.profesionales pr on pr.perfil_id = pp.user_id
join public.ciudades c on c.slug = private.slugify(pp.city)
on conflict do nothing;

-- 4) Servicios del profesional. Se asigna el servicio del catálogo más cercano:
--    "detailing/pulido" -> Detailing y pulido; si no, el "General" de su categoría; si no, Otros.
insert into public.profesional_servicios (profesional_id, servicio_id, titulo, descripcion, precio_desde_gs, activo)
select ps.professional_id,
       coalesce(
         (select s.id from public.servicios s
           where s.slug = 'detailing-y-pulido' and private.slugify(coalesce(ps.name, '')) ~ '^(detailing|pulid)'),
         (select s.id from public.servicios s join public.categorias c on c.id = s.categoria_id
           where c.slug = private.slugify(ps.category) and s.slug = c.slug || '-general'),
         (select id from public.servicios where slug = 'otros-general')),
       left(coalesce(nullif(trim(ps.name), ''), 'Servicio'), 80),
       left(ps.description, 1000),
       round(coalesce(ps.price, ps.price_from))::bigint,
       coalesce(ps.is_available, true)
from public.professional_services ps
join public.profesionales pr on pr.perfil_id = ps.professional_id
where not exists (select 1 from public.profesional_servicios x
                  where x.profesional_id = ps.professional_id
                    and x.titulo = left(coalesce(nullif(trim(ps.name), ''), 'Servicio'), 80));

-- 5) Informe.
do $$
declare r record;
begin
  raise notice 'perfiles: %  profesionales: %  cobertura: %  servicios del profesional: %',
    (select count(*) from public.perfiles), (select count(*) from public.profesionales),
    (select count(*) from public.profesional_cobertura), (select count(*) from public.profesional_servicios);
  for r in select pp.user_id, pp.city from public.professional_profiles pp
            where not exists (select 1 from public.profesional_cobertura c where c.profesional_id = pp.user_id)
  loop raise notice 'REVISAR: sin cobertura (ciudad "%" no encontrada) para %', r.city, r.user_id; end loop;
end $$;

commit;
