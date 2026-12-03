# Seguridad — revisión y reglas (Etapa 1, 03/12/2026)

Alcance de esta revisión: **código y migraciones del repositorio, probados en local**. No se tocó arbur-dev ni producción. Lo que depende de configuración en los paneles de Supabase/Vercel está en el §7 como lista para Dave.

## 1. Modelo
La seguridad real vive en la base: **RLS** en todas las tablas, **permisos por columna** donde hace falta, **funciones `fn_*` con guarda** para toda escritura sensible, y **triggers** que protegen columnas críticas (`es_admin`, `estado`, estadísticas, saldos). Esconder un botón nunca es seguridad.

## 2. Hallazgos de la auditoría M0 (C1–C5) y H2
| ID | Problema (esquema anterior) | Cierre |
|---|---|---|
| C1 `profiles.role` editable → cualquiera se hace admin | Rol y admin ahora viven en `perfiles.es_admin` (trigger lo bloquea por la API). Las tablas viejas quedan **sin permisos** para la API (migración M10) | ✅ en el repo · ⏳ aplicar a producción |
| C2 `professionals.is_verified` editable | Verificación solo por `fn_resolver_verificacion` (admin + MFA). Tabla vieja sin permisos (M10) | ✅ · ⏳ |
| C3 teléfono/WhatsApp públicos (vista `SECURITY DEFINER`) | Contacto liberado solo al aceptar una cotización. Vista vieja sin permisos (M10) | ✅ · ⏳ |
| C4 pedidos/reseñas con estados y columnas manipulables | `pedidos` y `resenas` no admiten `update` por la API; todo por `fn_*` | ✅ · ⏳ |
| C5 `services` con `INSERT … with check (true)` | Catálogo solo por `fn_guardar_*` (admin). Tabla vieja sin permisos (M10) | ✅ · ⏳ |
| **H2** producción con el esquema viejo y C1–C5 abiertos | **Sigue abierto en producción** hasta migrar. Probado en local con una réplica reconstruida de los hallazgos (`legacy_fixture_vulnerable.sql`, **no** es un volcado real) | ⏳ |
La prueba está en `supabase/tests/05_legacy.sh`: primero reproduce el estado vulnerable (ANTES), aplica las migraciones y verifica que `anon`/`authenticated` quedan sin ningún permiso, con RLS activo, **sin perder datos ni políticas**, y que el cierre es idempotente.
> ⚠️ Efecto colateral aceptado: las pantallas del esquema anterior `/professional/*` dejan de funcionar al aplicar M10. Ya estaban ocultas (`NEXT_PUBLIC_MOSTRAR_LEGACY` apagado) y no existen en arbur-dev. **`/[id]` NO se ve afectada**: usa la tabla nueva `profesionales` (lectura pública) y solo redirige a `/profesional/<slug>`; se conserva para los enlaces viejos.

## 3. Funciones `SECURITY DEFINER`
Test automático `supabase/tests/14_definer_guardas.sql` (corre en `run.sh`). Verifica para **todas** las funciones definer de `public`:
1. fijan `search_path`; 2. ninguna es ejecutable por `PUBLIC`; 3. `anon` solo ejecuta una lista cerrada (`fn_buscar_profesionales`, `fn_combinaciones_activas`, `fn_resenas_publicas`, `fn_resumen_resenas`, `fn_validar_invitacion` y las 3 del despachador, estas con secreto);
4. todas tienen una **guarda de autorización en el cuerpo** (`private.es_admin()`, `private.uid_activo()`, `auth.uid()`, `verificar_despachador` o tope global), salvo las 4 lecturas públicas aprobadas; 5. toda función que llama a `private.mover` valida al llamador.
Resultado: **sin excepciones** en el estado actual. Se comprobó con una mutación (una función definer sin guarda hace fallar el test). Si agregás una función definer pública sin guarda, el test falla a propósito.
Los avisos del *advisor* de Supabase sobre estas funciones ("callable by authenticated") son **esperados**: cada una valida el rol adentro.

## 4. Límites de velocidad y abuso
**Qué es y qué NO es.** Los topes de la app (`src/lib/limite.ts`) viven en la memoria de cada instancia del servidor: son una primera barrera, no un límite global exacto. **No sustituyen** a los controles de Supabase Auth (límites de la API de Auth, CAPTCHA de *Attack protection*, protección de contraseñas filtradas), porque la clave publicable de Supabase es pública y cualquiera puede llamar **directo** a Supabase Auth sin pasar por esta app: ese tráfico no ve ni los topes, ni el CAPTCHA, ni la comprobación HIBP de la app. Lo mismo vale para el Firewall de la plataforma: la app no puede reemplazarlo.

| Punto | Control (valor por defecto; se cambia con `LIMITE_*`, formato `max/segundos`) | Clave |
|---|---|---|
| Login | 60 / 10 min por IP (cuenta todo intento) **y** 10 **fallos** / 10 min por correo (los ingresos correctos no gastan este límite) | IP (si hay IP confiable) + correo |
| Registro | 20 / hora por IP (+ CAPTCHA si está activo) | IP |
| Recuperación | 20 / hora por IP **y** 3 / hora por correo (+ CAPTCHA si está activo) | IP + correo |
| Google | 60 / 10 min por IP | IP |
| Interesados | 30 / hora por IP (+ 60 altas/min global en la base) | IP |
| Exportar mis datos | 10 / hora por **usuario** (no depende de la IP) | usuario |
| `/api/despachar` (solo intentos con secreto inválido) | 30 / min por IP, o contador global si no hay IP | IP / global |
| `/api/salud` | 120 / min por IP | IP |
| Pedidos, cotizaciones, mensajes, recargas pendientes, reclamos, denuncias, intentos de MFA | topes **en la base** (por persona) | funciones `fn_*` / triggers |
| `fn_validar_invitacion` (pública) | 120 consultas/min **global** (código de 40 bits ⇒ adivinarlo por fuerza bruta es inviable con ese tope). **Riesgo:** cualquiera puede agotar esas 120 consultas y dejar sin validar a las demás personas durante ese minuto (no da acceso, pero molesta; se mitiga con el Firewall) | M10 |

### Cómo se identifica la IP (y por qué no se confía en las cabeceras por defecto)
Cualquier cabecera que el cliente pueda enviar (`x-forwarded-for`, `x-real-ip`, `cf-connecting-ip`, `x-vercel-forwarded-for`…) puede venir **falsificada** si ningún proxy confiable la fija o la sobrescribe; con un valor distinto por petición se evadiría el tope. **No se pudo verificar en este entorno cómo las completa Vercel** (la documentación no fue accesible), así que no se asume nada: hay que declararlo con `IP_CONFIANZA`.

| `IP_CONFIANZA` | Qué hace | Cuándo usarlo |
|---|---|---|
| `ninguno` (**por defecto**) | Ignora todas las cabeceras. No hay tope por IP; siguen los topes por correo/usuario y el contador global del despachador. Se avisa una vez en el log | Mientras no se haya verificado el despliegue |
| `saltos` + `IP_SALTOS_PROXY=N` | Toma la IP que está N lugares **desde la derecha** en `x-forwarded-for` (lo que escribe el cliente queda a la izquierda y se ignora) | Solo si hay exactamente N proxies confiables que **agregan** su vista al final. Si la app quedara expuesta sin ese proxy, sería falsificable |
| `cabecera` + `IP_CABECERA_CONFIABLE=<nombre>` | Usa solo esa cabecera. Si trae varios valores separados por coma usa el **último** (el que agregó el proxy confiable); el primero podría ser del cliente. Si el último no es una IP válida, no hay IP (no cae al primero) | Solo si la plataforma la **fija** o **agrega** su valor al final y descarta/no confía en lo que mande el cliente |
| `cloudflare` + `CLOUDFLARE_SECRETO` (≥ 24 caracteres) | Usa `cf-connecting-ip` **solo** si llega `x-arbur-origen` con el secreto (regla de transformación de Cloudflare). Sin el secreto, ignora la cabecera | Sitio detrás de Cloudflare. El secreto impide que alguien llegue al origen saltándose Cloudflare y falsifique la cabecera |

**Verificación antes de activar `saltos` o `cabecera` (en el despliegue real, p. ej. un deploy de prueba):** (1) mandar una petición con una cabecera falsa propia (`curl -H 'x-forwarded-for: 1.2.3.4' …` y `-H 'x-real-ip: 1.2.3.4'`); (2) leer en un log temporal lo que llega a la app; (3) confirmar que la IP real aparece donde se espera y que el valor falso **no** puede ocupar ese lugar; (4) recién entonces fijar el modo. Un valor mal configurado degrada a `ninguno` (nunca a "confiar").
Las IPv6 se agrupan por /64 (una persona puede rotar direcciones dentro de su /64).

### Memoria del limitador
El mapa de contadores está acotado a **10.000 claves** (`MAX_CLAVES`). Al superarlo se expulsa **un lote de 100** claves, las menos usadas recientemente (`LOTE_EXPULSION`); nunca se recorre el mapa completo por petición, y el costo por petición es bajo de forma amortizada (expulsar de a una era mucho más lento en V8: ~40 µs frente a ~2 µs).

**Tamaño exacto.** Durante la inserción, y solo dentro de esa operación síncrona, el mapa **llega transitoriamente a 10.001 entradas** (se agrega la clave nueva y recién después se expulsa el lote) y enseguida baja a **9.901**. Ese pico no es observable desde fuera: la función es síncrona, sin `await` ni callbacks, el mapa es privado del módulo y JavaScript ejecuta un solo hilo por instancia, por lo que cualquier otra operación (y `clavesEnMemoria()`) solo ve estados entre 9.901 y 10.000 una vez lleno. (Se midió con el código real: pico interno 10.001, máximo visible 10.000, mínimo visible 9.901.) Si una falla de memoria interrumpiera justo esa operación, la siguiente inserción lo corrige sola.

**Qué se olvida.** Quien inunde con claves nuevas (correos o IPs distintos) puede hacer que la instancia "olvide" contadores ajenos (hasta 99 más por expulsión que antes). Esto incluye a una clave **ya bloqueada** por exceder los fallos de login: cuando es expulsada su contador de fallos vuelve a cero, y eso depende de **su antigüedad dentro del orden de uso (LRU)**, no de un número fijo: en la medición, con la clave recién anotada y el mapa casi lleno, hicieron falta unas **10.000 claves nuevas** (es el máximo), pero una clave bloqueada antigua puede ser expulsada con bastantes menos. Ni el límite de memoria ni la expulsión por lotes garantizan que un contador persista ante una inundación. `excedido()` es de solo lectura a propósito (no crea entradas ni cambia el orden de uso), así que consultar una cuenta bloqueada no la protege de ser expulsada; refrescar el orden al consultar tampoco lo evita ante una inundación deliberada (el atacante simplemente no consulta mientras inunda) y volvería ~7 veces más lenta cada consulta. Por todo esto **el límite en memoria no es una garantía contra un ataque sostenido**: lo cubren el Firewall de la plataforma, Supabase Auth y, para una garantía real, un contador compartido fuera de la instancia (no implementado).

### Redes compartidas (CGNAT, operadoras móviles de Paraguay, oficinas)
Muchas personas pueden salir con **una misma IP pública**. Por eso los topes por IP son holgados por defecto y la protección fina contra fuerza bruta va **por correo** (10 intentos / 10 min). Contrapartida conocida: alguien puede gastar los intentos de **la cuenta de otra persona** (la deja en espera hasta 10 min; no accede). Los valores se ajustan sin tocar código (`LIMITE_*`); los inválidos se ignoran. El tope por correo guarda solo una huella SHA-256 truncada, no el correo.

### Qué requiere infraestructura externa (no lo resuelve el código)
- Límite global real y compartido entre instancias, y bloqueo por reputación/ASN: **Firewall / Rate Limiting de la plataforma** (§7) o un almacén compartido (Redis/KV) si se decide agregarlo.
- Límites de la API de Auth, CAPTCHA y contraseñas filtradas **del lado de Supabase** (§7): son los que cubren las llamadas directas con la clave publicable.

### Qué está probado y qué no
- **Probado (Vitest, `limite.test.ts`, `auth.acciones.test.ts`):** ventana deslizante; parser de `LIMITE_*`; todos los modos de IP; que cambiar `x-real-ip`/`cf-connecting-ip`/`x-forwarded-for` (izquierda) en cada intento **no evade** el tope; `cf-connecting-ip` sin secreto se ignora; IPv6 /64; degradación segura ante configuración inválida; tope por correo independiente de la IP. Se verificó por mutación: con el comportamiento anterior (confiar en `cf-connecting-ip`/`x-real-ip`) 8 de esas pruebas **fallan**.
- **También probado:** tope duro de claves y expulsión, límite que solo cuenta fallos de login (ingresos correctos, fallidos y combinados) y modo `cabecera` con uno y varios valores (verificado por mutación: con el comportamiento anterior fallan 7 pruebas).
- **No probado:** el comportamiento real de Vercel/Cloudflare, ni multi-instancia, ni IPv6 real en producción, ni el comportamiento del limitador bajo carga real de red.
- **Conocido:** con intentos de login simultáneos, varios pueden pasar antes de que se anote el primer fallo (el exceso es de unos pocos intentos, no sostenido).

## 5. Contraseñas y sesiones
- **Contraseña filtrada:** Supabase solo la ofrece en plan de pago (hoy apagada). La app consulta Have I Been Pwned por *k-anonymity* (se envían 5 caracteres del SHA-1; la contraseña no sale) al **registrarse** y al **cambiarla**. Si el servicio no responde, no se bloquea a nadie.
- **Cerrar sesión:** "Salir" y el cierre por inactividad del panel cierran **solo este dispositivo** (`scope: local`). Antes cerraban todos (valor por defecto de supabase-js). "Cerrar sesión en todos los dispositivos" está en `/seguridad` (`todos=1`) y en `/admin/seguridad` ("en los demás").
- **Cambiar la contraseña** cierra las demás sesiones (`scope: others`).
- El correo de recuperación responde **igual exista o no la cuenta**.
- Destinos de redirección (`next`) solo internos (`destinoSeguro`): prueba con `//evil.com`, `https://…`, `/\…`.
- Los metadatos de alta solo llevan nombre, apellido y teléfono: **nunca** roles o permisos (probado).

## 6. Cabeceras
CSP (`default-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action` restringido), HSTS 2 años, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`. Probadas en `src/lib/csp.test.ts`.
Decisión: la CSP conserva `'unsafe-inline'` en scripts y estilos porque Next inyecta código en línea para hidratar; un *nonce* obligaría a renderizar **todo** el sitio en el servidor y se perdería la caché de las páginas públicas. Queda registrado como **riesgo aceptado**.
Con CAPTCHA activo, la CSP abre **solo** `https://challenges.cloudflare.com` (script, iframe, conexión).

## 7. Lo que hace Dave en los paneles (no se puede hacer desde el código)
**Supabase → Authentication**
- [ ] Proveedores: Google habilitado (ya probado en dev); **Site URL** y **Redirect URLs** del dominio real (`https://TU-DOMINIO/**`).
- [ ] **SMTP propio** (Resend): el SMTP por defecto de Supabase tiene un tope muy bajo de correos por hora y rompería el registro y la recuperación.
- [ ] Contraseña mínima ≥ 8, *Confirm email* **activo**, registro habilitado.
- [ ] Rate limits de Auth revisados (sign-ups, sign-ins, verificaciones, correos).
- [ ] Con plan Pro: **Leaked password protection** (refuerza lo que ya hace la app).
- [ ] MFA TOTP habilitado (ya está en dev).
**Vercel**
- [ ] *Firewall → Rate limiting* sobre `/login`, `/registro`, `/recuperar` (p. ej. 20 req/min por IP), `/api/*` y `/auth/*`; *Attack Challenge Mode* disponible ante un ataque.
- [ ] Variables de entorno (ver `docs/PRODUCCION.md`) y, si se activa CAPTCHA, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` (secreto solo en servidor).
**Cloudflare Turnstile** (opcional, gratis): crear el sitio, copiar las 2 claves. **Es *fail-open*:** si Cloudflare no responde, tarda más de 4 s o devuelve un error, la verificación **deja continuar** (se registra en el log) para no cortar los registros. Solo se rechaza cuando falta el token o Cloudflare responde explícitamente que no es válido. Por lo tanto **no es una protección garantizada**: no reemplaza el CAPTCHA/*Attack protection* ni los límites de Supabase Auth, ni el Firewall o el rate limiting de la plataforma, y no cubre las llamadas directas a Supabase con la clave pública. **El widget no se probó en un navegador** (solo la verificación del servidor, con pruebas unitarias): probarlo con las claves de prueba de Cloudflare antes de activarlo.

## 8. Riesgos aceptados y abiertos
| Riesgo | Estado |
|---|---|
| 3 críticas + 1 moderada en `npm audit` completo: `vitest`/`tinypool`/`cross-spawn` | **Solo desarrollo** (no están en producción; `npm audit --omit=dev` = 0). Corregirlas exige `vitest@5` (cambio incompatible) o parchear `cross-spawn` (Windows). No se aplicó `npm audit fix` para no meter decenas de paquetes de otras plataformas en el lockfile. Aceptado; revisar al migrar de versión |
| CSP con `'unsafe-inline'` | Aceptado (§6) |
| Topes de la app en memoria / por IP | Parcial (§4): con `IP_CONFIANZA=ninguno` no hay tope por IP; requiere Firewall de la plataforma y límites de Supabase Auth |
| `humo.mjs` intenta un `insert` anónimo en `pedidos` (debe fallar) | Bajo; si algún día se permitiera, dejaría una fila inválida |
| Producción con C1–C5 abiertos | **Abierto hasta migrar** (H2) |
| Notificaciones externas y correo sin probar con terceros | Abierto |
