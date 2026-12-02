import type { Database } from "@/types/database";

export type EstadoPedido = Database["public"]["Enums"]["estado_pedido"];

export const ESTADOS_PEDIDO: Record<EstadoPedido, { texto: string; clase: string }> = {
  abierto: { texto: "Esperando cotizaciones", clase: "bg-amber-100 text-amber-800" },
  con_cotizaciones: { texto: "Con cotizaciones", clase: "bg-blue-100 text-blue-800" },
  aceptado: { texto: "Aceptado", clase: "bg-violet-100 text-violet-800" },
  en_curso: { texto: "En curso", clase: "bg-violet-100 text-violet-800" },
  terminado_por_pro: { texto: "Terminado: falta tu confirmación", clase: "bg-emerald-100 text-emerald-800" },
  completado: { texto: "Completado", clase: "bg-green-100 text-green-800" },
  cancelado: { texto: "Cancelado", clase: "bg-slate-200 text-slate-700" },
  en_disputa: { texto: "En reclamo", clase: "bg-red-100 text-red-800" },
  expirado: { texto: "Venció", clase: "bg-slate-200 text-slate-700" },
};

export const FRANJAS: Record<string, string> = { manana: "Mañana", tarde: "Tarde", noche: "Noche", cualquiera: "Cualquier horario" };

/** Estados en los que el contacto y la dirección ya están liberados. */
export const CONTACTO_LIBERADO: EstadoPedido[] = ["aceptado", "en_curso", "terminado_por_pro", "completado", "en_disputa"];

/** Teléfono → número para wa.me (solo dígitos, con 595). Acepta +595…, 595… y 09… */
export function numeroWhatsApp(tel: string | null | undefined): string | null {
  if (!tel) return null;
  const d = tel.replace(/\D/g, "");
  if (d.startsWith("595")) return d.length >= 11 ? d : null;
  if (d.startsWith("0")) return d.length >= 9 ? `595${d.slice(1)}` : null;
  return d.length >= 8 ? `595${d}` : null;
}

export const fechaHora = (iso: string) => new Intl.DateTimeFormat("es-PY", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
