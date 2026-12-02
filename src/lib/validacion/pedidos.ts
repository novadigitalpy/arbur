import { z } from "zod";
import { uuid } from "./comunes";

export const pedidoSchema = z.object({
  servicio_id: uuid,
  direccion_id: uuid,
  descripcion: z.string().trim().min(10, "Contanos un poco más (mínimo 10 caracteres).").max(3000, "Es demasiado largo."),
  fecha_preferida: z.preprocess((v) => (v === "" || v == null ? null : v), z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha no válida.").nullable()),
  franja: z.enum(["manana", "tarde", "noche", "cualquiera"]).default("cualquiera"),
  modo: z.enum(["abierto", "directo"]).default("abierto"),
  profesional_slug: z.string().regex(/^[a-z0-9-]{1,120}$/).optional(),
});

export const cotizacionSchema = z.object({
  monto_gs: z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/[.\s]/g, "") : v),
    z.coerce.number({ error: "Ingresá un monto válido." }).int("Sin decimales.").min(1000, "El monto es muy bajo.").max(100_000_000, "El monto es demasiado alto."),
  ),
  mensaje: z.string().trim().max(1000, "Es demasiado largo.").optional().transform((v) => (v ? v : null)),
});

export const motivoSchema = z.string().trim().max(300).optional().transform((v) => (v ? v : null));
