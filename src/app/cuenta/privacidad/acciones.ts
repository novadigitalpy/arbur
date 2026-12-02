"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";

export type EstadoPriv = { error?: string } | undefined;

export async function solicitarBaja(_: EstadoPriv, fd: FormData): Promise<EstadoPriv> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("fn_solicitar_baja", { p_motivo: String(fd.get("motivo") ?? "").slice(0, 500) || null });
  if (error) { console.error("[privacidad] baja:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/cuenta/privacidad");
  return undefined;
}
