# Ensayo general de la subida (M1 → M9)

**Objetivo:** demostrar, sobre una **copia** de producción, que (1) hay un respaldo que se puede restaurar, (2) las 23 migraciones + la migración de datos corren sin errores y de forma repetible, (3) el sistema nuevo queda seguro y rápido. **Producción no se toca en ningún paso de este documento.**

> Qué ya está hecho (en este repositorio): `scripts/ensayo/ensayar.sh` (aplica todo midiendo tiempos y verifica), `preflight-produccion.sql` (solo lectura), `verificar-post.sql` (32 controles), `humo.mjs` (permisos y lecturas públicas) y `scripts/carga/carga.mjs`.
> Ya corrió en local sobre una réplica del esquema anterior: **23 migraciones + datos (2 veces) + verificación → OK en 1 segundo**.
> Lo que falta es hacerlo con **los datos reales** y en **Supabase de verdad**: eso necesita tus cuentas.

### Mejoras de la Etapa 1 al kit (03/12/2026)
- **Cada migración corre en su propia transacción** (`psql -1`): si falla, no deja objetos a medias. Probado con `scripts/ensayo/prueba-atomicidad.sh` (se inyecta un error al final de una migración y se verifica el rollback; sin transacción, el objeto quedaba creado).
- **Guarda de "base ya migrada":** si `public.perfiles` existe, el ensayo se niega (los archivos no se pueden re-aplicar). `FORZAR=1` lo ignora a propio riesgo.
- **Trigger legado:** un `pg_restore` del esquema `public` **no trae los triggers de `auth.users`**; en el ensayo remoto el kit recrea `on_auth_user_created` (`recrear-trigger-legado.sql`) para comprobar que la migración lo reemplaza (`SIN_TRIGGER_LEGADO=1` lo omite). Nunca en producción.
- **Más controles:** esquema anterior cerrado (C1–C5), Storage (políticas, límites y tipos por bucket), chequeos y alertas activos, tope de invitaciones, códigos MFA ilegibles.
- **Auth y Storage públicos:** `humo.mjs` verifica Google/correo/registro/confirmación en `/auth/v1/settings` y que los buckets públicos existan y los privados no se sirvan.
- **Lo que el kit sigue sin cubrir** (se revisa a mano en el ensayo): configuración de Auth que no es pública (Site URL, SMTP, plantillas de correo), objetos de Storage restaurados, y datos reales con formas que la fixture no imagina (la fixture es una reconstrucción, no un volcado).

## Quién hace qué
| Paso | Quién | Tiempo |
|---|---|---|
| A. Plan Pro + respaldo de producción | **Dave** | 20 min |
| B. Preflight (solo lectura) | **Dave** pega el resultado | 5 min |
| C. Proyecto temporal + restaurar la copia | **Dave** (o yo si me das acceso temporal) | 30 min |
| D. Correr el ensayo y analizar | **Claude** (o Dave con un comando) | 15 min |
| E. Humo, carga y revisión de seguridad | **Claude** | 20 min |
| F. Prueba de restauración del respaldo | **Dave + Claude** | 30 min |
| G. Decisión Go / No-Go | **Dave** | — |

## A. Respaldo de producción
1. Supabase → tu organización → **Billing** → pasar a **Pro** (US$ 25/mes). Habilita respaldos diarios y descargas.
2. Proyecto **arbur** → **Database → Backups** → anotá la fecha del último respaldo (o *Create backup* si está disponible).
3. **Copia propia con `pg_dump`** (necesitás el cliente PostgreSQL 17 en tu computadora). La cadena de conexión está en *Project Settings → Database → Connection string → Session pooler*. **No la pegues en el chat ni en el repositorio.**
```bash
export PROD_URL='postgresql://postgres.kbpfrmggcufdtlionoar:TU-CLAVE@aws-0-sa-east-1.pooler.supabase.com:5432/postgres'
pg_dump "$PROD_URL" --no-owner --no-privileges --schema=public -Fc -f produccion-public-$(date +%F).dump
pg_dump "$PROD_URL" --no-owner --no-privileges --data-only --table=auth.users --table=auth.identities -Fc -f produccion-auth-$(date +%F).dump
```
4. Guardá los `.dump` en un lugar privado (contienen datos personales y hashes de contraseñas). No los subas a Git ni a Drive compartido.
Si el comando falla con "connection timeout" o "password": revisá la clave en *Database → Reset database password* (solo si hace falta) y que uses el **Session pooler** (puerto 5432), no el Transaction pooler (6543).

## B. Preflight (solo lectura)
Abrí **SQL Editor** del proyecto de producción, pegá `scripts/ensayo/preflight-produccion.sql` y ejecutalo. Pasame el resultado: tiene estructura y conteos, no datos de personas.
Qué busco: la sección 3 debe quedar **vacía** (si no, hay objetos que chocan con las migraciones nuevas); extensiones disponibles; cuántos usuarios y profesionales se migran.
> Nota: en esta sesión mis lecturas a producción dieron *timeout*, por eso necesito que lo corras vos.

## C. Proyecto temporal
1. Supabase → **New project** → nombre `arbur-ensayo`, región **South America (São Paulo)**, contraseña fuerte. (Costo: unos centavos por día; se borra al terminar.)
2. **Database → Extensions**: habilitar `pg_trgm` y `pg_cron`.
3. Restaurar la copia en el temporal (misma forma de conexión, ahora la del temporal):
```bash
export TEMP_URL='postgresql://postgres.REF-TEMPORAL:CLAVE-TEMPORAL@aws-0-sa-east-1.pooler.supabase.com:5432/postgres'
pg_restore --no-owner --no-privileges -d "$TEMP_URL" produccion-public-XXXX.dump
pg_restore --no-owner --no-privileges --data-only -d "$TEMP_URL" produccion-auth-XXXX.dump
```
4. Comprobá que los conteos del temporal coinciden con los del preflight de producción.

## D. Correr el ensayo
```bash
scripts/ensayo/ensayar.sh "$TEMP_URL"
```
Aplica las 23 migraciones (con tiempo de cada una), corre la migración de datos **dos veces** (tiene que ser idempotente) y ejecuta los 32 controles de `verificar-post.sql`. **Cualquier error detiene el ensayo**: se corrige la migración y se repite **desde el paso C** (proyecto limpio). Con `REGISTRAR=1` además deja registradas las versiones para poder usar `supabase db push` después.
Si me pasás la cadena del temporal de forma segura (te pido la credencial con un formulario seguro, nunca en el chat), lo corro yo.

## E. Humo, carga y seguridad sobre el temporal
```bash
SUPABASE_URL=https://REF-TEMPORAL.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_... node scripts/ensayo/humo.mjs
# app local apuntando al temporal (.env.local con la URL y clave del temporal) y:
npm run build && npm run start -- -p 3100
node scripts/carga/carga.mjs --usuarios 100 --segundos 60
```
Además: advisors de seguridad y rendimiento del temporal, y un recorrido manual (checklist abajo).

### Recorrido manual (10 minutos, con tu propia cuenta)
1. Asignar el primer administrador: `supabase/legacy/asignar_admin_inicial.sql` (con tu correo) en el SQL Editor del temporal.
2. Ingresar → te lleva a `/seguridad` → activar MFA → entrar a `/admin` → generar los 8 códigos de respaldo.
3. `/admin/catalogo`, `/admin/configuracion`, `/admin/cuentas`: se ven con datos coherentes.
4. Los profesionales migrados aparecen en `/admin/verificaciones` como **pendientes** (nadie se aprueba solo).
5. Crear un cliente y un profesional de prueba, un pedido, una cotización, aceptar, completar y reseñar: el libro (`/admin/finanzas`) queda **sin diferencias**.
6. `/admin/auditoria` muestra lo que hiciste. `/api/salud` responde 200.

## F. Prueba de restauración del respaldo
Crear **otro** proyecto temporal y restaurar ahí el `.dump` de la sección A (solo `public` + `auth`), sin migraciones nuevas: deben coincidir los conteos y poder abrirse. Anotá cuánto tardó (objetivo ≤ 4 h; con un proyecto chico serán minutos). Es la prueba de que el respaldo sirve.

## G. Criterios Go / No-Go del ensayo
- [ ] `ensayar.sh` termina sin errores y las dos corridas de datos dan lo mismo.
- [ ] Los 32 controles posteriores en `ok`; `fn_verificar_ledger()` vacío.
- [ ] `humo.mjs` en `HUMO OK`.
- [ ] Carga: 100 usuarios, p95 < 800 ms, 0 errores 5xx (con Supabase Pro).
- [ ] Advisors: solo advertencias esperadas (ver README).
- [ ] La restauración del respaldo funcionó y se midió el tiempo.
- [ ] Recorrido manual sin sorpresas.
Con todo en ✅ se agenda la ventana de producción (`docs/PRODUCCION.md` §3). **Al terminar, borrar el proyecto temporal y los `.dump`** (contienen datos reales).

## Resultados (completar durante el ensayo)
| Fecha | Quién | Conexión | Migraciones (s) | Datos (s) | Verificación | Humo | Carga p95 | Observaciones |
|---|---|---|---|---|---|---|---|---|
| | | temporal | | | | | | |
