"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, uuid } from "@/lib/validacion/comunes";
import { mensajeReclamoSchema, moderacionSchema, resolverReclamoSchema } from "@/lib/validacion/resenas";
import type { EstadoFin } from "./finanzas-acciones";

function refrescar() {
  revalidateTag("publico", { expire: 0 });
  revalidatePath("/admin", "layout");
}

/** Oculta (con motivo) o vuelve a mostrar una reseña. Nunca se oculta solo por ser negativa. */
export async function moderarResena(id: string, ocultar: boolean, _: EstadoFin, fd: FormData): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Reseña no válida." };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/resenas");
  let motivo: string | null = null;
  if (ocultar) {
    const p = moderacionSchema.safeParse({ motivo: fd.get("motivo") });
    if (!p.success) return { campos: erroresDeCampos(p.error) };
    motivo = p.data.motivo;
  }
  const { error } = await supabase.rpc("fn_moderar_resena", { p_resena: id, p_ocultar: ocultar, p_motivo: motivo });
  if (error) { console.error("[admin] moderar reseña:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: ocultar ? "Reseña oculta." : "Reseña visible de nuevo." };
}

export async function resolverDenuncia(id: string, ocultar: boolean, _: EstadoFin, fd: FormData): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Denuncia no válida." };
  const p = moderacionSchema.safeParse({ motivo: fd.get("motivo") });
  if (!p.success) return { campos: erroresDeCampos(p.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/resenas");
  const { error } = await supabase.rpc("fn_resolver_denuncia", { p_reporte: id, p_ocultar: ocultar, p_motivo: p.data.motivo });
  if (error) { console.error("[admin] resolver denuncia:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: ocultar ? "Reseña oculta y denuncia resuelta." : "Denuncia rechazada: la reseña se mantiene." };
}

export async function tomarReclamo(id: string): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Reclamo no válido." };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/reclamos");
  const { error } = await supabase.rpc("fn_tomar_reclamo", { p_reclamo: id });
  if (error) { console.error("[admin] tomar reclamo:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: "Reclamo tomado." };
}

export async function resolverReclamo(id: string, _: EstadoFin, fd: FormData): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Reclamo no válido." };
  const p = resolverReclamoSchema.safeParse({ resultado: fd.get("resultado"), resolucion: fd.get("resolucion") });
  if (!p.success) return { campos: erroresDeCampos(p.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/reclamos");
  const { error } = await supabase.rpc("fn_resolver_reclamo", { p_reclamo: id, p_resultado: p.data.resultado, p_resolucion: p.data.resolucion });
  if (error) { console.error("[admin] resolver reclamo:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: "Reclamo resuelto. Las dos partes recibieron el aviso." };
}

export async function escribirEnReclamo(id: string, _: EstadoFin, fd: FormData): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Reclamo no válido." };
  const p = mensajeReclamoSchema.safeParse({ cuerpo: fd.get("cuerpo"), fotos: [] });
  if (!p.success) return { campos: erroresDeCampos(p.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/reclamos");
  const { error } = await supabase.rpc("fn_responder_reclamo", { p_reclamo: id, p_cuerpo: p.data.cuerpo, p_fotos: [] });
  if (error) { console.error("[admin] escribir en reclamo:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin", "layout");
  return { exito: "Mensaje enviado a las dos partes." };
}
