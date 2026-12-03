# Lanzamiento

## Checklist Go / No-Go (todo debe estar en ✅)
**Técnico**
- [ ] `npm run typecheck && npm run lint && npm test && npm run test:db` en verde.
- [ ] `scripts/regresion-dev.sh` en verde (E2E con usuarios reales).
- [ ] Prueba de carga: 100 usuarios, p95 < 800 ms, 0 errores 5xx (en el entorno de ensayo, ya con Supabase Pro).
- [ ] Advisors de seguridad: solo las advertencias esperadas (funciones `fn_*` que validan el rol adentro).
- [ ] Ensayo general de migración limpio y **restauración de respaldo probada** (`RESPALDOS.md`).
- [ ] `/api/salud` monitoreado; alertas llegan a una persona real (prueba: apagar algo y ver el aviso).
- [ ] MFA de todos los administradores activo + códigos de respaldo guardados.
**Abuso y límites (la app NO debe presentarse como protegida hasta que todo esto esté configurado Y verificado)**
- [ ] **`IP_CONFIANZA`** definido según el despliegue real (`saltos`, `cabecera` o `cloudflare`; ver `docs/SEGURIDAD.md` §4). Con el valor por defecto (`ninguno`) **no hay tope por IP** en registro, Google, interesados ni salud.
- [ ] **Proxy y confianza de IP verificados** en un despliegue de prueba: petición con `x-forwarded-for`/`x-real-ip` falsos propios → comprobar en un log temporal que la IP real aparece donde el modo la lee y que el valor falso no puede ocuparla (modo `cabecera`: se usa el último valor). Anotar fecha y resultado.
- [ ] **Variables `LIMITE_*`** revisadas (`LIMITE_LOGIN`, `LIMITE_LOGIN_EMAIL`, `LIMITE_REGISTRO`, `LIMITE_RECUPERAR`, `LIMITE_RECUPERAR_EMAIL`, `LIMITE_GOOGLE`, `LIMITE_INTERES`, `LIMITE_EXPORTAR`, `LIMITE_DESPACHADOR`, `LIMITE_SALUD`; formato `max/segundos`). Considerar CGNAT/operadoras móviles de Paraguay: no bajar los topes por IP sin medir.
- [ ] **Firewall / rate limiting de la plataforma** activo y probado sobre `/login`, `/registro`, `/recuperar`, `/auth/*` y `/api/*` (los topes de la app son en memoria, por instancia, y se pueden "olvidar" ante una inundación de claves).
- [ ] **Protecciones nativas de Supabase Auth** configuradas y comprobadas en el panel: límites de la API de Auth, CAPTCHA (*Attack protection*), contraseñas filtradas (plan Pro), SMTP propio. Son las que cubren las llamadas **directas** con la clave pública, que no pasan por la app.
- [ ] CAPTCHA de Turnstile, si se activa: probado en navegador y entendido como **fail-open** (si Cloudflare falla, deja pasar). No cuenta como protección por sí solo.
- [ ] **Riesgo de invitaciones entendido:** la validación pública de códigos tiene un tope **global** de 120 solicitudes por minuto; alguien puede agotarlo y dejar sin validar a las demás personas ese minuto. Aceptado o mitigado con el Firewall.
- [ ] Si algún punto anterior no está configurado y verificado: **No-Go para abrir al público** (se puede seguir en ensayo/por invitación).

**Negocio y legal**
- [ ] Datos reales de cobro cargados y probados con una recarga real propia.
- [ ] Términos, privacidad y política de saldo revisados por un abogado; textos publicados (hoy son borradores).
- [ ] RUC/facturación: definido el camino (puede quedar "próximamente").
- [ ] Dominio, marca y correo de soporte listos; Resend con dominio verificado.
**Oferta**
- [ ] ≥ **20 profesionales verificados** en Asunción y Central (≥ 5 por categoría que se promocione).

## Oleadas (lanzamiento suave por invitación)
1. **Oleada 1 — Asunción + Central.** Primero profesionales (invitaciones desde `/admin/invitaciones`, perfil "fundador"). Con 20 verificados se abren clientes por invitación y luego público.
2. **Oleada 2 — Ciudad del Este, Encarnación, Luque/San Lorenzo, Pedro Juan Caballero.** Solo cuando cada ciudad alcance el mínimo (`min_profesionales_oleada` = 5, editable en `/admin/configuracion`).
3. **Oleada 3 — resto del país**, según la demanda medida (`/admin` → ciudades con más pedidos y `interesados`).
Mientras una ciudad no llega al mínimo, las páginas muestran "Estamos sumando profesionales" y no se indexan (noindex).

## Primeras 2 semanas: qué mirar cada día (10 min)
`/admin` → pendientes, salud, embudo · `/admin/recargas` · `/admin/reclamos` · `/admin/resenas` (denuncias) · logs de errores.
Señales de alerta: conversión pedido→cotización aceptada < 20 %, reclamos > 5 % de los trabajos, recargas > 24 h, profesionales que aceptan y no completan.
