# Subida a producción

> Regla de oro: **nada se aplica a producción sin respaldo previo, ensayo general y autorización de Dave.**
> Producción hoy (`arbur`, ref `kbpfrmggcufdtlionoar`) tiene el **esquema viejo en inglés** (profiles, professional_*, services…). M1–M9 lo reemplazan: es una migración con datos reales.

## 0. Cuentas y datos que hacen falta (los consigue Dave)
Vercel Pro · Supabase Pro · dominio y marca · Resend (dominio verificado: SPF/DKIM) · monitor de disponibilidad (UptimeRobot/BetterStack, gratis) ·
datos reales de cobro (`/admin/cuentas`) · RUC y facturación (pendiente) · revisión legal de términos, privacidad y "saldo no reembolsable".

## 1. Variables de entorno (Vercel → Settings → Environment Variables → Production)
| Variable | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | del proyecto de producción |
| `NEXT_PUBLIC_SITE_URL` | `https://TU-DOMINIO` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | `node scripts/generar-claves-push.mjs` |
| `DESPACHADOR_SECRETO` y `CRON_SECRET` | el **mismo** valor (≥ 32 caracteres) |
| `RESEND_API_KEY`, `EMAIL_REMITENTE` | de Resend |
| `ERROR_WEBHOOK_URL` | opcional (Slack/Discord) |
| `IP_CONFIANZA` (`ninguno` por defecto · `saltos` · `cabecera` · `cloudflare`) y, según el modo, `IP_SALTOS_PROXY`, `IP_CABECERA_CONFIABLE`, `CLOUDFLARE_SECRETO` | cómo se obtiene la IP del cliente para los topes por IP. **Sin declararlo no hay tope por IP** (sí por correo/usuario). Procedimiento de verificación en `docs/SEGURIDAD.md` §4 |
| `LIMITE_LOGIN`, `LIMITE_LOGIN_EMAIL`, `LIMITE_REGISTRO`, `LIMITE_RECUPERAR`, `LIMITE_RECUPERAR_EMAIL`, `LIMITE_GOOGLE`, `LIMITE_INTERES`, `LIMITE_EXPORTAR`, `LIMITE_DESPACHADOR`, `LIMITE_SALUD` | opcionales, formato `max/segundos` (p. ej. `60/600`); inválidos se ignoran y se usa el valor por defecto |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | opcionales: activan el CAPTCHA en registro y recuperación. **Es *fail-open*** (si Cloudflare falla, deja pasar) y no reemplaza a Supabase Auth ni al Firewall (ver `docs/SEGURIDAD.md` §7: el widget no se probó en navegador) |
Nunca: `service_role` en el front ni en `NEXT_PUBLIC_*`. La app no la usa.
La guarda `scripts/verificar-entorno.mjs` impide correr dev/build/start locales contra producción.

## 2. Ensayo general (obligatorio)
> Guía completa, paso a paso y con comandos: **`docs/ENSAYO.md`**. Resumen:
1. Respaldo completo de producción (ver `RESPALDOS.md`) y comprobar que se puede abrir.
2. Crear un proyecto Supabase **temporal** y restaurar ahí la copia.
3. Aplicar en orden `supabase/migrations/*.sql` (M1 → M9) al temporal. Anotar tiempos y cualquier error.
4. Correr `scripts/ensayo/ensayar.sh "$TEMP_URL"` (migraciones + datos x2 + 32 controles), `scripts/ensayo/humo.mjs`, `scripts/carga/carga.mjs` y la revisión de advisors.
5. Verificar datos migrados: conteos por tabla antes y después, `select * from fn_verificar_ledger()` vacío, un login real de cada rol.
6. Si algo falla: corregir la migración, **repetir desde el paso 2**. Recién con el ensayo limpio se agenda producción.

## 3. Ventana de producción
1. Avisar la ventana (30–60 min). Poner la app en mantenimiento (variable `MANTENIMIENTO=1` o pausar el dominio).
2. Respaldo final inmediato. Anotar la hora.
3. Aplicar con el mismo script del ensayo: `I_HAVE_BACKUP=si REGISTRAR=1 scripts/ensayo/ensayar.sh --produccion "$PROD_URL"` (pide escribir SUBIR; se niega sin respaldo ni con otra conexión).
4. Crear/confirmar el administrador y activar su MFA (`/seguridad`) + generar códigos de respaldo (`/admin/seguridad`).
5. Cargar datos reales: cuentas de cobro, categorías/ciudades finales (`/admin/catalogo`), parámetros (`/admin/configuracion`).
6. Verificar: `/api/salud`, un pedido de punta a punta con cuentas propias, advisors de seguridad.
7. Desplegar la app (Vercel), comprobar el cron del despachador (`/admin` → Avisos) y quitar el modo mantenimiento.

## 4. Vuelta atrás
- **Antes de abrir al público:** restaurar el respaldo final (Supabase → Backups) y repetir.
- **Después de abrir:** no se restaura sobre datos nuevos. Se corrige hacia adelante con una migración nueva; para dinero se usa solo `fn_ajuste_admin` / `fn_reembolso` (nunca SQL directo al libro).
- La app es versionada en Vercel: "Promote to Production" sobre el despliegue anterior vuelve el código en segundos.

## 4b. Antes de aplicar las migraciones a producción
- La migración **M10** quita todo permiso a la API sobre las tablas del esquema anterior (cierra C1–C5/H2). Las pantallas viejas `/professional/*` dejan de funcionar; `/[id]` sigue (usa la tabla nueva `profesionales`). **Requiere decisión de Dave.**
- Revisar `docs/SEGURIDAD.md` §7 (Auth: SMTP propio, redirect URLs; Vercel: rate limiting).

## 5. Programadores (cron)
| Qué | Dónde | Frecuencia |
|---|---|---|
| Despachar avisos (push/correo) | Vercel Cron → `/api/despachar` (ya en `vercel.json`) | cada minuto |
| Chequeos de salud y alertas | `pg_cron` (`private.ejecutar_chequeos`, lo crea la migración M9) | cada 15 min |
| Expirar y auto-confirmar pedidos, avisos de planes, recordatorios de reseña | `pg_cron` (creados por las migraciones) | según cada migración |
Si `pg_cron` no estuviera habilitado en el proyecto, programar esas funciones desde otro lado (ver el `NOTICE` de cada migración).

## 6. Monitoreo
- Monitor externo sobre `https://TU-DOMINIO/api/salud` cada 1–5 min (alerta por correo/WhatsApp).
- Errores del servidor: líneas JSON en los logs de Vercel y, si hay `ERROR_WEBHOOK_URL`, aviso al canal.
- Salud interna: tarjeta "Salud del sistema" en `/admin` (libro, cola de avisos, recargas y reclamos atrasados) + campana/correo a los administradores.
- Sentry (opcional, más adelante): `npm i @sentry/nextjs` y llamar `Sentry.captureRequestError` dentro de `src/instrumentation.ts`; sumar `*.sentry.io` a `connect-src` en `next.config.mjs`.
