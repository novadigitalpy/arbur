> 📌 **PLANO ORIGINAL (29/11/2026) — vigente como VISIÓN, no como estado.** Lo que está construido, cómo se opera y qué diverge del plano
> (p. ej. Sentry → registro propio de errores; avisos por WhatsApp → enlaces `wa.me`; §13 describe el Supabase de producción *anterior* a M1)
> está en [`docs/GUIA_MAESTRA.md`](docs/GUIA_MAESTRA.md). Ante cualquier diferencia, **manda la guía maestra**.

# ARBURT SERVICIOS — PLANO DE ARQUITECTURA (para Claude Code)

Versión 1.0 · 29/11/2026 · Dueño del proyecto: Dave (Arburt, agencia de empleo familiar, Paraguay)

> Este documento es el plano. Claude Code lo lee completo, audita lo que ya existe, y construye **módulo por módulo** siguiendo las reglas de la sección 2. No se hacen cambios chicos y sueltos: cada módulo se propone, se aprueba una vez y se construye entero.

---

## 0. PROMPT DE ARRANQUE (pegar como primer mensaje en Claude Code)

```
Leé ARBURT_ARQUITECTURA.md completo. Es el plano de Arburt Servicios, una plataforma
de servicios a domicilio para todo Paraguay. Seguí la sección 2 (reglas de trabajo).

Empezá por el Módulo M0: auditá el código de esta carpeta y el proyecto Supabase
"arbur" (ref kbpfrmggcufdtlionoar). No modifiques nada todavía. Entregame el informe de
auditoría y la PROPUESTA del módulo M1 con alternativas calificadas. Cuando yo apruebe,
construí el módulo completo de una vez, sin pedirme confirmaciones intermedias.
```

---

## 1. QUÉ ES Y QUÉ BUSCAMOS LOGRAR

**Arburt Servicios** conecta a personas que necesitan un trabajo en su casa o negocio (limpieza, plomería, electricidad, pintura, belleza a domicilio, clases, cuidado de mascotas, etc.) con profesionales verificados de **todo el territorio paraguayo**. Es la extensión digital de la agencia de empleo Arburt, que ya tiene marca y base de gente.

**Qué problema resuelve:** hoy esto se resuelve por grupos de Facebook/WhatsApp, sin verificación, sin historial y sin garantías.

**Propuesta de valor:**
- Cliente: encuentra un profesional confiable en minutos, compara, contrata y califica.
- Profesional: recibe pedidos reales, construye reputación y trabaja más.
- Arburt: **cobra comisión por cada trabajo concretado** y ofrece destacados/suscripción.

**Resultado de negocio buscado:** un marketplace con ingreso recurrente para Arburt, que escale por departamento sin depender del tiempo de Dave.

**KPIs a medir desde el día 1** (metas numéricas las define Dave con la primera semana de datos):
- Profesionales verificados y activos por departamento.
- Pedidos creados → cotizados → aceptados → completados (embudo).
- GMV (suma de montos acordados) y comisiones cobradas por mes.
- Tiempo medio de primera respuesta del profesional.
- Calificación promedio y tasa de reclamos.
- Saldo retenido en billeteras (es un pasivo: dinero de profesionales que Arburt custodia).

**Riesgo principal:** el problema del huevo y la gallina (clientes sin profesionales o al revés) y la **fuga de comisión** (que se pongan de acuerdo por afuera). El diseño de la sección 6 ataca ambos.

---

## 2. REGLAS DE TRABAJO PARA CLAUDE CODE

### 2.1 Ciclo por módulo (obligatorio)

1. **Leer el estado actual** del código y de Supabase relevante al módulo.
2. **Presentar la PROPUESTA del módulo** (máximo 1–2 páginas):
   - 2 o 3 alternativas de cómo construirlo.
   - Cada una calificada de 1 a 5 en: costo, tiempo, complejidad, ROI esperado, escalabilidad, riesgo.
   - **Recomendación** de la mejor calificada *para Arburt*, con el motivo en 2 líneas.
   - Qué entra y qué queda afuera del módulo.
3. **Esperar el OK de Dave una sola vez.** Si lo aprueba, no vuelve a preguntar dentro del módulo.
4. **Construir el módulo completo de una vez:** migraciones, RLS, funciones, backend, pantallas, validaciones, tests, seeds.
5. **Verificar solo:** typecheck, lint, build, tests, advisors de Supabase (seguridad y rendimiento). Corregir los errores sin molestar a Dave.
6. **Entregar** un resumen corto: qué quedó funcionando, cómo probarlo (pasos concretos) y qué viene después.

### 2.2 Prohibido sin preguntar antes
- Borrar datos, tablas o columnas con datos (DROP, TRUNCATE, DELETE masivo).
- Cambiar producción directamente. Todo cambio de base va por **migración versionada**, probada en una rama (branch) o proyecto de desarrollo.
- Exponer la clave `service_role`/secret en el navegador o en el repositorio.
- Mover dinero por fuera de las funciones del ledger (sección 6).
- Tocar el otro proyecto Supabase de la cuenta ("680738dave's Project"); no es parte de Arburt.

### 2.3 Definición de "módulo listo"
- Build, lint y typecheck pasan sin errores.
- Tests del módulo pasan (unitarios + RLS + flujo principal).
- `get_advisors` de seguridad sin hallazgos críticos; sin tablas sin RLS.
- Probado con usuarios de prueba de cada rol (cliente, profesional, admin, anónimo).
- Funciona en celular (≈360 px de ancho) y con conexión lenta.
- Textos en español paraguayo (voseo natural, sin modismos de México ni España), montos en **Gs.** con separador de miles (ej. 150.000 Gs.).

---

## 3. STACK

| Capa | Tecnología | Nota |
|---|---|---|
| Frontend + backend web | **Next.js (App Router)**, versión estable vigente | Verificar con `npm view next version` al crear/actualizar. No asumir la 14. |
| Lenguaje | TypeScript estricto | |
| Estilos | Tailwind CSS + componentes accesibles (shadcn/ui o equivalente) | Mobile-first |
| Base de datos | **Supabase / PostgreSQL** (región `sa-east-1`, São Paulo) | Cercana a Paraguay |
| Auth | Supabase Auth con `@supabase/ssr` | Email + Google en el MVP; teléfono/OTP solo si Claude Code demuestra costo razonable |
| Archivos | Supabase Storage (buckets públicos y privados) | |
| Tiempo real | Supabase Realtime | Chat y estados |
| Lógica de dinero | Funciones SQL `SECURITY DEFINER` (RPC) | Nunca en el cliente |
| Tareas programadas | `pg_cron` o Edge Functions programadas | Expiraciones, auto-confirmación |
| Validación | Zod (misma validación en cliente y servidor) | |
| Email | Resend (o equivalente) | |
| Anti-bots | Cloudflare Turnstile en registro y formularios públicos | |
| Errores | Sentry | |
| Tests | Vitest (unidad), Playwright (flujo completo), SQL tests para RLS y ledger | |
| Deploy | Vercel (web) + Supabase (datos). Entornos: `dev` y `prod` separados | |

**Claves:** el navegador usa solo la *publishable/anon key*. La *secret/service_role key* vive únicamente en variables de entorno del servidor.

---

## 4. ARQUITECTURA GENERAL

```
                      CLIENTE / PROFESIONAL / ADMIN
                   (celular o PC · web instalable PWA)
                                 │
                    ┌────────────▼────────────┐
                    │  Next.js en Vercel      │
                    │  · Páginas públicas SEO │
                    │  · Paneles por rol      │
                    │  · Server Actions / API │
                    └────────────┬────────────┘
                                 │
        ┌────────────────────────▼─────────────────────────┐
        │                    SUPABASE                      │
        │  Auth ─ identidad y sesiones                     │
        │  Postgres ─ datos + RLS + funciones de dinero    │
        │  Storage ─ fotos (público) / documentos (priv.)  │
        │  Realtime ─ chat y estados en vivo               │
        │  Edge Functions / pg_cron ─ tareas y avisos      │
        └────────────────────────┬─────────────────────────┘
                                 │
        ┌────────────────────────▼─────────────────────────┐
        │ Servicios externos                               │
        │  Email (Resend) · WhatsApp (enlace, luego API)   │
        │  Pasarela de pago (fase 2) · Sentry              │
        └──────────────────────────────────────────────────┘
```

### 4.1 Estructura de carpetas

```
arburt/
├── src/
│   ├── app/
│   │   ├── (publico)/            # home, servicios/[categoria]/[ciudad], profesional/[slug], legales
│   │   ├── (auth)/               # login, registro, recuperar
│   │   ├── (cliente)/cliente/    # pedidos, chat, direcciones, reseñas
│   │   ├── (profesional)/pro/    # perfil, pedidos, billetera, verificación, plan
│   │   ├── (admin)/admin/        # panel de administración
│   │   └── api/                  # webhooks (pagos, avisos)
│   ├── components/               # ui/, formularios/, tarjetas/
│   ├── lib/
│   │   ├── supabase/             # cliente browser, server, middleware
│   │   ├── validacion/           # esquemas Zod
│   │   ├── dinero.ts             # formato Gs. (enteros, sin decimales)
│   │   └── permisos.ts
│   ├── types/                    # tipos generados de Supabase
│   └── middleware.ts             # sesión + guardas de ruta
├── supabase/
│   ├── migrations/               # TODO cambio de base va acá, versionado
│   ├── seed.sql                  # departamentos, ciudades, categorías, planes
│   └── tests/                    # tests SQL de RLS y ledger
├── tests/                        # Playwright
└── ARBURT_ARQUITECTURA.md
```

> El middleware solo mejora la experiencia (redirecciones). **La seguridad real está en RLS**, nunca solo en rutas.

---

## 5. ROLES Y SEGURIDAD

### 5.1 Roles
- **Anónimo:** ve páginas públicas y perfiles aprobados.
- **Cliente:** todo usuario registrado lo es. Crea pedidos, chatea, califica.
- **Profesional:** un perfil con registro en `profesionales`. Un mismo usuario puede ser cliente y profesional a la vez.
- **Admin:** `perfiles.es_admin = true`. Solo se asigna desde el servidor o la base, **nunca desde el cliente**. MFA obligatorio.

### 5.2 Matriz RLS (resumen; Claude Code la completa tabla por tabla)

| Tabla | Anónimo | Cliente | Profesional | Admin |
|---|---|---|---|---|
| categorias, servicios, geografía | leer | leer | leer | todo |
| perfiles | nada | su fila | su fila | todo |
| profesionales | solo aprobados (campos públicos) | igual | su fila (editar) | todo |
| verificaciones | nada | nada | sus filas (insertar/leer) | todo |
| pedidos | nada | los suyos | donde participa, o abiertos en su zona/servicio (sin dirección exacta ni teléfono) | todo |
| cotizaciones | nada | las de sus pedidos | las propias | todo |
| mensajes | nada | de sus pedidos | de sus pedidos | leer (reclamos) |
| resenas | leer visibles | crear 1 por pedido completado propio | responder a las suyas | moderar |
| billeteras / movimientos / recargas | nada | nada | solo lectura de lo propio | todo (vía funciones) |
| comisiones_config, configuracion | nada | nada | leer vigente | todo |
| auditoria | nada | nada | nada | leer |

### 5.3 Reglas de seguridad no negociables
1. **RLS activada en todas las tablas** del esquema `public`. Cero excepciones.
2. Columnas sensibles protegidas por trigger: `es_admin`, `estado_verificacion`, saldos, comisiones, calificación promedio. El usuario no puede modificarlas aunque pase su propia fila.
3. Dirección exacta y teléfono del cliente **no son visibles** para el profesional hasta que el pedido esté `aceptado`. Se exponen por una vista con RLS, no por la tabla base.
4. Documentos (cédula, antecedentes, comprobantes) en buckets **privados**, con URL firmada de corta duración y solo para el dueño y admin.
5. Toda función `SECURITY DEFINER` fija `search_path` y valida `auth.uid()` adentro.
6. Validación Zod en servidor para toda entrada. Límites de tamaño y tipo de archivo.
7. Rate limiting en login, registro, mensajes y creación de pedidos.
8. Auditoría (`auditoria`) de acciones de admin y de todo movimiento de dinero.
9. Cabeceras de seguridad (CSP, HSTS, X-Frame-Options) y cookies `httpOnly`/`secure`.
10. Backups activos en Supabase y prueba de restauración antes del lanzamiento.

---

## 6. MODELO DE NEGOCIO Y COMISIONES (A + D)

### 6.1 A — Billetera prepago con retención
Funciona aunque el cliente pague en efectivo, que es lo más común en Paraguay.

1. El profesional **recarga saldo** en su billetera.
2. Para **enviar una cotización** debe tener saldo disponible ≥ la comisión estimada.
3. Cuando el cliente **acepta** la cotización, el sistema **retiene** la comisión de ese trabajo (saldo disponible baja, saldo retenido sube). Si no alcanza, la aceptación falla y se avisa al profesional que recargue.
4. Al **completarse** el trabajo (profesional marca "terminado" + cliente confirma, o auto-confirmación a las 48 h sin reclamo), la retención se convierte en **comisión cobrada**.
5. Si el pedido se **cancela**, la retención se libera.
6. El profesional cobra el trabajo directo del cliente (efectivo, transferencia, lo que acuerden). Arburt solo toca la comisión.

**Por qué retener al aceptar y no al completar:** si el profesional pudiera marcar "completado" o no marcarlo, sería fácil evadir. Con la retención ya hecha, evadir no le sirve: la comisión ya está separada. Además, la reseña solo se habilita con el pedido completado en la app, lo que incentiva cerrar el trabajo ahí.

### 6.2 Comisión configurable
- Tabla `comisiones_config`: porcentaje **global** y **por categoría**, con monto mínimo y máximo en Gs., con vigencia (versionada, nunca se pisa el historial).
- La comisión se **congela** en el pedido al aceptarse (`comision_pct`, `comision_gs`); cambiar la config después no altera pedidos ya aceptados.
- Valor inicial sugerido: **10 %** global (parámetro, no código fijo; Dave lo ajusta desde el panel).
- Ejemplo: trabajo de 200.000 Gs. × 10 % = 20.000 Gs. de comisión.

### 6.3 D — Destacados y planes
- Tabla `planes` + `suscripciones`. Se pagan **descontando de la billetera** (mismo ledger).
- Beneficios: aparecer primero en el listado con etiqueta visible "Destacado", insignia, más fotos, prioridad de aviso de pedidos nuevos.
- Precios iniciales (sugerencia a validar con el mercado, quedan en `planes`, no en código): Destacado ≈ 99.000 Gs./mes · Pro ≈ 199.000 Gs./mes.
- El orden de resultados mezcla: destacado, calificación (bayesiana, para no premiar a quien tiene 1 reseña), cercanía y rapidez de respuesta. La publicidad pagada siempre se **etiqueta**.

### 6.4 Ledger (libro de movimientos) — regla de oro
- Todo dinero se guarda en **enteros de guaraníes** (`bigint`). Nunca decimales ni floats.
- `billeteras(saldo_gs, retenido_gs)` solo se modifica desde funciones SQL, **dentro de una transacción con `SELECT … FOR UPDATE`**.
- `movimientos` es **inmutable** (trigger que bloquea UPDATE y DELETE). Guarda saldo posterior a cada movimiento.
- Cada operación acepta una **clave de idempotencia** (reintentos no duplican cobros).
- Constraints: `saldo_gs >= 0`, `retenido_gs >= 0`.
- Funciones: `fn_solicitar_recarga`, `fn_aprobar_recarga` (admin), `fn_aceptar_cotizacion` (retiene), `fn_completar_pedido` (cobra), `fn_cancelar_pedido` (libera), `fn_comprar_plan`, `fn_ajuste_admin` (con motivo obligatorio), `fn_reembolso`.
- Test obligatorio: una suma de todos los movimientos de una billetera siempre debe dar su saldo.

### 6.5 Recargas
- **MVP:** transferencia bancaria o billetera móvil con **comprobante** subido; el admin lo aprueba (puede tardar horas). Es lo más simple y no depende de una pasarela.
- **Fase 2:** pasarela con confirmación automática (Pagopar, Bancard u otra). Claude Code debe **verificar requisitos, costos y documentación vigente** de cada una antes de proponer; no asumir.
- Recarga mínima y montos sugeridos en `configuracion`.

### 6.6 Pendientes de Dave (fuera del código)
- Cómo se **factura la comisión** (RUC, factura electrónica, tratamiento impositivo): consultar con contador.
- **Términos y condiciones y política de privacidad:** revisión con abogado. Deben dejar claro que Arburt intermedia, no emplea al profesional.
- Cuenta bancaria o billetera de Arburt que recibe las recargas.

---

## 7. BASE DE DATOS (esquema objetivo)

> Convenciones: ids `uuid`, tiempos `timestamptz`, dinero `bigint` en Gs., nombres en español sin tildes, `slug` únicos. Todo con RLS. Índices en toda FK y en columnas de filtro (`ciudad_id`, `servicio_id`, `estado`, `creado_en`).

**Geografía (Paraguay)**
- `departamentos` (17 departamentos + Capital) → `ciudades` (distritos/ciudades) → `zonas` (barrios).
- Departamentos: Concepción, San Pedro, Cordillera, Guairá, Caaguazú, Caazapá, Itapúa, Misiones, Paraguarí, Alto Paraná, Central, Ñeembucú, Amambay, Canindeyú, Presidente Hayes, Boquerón, Alto Paraguay + Asunción (Capital).
- El seed completo de distritos debe salir de una **fuente oficial** (verificar y citar la fuente); empezar con las ciudades principales y dejar el resto cargable desde el admin.

**Catálogo**
- `categorias` (nombre, slug, icono, orden, activo)
- `servicios` (categoria_id, nombre, slug, activo)
- `comisiones_config` (categoria_id nullable = global, porcentaje, monto_min_gs, monto_max_gs, vigente_desde, creado_por)

**Personas**
- `perfiles` (id = `auth.users.id`, nombre, apellido, telefono, foto_path, es_admin, estado: activo/bloqueado)
- `direcciones` (perfil_id, alias, ciudad_id, zona_id, calle, referencia, lat, lng, es_principal)
- `profesionales` (perfil_id PK, descripcion, anios_experiencia, estado_verificacion: pendiente/en_revision/aprobado/rechazado/suspendido, visible, destacado_hasta, calificacion_prom, resenas_total, trabajos_completados, tiempo_resp_prom)
- `profesional_servicios` (profesional_id, servicio_id, precio_desde_gs, unidad, descripcion)
- `profesional_cobertura` (profesional_id, ciudad_id, zona_id nullable)
- `fotos_trabajos` (profesional_id, path, descripcion, orden)
- `verificaciones` (profesional_id, tipo: cedula_frente/cedula_dorso/selfie/antecedentes/certificado, path privado, estado, revisado_por, motivo_rechazo)

**Pedidos**
- `pedidos` (cliente_id, servicio_id, direccion_id, ciudad_id, descripcion, fotos, fecha_preferida, franja, modo: `directo` | `abierto`, profesional_id nullable, estado, monto_acordado_gs, comision_pct, comision_gs, cotizacion_aceptada_id, creado_en, expira_en)
  - Estados: `abierto` → `con_cotizaciones` → `aceptado` → `en_curso` → `terminado_por_pro` → `completado` | `cancelado` | `en_disputa` | `expirado`
- `cotizaciones` (pedido_id, profesional_id, monto_gs, mensaje, valida_hasta, estado: enviada/aceptada/rechazada/retirada)
- `pedidos_estados` (pedido_id, de, a, actor_id, motivo, creado_en) — historial completo
- `mensajes` (pedido_id, emisor_id, cuerpo, adjunto_path, leido_en, filtrado)
- `resenas` (pedido_id **único**, cliente_id, profesional_id, calificacion 1–5, comentario, respuesta_pro, visible)
- `reclamos` (pedido_id, creado_por, motivo, descripcion, estado, resolucion, resuelto_por)

**Dinero**
- `billeteras` (profesional_id PK, saldo_gs, retenido_gs)
- `movimientos` (billetera_id, tipo: recarga/retencion/liberacion/comision/suscripcion/ajuste_admin/reembolso, monto_gs, saldo_post_gs, retenido_post_gs, pedido_id, recarga_id, idempotency_key único, creado_por, creado_en) — **inmutable**
- `recargas` (profesional_id, monto_gs, metodo, comprobante_path, estado: pendiente/aprobada/rechazada, revisado_por, ref_externa)
- `planes` (nombre, precio_gs, duracion_dias, beneficios jsonb, activo)
- `suscripciones` (profesional_id, plan_id, desde, hasta, estado, movimiento_id)

**Sistema**
- `notificaciones` (perfil_id, tipo, titulo, cuerpo, url, leida, canales_enviados jsonb)
- `configuracion` (clave, valor jsonb): saldo mínimo, horas de auto-confirmación, vigencia de cotización, expiración de pedidos, recarga mínima.
- `auditoria` (actor_id, accion, entidad, entidad_id, antes jsonb, despues jsonb, ip, creado_en)

**Storage**
- `avatares` (público) · `trabajos` (público, solo de profesionales aprobados) · `pedidos-adjuntos` (privado, participantes) · `verificaciones` (privado, dueño + admin) · `comprobantes` (privado, dueño + admin)

---

## 8. FLUJO PRINCIPAL (cómo lo usa la gente)

**Cliente**
1. Entra desde Google, Facebook o un link de WhatsApp. Busca por servicio y ciudad.
2. Ve profesionales con foto, calificación, zona, "Verificado" y precio desde.
3. Elige entre: **contratar directo** a uno, o **publicar un pedido abierto** y recibir cotizaciones.
4. Describe el trabajo (con fotos), elige dirección y horario.
5. Recibe cotizaciones, compara, **acepta una**.
6. Se libera el contacto y el chat. Coordinan.
7. Al terminar, **confirma** el trabajo y **califica**.

**Profesional**
1. Se registra, completa perfil, sube documentos y espera la aprobación.
2. Recarga saldo, define servicios, precios y zonas de cobertura.
3. Recibe aviso de pedidos en su zona y servicio, envía cotización.
4. Si le aceptan: ve dirección y teléfono, chatea, hace el trabajo y lo marca terminado.
5. Cobra directo al cliente. Arburt descuenta la comisión retenida.

**Admin (Dave y equipo)**
1. Aprueba profesionales y recargas.
2. Configura comisiones, categorías, planes y zonas.
3. Resuelve reclamos, bloquea usuarios, ajusta saldos con motivo.
4. Ve ingresos, embudo y pasivo retenido.

**Medidas anti-fuga**
- Contacto y dirección exacta solo después de `aceptado`.
- Chat dentro de la app; **antes de aceptar**, el sistema detecta y bloquea teléfonos, "wasap/whatsapp", correos y links.
- Retención de comisión al aceptar (6.1).
- Reseñas, historial y garantía de reclamo solo si el trabajo se cierra en la plataforma.
- Alerta al admin si un profesional acepta muchos pedidos y completa casi ninguno.

---

## 9. MÓDULOS DE CONSTRUCCIÓN

Orden y dependencias. Cada módulo sigue el ciclo de la sección 2.1.

### M0 — Auditoría y saneamiento
**Objetivo:** saber exactamente qué hay y qué se descarta antes de construir.
- Revisar la carpeta del proyecto, dependencias, estructura y calidad del código (esto **no** está auditado todavía).
- Re-verificar Supabase `arbur` contra la sección 13 (ya hay una auditoría de solo lectura del 29/11/2026): tablas, RLS, políticas, migraciones, funciones, buckets, advisors.
- Comparar contra este plano (secciones 5, 6 y 7) y confirmar qué nombres de tablas usa el código.
- **Entregable:** informe con (a) qué se conserva, (b) qué se corrige, (c) qué se rehace, (d) riesgos. Sin tocar nada.

### M1 — Fundaciones
**Objetivo:** base sólida y segura. Todo lo demás se apoya acá.
- Migraciones del esquema completo (sección 7), enums, índices, constraints.
- RLS en todas las tablas + triggers de protección de columnas.
- **Funciones del ledger** y sus tests (sección 6.4).
- Seeds: departamentos, ciudades principales, categorías, servicios, comisión global, planes.
- Auth (email + Google), creación automática de `perfiles` por trigger, middleware de sesión.
- Tipos TypeScript generados, cliente Supabase (browser/server), entornos dev/prod, CI (typecheck + lint + tests).
- **Listo cuando:** tests de RLS y ledger pasan; advisors limpios; un usuario de cada rol puede iniciar sesión y solo ve lo que debe.

### M2 — Sitio público y SEO
- Home con buscador (servicio + ciudad), categorías, "cómo funciona", prueba social.
- Listado `/servicios/[categoria]/[ciudad]` con filtros, orden y paginación.
- Perfil público del profesional (fotos, servicios, precios, reseñas, zona).
- Páginas legales, SEO por categoría/ciudad (metadatos, sitemap, datos estructurados), rendimiento (imágenes optimizadas, LCP bajo).
- Diseño original, mobile-first, identidad Arburt.

### M3 — Cuentas y onboarding
- Registro/login/recuperación, perfil, direcciones guardadas.
- Onboarding del profesional: datos, servicios, precios, cobertura, fotos.
- **Verificación:** carga de cédula/antecedentes en bucket privado, cola de revisión, estados y motivos de rechazo.

### M4 — Pedidos y cotizaciones
- Crear pedido (directo o abierto) con fotos, dirección y horario.
- Bandeja del profesional (pedidos por zona/servicio, sin datos privados).
- Cotizar, comparar, aceptar → llama a `fn_aceptar_cotizacion` (retención).
- Máquina de estados con historial, cancelaciones y expiraciones automáticas.
- Vista de contacto liberado solo en `aceptado`.

### M5 — Chat y notificaciones
- Chat por pedido en tiempo real, adjuntos, filtro anti-fuga previo a la aceptación.
- Notificaciones in-app, email y **WhatsApp**. Claude Code evalúa en la propuesta: (a) enlace/botón de WhatsApp sin API, (b) WhatsApp Business API con plantillas (requiere aprobación y tiene costo por mensaje). Recomendar según costo/beneficio.
- PWA instalable y avisos push.

### M6 — Billetera, comisiones y planes (el corazón del negocio)
- Pantalla de billetera: saldo, retenido, movimientos, recargar con comprobante.
- Cola de recargas para el admin.
- Completar pedido: marcar terminado + confirmación del cliente + auto-confirmación + cobro de comisión.
- Planes/destacados y su efecto en el orden del listado.
- Alertas de saldo bajo.

### M7 — Reseñas, reputación y reclamos
- Reseña única por pedido completado, respuesta del profesional, moderación.
- Cálculo de calificación (bayesiana) y ranking.
- Reclamos con estados y resolución; congelar la comisión mientras haya disputa.

### M8 — Panel de administración
- Dashboard: GMV, comisiones, embudo, profesionales activos, pasivo retenido, recargas pendientes.
- Aprobación de profesionales y recargas, gestión de categorías/servicios/zonas/planes.
- Configuración de comisiones (global y por categoría) con historial.
- Usuarios (bloquear/desbloquear), reclamos, ajustes de saldo con motivo, visor de auditoría.
- MFA obligatorio para admin.

### M9 — Endurecimiento y lanzamiento
- Pruebas end-to-end del flujo completo (Playwright), pruebas de carga básicas, revisión final de seguridad.
- Sentry, logs, alertas, backups con prueba de restauración.
- Dominio, variables de entorno de producción, deploy en Vercel, checklist de lanzamiento.
- Plan de lanzamiento por departamento (ver sección 10).

---

## 10. ESTRATEGIA DE SALIDA (todo el país, sin que se vacíe)

El sistema nace **preparado para todo Paraguay** (geografía completa, cobertura por ciudad), pero el marketing se activa **por oleadas** para que cada ciudad tenga profesionales antes de recibir clientes:

1. **Oleada 1:** Asunción + Central (mayor densidad). Reclutar profesionales primero, usando la base de la agencia Arburt.
2. **Oleada 2:** Ciudad del Este, Encarnación (Itapúa), Luque/San Lorenzo, Pedro Juan Caballero.
3. **Oleada 3:** resto de los departamentos según demanda medida.

Regla: no se promociona una ciudad/categoría hasta tener un mínimo de profesionales verificados (parámetro en `configuracion`). Si no los hay, la página muestra "Estamos sumando profesionales en tu zona" con captura de interesados.

---

## 11. CALIDAD, RENDIMIENTO Y OPERACIÓN

- **Velocidad:** Server Components por defecto, consultas paginadas, índices, `next/image`, caché de páginas públicas. Pensado para 4G inestable.
- **Accesibilidad:** contraste, tamaños táctiles, formularios con errores claros.
- **Observabilidad:** Sentry en web y funciones, logs de Supabase, alertas de errores en funciones de dinero.
- **Datos personales:** guardar solo lo necesario, documentos privados, poder eliminar cuenta, política de privacidad vigente.
- **Migraciones:** una por cambio, nombre descriptivo, nunca editar una ya aplicada.

---

## 12. FALLAS DEL PLAN ANTERIOR (ya corregidas en este plano)

| # | Falla | Corrección en este plano |
|---|---|---|
| 1 | Contacto directo y pago en efectivo → sin comisión | Retención al aceptar + contacto liberado después (6.1, 8) |
| 2 | Sin tablas de comisiones, pagos ni saldo | Sección 7, bloque Dinero |
| 3 | Sin RLS | Regla 1 de 5.3 |
| 4 | `usuarios` separada de Auth con rol editable | `perfiles` ligado a `auth.users`; `es_admin` protegido |
| 5 | Un solo rol por persona | Cliente y profesional en el mismo usuario |
| 6 | Solicitudes sin dirección, monto ni historial | `pedidos`, `cotizaciones`, `pedidos_estados` |
| 7 | Solo ciudades | Departamento → ciudad → zona |
| 8 | Sin verificación de identidad | `verificaciones` + bucket privado |
| 9 | Avisos solo por email | M5: in-app, email y WhatsApp |
| 10 | Reseñas sin control | Única por pedido completado |
| 11 | Next.js 14 fijo | Versión estable vigente, verificada |
| 12 | Lógica de comisión en el cliente | Solo funciones SQL del ledger |

---

## 13. AUDITORÍA DEL SUPABASE EXISTENTE (29/11/2026)

Proyecto `arbur` · ref `kbpfrmggcufdtlionoar` · región `sa-east-1` · Postgres 17. Estaba en pausa; se reactivó. **No se modificó nada en la base**: la auditoría fue de solo lectura.

> Claude Code debe **re-verificar** todo esto en M0 (el estado puede haber cambiado) y además auditar el código de la carpeta, que esta auditoría no revisó.

### 13.1 Inventario
- **9 tablas:** `profiles`, `categories`, `services`, `professionals`, `professional_profiles`, `professional_services`, `professional_photos`, `service_requests`, `reviews`.
- 1 vista (`professional_profiles_public`), 1 función (`handle_new_user`) con su trigger sobre `auth.users`.
- 0 buckets de Storage, 0 Edge Functions, **1 sola migración registrada**.
- **Datos:** 4 usuarios, 4 perfiles, 1 profesional, 8 categorías, 4 servicios, 2 servicios de profesional, 0 pedidos, 0 reseñas.

### 13.2 Hallazgos críticos (corregir antes de cargar cualquier dato real)

| # | Hallazgo | Riesgo |
|---|---|---|
| C1 | `profiles.role` lo puede editar el propio usuario (la política de UPDATE no limita columnas y el CHECK admite `'admin'`). | Cualquier usuario puede volverse **admin** con una llamada a la API. |
| C2 | `professionals.is_verified` también es editable por el propio profesional (UPDATE e INSERT sin restricción de columnas). | Un profesional puede **auto-verificarse**. |
| C3 | Teléfono, WhatsApp, dirección y coordenadas son **públicos**: la política "Anyone can view active professionals" expone toda la fila a anónimos, y la vista `professional_profiles_public` es `SECURITY DEFINER` y publica `phone` y `whatsapp`. | Rompe el modelo anti-fuga (contacto solo después de aceptar) y expone datos personales. |
| C4 | `service_requests` y `reviews` sin restricción de columnas ni de estado: el cliente puede cambiar `professional_id` o `status`, el profesional puede editar cualquier columna, y se puede reseñar un pedido que no es propio ni está completado. | Fraude de estados, reseñas falsas. |
| C5 | `services`: INSERT con `with check (true)`. | Cualquier usuario logueado puede ensuciar el catálogo. |

### 13.3 Hallazgos medios

| # | Hallazgo |
|---|---|
| M1 | **Dos tablas para el mismo concepto** (`professionals` y `professional_profiles`) con claves cruzadas inconsistentes: `professional_services` apunta a `professional_profiles.user_id`; `service_requests`, `reviews` y `professional_photos` apuntan a `professionals.id`. Además `professional_services` tiene columnas duplicadas (`price_from`, `price_to`, `price`, `name`, `category`). |
| M2 | `handle_new_user()` es ejecutable vía RPC por `anon` y `authenticated`. Revocar EXECUTE. (La función en sí está bien: fija `search_path` y bloquea crear admin desde el registro.) |
| M3 | Protección contra contraseñas filtradas desactivada en Auth. |
| M4 | **Esquema sin versionar:** una sola migración registrada; casi todo se creó fuera de migraciones. No es reproducible. |
| M5 | Departamento y ciudad como texto libre, precios en `numeric` (deben ser `bigint` en Gs.), pedidos sin monto, comisión ni cotizaciones, y `professional_id NOT NULL` impide los pedidos abiertos. |
| M6 | Ninguna política contempla al admin; el rol existe solo en un CHECK. Sin Storage: no hay dónde guardar fotos ni documentos. |

### 13.4 Rendimiento
- 26 políticas usan `auth.uid()` sin envolver en `(select auth.uid())`, lo que lo reevalúa por fila.
- 6 casos de políticas permisivas duplicadas (varias en `professional_profiles`, versión en español y en inglés).
- 1 clave foránea sin índice (`reviews.client_id`).
- Los 11 índices "sin uso" son normales con cero tráfico; **no borrarlos** por eso.

### 13.5 Lo que está bien (se reutiliza)
RLS activo en las 9 tablas · reseña única por pedido (`UNIQUE request_id`) y rating 1–5 · trigger de alta de perfil con `search_path` fijo · las 8 categorías y 4 servicios iniciales · región `sa-east-1` · extensiones disponibles para usar: `pg_cron`, `pgtap`, `pg_trgm`, `unaccent`, `postgis`.

### 13.6 Decisión recomendada para M1
**Rehacer el esquema con migraciones versionadas** en lugar de parchear. Con tan pocos datos reales, parchear cuesta más y deja la duplicación de `professionals`/`professional_profiles`. Conservar: categorías, servicios, usuarios de prueba y el profesional existente (migrarlos al esquema nuevo).

La propuesta de M1 debe resolver además: **idioma de los nombres de tablas**. Este plano las nombra en español por claridad, pero si el código actual ya usa los nombres en inglés (`profiles`, `categories`…), conviene mantenerlos para reducir cambios. Claude Code decide en la propuesta, según lo que encuentre en el código.

### 13.7 Corrección urgente opcional
C1, C2 y C3 están abiertos hoy. Con 4 usuarios de prueba el riesgo es bajo, pero si Dave quiere cerrarlos **antes** de M1 hay un parche mínimo y reversible: revocar EXECUTE de `handle_new_user`, bloquear por trigger el cambio de `role` e `is_verified` por parte del usuario, y quitar `phone`/`whatsapp` de la vista pública. No se aplicó porque puede afectar al código actual de la app, que todavía no fue revisado.
