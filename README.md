# Arburt · Servicios a domicilio en todo Paraguay

Marketplace que conecta clientes con profesionales verificados. Cobra comisión por trabajo concretado
(billetera prepago con retención) y ofrece destacados/planes. Plano completo: [`ARBURT_ARQUITECTURA.md`](./ARBURT_ARQUITECTURA.md).

**Stack:** Next.js 16 (App Router) · TypeScript estricto · Tailwind 3 · Supabase (Postgres + Auth + Storage + RLS) · Zod · Vitest.

## Estado por módulo

| Módulo | Estado |
|---|---|
| M0 Auditoría | ✅ |
| M1 Fundaciones (esquema, RLS, ledger, auth, tests) | ✅ construido y probado en local · **pendiente de aplicar a producción** |
| M2 Sitio público y SEO | ⏳ |
| M3 Cuentas y onboarding (verificación) | ⏳ (las pantallas `/professional/*` actuales son del esquema anterior) |
| M4–M9 | ⏳ |

## Cómo correrlo

```bash
cp .env.example .env.local     # completá URL y clave publicable de Supabase
npm install
npm run dev                    # http://localhost:3000
```

## Calidad (todo debe pasar antes de dar un módulo por listo)

```bash
npm run typecheck && npm run lint && npm test && npm run build
npm run test:db                # migraciones + RLS + ledger + concurrencia + migración de datos
```

`npm run test:db` necesita un Postgres 15+ local (`PGHOST`, `PGPORT`, `PGUSER`). No usa Supabase real ni cuesta nada:
`supabase/tests/shim_supabase.sql` imita roles, `auth.uid()` y Storage.

## Base de datos

- Todo cambio va en `supabase/migrations/` (versionado, nunca editar una migración ya aplicada).
- Esquema en español, dinero en `bigint` de guaraníes, RLS en **todas** las tablas.
- El dinero SOLO se mueve con funciones `fn_*` (ledger inmutable). Ver `supabase/migrations/*ledger*`.
- `supabase/legacy/` tiene la migración de datos del esquema anterior y el script del primer admin (manuales, no automáticos).
- Regenerar tipos: `npx supabase gen types typescript --remote <db-url> --schema public > src/types/database.ts`.

## Seguridad (resumen)

La seguridad real está en RLS, permisos por columna y triggers; las rutas/botones son solo experiencia de usuario.
La clave `service_role` nunca va al navegador ni al repositorio.
