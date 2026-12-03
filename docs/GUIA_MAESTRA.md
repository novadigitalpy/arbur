# ARBUR (Arburt Servicios) — Guía maestra

> **Esta es la guía vigente.** Si algo de `CLAUDE.md`, `ARBURT_ARQUITECTURA.md` o `docs/archivo/*` la contradice, manda esta guía.
> Estado: 03/12/2026, rama `claude/wizardly-franklin-ljz91m`. Todo lo descrito está **construido y probado en local y en arbur-dev**; **nada corre en producción** todavía.
> Cuando cambie el sistema, se actualiza este archivo en el mismo cambio.

## 1. Qué es
Marketplace paraguayo de servicios a domicilio: **clientes** piden, **profesionales verificados** cotizan, el cliente elige y recién ahí se libera el contacto.
El negocio cobra una **comisión por trabajo concretado** con una **billetera prepago** del profesional (retención al aceptar, cobro al completar).
El pago del trabajo es directo entre las partes (efectivo o transferencia): Arburt **no** intermedia ese dinero (el "pago protegido" queda para una fase futura).

## 2. Stack y versiones
Next.js **16.4** (App Router, `src/proxy.ts` en lugar de `middleware.ts`) · React 19 · TypeScript estricto · Tailwind 3 · Zod 4 · Supabase (Postgres 17, Auth, Storage, Realtime, RLS, `pg_cron`) ·
Vitest · Playwright (solo scripts E2E) · `web-push` · Node 22. Alojamiento previsto: Vercel (`vercel.json`). Correo previsto: Resend. Sin Redux, sin ORM, sin servicios extra.

## 3. Entornos (regla de oro)
| Entorno | Para qué | Notas |
|---|---|---|
| Local (Postgres 16 + shim de Supabase) | Pruebas SQL, ensayo local, atomicidad | `supabase/tests/run.sh`, `scripts/ensayo/*` |
| **arbur-dev** (`jybuyqhahtyqehlzwbnj`) | Desarrollo y E2E con Auth/Storage reales | `.env.local` apunta acá. Config con ajustes solo-dev (límites altos, alertas apagadas, mínimo por oleada 3) |
| **Producción** (`arbur`) | Aún con el **esquema anterior** | Intocable hasta el ensayo general y la autorización de Dave. `scripts/verificar-entorno.mjs` impide que dev/build/start locales apunten a producción |

## 4. Mapa del código
```
src/app/(publico)    inicio, buscar, servicios/[categoria]/[ciudad], profesional/[slug], terminos, privacidad
src/app/(auth)       login, registro, recuperar, nueva-password        src/app/auth/{callback,salir}
src/app/(cliente)    cliente, perfil, direcciones, pedidos (nuevo, [id], chat, reclamo)
src/app/(profesional) pro, perfil, servicios, zonas, fotos, verificacion, pedidos, billetera, planes, resenas
src/app/(admin)      admin (dashboard), verificaciones, usuarios, equipo, catalogo, recargas, billeteras, finanzas, planes, comisiones, cuentas,
                     reclamos, resenas, mensajes, notificaciones, configuracion, auditoria, privacidad, seguridad, invitaciones
src/app/seguridad, cuenta/privacidad, notificaciones, completar-perfil, offline
src/app/api/{salud,despachar}  ·  src/app/**/route.ts (exportar CSV/JSON)
src/app/professional/*   ← ESQUEMA ANTERIOR (usa las tablas viejas; retirar en la Etapa 4; ver §10)
src/app/[id]             ← SE CONSERVA: lee la tabla NUEVA `profesionales` y redirige con 301 a /profesional/<slug> (enlaces viejos /<uuid>); M10 no la afecta
src/lib/{permisos,limite,captcha,billetera,pedidos,reclamos,errores,...}   src/lib/validacion/*   src/lib/supabase/*   src/lib/notificaciones/*
supabase/migrations/   supabase/tests/   supabase/legacy/   scripts/{ensayo,carga,e2e-*}   docs/
```
Reglas: validar con Zod en el servidor; **todo acceso a datos pasa por RLS**; **toda escritura sensible pasa por una función `fn_*`** (nunca `update` directo desde la app).

## 5. Roles y permisos
| Rol | Cómo se define | Puede |
|---|---|---|
| Anónimo | sin sesión | ver páginas públicas, buscar, anotarse como interesado, validar un código de invitación |
| Cliente | cuenta común | pedir, comparar y aceptar cotizaciones, chatear con quien cotizó, confirmar el trabajo, reseñar, reclamar |
| Profesional | tiene fila en `profesionales` | cotizar (si está aprobado y con saldo), trabajar, billetera, reseñas propias, reclamar |
| Administrador | `perfiles.es_admin` **y** sesión con MFA (`aal2`) **y** cuenta activa | todo el panel |
- `es_admin` y `estado` solo cambian por funciones definer del propio admin (`fn_dar_admin`, `fn_bloquear_cuenta`); un trigger lo impide por la API.
- Un administrador **no puede** actuar sobre su propia cuenta ni quitar al último administrador. Cambios de acceso → `auditoria`.
- Las rutas `/cliente /pro /admin /cuenta /seguridad /notificaciones` exigen sesión en el proxy (UX); la seguridad real es RLS + guardas dentro de cada función.
- **Cuenta bloqueada:** no opera con las funciones (`private.uid_activo()` falla) y su perfil profesional pasa a suspendido; los pedidos activos NO se cancelan solos.

## 6. Dinero (reglas no negociables)
1. Los saldos viven en `billeteras`; **solo** `private.mover(...)` los cambia, y solo lo llaman funciones `fn_*` (aceptar → retiene; completar → cobra; cancelar → libera; recarga aprobada → acredita; ajustes/reembolsos del admin). La API **no** puede ejecutarlo.
2. `movimientos` es un libro **inmutable** (triggers impiden `update`/`delete`/`truncate`). `fn_verificar_ledger()` compara cada saldo con la suma de sus movimientos; se ejecuta cada 15 min (`private.ejecutar_chequeos`) y avisa a los admins si algo no cuadra.
3. Montos siempre en **guaraníes enteros** (`bigint`). Comisión versionada por categoría (`comisiones_config`), nunca se pisa el historial.
4. Idempotencia: cada movimiento lleva `idempotency_key` única.
5. Una disputa **congela** la comisión; un reclamo se resuelve solo por un administrador y siempre mueve dinero con las mismas funciones.
6. No hay pasarela: recargas por transferencia con comprobante revisado a mano; RUC/facturación están **pendientes** ("próximamente").

## 7. Módulos construidos (qué hace cada uno)
M1 esquema/RLS/ledger/auth · M2 búsqueda pública con ranking (bayesiano) y SEO · M3 onboarding y verificación de identidad, invitaciones de fundador ·
M4 pedidos y cotizaciones, contacto liberado al aceptar · M5 chat en tiempo real, avisos (campana, push, correo) y PWA · M6 billetera, recargas anti-fraude, planes, comisiones ·
M7 reseñas (una por trabajo, anónimas por defecto), denuncias, reclamos con fotos · M8 panel (MFA con códigos de respaldo, usuarios, equipo, catálogo, auditoría) ·
M9 operación (salud, chequeos con alertas, archivado de auditoría, "mis datos" y baja, carga) · **M10 (Etapa 1)** cierre del esquema anterior y límites.
Detalle por módulo: secciones correspondientes de `README.md`.

## 8. Migraciones
- Carpeta `supabase/migrations/` (hoy **23**), nombre `AAAAMMDDHHMMSS_descripcion.sql`, **una por cambio, nunca se edita una ya aplicada** (se agrega otra).
- Todas son **compatibles con transacción**: ninguna tiene `begin/commit`, `concurrently` ni `alter type … add value`. `scripts/ensayo/ensayar.sh` aplica **cada archivo en su propia transacción** (`psql -1`): si falla, no queda a medias (probado en `prueba-atomicidad.sh`).
- Probadas contra Postgres 16 local con un *shim* de Supabase (`supabase/tests/shim_supabase.sql`). arbur-dev (Postgres 17 real) tiene M1–M9 aplicadas, pero **con texto no idéntico byte a byte** al de los archivos (se pegaron sin comentarios y con otra numeración de versión) y **sin M10**. La prueba de que los archivos reproducen el esquema en un Supabase limpio es el **ensayo general** (Etapa 2).
- Migración de datos del esquema anterior: `supabase/legacy/migrar_datos_legacy.sql` (idempotente; no aprueba a nadie ni crea admins). Primer admin: `supabase/legacy/asignar_admin_inicial.sql` + activar MFA en `/seguridad`.
- **M10** cierra el esquema anterior (RLS + sin permisos para `anon`/`authenticated`, sin borrar datos) → resuelve C1–C5/H2 en cuanto se aplique a producción. Efecto: solo las pantallas viejas `/professional/*` dejan de funcionar (ya están ocultas). `/[id]` **sigue funcionando**: usa la tabla nueva `profesionales`.

## 9. Seguridad (resumen; detalle en `docs/SEGURIDAD.md`)
RLS en todas las tablas · funciones definer con `search_path` fijo y guarda de autorización (verificado automáticamente en `supabase/tests/14_definer_guardas.sql`) · topes en la app (por IP **solo si se declara una IP confiable**, `IP_CONFIANZA`; por correo/usuario siempre) en login/registro/recuperación/interesados/salud/exportar · contraseñas filtradas (HIBP k-anonymity) · CAPTCHA Turnstile opcional (*fail-open*: si Cloudflare falla deja pasar; no es protección garantizada) ·
MFA obligatorio para admin con códigos de respaldo · cierre de sesión **local** por defecto (y "todos los dispositivos" a pedido) · CSP, HSTS, `X-Frame-Options`, `nosniff` · auditoría inmutable.

## 10. Estado conocido, deuda y decisiones pendientes
- **Producción:** sin migrar. CI de GitHub **bloqueado por facturación** (23/23 corridas fallan sin ejecutar nada): las verificaciones se corren en local (`scripts/regresion-dev.sh`).
- **No probado con terceros reales:** push (0 suscripciones) y correo (sin proveedor): los avisos quedan `sin_dispositivos` / `sin_proveedor`. Recuperación y confirmación de correo dependen del SMTP por defecto de Supabase hasta configurar Resend.
- **No automatizado:** E2E de registro/recuperación/sesiones (`scripts/e2e-auth-dev.mjs` está escrito, **no ejecutado**: escribe en dev) y el tramo final de Google (lo probó una persona).
- **Legal:** términos y privacidad son **borradores** (y el texto de privacidad está desactualizado). Impide el lanzamiento.
- **Pendiente de decisión (Dave):** marca/dominio, pasarela de pagos, RUC, aplicar M10 (rompe las pantallas viejas), actualizar `main` (hoy no contiene M1–M9), activar CAPTCHA, dejar `vitest 3` (con advisories solo de desarrollo) o migrar a v5.
- **Deuda técnica:** código del esquema anterior (`src/app/professional`, cliente Supabase sin tipos; `src/app/[id]` NO es deuda: es el redirector de enlaces viejos) · `database.ts` se parchea a mano (no hay generador) · CSP con `'unsafe-inline'` (nonce exigiría renderizado dinámico en todo el sitio) · límites de la app en memoria (por instancia; **no sustituyen** a los de Supabase Auth ni al Firewall de la plataforma: ver `docs/SEGURIDAD.md` §4).

## 11. Cómo se verifica (todo local)
```bash
npm run typecheck && npm run lint && npm test && npm run build     # código
bash supabase/tests/run.sh                                           # migraciones + RLS + ledger + concurrencia + esquema anterior + definer
scripts/ensayo/ensayar.sh --local && scripts/ensayo/prueba-atomicidad.sh   # kit de ensayo (Postgres local 54329)
scripts/regresion-dev.sh                                             # TODO, incluidos los E2E (escriben en arbur-dev)
```

## 12. Documentos: cuáles valen
| Documento | Estado |
|---|---|
| `docs/GUIA_MAESTRA.md` (este) | **Vigente** |
| `docs/SEGURIDAD.md`, `docs/ENSAYO.md`, `docs/PRODUCCION.md`, `docs/RESPALDOS.md`, `docs/INCIDENTES.md`, `docs/LANZAMIENTO.md` | **Vigentes** (operación) |
| `README.md` | Vigente (arranque rápido y detalle por módulo) |
| `ARBURT_ARQUITECTURA.md` | Plano original: **visión**; §12–13 son historia |
| `CLAUDE.md` | Instrucciones de trabajo; **secciones 3, 6, 9, 20, 36 obsoletas** (marcado en el encabezado) |
| `docs/archivo/ARBUR_HANDOFF.md` | **Archivado / obsoleto** |
