"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, uuid } from "@/lib/validacion/comunes";
import { denunciaSchema, mensajeReclamoSchema, reclamoSchema, resenaSchema, respuestaResenaSchema } from "@/lib/validacion/resenas";

export type EstadoRes = { error?: string; exito?: string; campos?: Record<string, string[] | undefined> } | undefined;

async function sesion() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

// ---------- Reseñas (cliente) ----------
export async function crearResena(pedidoId: string, _: EstadoRes, fd: FormData): Promise<EstadoRes> {
  const parsed = resenaSchema.safeParse({ pedido_id: pedidoId, calificacion: fd.get("calificacion"), comentario: fd.get("comentario") ?? undefined, mostrar_nombre: fd.get("mostrar_nombre") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase, user } = await sesion();
  const { data: p } = await supabase.from("pedidos").select("profesional_id").eq("id", pedidoId).eq("cliente_id", user.id).maybeSingle();
  if (!p?.profesional_id) return { error: "No encontramos ese pedido." };
  const d = parsed.data;
  const { error } = await supabase.from("resenas").insert({ pedido_id: pedidoId, cliente_id: user.id, profesional_id: p.profesional_id, calificacion: d.calificacion, comentario: d.comentario, mostrar_nombre: d.mostrar_nombre });
  if (error) { console.error("[reseñas] crear:", error.message); return { error: error.code === "23505" ? "Ya dejaste tu reseña de este trabajo." : mensajeDeError(error) }; }
  revalidateTag("publico", { expire: 0 });
  revalidatePath(`/cliente/pedidos/${pedidoId}`);
  return { exito: "¡Gracias por tu reseña!" };
}

export async function editarResena(resenaId: string, pedidoId: string, _: EstadoRes, fd: FormData): Promise<EstadoRes> {
  if (!uuid.safeParse(resenaId).success) return { error: "Reseña no válida." };
  const parsed = resenaSchema.safeParse({ pedido_id: pedidoId, calificacion: fd.get("calificacion"), comentario: fd.get("comentario") ?? undefined, mostrar_nombre: fd.get("mostrar_nombre") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase } = await sesion();
  const d = parsed.data;
  const { error } = await supabase.rpc("fn_editar_resena", { p_resena: resenaId, p_calificacion: d.calificacion, p_comentario: d.comentario ?? "", p_mostrar_nombre: d.mostrar_nombre });
  if (error) { console.error("[reseñas] editar:", error.message); return { error: mensajeDeError(error) }; }
  revalidateTag("publico", { expire: 0 });
  revalidatePath(`/cliente/pedidos/${pedidoId}`);
  return { exito: "Reseña actualizada." };
}

// ---------- Reseñas (profesional) ----------
export async function responderResena(_: EstadoRes, fd: FormData): Promise<EstadoRes> {
  const parsed = respuestaResenaSchema.safeParse({ resena_id: fd.get("resena_id"), texto: fd.get("texto") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase } = await sesion();
  const { error } = await supabase.rpc("fn_responder_resena", { p_resena: parsed.data.resena_id, p_texto: parsed.data.texto });
  if (error) { console.error("[reseñas] responder:", error.message); return { error: mensajeDeError(error) }; }
  revalidateTag("publico", { expire: 0 });
  revalidatePath("/pro/resenas");
  return { exito: "Respuesta publicada." };
}

export async function denunciarResena(_: EstadoRes, fd: FormData): Promise<EstadoRes> {
  const parsed = denunciaSchema.safeParse({ resena_id: fd.get("resena_id"), motivo: fd.get("motivo"), detalle: fd.get("detalle") ?? undefined });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase } = await sesion();
  const { error } = await supabase.rpc("fn_denunciar_resena", { p_resena: parsed.data.resena_id, p_motivo: parsed.data.motivo, p_detalle: parsed.data.detalle ?? null });
  if (error) { console.error("[reseñas] denunciar:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/pro/resenas");
  return { exito: "Denuncia enviada. La revisa el equipo de Arburt: una reseña no se oculta por ser negativa." };
}

// ---------- Reclamos (cliente y profesional) ----------
export async function abrirReclamo(pedidoId: string, entrada: { motivo: string; descripcion: string; fotos: string[] }): Promise<EstadoRes> {
  if (!uuid.safeParse(pedidoId).success) return { error: "Pedido no válido." };
  const parsed = reclamoSchema.safeParse(entrada);
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase, user } = await sesion();
  const { data: p } = await supabase.from("pedidos").select("cliente_id, profesional_id").eq("id", pedidoId).maybeSingle();
  if (!p || (p.cliente_id !== user.id && p.profesional_id !== user.id)) return { error: "No encontramos ese pedido." };
  const d = parsed.data;
  const { error } = await supabase.rpc("fn_abrir_reclamo", { p_pedido: pedidoId, p_motivo: d.motivo, p_descripcion: d.descripcion, p_fotos: d.fotos });
  if (error) { console.error("[reclamos] abrir:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/", "layout");
  redirect(p.cliente_id === user.id ? `/cliente/pedidos/${pedidoId}/reclamo` : `/pro/pedidos/${pedidoId}/reclamo`);
}

export async function responderReclamo(reclamoId: string, entrada: { cuerpo: string; fotos: string[] }): Promise<EstadoRes> {
  if (!uuid.safeParse(reclamoId).success) return { error: "Reclamo no válido." };
  const parsed = mensajeReclamoSchema.safeParse(entrada);
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase } = await sesion();
  const { error } = await supabase.rpc("fn_responder_reclamo", { p_reclamo: reclamoId, p_cuerpo: parsed.data.cuerpo, p_fotos: parsed.data.fotos });
  if (error) { console.error("[reclamos] responder:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/", "layout");
  return { exito: "Mensaje enviado." };
}
