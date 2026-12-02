import { z } from "zod";
import { uuid } from "./comunes";

const guaranies = (max: number, min = 1) => z.preprocess(
  (v) => (typeof v === "string" ? v.replace(/[.\s]/g, "") : v),
  z.coerce.number({ error: "Ingresá un monto válido." }).int("Sin decimales.").min(min, `El monto mínimo es ${min.toLocaleString("es-PY")} Gs.`).max(max, "El monto es demasiado alto."),
);

export const recargaSchema = z.object({
  monto_gs: guaranies(1_000_000_000),
  metodo: z.string().trim().min(2, "Elegí cómo transferiste.").max(60),
  referencia: z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9 ./-]{3,39}$/, "Ingresá el número de operación de tu comprobante (4 a 40 caracteres, sin símbolos raros)."),
  comprobante: z.string().min(10, "Subí la foto o el PDF de tu comprobante.").max(300),
  idem: z.string().min(8).max(80),
});

export const ajusteSchema = z.object({
  profesional_id: uuid,
  delta_gs: z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/[.\s]/g, "").replace("−", "-") : v),
    z.coerce.number({ error: "Ingresá un monto válido." }).int("Sin decimales.").refine((n) => n !== 0, "El ajuste no puede ser cero.").refine((n) => Math.abs(n) <= 100_000_000, "El monto es demasiado alto."),
  ),
  motivo: z.string().trim().min(5, "Explicá el motivo (mínimo 5 letras).").max(300),
  idem: z.string().min(8).max(80),
});

export const planSchema = z.object({
  id: z.union([uuid, z.literal("")]).optional().transform((v) => (v ? v : null)),
  nombre: z.string().trim().min(2, "Ingresá un nombre.").max(60),
  slug: z.string().trim().regex(/^[a-z0-9-]{2,40}$/, "Solo minúsculas, números y guiones."),
  precio_gs: guaranies(100_000_000, 0),
  duracion_dias: z.coerce.number().int().min(1, "Mínimo 1 día.").max(366, "Máximo 366 días."),
  destacado: z.boolean(), insignia: z.boolean(), prioridad_avisos: z.boolean(),
  etiqueta: z.string().trim().max(30).optional().transform((v) => (v ? v : null)),
  fotos_extra: z.coerce.number().int().min(0).max(100).default(0),
  activo: z.boolean(),
});

export const comisionSchema = z.object({
  categoria: z.string().regex(/^[a-z0-9-]{1,80}$/).or(z.literal("")).transform((v) => (v ? v : null)),
  porcentaje: z.coerce.number({ error: "Ingresá un porcentaje." }).min(0).max(50, "El máximo es 50 %."),
  min_gs: z.preprocess((v) => (v === "" || v == null ? null : String(v).replace(/[.\s]/g, "")), z.coerce.number().int().min(0).nullable()),
  max_gs: z.preprocess((v) => (v === "" || v == null ? null : String(v).replace(/[.\s]/g, "")), z.coerce.number().int().min(0).nullable()),
});

export const cuentasSchema = z.array(z.object({
  metodo: z.string().trim().min(2, "Falta el nombre del método.").max(60),
  titular: z.string().trim().min(2, "Falta el titular.").max(120),
  cuenta: z.string().trim().min(2, "Falta el número de cuenta o alias.").max(160),
  detalle: z.string().trim().max(300).default(""),
  activo: z.boolean().default(true),
})).min(1, "Cargá al menos un método.").max(8).refine((a) => a.some((m) => m.activo), "Dejá al menos un método habilitado: si no, nadie puede recargar.");

/** RUC paraguayo: número + guion + dígito verificador (ej.: 80012345-6). Vacío = todavía pendiente. */
export const datosFiscalesSchema = z.object({
  razon_social: z.string().trim().max(120, "Es demasiado largo."),
  ruc: z.string().trim().refine((v) => v === "" || /^\d{5,9}-\d$/.test(v), "El RUC tiene el formato 80012345-6 (número, guion y dígito verificador)."),
});
