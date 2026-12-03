"use server";

import { createClientePublico } from "@/lib/supabase/publico";
import { obtenerCategorias, obtenerCiudades } from "@/lib/publico/datos";
import { interesSchema } from "@/lib/validacion/interes";
import { erroresDeCampos } from "@/lib/validacion/comunes";
import { MENSAJE_DEMASIADOS_INTENTOS, topePorIp } from "@/lib/limite-peticion";
import { topes } from "@/lib/limite";

export type EstadoInteres = { error?: string; exito?: string; campos?: Record<string, string[] | undefined> } | undefined;

/** Guarda un interesado (anónimo). Sin cuenta, sin sesión: solo RLS `consentimiento = true` + freno de abuso en la base. */
export async function registrarInteres(_: EstadoInteres, fd: FormData): Promise<EstadoInteres> {
  // Honeypot: un campo oculto que las personas no completan. Si viene lleno, fingimos éxito y no guardamos.
  if (String(fd.get("sitio_web") ?? "").trim() !== "") return { exito: "¡Listo! Te avisamos apenas haya profesionales." };

  const parsed = interesSchema.safeParse({
    contacto: fd.get("contacto"),
    ciudad: fd.get("ciudad"),
    categoria: fd.get("categoria") || undefined,
    origen: fd.get("origen") || undefined,
    consentimiento: fd.get("consentimiento") === "on" ? true : false,
  });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  if (!(await topePorIp("interes", topes().interes)).permitido) return { error: MENSAJE_DEMASIADOS_INTENTOS };

  const [ciudades, categorias] = await Promise.all([obtenerCiudades(), obtenerCategorias()]);
  const ciudad = ciudades.find((c) => c.slug === parsed.data.ciudad);
  if (!ciudad) return { error: "No reconocemos esa ciudad." };
  const categoria = parsed.data.categoria ? categorias.find((c) => c.slug === parsed.data.categoria) : undefined;
  if (parsed.data.categoria && !categoria) return { error: "No reconocemos ese servicio." };

  const { error } = await createClientePublico().from("interesados").insert({
    email: parsed.data.email, telefono: parsed.data.telefono, ciudad_id: ciudad.id,
    categoria_id: categoria?.id ?? null, consentimiento: true, origen: parsed.data.origen,
  });
  if (error) {
    if (error.code === "23505") return { exito: "¡Listo! Ya estabas anotado/a: te avisamos apenas haya profesionales." };
    if (/DEMASIADAS_SOLICITUDES/.test(error.message)) return { error: "Hay mucha actividad ahora. Probá de nuevo en un minuto." };
    console.error("[interes] no se pudo guardar:", error.code, error.message);
    return { error: "No pudimos guardar tu contacto. Probá de nuevo en unos minutos." };
  }
  return { exito: "¡Listo! Te avisamos apenas haya profesionales en tu zona." };
}
