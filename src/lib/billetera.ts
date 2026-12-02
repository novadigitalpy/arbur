import type { Database } from "@/types/database";
import { formatoGs } from "@/lib/dinero";

export type TipoMovimiento = Database["public"]["Enums"]["tipo_movimiento"];
export type EstadoRecarga = Database["public"]["Enums"]["estado_recarga"];

export const TIPOS_MOVIMIENTO: Record<TipoMovimiento, string> = {
  recarga: "Recarga acreditada",
  retencion: "Comisión retenida (trabajo aceptado)",
  liberacion: "Comisión liberada (trabajo cancelado)",
  comision: "Comisión cobrada (trabajo completado)",
  suscripcion: "Plan",
  ajuste_admin: "Ajuste del equipo de Arburt",
  reembolso: "Reembolso de comisión",
};

export const ESTADOS_RECARGA: Record<EstadoRecarga, { texto: string; clase: string }> = {
  pendiente: { texto: "En revisión", clase: "bg-amber-100 text-amber-800" },
  aprobada: { texto: "Acreditada", clase: "bg-green-100 text-green-800" },
  rechazada: { texto: "Rechazada", clase: "bg-red-100 text-red-800" },
};

/** Texto para el historial: qué pasó y cuánto cambió el saldo disponible. */
export function describirMovimiento(m: { tipo: TipoMovimiento; delta_saldo_gs: number; delta_retenido_gs: number; motivo: string | null }) {
  const base = TIPOS_MOVIMIENTO[m.tipo] ?? m.tipo;
  const titulo = m.tipo === "suscripcion" && m.motivo ? `Plan ${m.motivo}` : base;
  const delta = m.delta_saldo_gs !== 0 ? m.delta_saldo_gs : 0;
  return { titulo, delta, texto: delta === 0 ? "Sin cambio en tu saldo" : `${delta > 0 ? "+" : "−"}${formatoGs(Math.abs(delta))}` };
}

/** Escapa una celda de CSV y neutraliza fórmulas (=, +, -, @) para que Excel/Sheets no las ejecuten. */
export function celdaCsv(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
