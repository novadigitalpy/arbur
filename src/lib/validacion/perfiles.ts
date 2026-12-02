import { z } from "zod";
import { telefonoPY, uuid } from "./comunes";

const textoOpcional = (max: number) => z.string().trim().max(max).optional().transform((v) => (v ? v : null));

export const datosProSchema = z.object({
  nombre_publico: z.string().trim().min(2, "Ingresá tu nombre o el de tu negocio.").max(80, "Es demasiado largo."),
  descripcion: z.string().trim().min(20, "Contá un poco más de vos (mínimo 20 caracteres).").max(2000, "Es demasiado largo."),
  anios_experiencia: z.preprocess(
    (v) => (v === "" || v == null ? null : v),
    z.coerce.number({ error: "Ingresá un número." }).int("Ingresá un número entero.").min(0, "No puede ser negativo.").max(70, "Revisá el número.").nullable(),
  ),
  telefono: telefonoPY,
});

export const servicioProSchema = z.object({
  servicio_id: uuid,
  titulo: z.string().trim().min(2, "Ponele un título (mínimo 2 letras).").max(80, "Es demasiado largo."),
  descripcion: textoOpcional(1000),
  precio_desde_gs: z.preprocess(
    (v) => (typeof v === "string" ? v.replace(/[.\s]/g, "") : v),
    z.preprocess((v) => (v === "" || v == null ? null : v), z.coerce.number({ error: "Ingresá un monto válido." }).int("Sin decimales.").min(0).max(1_000_000_000, "El monto es demasiado alto.").nullable()),
  ),
  unidad: z.enum(["por trabajo", "por hora", "por día", "por m²"]).default("por trabajo"),
});

export const perfilClienteSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresá tu nombre.").max(80),
  apellido: z.string().trim().min(2, "Ingresá tu apellido.").max(80),
  telefono: telefonoPY,
});

export const direccionSchema = z.object({
  alias: z.string().trim().min(2, "Ponele un nombre (ej.: Casa).").max(40),
  ciudad_id: uuid,
  calle: z.string().trim().min(3, "Ingresá la calle y el número.").max(160),
  referencia: textoOpcional(200),
});

export const TIPOS_DOC = ["cedula_frente", "cedula_dorso", "selfie", "antecedentes"] as const;
export type TipoDoc = (typeof TIPOS_DOC)[number];

/** Ruta de archivo permitida: <uid>/<prefijo>-<uuid>.<ext>. Evita que alguien registre la ruta de otra persona. */
export function rutaValida(uid: string, prefijo: string, ruta: string): boolean {
  return new RegExp(`^${uid}/${prefijo}-[0-9a-f-]{36}\\.(jpg|png|webp|pdf)$`).test(ruta);
}
