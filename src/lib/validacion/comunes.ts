import { z } from "zod";

/** Errores por campo, listos para mostrar debajo de cada input. */
export function erroresDeCampos(error: z.ZodError): Record<string, string[] | undefined> {
  return z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
}

/** Teléfono paraguayo: acepta 0981 123 456, 0981123456, +595 981 123 456, 595981123456. Normaliza a +595981123456. */
export const telefonoPY = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s\-().]/g, ""))
  .refine((v) => /^(\+?595|0)?9\d{8}$/.test(v) || /^(\+?595|0)?[2-8]\d{7,8}$/.test(v), {
    message: "Ingresá un teléfono válido de Paraguay (ej.: 0981 123 456).",
  })
  .transform((v) => "+595" + v.replace(/^(\+?595|0)/, ""));

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Ingresá tu correo.")
  .pipe(z.email("Ese correo no parece válido."));

export const passwordSchema = z
  .string()
  .min(8, "La contraseña debe tener al menos 8 caracteres.")
  .max(72, "La contraseña es demasiado larga.");

/** Monto en guaraníes: entero positivo (nunca decimales). */
export const montoGs = z.coerce
  .number({ error: "Ingresá un monto válido." })
  .int("El monto debe ser un número entero de guaraníes.")
  .positive("El monto debe ser mayor a cero.")
  .max(1_000_000_000, "El monto es demasiado alto.");

/** Formato UUID (cualquier versión): z.uuid() de zod 4 exige bits de versión que los UUID de prueba no cumplen. */
export const uuid = z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "Identificador no válido.");
