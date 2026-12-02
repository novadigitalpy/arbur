import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { DatosReclamo } from "@/components/resenas/DetalleReclamo";

/** Trae el reclamo más reciente de un pedido con su línea de tiempo y las fotos firmadas (bucket privado). RLS decide quién lo ve. */
export async function cargarReclamo(supabase: SupabaseClient<Database>, pedidoId: string, clienteId: string) {
  const { data: r } = await supabase.from("reclamos")
    .select("id, estado, motivo, descripcion, creado_en, creado_por, resultado, resolucion, resuelto_en, fotos")
    .eq("pedido_id", pedidoId).order("creado_en", { ascending: false }).limit(1).maybeSingle();
  if (!r) return null;
  const { data: msgs } = await supabase.from("reclamos_mensajes").select("id, rol, cuerpo, creado_en, fotos").eq("reclamo_id", r.id).order("creado_en");
  const rutas = [...r.fotos, ...(msgs ?? []).flatMap((m) => m.fotos)];
  const firmadas: Record<string, string> = {};
  if (rutas.length) {
    const { data } = await supabase.storage.from("reclamos").createSignedUrls(rutas, 300);
    for (const f of data ?? []) if (f.path && f.signedUrl) firmadas[f.path] = f.signedUrl;
  }
  const datos: DatosReclamo = {
    id: r.id, estado: r.estado, motivo: r.motivo, descripcion: r.descripcion, creadoEn: r.creado_en,
    creadoPorRol: r.creado_por === clienteId ? "cliente" : "profesional",
    resultado: r.resultado, resolucion: r.resolucion, resueltoEn: r.resuelto_en, fotos: r.fotos,
    mensajes: (msgs ?? []).map((m) => ({ id: m.id, rol: m.rol, cuerpo: m.cuerpo, creadoEn: m.creado_en, fotos: m.fotos })),
  };
  return { datos, firmadas, abierto: r.estado === "abierto" || r.estado === "en_revision" };
}

/** ¿Se puede abrir un reclamo en este estado? (espejo de fn_abrir_reclamo; la base es la que decide de verdad). */
export function puedeReclamar(estado: string, completadoEn: string | null, diasPlazo: number, ahora: number): boolean {
  if (["aceptado", "en_curso", "terminado_por_pro"].includes(estado)) return true;
  if (estado === "completado" && completadoEn) return new Date(completadoEn).getTime() >= ahora - diasPlazo * 86_400_000;
  return false;
}
