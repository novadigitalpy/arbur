-- M1 · 4/9 · Pedidos, cotizaciones, chat, reseñas y reclamos

create table public.pedidos (
  id                     uuid primary key default gen_random_uuid(),
  cliente_id             uuid not null references public.perfiles(id),
  servicio_id            uuid not null references public.servicios(id),
  direccion_id           uuid references public.direcciones(id) on delete set null,
  ciudad_id              uuid not null references public.ciudades(id),
  descripcion            text not null check (char_length(descripcion) between 10 and 3000),
  fotos                  text[] not null default '{}' check (cardinality(fotos) <= 8),
  fecha_preferida        date,
  franja                 public.franja_horaria not null default 'cualquiera',
  modo                   public.modo_pedido not null default 'abierto',
  profesional_id         uuid references public.profesionales(perfil_id),
  estado                 public.estado_pedido not null default 'abierto',
  monto_acordado_gs      bigint check (monto_acordado_gs > 0),
  comision_pct           numeric(5,2),
  comision_gs            bigint check (comision_gs >= 0),
  cotizacion_aceptada_id uuid,
  creado_en              timestamptz not null default now(),
  actualizado_en         timestamptz not null default now(),
  expira_en              timestamptz,
  terminado_en           timestamptz,
  autoconfirma_en        timestamptz,
  completado_en          timestamptz,
  check (modo = 'abierto' or profesional_id is not null)
);
create index pedidos_cliente_idx on public.pedidos (cliente_id, creado_en desc);
create index pedidos_profesional_idx on public.pedidos (profesional_id, estado);
create index pedidos_busqueda_idx on public.pedidos (ciudad_id, servicio_id, estado, creado_en desc);
create index pedidos_servicio_idx on public.pedidos (servicio_id);
create index pedidos_direccion_idx on public.pedidos (direccion_id);
create index pedidos_expira_idx on public.pedidos (expira_en) where estado in ('abierto', 'con_cotizaciones');
create index pedidos_autoconfirma_idx on public.pedidos (autoconfirma_en) where estado = 'terminado_por_pro';

create table public.cotizaciones (
  id                    uuid primary key default gen_random_uuid(),
  pedido_id             uuid not null references public.pedidos(id) on delete cascade,
  profesional_id        uuid not null references public.profesionales(perfil_id),
  monto_gs              bigint not null check (monto_gs > 0),
  comision_estimada_gs  bigint not null default 0 check (comision_estimada_gs >= 0),
  mensaje               text check (char_length(mensaje) <= 1000),
  valida_hasta          timestamptz not null,
  estado                public.estado_cotizacion not null default 'enviada',
  creado_en             timestamptz not null default now()
);
create unique index cotizaciones_una_activa_idx on public.cotizaciones (pedido_id, profesional_id) where estado = 'enviada';
create index cotizaciones_pedido_idx on public.cotizaciones (pedido_id);
create index cotizaciones_profesional_idx on public.cotizaciones (profesional_id, estado);

alter table public.pedidos
  add constraint pedidos_cotizacion_aceptada_fk
  foreign key (cotizacion_aceptada_id) references public.cotizaciones(id);
create index pedidos_cotizacion_aceptada_idx on public.pedidos (cotizacion_aceptada_id);

create table public.pedidos_estados (
  id         uuid primary key default gen_random_uuid(),
  pedido_id  uuid not null references public.pedidos(id) on delete cascade,
  de         public.estado_pedido,
  a          public.estado_pedido not null,
  actor_id   uuid,
  motivo     text,
  creado_en  timestamptz not null default clock_timestamp()
);
create index pedidos_estados_pedido_idx on public.pedidos_estados (pedido_id, creado_en);

-- Un hilo de chat = un pedido + un profesional (el cliente habla con cada cotizante por separado).
create table public.mensajes (
  id              uuid primary key default gen_random_uuid(),
  pedido_id       uuid not null references public.pedidos(id) on delete cascade,
  profesional_id  uuid not null references public.profesionales(perfil_id),
  emisor_id       uuid not null references public.perfiles(id),
  cuerpo          text not null check (char_length(cuerpo) between 1 and 2000),
  adjunto_path    text,
  leido_en        timestamptz,
  filtrado        boolean not null default false,
  creado_en       timestamptz not null default now()
);
create index mensajes_hilo_idx on public.mensajes (pedido_id, profesional_id, creado_en);
create index mensajes_emisor_idx on public.mensajes (emisor_id);
create index mensajes_profesional_idx on public.mensajes (profesional_id);

create table public.resenas (
  id              uuid primary key default gen_random_uuid(),
  pedido_id       uuid not null unique references public.pedidos(id),
  cliente_id      uuid not null references public.perfiles(id),
  profesional_id  uuid not null references public.profesionales(perfil_id),
  calificacion    smallint not null check (calificacion between 1 and 5),
  comentario      text check (char_length(comentario) <= 1500),
  respuesta_pro   text check (char_length(respuesta_pro) <= 1500),
  visible         boolean not null default true,
  creado_en       timestamptz not null default now()
);
create index resenas_profesional_idx on public.resenas (profesional_id, creado_en desc);
create index resenas_cliente_idx on public.resenas (cliente_id);

create table public.reclamos (
  id           uuid primary key default gen_random_uuid(),
  pedido_id    uuid not null references public.pedidos(id),
  creado_por   uuid not null references public.perfiles(id),
  motivo       text not null,
  descripcion  text,
  estado       public.estado_reclamo not null default 'abierto',
  resolucion   text,
  resuelto_por uuid references public.perfiles(id),
  creado_en    timestamptz not null default now(),
  resuelto_en  timestamptz
);
create index reclamos_pedido_idx on public.reclamos (pedido_id);
create index reclamos_creado_por_idx on public.reclamos (creado_por);
create index reclamos_resuelto_por_idx on public.reclamos (resuelto_por);

-- Pedidos: se crea con INSERT; TODA transición pasa por funciones fn_* (sin UPDATE directo).
grant select, insert on public.pedidos to authenticated;
grant select on public.cotizaciones, public.pedidos_estados to authenticated;
grant select, insert, update on public.mensajes to authenticated;
grant select on public.resenas to anon, authenticated;
grant insert, update on public.resenas to authenticated;
grant select, insert, update on public.reclamos to authenticated;
