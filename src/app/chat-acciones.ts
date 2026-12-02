"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";
import { uuid } from "@/lib/validacion/comunes";
import { rutaValida } from "@/lib/validacion/perfiles";

export type MensajeChat = {
  id: string; emisor_id: string; cuerpo: string; adjunto_path: string | null; oculto: boolean; leido_en: string | null; creado_en: string;
};
const COLUMNAS = "id, emisor_id, cuerpo, adjunto_path, oculto, leido_en, creado_en";

async function usuario() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return { supabase, user };
}

export async function enviarMensaje(pedidoId: string, proId: string, texto: string, adjuntoPath?: string | null): Promise<{ error?: string; mensaje?: MensajeChat }> {
  if (!uuid.safeParse(pedidoId).success || !uuid.safeParse(proId).success) return { error: "Chat no válido." };
  const { supabase, user } = await usuario();
  const cuerpo = (texto ?? "").trim() || (adjuntoPath ? "📷 Foto" : "");
  if (!cuerpo) return { error: "Escribí un mensaje." };
  if (cuerpo.length > 2000) return { error: "El mensaje es demasiado largo (máximo 2.000 caracteres)." };
  if (adjuntoPath && !rutaValida(user.id, "chat", adjuntoPath)) return { error: "La foto no es válida." };
  const { data, error } = await supabase.from("mensajes")
    .insert({ pedido_id: pedidoId, profesional_id: proId, emisor_id: user.id, cuerpo, adjunto_path: adjuntoPath ?? null })
    .select(COLUMNAS).single();
  if (error || !data) {
    console.error("[chat] enviar:", error?.code, error?.message);
    if (/row-level security/i.test(error?.message ?? "")) return { error: "No podés escribir en este chat." };
    return { error: mensajeDeError(error) };
  }
  return { mensaje: data };
}

/** Marca como leídos los mensajes que recibí en este hilo. */
export async function marcarLeidos(pedidoId: string, proId: string): Promise<void> {
  if (!uuid.safeParse(pedidoId).success || !uuid.safeParse(proId).success) return;
  const { supabase, user } = await usuario();
  await supabase.from("mensajes").update({ leido_en: new Date().toISOString() })
    .eq("pedido_id", pedidoId).eq("profesional_id", proId).neq("emisor_id", user.id).is("leido_en", null);
}

/** Respaldo del tiempo real: trae lo nuevo (y los cambios de leído/oculto) del hilo. */
export async function obtenerMensajes(pedidoId: string, proId: string): Promise<MensajeChat[]> {
  if (!uuid.safeParse(pedidoId).success || !uuid.safeParse(proId).success) return [];
  const { supabase } = await usuario();
  const { data } = await supabase.from("mensajes").select(COLUMNAS).eq("pedido_id", pedidoId).eq("profesional_id", proId)
    .order("creado_en", { ascending: false }).limit(200);
  return (data ?? []).reverse();
}
