-- M1 · 5/9 · Dinero (billeteras, ledger, recargas, planes) y sistema
-- REGLA DE ORO: todo monto es bigint en guaraníes. Los saldos solo se tocan desde fn_*.

create table public.billeteras (
  profesional_id  uuid primary key references public.profesionales(perfil_id) on delete cascade,
  saldo_gs        bigint not null default 0 check (saldo_gs >= 0),
  retenido_gs     bigint not null default 0 check (retenido_gs >= 0),
  actualizado_en  timestamptz not null default now()
);

create table public.recargas (
  id               uuid primary key default gen_random_uuid(),
  profesional_id   uuid not null references public.profesionales(perfil_id),
  monto_gs         bigint not null check (monto_gs > 0),
  metodo           text not null,
  comprobante_path text,
  estado           public.estado_recarga not null default 'pendiente',
  revisado_por     uuid references public.perfiles(id),
  motivo_rechazo   text,
  ref_externa      text,
  idempotency_key  text,
  creado_en        timestamptz not null default now(),
  revisado_en      timestamptz
);
create unique index recargas_idem_idx on public.recargas (profesional_id, idempotency_key) where idempotency_key is not null;
create index recargas_cola_idx on public.recargas (estado, creado_en);
create index recargas_revisado_por_idx on public.recargas (revisado_por);

-- Libro de movimientos: INMUTABLE (trigger lo bloquea). Guarda deltas y saldos posteriores.
create table public.movimientos (
  id                uuid primary key default gen_random_uuid(),
  billetera_id      uuid not null references public.billeteras(profesional_id),
  tipo              public.tipo_movimiento not null,
  monto_gs          bigint not null check (monto_gs > 0),
  delta_saldo_gs    bigint not null,
  delta_retenido_gs bigint not null,
  saldo_post_gs     bigint not null check (saldo_post_gs >= 0),
  retenido_post_gs  bigint not null check (retenido_post_gs >= 0),
  pedido_id         uuid references public.pedidos(id),
  recarga_id        uuid references public.recargas(id),
  motivo            text,
  idempotency_key   text not null unique,
  creado_por        uuid,
  creado_en         timestamptz not null default clock_timestamp(),
  check (delta_saldo_gs <> 0 or delta_retenido_gs <> 0)
);
create index movimientos_billetera_idx on public.movimientos (billetera_id, creado_en desc);
create index movimientos_pedido_idx on public.movimientos (pedido_id);
create index movimientos_recarga_idx on public.movimientos (recarga_id);

create table public.planes (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null,
  slug          text not null unique,
  precio_gs     bigint not null check (precio_gs >= 0),
  duracion_dias integer not null check (duracion_dias > 0),
  beneficios    jsonb not null default '{}'::jsonb,
  activo        boolean not null default true
);

create table public.suscripciones (
  id              uuid primary key default gen_random_uuid(),
  profesional_id  uuid not null references public.profesionales(perfil_id),
  plan_id         uuid not null references public.planes(id),
  desde           timestamptz not null,
  hasta           timestamptz not null,
  estado          public.estado_suscripcion not null default 'activa',
  movimiento_id   uuid references public.movimientos(id),
  check (hasta > desde)
);
create index suscripciones_pro_idx on public.suscripciones (profesional_id, hasta desc);
create index suscripciones_plan_idx on public.suscripciones (plan_id);
create index suscripciones_mov_idx on public.suscripciones (movimiento_id);

create table public.notificaciones (
  id               uuid primary key default gen_random_uuid(),
  perfil_id        uuid not null references public.perfiles(id) on delete cascade,
  tipo             text not null,
  titulo           text not null,
  cuerpo           text,
  url              text,
  leida            boolean not null default false,
  canales_enviados jsonb not null default '{}'::jsonb,
  creado_en        timestamptz not null default now()
);
create index notificaciones_perfil_idx on public.notificaciones (perfil_id, leida, creado_en desc);

create table public.configuracion (
  clave           text primary key,
  valor           jsonb not null,
  descripcion     text,
  actualizado_en  timestamptz not null default now()
);

create table public.auditoria (
  id          bigint generated always as identity primary key,
  actor_id    uuid,
  accion      text not null,
  entidad     text not null,
  entidad_id  text,
  antes       jsonb,
  despues     jsonb,
  ip          text,
  creado_en   timestamptz not null default now()
);
create index auditoria_entidad_idx on public.auditoria (entidad, entidad_id, creado_en desc);
create index auditoria_actor_idx on public.auditoria (actor_id, creado_en desc);

-- Dinero: el cliente SOLO lee. Escribir = ejecutar fn_*.
grant select on public.billeteras, public.movimientos, public.recargas, public.suscripciones to authenticated;
grant select on public.planes to anon, authenticated;
grant insert, update on public.planes to authenticated;               -- solo admin vía RLS
grant select on public.configuracion to authenticated;
grant insert, update on public.configuracion to authenticated;        -- solo admin vía RLS
grant select, update on public.notificaciones to authenticated;
grant select on public.auditoria to authenticated;                    -- solo admin vía RLS
