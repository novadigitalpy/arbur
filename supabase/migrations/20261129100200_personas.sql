-- M1 · 3/9 · Personas: perfiles, direcciones, profesionales y verificación

create table public.perfiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  nombre         text,
  apellido       text,
  telefono       text,
  foto_path      text,
  es_admin       boolean not null default false,
  estado         public.estado_cuenta not null default 'activo',
  creado_en      timestamptz not null default now(),
  actualizado_en timestamptz not null default now()
);

create table public.direcciones (
  id            uuid primary key default gen_random_uuid(),
  perfil_id     uuid not null references public.perfiles(id) on delete cascade,
  alias         text not null default 'Casa',
  ciudad_id     uuid not null references public.ciudades(id),
  zona_id       uuid references public.zonas(id),
  calle         text not null,
  referencia    text,
  lat           double precision check (lat between -90 and 90),
  lng           double precision check (lng between -180 and 180),
  es_principal  boolean not null default false,
  creado_en     timestamptz not null default now()
);
create index direcciones_perfil_idx on public.direcciones (perfil_id);
create index direcciones_ciudad_idx on public.direcciones (ciudad_id);
create index direcciones_zona_idx on public.direcciones (zona_id);
create unique index direcciones_una_principal_idx on public.direcciones (perfil_id) where es_principal;

create table public.profesionales (
  perfil_id            uuid primary key references public.perfiles(id) on delete cascade,
  nombre_publico       text not null check (char_length(nombre_publico) between 2 and 80),
  slug                 text not null unique default '',   -- lo genera el trigger (nombre + id corto)
  foto_path            text,
  descripcion          text check (char_length(descripcion) <= 2000),
  anios_experiencia    smallint check (anios_experiencia between 0 and 70),
  estado_verificacion  public.estado_verificacion not null default 'pendiente',
  visible              boolean not null default true,
  destacado_hasta      timestamptz,
  calificacion_prom    numeric(3,2) not null default 0,
  resenas_total        integer not null default 0,
  trabajos_completados integer not null default 0,
  tiempo_resp_prom_min integer,
  creado_en            timestamptz not null default now(),
  actualizado_en       timestamptz not null default now()
);
create index profesionales_listado_idx on public.profesionales (estado_verificacion, visible, destacado_hasta desc nulls last);

create table public.profesional_servicios (
  id               uuid primary key default gen_random_uuid(),
  profesional_id   uuid not null references public.profesionales(perfil_id) on delete cascade,
  servicio_id      uuid not null references public.servicios(id),
  titulo           text not null check (char_length(titulo) between 2 and 80),
  descripcion      text check (char_length(descripcion) <= 1000),
  precio_desde_gs  bigint check (precio_desde_gs >= 0),
  unidad           text,                       -- 'por hora', 'por trabajo', 'por m2'...
  activo           boolean not null default true,
  creado_en        timestamptz not null default now()
);
create index profesional_servicios_pro_idx on public.profesional_servicios (profesional_id);
create index profesional_servicios_servicio_idx on public.profesional_servicios (servicio_id) where activo;

create table public.profesional_cobertura (
  id              uuid primary key default gen_random_uuid(),
  profesional_id  uuid not null references public.profesionales(perfil_id) on delete cascade,
  ciudad_id       uuid not null references public.ciudades(id),
  zona_id         uuid references public.zonas(id)
);
create unique index profesional_cobertura_unica_idx
  on public.profesional_cobertura (profesional_id, ciudad_id, coalesce(zona_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index profesional_cobertura_ciudad_idx on public.profesional_cobertura (ciudad_id);
create index profesional_cobertura_zona_idx on public.profesional_cobertura (zona_id);

create table public.fotos_trabajos (
  id              uuid primary key default gen_random_uuid(),
  profesional_id  uuid not null references public.profesionales(perfil_id) on delete cascade,
  path            text not null,
  descripcion     text,
  orden           integer not null default 0,
  creado_en       timestamptz not null default now()
);
create index fotos_trabajos_pro_idx on public.fotos_trabajos (profesional_id, orden);

create table public.verificaciones (
  id              uuid primary key default gen_random_uuid(),
  profesional_id  uuid not null references public.profesionales(perfil_id) on delete cascade,
  tipo            public.tipo_verificacion not null,
  path            text not null,
  estado          public.estado_documento not null default 'pendiente',
  revisado_por    uuid references public.perfiles(id),
  motivo_rechazo  text,
  creado_en       timestamptz not null default now(),
  revisado_en     timestamptz
);
create index verificaciones_pro_idx on public.verificaciones (profesional_id);
create index verificaciones_revisado_por_idx on public.verificaciones (revisado_por);
create index verificaciones_cola_idx on public.verificaciones (estado, creado_en) where estado = 'pendiente';

grant select, update on public.perfiles to authenticated;
grant select, insert, update, delete on public.direcciones to authenticated;
grant select on public.profesionales, public.profesional_servicios,
                public.profesional_cobertura, public.fotos_trabajos to anon, authenticated;
grant insert, update, delete on public.profesionales, public.profesional_servicios,
                public.profesional_cobertura, public.fotos_trabajos to authenticated;
grant select, insert, update on public.verificaciones to authenticated;
