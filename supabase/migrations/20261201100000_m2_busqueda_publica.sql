-- M2 · Sitio público y búsqueda
-- Qué cambia: color por categoría, búsqueda pública de profesionales (función con ranking), tabla de interesados
--             (ciudades sin profesionales todavía), lectura pública acotada de reseñas y de UN parámetro de configuración.
-- Qué NO cambia: ninguna tabla existente pierde columnas ni datos. Revertir: ver el bloque "REVERTIR" al final.

-- ---------- 1) Un color por oficio ----------
alter table public.categorias add column color_clave text not null default 'otros';
alter table public.categorias add constraint categorias_color_clave_chk check (color_clave in (
  'hogar','construccion','electricidad','jardineria','limpieza','mascotas','plomeria',
  'tecnologia','clases','automotriz','belleza','pintura','eventos','otros'));
-- Las 14 categorías iniciales usan el color de su mismo nombre; las nuevas eligen uno de la paleta desde el admin.
update public.categorias set color_clave = slug where slug in (
  'hogar','construccion','electricidad','jardineria','limpieza','mascotas','plomeria',
  'tecnologia','clases','automotriz','belleza','pintura','eventos','otros');

-- ---------- 2) Normalización para buscar sin tildes ni mayúsculas ----------
create function private.norm(t text) returns text
language sql immutable parallel safe set search_path = public, extensions, pg_temp as $$
  select lower(extensions.unaccent(coalesce(t, '')))
$$;
grant execute on function private.norm(text) to anon, authenticated, service_role;

create index profesionales_nombre_trgm_idx on public.profesionales using gin (private.norm(nombre_publico) extensions.gin_trgm_ops);
create index profesional_servicios_titulo_trgm_idx on public.profesional_servicios using gin (private.norm(titulo) extensions.gin_trgm_ops);
create index servicios_nombre_trgm_idx on public.servicios using gin (private.norm(nombre) extensions.gin_trgm_ops);
create index profesional_cobertura_ciudad_pro_idx on public.profesional_cobertura (ciudad_id, profesional_id);
create index profesional_servicios_srv_pro_idx on public.profesional_servicios (servicio_id, profesional_id) where activo;

-- ---------- 3) Búsqueda pública ----------
-- SECURITY INVOKER: corre con los permisos de quien llama (anónimo) => RLS decide qué se ve:
-- solo profesionales aprobados y visibles, y sus servicios activos. No devuelve ningún dato privado (ni UUID, ni teléfono).
-- Ranking: destacado > calificación bayesiana (prior 5 reseñas de 4,0: evita premiar 1 sola reseña) > trabajos > antigüedad.
create function public.fn_buscar_profesionales(
  p_categoria text default null, p_ciudad text default null, p_servicio text default null,
  p_texto text default null, p_calif_min numeric default null,
  p_orden text default 'relevancia', p_limite integer default 12, p_offset integer default 0)
returns table (
  slug text, nombre_publico text, foto_path text, descripcion text, anios_experiencia smallint,
  calificacion_prom numeric, resenas_total integer, trabajos_completados integer, destacado boolean,
  precio_desde_gs bigint, servicios text[], ciudades text[], categorias text[], total bigint)
language sql stable security invoker set search_path = public, extensions, pg_temp as $$
  with q as (
    select nullif(trim(p_categoria), '') as cat, nullif(trim(p_ciudad), '') as ciu, nullif(trim(p_servicio), '') as srv,
           nullif(private.norm(trim(p_texto)), '') as txt,
           greatest(1, least(coalesce(p_limite, 12), 48)) as lim, greatest(0, coalesce(p_offset, 0)) as off
  ),
  base as (
    select p.slug, p.nombre_publico, p.foto_path, left(p.descripcion, 200) as descripcion, p.anios_experiencia,
           p.calificacion_prom, p.resenas_total, p.trabajos_completados, p.creado_en,
           (p.destacado_hasta is not null and p.destacado_hasta > now()) as destacado,
           s.precio_desde, s.titulos, s.cats, c.ciudades,
           ((5 * 4.0 + p.resenas_total * p.calificacion_prom) / (5.0 + p.resenas_total)) as bayes
    from public.profesionales p
    cross join q
    cross join lateral (
      select min(ps.precio_desde_gs) as precio_desde,
             (array_agg(ps.titulo order by ps.creado_en))[1:3] as titulos,
             array_agg(distinct cat.slug) as cats,
             count(*) as n
      from public.profesional_servicios ps
      join public.servicios sv on sv.id = ps.servicio_id
      join public.categorias cat on cat.id = sv.categoria_id
      where ps.profesional_id = p.perfil_id and ps.activo
        and (q.cat is null or cat.slug = q.cat)
        and (q.srv is null or sv.slug = q.srv)
    ) s
    cross join lateral (
      select (array_agg(ci.nombre order by ci.nombre))[1:5] as ciudades
      from public.profesional_cobertura pc join public.ciudades ci on ci.id = pc.ciudad_id
      where pc.profesional_id = p.perfil_id
    ) c
    where s.n > 0
      and (q.ciu is null or exists (
            select 1 from public.profesional_cobertura pc join public.ciudades ci on ci.id = pc.ciudad_id
            where pc.profesional_id = p.perfil_id and ci.slug = q.ciu))
      and (p_calif_min is null or (p.resenas_total > 0 and p.calificacion_prom >= p_calif_min))
      and (q.txt is null
           or private.norm(p.nombre_publico) like '%' || replace(replace(replace(q.txt, '\', '\\'), '%', '\%'), '_', '\_') || '%'
           or exists (
                select 1 from public.profesional_servicios ps
                join public.servicios sv on sv.id = ps.servicio_id join public.categorias cat on cat.id = sv.categoria_id
                where ps.profesional_id = p.perfil_id and ps.activo
                  and (private.norm(ps.titulo) like '%' || replace(replace(replace(q.txt, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                    or private.norm(sv.nombre) like '%' || replace(replace(replace(q.txt, '\', '\\'), '%', '\%'), '_', '\_') || '%'
                    or private.norm(cat.nombre) like '%' || replace(replace(replace(q.txt, '\', '\\'), '%', '\%'), '_', '\_') || '%')))
  )
  select b.slug, b.nombre_publico, b.foto_path, b.descripcion, b.anios_experiencia, b.calificacion_prom, b.resenas_total,
         b.trabajos_completados, b.destacado, b.precio_desde, b.titulos, b.ciudades, b.cats, count(*) over () as total
  from base b cross join q
  order by
    case when p_orden = 'precio_asc'  then b.precio_desde end asc  nulls last,
    case when p_orden = 'precio_desc' then b.precio_desde end desc nulls last,
    case when p_orden = 'calificacion' then b.bayes end desc,
    case when p_orden = 'recientes'    then b.creado_en end desc,
    b.destacado desc, b.bayes desc, b.trabajos_completados desc, b.creado_en desc, b.slug
  limit (select lim from q) offset (select off from q)
$$;

-- Combinaciones categoría × ciudad con profesionales: alimenta el sitemap y las páginas SEO.
create function public.fn_combinaciones_activas()
returns table (categoria text, ciudad text, profesionales bigint)
language sql stable security invoker set search_path = public, pg_temp as $$
  select cat.slug, ci.slug, count(distinct p.perfil_id)
  from public.profesionales p
  join public.profesional_servicios ps on ps.profesional_id = p.perfil_id and ps.activo
  join public.servicios sv on sv.id = ps.servicio_id
  join public.categorias cat on cat.id = sv.categoria_id
  join public.profesional_cobertura pc on pc.profesional_id = p.perfil_id
  join public.ciudades ci on ci.id = pc.ciudad_id
  group by cat.slug, ci.slug
$$;

grant execute on function public.fn_buscar_profesionales(text, text, text, text, numeric, text, integer, integer) to anon, authenticated;
grant execute on function public.fn_combinaciones_activas() to anon, authenticated;

-- ---------- 4) Un parámetro de configuración es público: el mínimo de profesionales para "abrir" una ciudad ----------
grant select on public.configuracion to anon;
create policy configuracion_leer_publico on public.configuracion for select to anon
  using (clave = 'min_profesionales_oleada');

-- ---------- 5) Reseñas: lectura pública SIN la identidad del cliente ----------
drop policy resenas_leer on public.resenas;
create policy resenas_leer_publico on public.resenas for select to anon using (visible);
create policy resenas_leer on public.resenas for select to authenticated
  using (visible or cliente_id = (select auth.uid()) or profesional_id = (select auth.uid()) or (select private.es_admin()));
revoke select on public.resenas from anon;
grant select (id, profesional_id, calificacion, comentario, respuesta_pro, creado_en, visible) on public.resenas to anon;

-- ---------- 6) Interesados: "Estamos sumando profesionales en tu zona" ----------
create table public.interesados (
  id              uuid primary key default gen_random_uuid(),
  email           text,
  telefono        text,
  ciudad_id       uuid not null references public.ciudades(id),
  categoria_id    uuid references public.categorias(id),
  consentimiento  boolean not null,
  origen          text not null default 'listado',
  creado_en       timestamptz not null default now(),
  check (consentimiento),                                            -- sin consentimiento expreso no se guarda
  check (email is not null or telefono is not null),
  check (email is null or (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  check (telefono is null or telefono ~ '^\+?[0-9]{8,15}$'),
  check (origen in ('listado', 'inicio', 'profesional'))
);
create unique index interesados_email_unico_idx on public.interesados (lower(email), ciudad_id, coalesce(categoria_id, '00000000-0000-0000-0000-000000000000'::uuid)) where email is not null;
create unique index interesados_tel_unico_idx on public.interesados (telefono, ciudad_id, coalesce(categoria_id, '00000000-0000-0000-0000-000000000000'::uuid)) where telefono is not null;
create index interesados_ciudad_idx on public.interesados (ciudad_id);
create index interesados_categoria_idx on public.interesados (categoria_id);

-- Freno básico contra abuso del formulario público: máximo 60 altas por minuto en todo el sitio.
create function private.trg_interesados_limite() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from public.interesados where creado_en > now() - interval '1 minute') >= 60 then
    raise exception 'DEMASIADAS_SOLICITUDES' using errcode = '54000';
  end if;
  return new;
end $$;
create trigger interesados_limite before insert on public.interesados
  for each row execute function private.trg_interesados_limite();

alter table public.interesados enable row level security;
create policy interesados_crear on public.interesados for insert to anon, authenticated with check (consentimiento);
create policy interesados_leer on public.interesados for select to authenticated using ((select private.es_admin()));
grant insert on public.interesados to anon, authenticated;
grant select on public.interesados to authenticated;

-- REVERTIR (manual, solo si hiciera falta): drop table public.interesados; drop function public.fn_buscar_profesionales(...);
--   drop function public.fn_combinaciones_activas(); alter table public.categorias drop column color_clave; y restaurar la política resenas_leer original.
