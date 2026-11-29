import { z } from "zod";
import { emailSchema, passwordSchema, telefonoPY } from "./comunes";

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Ingresá tu contraseña."),
});

export const registroSchema = z.object({
  nombre: z.string().trim().min(2, "Ingresá tu nombre.").max(80),
  apellido: z.string().trim().min(2, "Ingresá tu apellido.").max(80),
  telefono: telefonoPY,
  email: emailSchema,
  password: passwordSchema,
});

export const recuperarSchema = z.object({ email: emailSchema });

export const nuevaPasswordSchema = z.object({ password: passwordSchema });

export type LoginInput = z.infer<typeof loginSchema>;
export type RegistroInput = z.infer<typeof registroSchema>;
