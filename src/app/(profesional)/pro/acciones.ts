"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, uuid } from "@/lib/validacion/comunes";
import { datosProSchema, rutaValida, servicioProSchema, TIPOS_DOC, type TipoDoc } from "@/lib/validacion/perfiles";

export type EstadoPro = { error?: string; exito?: string; campos?: Record<string, string[] | undefined>; valores?: Record<string, string> } | undefined;
export type Resultado = { error?: string } | undefined;

const crearSchema = z.object({
  nombre_publico: z.string().trim().min(2, "Ingresá tu nombre o el de tu negocio.").max(80),
});

async function usuario() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/pro");
  return { supabase, user };
}

/** Crea el perfil profesional del usuario. Nace 'pendiente': un admin lo verifica. */
export async function crearPerfilProfesional(_: EstadoPro, fd: FormData): Promise<EstadoPro> {
  const parsed = crearSchema.safeParse({ nombre_publico: fd.get("nombre_publico") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };

  const { supabase, user } = await usuario();
  const { error } = await supabase.from("profesionales").insert({ perfil_id: user.id, nombre_publico: parsed.data.nombre_publico });
  if (error && error.code !== "23505") {
    console.error("[pro] crear perfil falló:", error.message);
    return { error: mensajeDeError(error) };
  }
  // Invitación de fundador (si vino con una): un código inválido no impide crear el perfil.
  const ref = String(fd.get("ref") ?? "");
  if (/^[A-Fa-f0-9]{10}$/.test(ref)) {
    const { error: e2 } = await supabase.rpc("fn_canjear_invitacion", { p_codigo: ref });
    if (e2) console.error("[pro] invitación no canjeada:", e2.message);
  }
  redirect("/pro/perfil");
}

/** Paso 1: datos del perfil y teléfono. */
export async function guardarDatos(_: EstadoPro, fd: FormData): Promise<EstadoPro> {
  const valores = Object.fromEntries(["nombre_publico", "descripcion", "anios_experiencia", "telefono"].map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = datosProSchema.safeParse(valores);
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error), valores };
  const { supabase, user } = await usuario();
  const d = parsed.data;
  const [a, b] = await Promise.all([
    supabase.from("profesionales").update({ nombre_publico: d.nombre_publico, descripcion: d.descripcion, anios_experiencia: d.anios_experiencia }).eq("perfil_id", user.id),
    supabase.from("perfiles").update({ telefono: d.telefono }).eq("id", user.id),
  ]);
  if (a.error || b.error) { console.error("[pro] guardar datos:", a.error?.message ?? b.error?.message); return { error: mensajeDeError(a.error ?? b.error), valores }; }
  revalidatePath("/pro", "layout");
  return { exito: "Guardado.", valores };
}

/** La foto ya se subió a Storage desde el navegador; acá se registra su ruta (validada: carpeta propia). */
export async function registrarAvatar(ruta: string): Promise<Resultado> {
  const { supabase, user } = await usuario();
  if (!rutaValida(user.id, "avatar", ruta)) return { error: "Archivo no válido." };
  const { data: previo } = await supabase.from("profesionales").select("foto_path").eq("perfil_id", user.id).maybeSingle();
  const { error } = await supabase.from("profesionales").update({ foto_path: ruta }).eq("perfil_id", user.id);
  if (error) { console.error("[pro] avatar:", error.message); return { error: mensajeDeError(error) }; }
  if (previo?.foto_path && previo.foto_path !== ruta) await supabase.storage.from("avatares").remove([previo.foto_path]);
  revalidatePath("/pro", "layout");
}

/** Paso 2: servicios. */
export async function agregarServicio(_: EstadoPro, fd: FormData): Promise<EstadoPro> {
  const parsed = servicioProSchema.safeParse({
    servicio_id: fd.get("servicio_id"), titulo: fd.get("titulo"), descripcion: fd.get("descripcion") ?? undefined,
    precio_desde_gs: fd.get("precio_desde_gs") ?? "", unidad: fd.get("unidad") ?? undefined,
  });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase, user } = await usuario();
  const { error } = await supabase.from("profesional_servicios").insert({ ...parsed.data, profesional_id: user.id });
  if (error) { console.error("[pro] agregar servicio:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/pro", "layout");
  return { exito: "Servicio agregado." };
}

export async function cambiarServicio(id: string, activo: boolean): Promise<void> {
  if (!uuid.safeParse(id).success) return;
  const { supabase, user } = await usuario();
  // Siempre se filtra por profesional_id además del id (regla de propiedad; RLS lo exige igual).
  await supabase.from("profesional_servicios").update({ activo }).eq("id", id).eq("profesional_id", user.id);
  revalidatePath("/pro", "layout");
}

export async function borrarServicio(id: string): Promise<void> {
  if (!uuid.safeParse(id).success) return;
  const { supabase, user } = await usuario();
  await supabase.from("profesional_servicios").delete().eq("id", id).eq("profesional_id", user.id);
  revalidatePath("/pro", "layout");
}

/** Paso 3: zonas (ciudades). Reemplaza el conjunto de ciudades completas (sin barrio). */
export async function guardarZonas(_: EstadoPro, fd: FormData): Promise<EstadoPro> {
  const ids = [...new Set(fd.getAll("ciudad").map(String))];
  if (ids.length === 0) return { error: "Elegí al menos una ciudad." };
  if (ids.length > 40 || !ids.every((i) => uuid.safeParse(i).success)) return { error: "Selección no válida." };
  const { supabase, user } = await usuario();
  const { data: actuales, error: e0 } = await supabase.from("profesional_cobertura").select("id, ciudad_id").eq("profesional_id", user.id).is("zona_id", null);
  if (e0) return { error: mensajeDeError(e0) };
  const hay = new Set((actuales ?? []).map((a) => a.ciudad_id));
  const borrar = (actuales ?? []).filter((a) => !ids.includes(a.ciudad_id)).map((a) => a.id);
  const nuevas = ids.filter((i) => !hay.has(i)).map((ciudad_id) => ({ profesional_id: user.id, ciudad_id }));
  if (borrar.length) await supabase.from("profesional_cobertura").delete().in("id", borrar).eq("profesional_id", user.id);
  if (nuevas.length) {
    const { error } = await supabase.from("profesional_cobertura").insert(nuevas);
    if (error) { console.error("[pro] zonas:", error.message); return { error: mensajeDeError(error) }; }
  }
  revalidatePath("/pro", "layout");
  return { exito: "Zonas guardadas." };
}

/** Paso 4: fotos de trabajos. */
export async function registrarFotoTrabajo(ruta: string): Promise<Resultado> {
  const { supabase, user } = await usuario();
  if (!rutaValida(user.id, "trabajo", ruta)) return { error: "Archivo no válido." };
  const { error } = await supabase.from("fotos_trabajos").insert({ profesional_id: user.id, path: ruta });
  if (error) { console.error("[pro] foto trabajo:", error.message); return { error: /DEMASIADOS/.test(error.message) ? "Llegaste al máximo de 24 fotos." : mensajeDeError(error) }; }
  revalidatePath("/pro", "layout");
}

export async function borrarFotoTrabajo(id: string): Promise<void> {
  if (!uuid.safeParse(id).success) return;
  const { supabase, user } = await usuario();
  const { data } = await supabase.from("fotos_trabajos").delete().eq("id", id).eq("profesional_id", user.id).select("path");
  if (data?.[0]) await supabase.storage.from("trabajos").remove([data[0].path]);
  revalidatePath("/pro", "layout");
}

/** Paso 5: documentos de identidad (bucket privado). */
export async function registrarDocumento(tipo: TipoDoc, ruta: string): Promise<Resultado> {
  if (!(TIPOS_DOC as readonly string[]).includes(tipo)) return { error: "Documento no válido." };
  const { supabase, user } = await usuario();
  if (!rutaValida(user.id, tipo, ruta)) return { error: "Archivo no válido." };
  const { error } = await supabase.from("verificaciones").insert({ profesional_id: user.id, tipo, path: ruta });
  if (error) {
    console.error("[pro] documento:", error.message);
    await supabase.storage.from("verificaciones").remove([ruta]);
    return { error: /duplicate|unique/i.test(error.message) ? "Ya subiste ese documento. Borralo primero para reemplazarlo." : mensajeDeError(error) };
  }
  revalidatePath("/pro", "layout");
}

export async function borrarDocumento(id: string): Promise<void> {
  if (!uuid.safeParse(id).success) return;
  const { supabase, user } = await usuario();
  const { data } = await supabase.from("verificaciones").delete().eq("id", id).eq("profesional_id", user.id).select("path");
  if (data?.[0]) await supabase.storage.from("verificaciones").remove([data[0].path]);
  revalidatePath("/pro", "layout");
}

const FALTANTES: Record<string, string> = {
  telefono: "tu teléfono", foto: "tu foto de perfil", descripcion: "tu descripción (mínimo 20 caracteres)", servicios: "al menos un servicio",
  zonas: "al menos una zona de trabajo", cedula_frente: "la foto del frente de tu cédula", cedula_dorso: "la foto del dorso de tu cédula", selfie: "tu selfie con la cédula",
};

export async function enviarVerificacion(): Promise<EstadoPro> {
  const { supabase } = await usuario();
  const { error } = await supabase.rpc("fn_enviar_verificacion");
  if (error) {
    console.error("[pro] enviar verificación:", error.message);
    const m = /PERFIL_INCOMPLETO: (.+)$/m.exec(error.message);
    if (m) return { error: `Te falta completar: ${m[1]!.split(",").map((c) => FALTANTES[c] ?? c).join(", ")}.` };
    return { error: mensajeDeError(error) };
  }
  revalidatePath("/pro", "layout");
  redirect("/pro");
}

export async function marcarNotificacionesLeidas(): Promise<void> {
  const { supabase, user } = await usuario();
  await supabase.from("notificaciones").update({ leida: true }).eq("perfil_id", user.id).eq("leida", false);
  revalidatePath("/", "layout");
}
