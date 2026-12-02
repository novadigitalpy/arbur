import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { CONTACTO_LIBERADO } from "@/lib/pedidos";
import type { MensajeChat } from "@/app/chat-acciones";

/** Datos de un hilo (pedido + profesional) para las dos pantallas de chat. RLS decide quién puede verlo. */
export async function cargarHilo(supabase: SupabaseClient<Database>, pedidoId: string, proId: string) {
  const { data: p } = await supabase.from("pedidos").select("id, estado, cliente_id, profesional_id, servicios(nombre)").eq("id", pedidoId).maybeSingle();
  if (!p) notFound();
  const { count } = await supabase.from("cotizaciones").select("id", { count: "exact", head: true }).eq("pedido_id", pedidoId).eq("profesional_id", proId);
  if (p.profesional_id !== proId && !count) notFound();
  const { data: msgs } = await supabase.from("mensajes")
    .select("id, emisor_id, cuerpo, adjunto_path, oculto, leido_en, creado_en").eq("pedido_id", pedidoId).eq("profesional_id", proId)
    .order("creado_en", { ascending: false }).limit(200);
  const mensajes: MensajeChat[] = (msgs ?? []).reverse();
  const rutas = mensajes.flatMap((m) => (m.adjunto_path && !m.oculto ? [m.adjunto_path] : []));
  const { data: firmadas } = rutas.length ? await supabase.storage.from("pedidos-adjuntos").createSignedUrls(rutas, 300) : { data: [] as { path: string | null; signedUrl: string }[] };
  const urls = Object.fromEntries((firmadas ?? []).flatMap((f) => (f.path && f.signedUrl ? [[f.path, f.signedUrl]] : [])));
  return {
    pedido: p, mensajes, urls,
    cerrado: ["completado", "cancelado", "expirado"].includes(p.estado),
    contactoLiberado: p.profesional_id === proId && CONTACTO_LIBERADO.includes(p.estado),
  };
}
