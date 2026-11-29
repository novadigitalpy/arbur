-- M1 · Fundaciones · 1/9
-- Extensiones, tipos (enums) y privilegios por defecto cerrados.
-- Revertir: drop de los tipos (solo si no hay tablas que los usen).

create extension if not exists pg_trgm   with schema extensions;
create extension if not exists unaccent  with schema extensions;

create type public.estado_cuenta        as enum ('activo', 'bloqueado');
create type public.estado_verificacion  as enum ('pendiente', 'en_revision', 'aprobado', 'rechazado', 'suspendido');
create type public.tipo_verificacion    as enum ('cedula_frente', 'cedula_dorso', 'selfie', 'antecedentes', 'certificado');
create type public.estado_documento     as enum ('pendiente', 'aprobado', 'rechazado');
create type public.modo_pedido          as enum ('directo', 'abierto');
create type public.franja_horaria       as enum ('manana', 'tarde', 'noche', 'cualquiera');
create type public.estado_pedido        as enum (
  'abierto', 'con_cotizaciones', 'aceptado', 'en_curso',
  'terminado_por_pro', 'completado', 'cancelado', 'en_disputa', 'expirado');
create type public.estado_cotizacion    as enum ('enviada', 'aceptada', 'rechazada', 'retirada', 'expirada');
create type public.tipo_movimiento      as enum (
  'recarga', 'retencion', 'liberacion', 'comision', 'suscripcion', 'ajuste_admin', 'reembolso');
create type public.estado_recarga       as enum ('pendiente', 'aprobada', 'rechazada');
create type public.estado_reclamo       as enum ('abierto', 'en_revision', 'resuelto', 'rechazado');
create type public.estado_suscripcion   as enum ('activa', 'vencida', 'cancelada');

-- Privilegios por defecto: lo nuevo que se cree en `public` NO queda abierto.
-- Cada migración otorga explícitamente lo que corresponda (RLS filtra filas).
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
