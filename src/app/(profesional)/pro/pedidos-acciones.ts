"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, uuid } from "@/lib/validacion/comunes";
import { cotizacionSchema, motivoSchema } from "@/lib/validacion/pedidos";

export type EstadoCotizar = { error?: string; exito?: string; campos?: Record<string, string[] | undefined> } | undefined;

async function usuario() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/pro/pedidos");
  return { supabase, user };
}

/** Estima la comisión que se le retendrá si el cliente acepta (misma regla del ledger). */
export async function estimarComision(servicioId: string, monto: number): Promise<{ porcentaje: number; comision_gs: number } | null> {
  if (!uuid.safeParse(servicioId).success || !Number.isFinite(monto) || monto <= 0 || monto > 100_000_000) return null;
  const { supabase } = await usuario();
  const { data } = await supabase.rpc("fn_estimar_comision", { p_servicio_id: servicioId, p_monto_gs: Math.trunc(monto) });
  return data?.[0] ?? null;
}

export async function enviarCotizacion(pedidoId: string, _: EstadoCotizar, fd: FormData): Promise<EstadoCotizar> {
  if (!uuid.safeParse(pedidoId).success) return { error: "Pedido no válido." };
  const parsed = cotizacionSchema.safeParse({ monto_gs: fd.get("monto_gs"), mensaje: fd.get("mensaje") ?? undefined });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase } = await usuario();
  const { error } = await supabase.rpc("fn_enviar_cotizacion", { p_pedido_id: pedidoId, p_monto_gs: parsed.data.monto_gs, p_mensaje: parsed.data.mensaje ?? undefined });
  if (error) {
    console.error("[cotizacion] enviar:", error.message);
    if (/CONTACTO_BLOQUEADO/.test(error.message)) return { error: "No se pueden incluir teléfonos, correos ni enlaces en la cotización. El contacto se comparte al aceptar." };
    return { error: mensajeDeError(error) };
  }
  revalidatePath(`/pro/pedidos/${pedidoId}`);
  revalidatePath("/pro/pedidos");
  return { exito: "¡Cotización enviada! Te avisamos si el cliente la acepta." };
}

export async function retirarCotizacion(pedidoId: string, cotizacionId: string): Promise<void> {
  if (!uuid.safeParse(cotizacionId).success) return;
  const { supabase } = await usuario();
  const { error } = await supabase.rpc("fn_retirar_cotizacion", { p_cotizacion_id: cotizacionId });
  if (error) console.error("[cotizacion] retirar:", error.message);
  revalidatePath(`/pro/pedidos/${pedidoId}`);
}

async function transicion(fn: "fn_iniciar_pedido" | "fn_marcar_terminado", pedidoId: string) {
  if (!uuid.safeParse(pedidoId).success) return;
  const { supabase } = await usuario();
  const { error } = await supabase.rpc(fn, { p_pedido_id: pedidoId });
  if (error) console.error(`[pedido] ${fn}:`, error.message);
  revalidatePath(`/pro/pedidos/${pedidoId}`);
}
export const iniciarTrabajo = async (pedidoId: string) => transicion("fn_iniciar_pedido", pedidoId);
export const marcarTerminado = async (pedidoId: string) => transicion("fn_marcar_terminado", pedidoId);

export async function cancelarTrabajo(pedidoId: string, formData: FormData): Promise<void> {
  if (!uuid.safeParse(pedidoId).success) return;
  const { supabase } = await usuario();
  const motivo = motivoSchema.safeParse(formData.get("motivo"));
  const { error } = await supabase.rpc("fn_cancelar_pedido", { p_pedido_id: pedidoId, p_motivo: motivo.success ? motivo.data ?? undefined : undefined });
  if (error) console.error("[pedido] cancelar (pro):", error.message);
  revalidatePath(`/pro/pedidos/${pedidoId}`);
}
