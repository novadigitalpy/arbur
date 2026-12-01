import { z } from "zod";
import { emailSchema, telefonoPY } from "./comunes";

const slug = z.string().regex(/^[a-z0-9-]{1,80}$/);

/** "Avisame cuando haya profesionales": un contacto (correo o teléfono) + consentimiento expreso. */
export const interesSchema = z
  .object({
    contacto: z.string().trim().min(3, "Ingresá tu correo o tu teléfono.").max(254),
    ciudad: slug,
    categoria: slug.optional(),
    origen: z.enum(["listado", "inicio", "profesional"]).default("listado"),
    consentimiento: z.literal(true, { error: "Necesitamos tu permiso para avisarte." }),
  })
  .transform((v, ctx) => {
    if (v.contacto.includes("@")) {
      const e = emailSchema.safeParse(v.contacto);
      if (!e.success) { ctx.addIssue({ code: "custom", path: ["contacto"], message: "Ese correo no parece válido." }); return z.NEVER; }
      return { ...v, email: e.data, telefono: null as string | null };
    }
    const t = telefonoPY.safeParse(v.contacto);
    if (!t.success) { ctx.addIssue({ code: "custom", path: ["contacto"], message: "Ingresá un correo o un teléfono válido (ej.: 0981 123 456)." }); return z.NEVER; }
    return { ...v, email: null as string | null, telefono: t.data };
  });

export type Interes = z.output<typeof interesSchema>;
