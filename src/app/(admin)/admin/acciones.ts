"use server";

import { createHash, randomBytes } from "node:crypto";
import { revalidatePath, revalidateTag } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { mensajeDeError } from "@/lib/errores";
import { uuid } from "@/lib/validacion/comunes";

/** Un cambio de estado de un profesional debe verse YA en el sitio público (un suspendido no puede seguir 5 minutos visible). */
function refrescarPublico() {
  revalidateTag("publico", { expire: 0 });
  revalidatePath("/profesional/[slug]", "page");
  revalidatePath("/servicios/[categoria]", "page");
  revalidatePath("/servicios/[categoria]/[ciudad]", "page");
  revalidatePath("/sitemap.xml");
}

export type EstadoAdmin = { error?: string; exito?: string; codigo?: string } | undefined;

export async function resolverVerificacion(id: string, _: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  if (!uuid.safeParse(id).success) return { error: "Profesional no válido." };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/verificaciones");
  const aprobar = fd.get("decision") === "aprobar";
  const motivo = String(fd.get("motivo") ?? "").trim();
  const { error } = await supabase.rpc("fn_resolver_verificacion", { p_profesional_id: id, p_aprobar: aprobar, p_motivo: aprobar ? undefined : motivo });
  if (error) { console.error("[admin] resolver:", error.message); return { error: mensajeDeError(error) }; }
  refrescarPublico();
  revalidatePath("/admin", "layout");
  redirect("/admin/verificaciones");
}

export async function suspenderProfesional(id: string, suspender: boolean, _: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  if (!uuid.safeParse(id).success) return { error: "Profesional no válido." };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/verificaciones");
  const { error } = await supabase.rpc("fn_suspender_profesional", { p_profesional_id: id, p_suspender: suspender, p_motivo: String(fd.get("motivo") ?? "").trim() || undefined });
  if (error) { console.error("[admin] suspender:", error.message); return { error: mensajeDeError(error) }; }
  refrescarPublico();
  revalidatePath("/admin", "layout");
  return { exito: suspender ? "Perfil suspendido." : "Perfil reactivado." };
}

export async function crearInvitacion(_: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/invitaciones");
  const usos = Math.trunc(Number(fd.get("usos") ?? 1));
  const { data, error } = await supabase.rpc("fn_crear_invitacion", {
    p_ciudad: String(fd.get("ciudad") ?? "") || undefined, p_categoria: String(fd.get("categoria") ?? "") || undefined,
    p_usos_max: Number.isFinite(usos) && usos >= 1 ? usos : 1, p_nota: String(fd.get("nota") ?? "").slice(0, 200) || undefined,
  });
  if (error) { console.error("[admin] invitación:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin/invitaciones");
  return { exito: "Invitación creada.", codigo: data };
}

export async function activarInvitacion(id: string, activa: boolean): Promise<void> {
  if (!uuid.safeParse(id).success) return;
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/invitaciones");
  await supabase.from("invitaciones").update({ activa }).eq("id", id);
  revalidatePath("/admin/invitaciones");
}

/** Borra de Storage las imágenes de cédula/selfie vencidas y recién entonces las marca como purgadas. */
export async function purgarDocumentos(): Promise<void> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/verificaciones");
  const { data: vencidos } = await supabase.rpc("fn_documentos_a_purgar");
  if (!vencidos?.length) return;
  const { data: borrados, error } = await supabase.storage.from("verificaciones").remove(vencidos.map((v) => v.path));
  if (error) { console.error("[admin] purga:", error.message); return; }
  const rutas = new Set((borrados ?? []).map((b) => b.name));
  const ids = vencidos.filter((v) => rutas.has(v.path)).map((v) => v.id);
  if (ids.length) await supabase.rpc("fn_marcar_purgados", { p_ids: ids });
  revalidatePath("/admin/verificaciones");
}

// ---------- M5: notificaciones, chat y parámetros ----------
export async function guardarPlantilla(tipo: string, _: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/notificaciones");
  const { error } = await supabase.rpc("fn_guardar_plantilla", {
    p_tipo: tipo, p_titulo: String(fd.get("titulo") ?? ""), p_cuerpo: String(fd.get("cuerpo") ?? ""),
    p_activa: fd.get("activa") === "on", p_canal_push: fd.get("push") === "on", p_canal_email: fd.get("email") === "on",
  });
  if (error) { console.error("[admin] plantilla:", error.message); return { error: /TEXTO_DEMASIADO_LARGO/.test(error.message) ? "El texto es demasiado largo." : mensajeDeError(error) }; }
  revalidatePath("/admin/notificaciones");
  return { exito: "Guardado." };
}

export async function enviarAvisoMasivo(_: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/notificaciones");
  const { data, error } = await supabase.rpc("fn_aviso_masivo", {
    // La función exige todos sus argumentos (excepto la ciudad): los vacíos se envían como null.
    p_titulo: String(fd.get("titulo") ?? ""), p_cuerpo: (String(fd.get("cuerpo") ?? "") || null) as string,
    p_url: (String(fd.get("url") ?? "").trim() || null) as string, p_audiencia: String(fd.get("audiencia") ?? "todos"), p_ciudad: String(fd.get("ciudad") ?? "") || undefined,
  });
  if (error) {
    console.error("[admin] aviso masivo:", error.message);
    if (/TEXTO_INVALIDO/.test(error.message)) return { error: "Escribí un título de al menos 3 letras (máximo 120) y un texto de hasta 500." };
    if (/URL_INVALIDA/.test(error.message)) return { error: "El enlace debe ser interno, por ejemplo /servicios." };
    return { error: mensajeDeError(error) };
  }
  revalidatePath("/admin/notificaciones");
  return { exito: `Aviso enviado a ${data} persona${data === 1 ? "" : "s"}.` };
}

/** Genera un secreto nuevo para el despachador, guarda SOLO su hash y lo muestra UNA vez al administrador. */
export async function generarSecretoDespachador(): Promise<EstadoAdmin> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/notificaciones");
  const secreto = randomBytes(32).toString("hex");
  const { error } = await supabase.rpc("fn_configurar_despachador", { p_secreto_hash: createHash("sha256").update(secreto).digest("hex") });
  if (error) { console.error("[admin] despachador:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin/notificaciones");
  return { exito: "Clave generada. Copiala ahora: no se vuelve a mostrar.", codigo: secreto };
}

export async function moderarMensaje(id: string, ocultar: boolean, _: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  if (!uuid.safeParse(id).success) return { error: "Mensaje no válido." };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/mensajes");
  const { error } = await supabase.rpc("fn_moderar_mensaje", { p_mensaje_id: id, p_ocultar: ocultar, p_motivo: String(fd.get("motivo") ?? "").trim() || undefined });
  if (error) { console.error("[admin] moderar:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin/mensajes");
  return { exito: ocultar ? "Mensaje oculto." : "Mensaje visible de nuevo." };
}

export async function guardarConfiguracion(clave: string, _: EstadoAdmin, fd: FormData): Promise<EstadoAdmin> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/configuracion");
  let valor: unknown;
  try { valor = JSON.parse(String(fd.get("valor") ?? "")); } catch { return { error: "El valor no es válido. Usá un número (ej.: 10), texto entre comillas o una lista." }; }
  const { error } = await supabase.rpc("fn_guardar_configuracion", { p_clave: clave, p_valor: valor as never });
  if (error) {
    console.error("[admin] config:", error.message);
    return { error: /VALOR_INVALIDO/.test(error.message) ? "Ese valor no corresponde al tipo de este parámetro (los números no pueden ser negativos ni texto)." : mensajeDeError(error) };
  }
  revalidatePath("/admin/configuracion");
  return { exito: "Guardado." };
}
