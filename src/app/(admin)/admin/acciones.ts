"use server";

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
