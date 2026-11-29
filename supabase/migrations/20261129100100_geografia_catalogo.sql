-- M1 · 2/9 · Geografía de Paraguay y catálogo de servicios

create table public.departamentos (
  id      uuid primary key default gen_random_uuid(),
  codigo  smallint not null unique,            -- código DGEEC (0 = Capital)
  nombre  text not null unique,
  slug    text not null unique
);

create table public.ciudades (
  id               uuid primary key default gen_random_uuid(),
  departamento_id  uuid not null references public.departamentos(id),
  nombre           text not null,
  slug             text not null unique,
  activo           boolean not null default true,
  unique (departamento_id, nombre)
);
create index ciudades_departamento_idx on public.ciudades (departamento_id);

create table public.zonas (
  id         uuid primary key default gen_random_uuid(),
  ciudad_id  uuid not null references public.ciudades(id),
  nombre     text not null,
  slug       text not null,
  activo     boolean not null default true,
  unique (ciudad_id, slug)
);

create table public.categorias (
  id           uuid primary key default gen_random_uuid(),
  nombre       text not null,
  slug         text not null unique,
  descripcion  text,
  icono        text,
  orden        integer not null default 100,
  activo       boolean not null default true
);

create table public.servicios (
  id            uuid primary key default gen_random_uuid(),
  categoria_id  uuid not null references public.categorias(id),
  nombre        text not null,
  slug          text not null unique,
  descripcion   text,
  activo        boolean not null default true
);
create index servicios_categoria_idx on public.servicios (categoria_id);

-- Comisión versionada: nunca se pisa el historial, se agrega una fila nueva.
create table public.comisiones_config (
  id             uuid primary key default gen_random_uuid(),
  categoria_id   uuid references public.categorias(id),   -- null = global
  porcentaje     numeric(5,2) not null check (porcentaje >= 0 and porcentaje <= 100),
  monto_min_gs   bigint check (monto_min_gs >= 0),
  monto_max_gs   bigint check (monto_max_gs >= 0),
  vigente_desde  timestamptz not null default now(),
  creado_por     uuid,
  creado_en      timestamptz not null default now(),
  check (monto_min_gs is null or monto_max_gs is null or monto_min_gs <= monto_max_gs)
);
create index comisiones_config_busqueda_idx on public.comisiones_config (categoria_id, vigente_desde desc);

grant select on public.departamentos, public.ciudades, public.zonas,
                public.categorias, public.servicios to anon, authenticated;
grant insert, update, delete on public.departamentos, public.ciudades, public.zonas,
                public.categorias, public.servicios to authenticated;  -- solo admin vía RLS
grant select, insert on public.comisiones_config to authenticated;     -- solo agrega (historial)
