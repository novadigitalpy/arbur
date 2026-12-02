# Respaldos y restauración

**Objetivos acordados:** perder como máximo **24 h** de datos (RPO) y restaurar en **≤ 4 h** (RTO). Se prueba **antes de abrir** y cada trimestre.

## Capas
1. **Supabase Pro:** respaldo diario automático (7 días). Restaurar desde *Database → Backups*. (PITR es un adicional pago: evaluar cuando haya volumen de dinero.)
2. **Copia externa semanal** (fuera de Supabase), cifrada, guardada en un Drive/almacenamiento propio:
```bash
# Con la cadena de conexión "Session pooler" de Supabase (Settings → Database). No la pegues en chats ni en el repositorio.
pg_dump "$DATABASE_URL" --no-owner --format=custom --file=arburt-$(date +%F).dump
gpg --symmetric --cipher-algo AES256 arburt-$(date +%F).dump && shred -u arburt-$(date +%F).dump
```
3. **Storage** (fotos, comprobantes, cédulas): *Storage → descargar* o `supabase storage cp -r` semanal. Los comprobantes y verificaciones son privados: la copia también.
4. **Código:** Git (rama protegida) + despliegues versionados en Vercel.

## Prueba de restauración (checklist)
- [ ] Crear un proyecto temporal y restaurar la última copia (`pg_restore --no-owner -d "$TEMP_URL" arburt-XXXX.dump`).
- [ ] `select count(*)` de pedidos, movimientos, perfiles, billeteras coincide con producción a la hora del respaldo.
- [ ] `select * from public.fn_verificar_ledger();` → **sin filas**.
- [ ] Login de un cliente, un profesional y un administrador (MFA) contra el temporal.
- [ ] Anotar cuánto tardó (debe ser ≤ 4 h). Borrar el temporal.

## Si se pierde acceso de administrador (celular perdido)
Ingresar con contraseña → `/seguridad` → "Usar código de respaldo". Si no hay códigos: otro administrador no puede saltear MFA; escalar al dueño del proyecto Supabase (reinicio manual del factor en *Authentication → Users*), dejando registro.
