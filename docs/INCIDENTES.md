# Qué hacer si algo falla

| Síntoma | Qué mirar | Qué hacer |
|---|---|---|
| **Alerta "libro"** (saldo ≠ suma de movimientos) | `/admin/finanzas` → control de integridad, `select * from fn_verificar_ledger()` | **Frenar ajustes y aprobaciones de recargas.** No corregir con UPDATE: el libro es inmutable. Identificar el movimiento faltante en la auditoría y corregir con `fn_ajuste_admin` (motivo + clave de idempotencia). Avisar a Dave. |
| Avisos no salen (alerta "cola_avisos") | `/admin/notificaciones`, logs de `/api/despachar`, Resend | Revisar `DESPACHADOR_SECRETO`/`CRON_SECRET` iguales, cron activo en Vercel, clave de Resend. Los avisos viven 2 días: al volver, se despachan solos. |
| Recargas esperando (alerta "recargas") | `/admin/recargas` | Revisar extracto bancario y aprobar/rechazar con motivo. Meta: 24 h. |
| Reclamos sin atender | `/admin/reclamos` | Tomar y resolver. Meta: 72 h. |
| Errores 5xx | Logs de Vercel (líneas JSON `nivel: error`), `/api/salud` | Si es de la última versión: *Promote* del despliegue anterior. Si es la base: estado de Supabase, conexiones. |
| Sospecha de cuenta de administrador comprometida | `/admin/auditoria` | Quitar acceso (`/admin/usuarios/[id]`), cerrar sesiones (`/admin/seguridad`), rotar contraseñas y regenerar códigos de respaldo. |
| Recarga fraudulenta (comprobante falso) | `/admin/billeteras/[id]` | Si ya se acreditó: ajuste negativo con motivo; bloquear la cuenta si corresponde (`/admin/usuarios/[id]`). |
| Fuga o pedido de datos | `/admin/privacidad` | Atender con nota; si hay fuga real: aislar, cambiar claves (Supabase, Resend, VAPID, secretos), registrar y avisar a las personas afectadas. |
| Cuenta bloqueada por error | `/admin/usuarios/[id]` → Desbloquear | Reactivar el perfil profesional aparte (Verificaciones → reactivar). |

Regla: **todo lo que mueva dinero pasa por las funciones `fn_*`; nunca SQL directo.** Cada acción deja auditoría.
