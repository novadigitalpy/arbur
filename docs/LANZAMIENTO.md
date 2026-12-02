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
