# Arburt · Servicios a domicilio en todo Paraguay

Marketplace que conecta clientes con profesionales verificados. Cobra comisión por trabajo concretado
(billetera prepago con retención) y ofrece destacados/planes. Plano completo: [`ARBURT_ARQUITECTURA.md`](./ARBURT_ARQUITECTURA.md).

**Stack:** Next.js 16 (App Router) · TypeScript estricto · Tailwind 3 · Supabase (Postgres + Auth + Storage + RLS) · Zod · Vitest.

## Estado por módulo

Estado real y detallado en [`docs/GUIA_MAESTRA.md`](docs/GUIA_MAESTRA.md). Resumen (03/12/2026):

| Módulo | Estado |
|---|---|
| M0 Auditoría · M1 Fundaciones (esquema, RLS, ledger, auth) | ✅ construido y probado (local + arbur-dev) |
| M2 Sitio público y SEO · M3 Cuentas y onboarding · M4 Pedidos y cotizaciones | ✅ |
| M5 Chat y avisos · M6 Billetera, comisiones y planes | ✅ (push y correo **sin probar con terceros reales**) |
| M7 Reseñas y reclamos · M8 Panel de administración · M9 Operación | ✅ |
| Etapa 1 (cierre de brechas: seguridad, kit de ensayo, sesiones, docs) | ✅ hecha en local, **sin commit** (pendiente de revisión) |
| Producción | ⛔ **sin migrar ni verificar**. Requiere ensayo general (`docs/ENSAYO.md`) y autorización |

> La rama de trabajo es `claude/wizardly-franklin-ljz91m`; `main` todavía no contiene M1–M9.

## Cómo correrlo

```bash
cp .env.example .env.local     # completá URL y clave publicable de Supabase
npm install
npm run dev                    # http://localhost:3000
```

## Entorno de desarrollo (arbur-dev)

Todo el desarrollo y las pruebas con Auth real van contra **arbur-dev** (proyecto Supabase aparte, plan gratis). Producción
(`arbur`) no se usa para desarrollar: `npm run dev` se niega a arrancar si `.env.local` apunta a producción
(`scripts/verificar-entorno.mjs`).

| | arbur-dev |
|---|---|
| Ref / URL | `jybuyqhahtyqehlzwbnj` · `https://jybuyqhahtyqehlzwbnj.supabase.co` |
| Esquema | las migraciones de `supabase/migrations/` (hoy 23; la M10 todavía **no** está aplicada en dev). Ojo: el texto aplicado en dev no es idéntico byte a byte al de los archivos (ver `docs/GUIA_MAESTRA.md` §8) |
| Usuarios de prueba | `supabase/seed_dev.sql` (contraseña y lista en `.env.dev-users.local`, fuera de Git) |

```bash
# .env.local apunta a arbur-dev (URL + clave publicable, ver .env.example)
npm run dev                                                     # chequea el entorno y arranca
NODE_USE_ENV_PROXY=1 node scripts/e2e-dev.mjs                   # E2E con Auth real (app en :3100; requiere Playwright)
NODE_USE_ENV_PROXY=1 node scripts/mfa-admin-dev.mjs             # prueba real de MFA (aal1 vs aal2) del admin
```

- Repetir el E2E: ejecutar antes `supabase/reset_dev.sql` en arbur-dev (SQL Editor).
- La guarda carga los `.env*` igual que Next (`.env.development.local`, `.env.local`, `.env`) y corre en `dev`, `build` y `start`.
  No bloquea despliegues reales (`VERCEL=1` o `CI=true`) ni con `ARBUR_PERMITIR_PROD=1`.
- `NEXT_PUBLIC_MOSTRAR_LEGACY=1` activa en `/pro` los enlaces a `/professional/*` (esquema anterior). En arbur-dev va apagado.
- La app envía una Content-Security-Policy (`next.config.mjs`); si agregás un dominio externo (imágenes, scripts, APIs), sumalo ahí.
- `NODE_USE_ENV_PROXY=1` solo hace falta en entornos con proxy de salida (p. ej. sesiones en la nube).
- **Pendiente (lo habilita una persona en el panel de Supabase de arbur-dev):** proveedor Google (Authentication → Providers),
  Site URL y Redirect URLs (`http://localhost:3000/**`). Mientras no esté, el botón de Google muestra un aviso amable.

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

## M2 · Sitio público y SEO

- Rutas: `/`, `/servicios`, `/servicios/[categoria]`, `/servicios/[categoria]/[ciudad]`, `/buscar`, `/profesional/[slug]`, `/como-funciona`, `/terminos` y `/privacidad` (borradores), `sitemap.xml`, `robots.txt`, imágenes Open Graph. `/<uuid>` redirige a `/profesional/<slug>`.
- Búsqueda: función `fn_buscar_profesionales` (ranking: destacado > calificación bayesiana > trabajos > antigüedad). Sin teléfono/WhatsApp públicos.
- Oleadas: una ciudad+categoría con menos de `min_profesionales_oleada` (config, 3) muestra "Estamos sumando profesionales", captura interesados (`interesados`) y va `noindex`.
- Identidad "un color por oficio": `src/lib/publico/paleta.ts` + `globals.css` (`data-cat`).
- Pruebas: `npm test`, `supabase/tests/run.sh` (SQL), `node scripts/e2e-publico-dev.mjs` (app en :3100 contra arbur-dev). Semilla de desarrollo: `supabase/seed_dev.sql`.

## M3 · Cuentas y onboarding

- **Profesional:** asistente de 5 pasos (`/pro/perfil`, `/pro/servicios`, `/pro/zonas`, `/pro/fotos`, `/pro/verificacion`). Las fotos se achican en el celular y se suben directo a Storage (carpeta propia); luego `fn_enviar_verificacion` valida que el perfil esté completo y pasa a "en revisión".
- **Admin (con MFA):** `/admin/verificaciones` (cola, documentos con URL firmada de 60 s y auditoría, aprobar/rechazar con motivo, suspender/reactivar, purga de imágenes vencidas) y `/admin/invitaciones` (enlaces de profesional fundador).
- **Cliente:** `/cliente/perfil`, `/cliente/direcciones` y `/completar-perfil` (pide el teléfono a quienes entran con Google).
- **Retención de documentos:** `dias_retencion_documentos` (30). Pendiente de revisión legal. La purga hoy es un botón del admin; automatizarla queda para M8/M9.
- **Pruebas:** `supabase/tests/07_onboarding.sql`, `npm test`, `scripts/e2e-onboarding-dev.mjs` (Auth y Storage reales en arbur-dev; repetir con `supabase/reset_pro3_dev.sql`).

## M4 · Pedidos y cotizaciones

- **Cliente:** `/cliente/pedidos` (lista), `/cliente/pedidos/nuevo` (pedido abierto a la zona, o directo desde el perfil del profesional), `/cliente/pedidos/[id]` (comparar cotizaciones, aceptar, cancelar, confirmar el trabajo, contacto liberado con WhatsApp).
- **Profesional:** `/pro/pedidos` (bandeja por zona y servicio) y `/pro/pedidos/[id]` (cotizar con la comisión estimada en vivo, retirar, iniciar, terminar, cancelar).
- **Modelo de cobro:** billetera prepago. La comisión se retiene al aceptar la cotización y se cobra al completar; el cliente le paga directo al profesional.
- **Seguridad en la base:** filtro anti-fuga de contacto también en pedidos y cotizaciones, límites (`max_pedidos_abiertos`, `max_pedidos_por_dia`, `max_cotizaciones_por_dia` en `configuracion`), avisos dentro de la app. Teléfono y dirección exacta se liberan solo desde "aceptado".
- **Pruebas:** `supabase/tests/08_pedidos.sql`, `npm test`, `scripts/e2e-pedidos-dev.mjs` (cada corrida gasta 20.000 Gs de saldo de pro1 y crea 2 pedidos de Ana; límite diario 10 pedidos).

## M5 · Chat y notificaciones

- **Chat por pedido** (`/cliente/pedidos/[id]/chat/[proId]`, `/pro/pedidos/[id]/chat`): tiempo real con Supabase Realtime (con respaldo por consulta cada 6 s), tilde de leído, fotos adjuntas (bucket privado, URL firmada), filtro anti-fuga antes de aceptar y chat libre después; se cierra al completar/cancelar. Límite de mensajes por minuto en `configuracion`.
- **Avisos:** campana en los paneles, `/notificaciones` (lista + preferencias por canal y por tipo) y avisos fuera de la app por **push** (PWA) y **correo**. Los avisos nunca llevan teléfonos ni direcciones.
- **PWA:** `manifest.webmanifest`, `public/sw.js` (push y pantalla sin conexión; no guarda datos privados) e íconos (`scripts/generar-iconos.mjs`).
- **Despachador:** `POST /api/despachar` con `Authorization: Bearer <DESPACHADOR_SECRETO>`. No usa clave de servicio: se autentica ante la base con un secreto largo (solo su hash está en `private.despachador`). Debe llamarlo una tarea programada cada minuto (p. ej. `pg_cron` + `pg_net` apuntando a `https://TU-DOMINIO/api/despachar`).
- **Variables de entorno (hosting):** `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `DESPACHADOR_SECRETO` (generalas con `node scripts/generar-claves-push.mjs`), y para el correo `RESEND_API_KEY` + `EMAIL_REMITENTE` (requiere dominio con SPF/DKIM). Sin proveedor de correo el envío queda como `sin_proveedor` y no se reintenta.
- **Control del administrador:** `/admin/notificaciones` (estado de la cola, textos y canales de cada aviso, avisos generales por audiencia/ciudad, clave del despachador), `/admin/mensajes` (buscar y ocultar mensajes, con auditoría) y `/admin/configuracion` (todos los parámetros del sistema, con validación y auditoría).
- **Pruebas:** `supabase/tests/09_chat_notificaciones.sql`, `npm test` y `scripts/e2e-chat-dev.mjs` (Auth, Storage y Realtime reales; requiere el servidor con las variables del despachador).

## M6 · Billetera, comisiones y planes

- **Profesional:** `/pro/billetera` (saldo, retenido, recargas y movimientos en lenguaje claro, alerta de saldo bajo), `/pro/billetera/recargar` (monto, cuenta de Arburt, número de operación y comprobante privado) y `/pro/planes` (compra con saldo en dos pasos; vigencia y recordatorio 3 días antes de vencer).
- **Anti-fraude de recargas:** método habilitado por el admin, número de operación obligatorio y único (no se reutiliza, salvo si la recarga fue rechazada), máximo de recargas pendientes, monto máximo, ruta de comprobante generada por la app y comprobantes presentados que no se pueden borrar.
- **Administrador:** `/admin/recargas` (cola con comprobante firmado y auditado, aprobar/rechazar), `/admin/billeteras` (ajuste manual con motivo y reembolso de comisión), `/admin/finanzas` (resumen, control de integridad del libro y CSV para el contador), `/admin/planes`, `/admin/comisiones` (versionadas, con historial) y `/admin/cuentas` (datos de cobro y montos de recarga).
- **Efecto de los planes:** el plan con `destacado` sube al profesional en las búsquedas y muestra su etiqueta en el perfil público (`profesional_plan_publico`); `prioridad_avisos` le da los avisos de pedidos nuevos primero. Las compras no se renuevan solas.
- **Datos de cobro:** cuenta bancaria y billetera de Arburt (o los métodos que quieras) se editan, se habilitan o se pausan desde `/admin/cuentas`; los textos de ejemplo `(COMPLETAR…)` se reemplazan ahí antes de abrir la plataforma.
- **Facturación (pendiente):** `datos_fiscales` (razón social y RUC) y `facturacion_habilitada=false` están preparados; el panel y la billetera muestran "próximamente" hasta que haya RUC y el contador defina el tratamiento de la comisión.
- **Pruebas:** `supabase/tests/10_billetera.sql`, `npm test` y `scripts/e2e-billetera-dev.mjs` (deja a Paulo sin saldo para el E2E de pedidos).

## M7 · Reseñas, reputación y reclamos

- **Reseñas:** solo el cliente de un trabajo completado, una por pedido, dentro de 30 días. Nace anónima ("Cliente verificado"); el cliente puede elegir mostrar su nombre de pila. Se edita una sola vez dentro de 48 h. No admite teléfonos ni enlaces.
- **Respuesta del profesional:** pública, editable 24 h (`/pro/resenas`). Puede denunciar una reseña con motivo; decide el admin y nunca se oculta solo por ser negativa.
- **Reputación:** el promedio y el total del profesional se recalculan solos (solo reseñas visibles). Antes nada los actualizaba. El perfil público muestra la distribución por estrellas.
- **Reclamos:** cliente o profesional, mientras el trabajo está en curso o hasta 7 días después de completarse; hasta 3 fotos (bucket privado `reclamos`). Un reclamo sobre un trabajo en curso lo pasa a "en reclamo" y congela la comisión y la auto-confirmación.
- **Administrador:** `/admin/resenas` (denuncias, patrones sospechosos, reseñas bajas, ocultas) y `/admin/reclamos` (bandeja con meta de 72 h, detalle con chat e historial, tomar, escribir, resolver). Resolver = cancelar pedido, completar pedido, reembolsar comisión o rechazar; siempre pasa por las funciones del libro y queda auditado.
- **Parámetros** (editables en `/admin/configuracion`): `dias_plazo_resena`, `horas_edicion_resena`, `horas_edicion_respuesta`, `dias_recordatorio_resena`, `max_reclamos_por_mes`, `dias_plazo_reclamo`, `horas_meta_reclamo`.
- **Producción:** programar `private.recordatorios_resena()` una vez por día si `pg_cron` no está disponible.
- **Pruebas:** `supabase/tests/11_resenas_reclamos.sql`, `src/lib/validacion/resenas.test.ts` y `scripts/e2e-resenas-dev.mjs` (en dev subir `max_reclamos_por_mes`).

## M8 · Panel de administración completo

- **Verificación en dos pasos (MFA):** `/seguridad` (cualquier cuenta) registra la app autenticadora con QR y pide el código al entrar; un administrador sin segundo paso nunca ve el panel (se lo lleva a `/seguridad`). `/admin/seguridad`: 8 códigos de respaldo de un solo uso (se muestran una vez; se guardan solo sus huellas) y cierre de sesión en otros dispositivos. Si perdés el celular: contraseña + un código de respaldo reinicia la verificación (`fn_recuperar_mfa`, máx. 5 fallos por hora). La sesión del panel se cierra a los 30 min de inactividad (`minutos_inactividad_admin`).
- **Dashboard (`/admin`):** pendientes por atender, pedidos y GMV y comisiones del mes con variación vs. el mes anterior, embudo (pedidos → cotización aceptada → completado), profesionales activos, clientes, tiempo de respuesta a reclamos, saldos y retenido, ciudades con más pedidos.
- **Usuarios:** `/admin/usuarios` (buscar por nombre, teléfono o correo; filtros; 25 por página) y ficha con actividad. Bloquear/desbloquear con motivo: la persona pierde el acceso, un profesional aprobado pasa a suspendido, la otra parte de cada trabajo activo recibe un aviso; **nada se cancela solo y la comisión retenida no se mueve**. Al desbloquear, el perfil profesional se reactiva aparte. Nadie actúa sobre su propia cuenta.
- **Equipo:** `/admin/equipo`; dar o quitar acceso de administración solo a quien ya activó MFA, con motivo y auditado (siempre queda al menos una persona administradora).
- **Catálogo:** `/admin/catalogo` crea y edita categorías, servicios y ciudades; nada se borra, se pausa (lo ya contratado no se toca).
- **Auditoría:** `/admin/auditoria` con filtros (acción, entidad, fechas), 50 por página y CSV (`/admin/exportar/auditoria`). Es inmutable: no se purga (la retención a 2 años se resuelve en M9 con un procedimiento controlado).
- **Pruebas:** `supabase/tests/12_panel_admin.sql`, `src/lib/validacion/admin.test.ts` y `scripts/e2e-panel-dev.mjs` (MFA real con TOTP; `E2E_MFA_EMAIL` elige la cuenta de prueba: cada corrida deja 2 intentos fallidos de recuperación en la auditoría y el tope es 5 por hora).

## M9 · Operación y lanzamiento

- **Salud:** `/api/salud` (público, para el monitor de disponibilidad) y tarjeta "Salud del sistema" en `/admin`. `private.ejecutar_chequeos()` corre cada 15 min (pg_cron) y avisa a los administradores —campana y correo— si el libro de movimientos no cuadra, la cola de avisos se atasca, o hay recargas o reclamos pasados de su meta (sin repetir la alerta durante 6 h). Parámetro `alertas_sistema_activas` (en dev está apagado).
- **Errores:** `src/instrumentation.ts` escribe cada error del servidor como una línea JSON sin datos personales y, si existe `ERROR_WEBHOOK_URL`, avisa a Slack/Discord/n8n (1 por minuto por tipo). Sentry queda para después (3 pasos en `docs/PRODUCCION.md`).
- **Carga:** `scripts/carga/carga.mjs` (sin dependencias) y `scripts/carga/k6.js`; objetivo 100 usuarios, p95 < 800 ms, 0 errores 5xx. Resultado en el sandbox: p95 606 ms, 0 errores (a repetir en el ensayo con Supabase Pro).
- **Seguridad:** `npm audit` sin vulnerabilidades; las 41 tablas con RLS; la única tabla que escribe un anónimo es `interesados` (con consentimiento y formatos validados); cabeceras (CSP, HSTS, nosniff, DENY) verificadas por E2E; el despachador rechaza llamadas sin secreto.
- **Auditoría y datos personales:** `fn_archivar_auditoria` mueve a un archivo inmutable lo que tenga más de 2 años (único camino para borrar de `auditoria`); `/cuenta/privacidad` descarga los propios datos (JSON) y pide la baja; `/admin/privacidad` la atiende con una nota (no borra solo: hay obligaciones contables y legales).
- **Lanzamiento:** `min_profesionales_oleada` = 5 en las migraciones (en dev se deja en 3 para los datos de prueba), `vercel.json` (cron del despachador cada minuto, región gru1), guías en `docs/`: `PRODUCCION.md`, `RESPALDOS.md`, `INCIDENTES.md`, `LANZAMIENTO.md` (checklist go/no-go y oleadas).
- **Regresión:** `scripts/regresion-dev.sh` corre todo (SQL, tipos, lint, pruebas, build y los E2E). `e2e-onboarding-dev` se corre aparte (requiere reiniciar a pro3 a "pendiente").
- **Pruebas:** `supabase/tests/13_operacion.sql` y `scripts/e2e-operacion-dev.mjs`.

### Ensayo general (preparado)
`docs/ENSAYO.md` guía, paso a paso, el respaldo de producción, el proyecto temporal y la restauración. Herramientas: `scripts/ensayo/ensayar.sh` (`--local` para la réplica local; con una cadena de conexión para el temporal; `--produccion` solo en la ventana, con `I_HAVE_BACKUP=si` y confirmación escrita), `preflight-produccion.sql` (solo lectura), `verificar-post.sql` (32 controles) y `humo.mjs` (lecturas públicas y permisos). La corrida local sobre la réplica del esquema anterior da: 23 migraciones + datos (2 veces) + 32 controles → OK.

## Etapa 1 · Cierre de brechas (03/12/2026, local, sin commit)
- **Seguridad:** migración `M10` (cierra C1–C5/H2 del esquema anterior sin borrar datos; tope global a `fn_validar_invitacion`; sin `pg_sleep` en el despachador), test automático de **todas** las funciones `SECURITY DEFINER` (`14_definer_guardas.sql`), topes configurables (por IP solo con `IP_CONFIANZA` verificada; por correo/usuario siempre; **no sustituyen** a los límites de Supabase Auth), contraseña filtrada (HIBP), CAPTCHA opcional (*fail-open*: no es protección garantizada), CSP condicionada. Detalle y límites: [`docs/SEGURIDAD.md`](docs/SEGURIDAD.md).
- **Sesiones:** "Salir" cierra solo este dispositivo; cambiar la contraseña cierra las otras sesiones; "Cerrar sesión en todos los dispositivos" en `/seguridad`.
- **Kit de ensayo:** migraciones atómicas por archivo, guarda de base ya migrada, trigger legado, controles de Storage/Auth/legado (`docs/ENSAYO.md`).
- **Pruebas nuevas:** `auth.acciones.test.ts` (registro, login, recuperación, contraseña), `salir/route.test.ts`, `limite`, `captcha`, `password-filtrada`, `csp`, `proxy`, SQL `05_legacy` (C1–C5, incluidos permisos por columna con control negativo) y `14_definer_guardas`. `scripts/e2e-auth-dev.mjs` está escrito pero **no se ejecutó** (escribe en dev).
- **Documentación:** [`docs/GUIA_MAESTRA.md`](docs/GUIA_MAESTRA.md) (vigente), handoff viejo archivado, banners en `CLAUDE.md` y `ARBURT_ARQUITECTURA.md`.

