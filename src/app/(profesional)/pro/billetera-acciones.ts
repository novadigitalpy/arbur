"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, uuid } from "@/lib/validacion/comunes";
import { recargaSchema } from "@/lib/validacion/billetera";
import { rutaValida } from "@/lib/validacion/perfiles";

export type EstadoRecarga = { error?: string; exito?: string; campos?: Record<string, string[] | undefined> } | undefined;

async function usuario() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/pro/billetera");
  return { supabase, user };
}

export async function solicitarRecarga(_: EstadoRecarga, fd: FormData): Promise<EstadoRecarga> {
  const parsed = recargaSchema.safeParse({
    monto_gs: fd.get("monto_gs"), metodo: fd.get("metodo"), referencia: fd.get("referencia"), comprobante: fd.get("comprobante"), idem: fd.get("idem"),
  });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase, user } = await usuario();
  const d = parsed.data;
  if (!rutaValida(user.id, "recarga", d.comprobante)) return { error: "El comprobante no es válido. Subilo de nuevo." };
  const { error } = await supabase.rpc("fn_solicitar_recarga", {
    p_monto_gs: d.monto_gs, p_metodo: d.metodo, p_comprobante_path: d.comprobante, p_idem: d.idem, p_referencia: d.referencia,
  });
  if (error) {
    console.error("[billetera] recarga:", error.message);
    if (/MONTO_MENOR_AL_MINIMO/.test(error.message)) return { error: "El monto es menor al mínimo de recarga." };
    if (/COMPROBANTE_INVALIDO/.test(error.message)) return { error: "El comprobante no es válido. Subilo de nuevo." };
    if (/METODO_REQUERIDO/.test(error.message)) return { error: "Elegí uno de los métodos disponibles." };
    return { error: mensajeDeError(error) };
  }
  revalidatePath("/pro/billetera");
  redirect("/pro/billetera?recarga=ok");
}

export async function comprarPlan(planId: string, idem: string): Promise<{ error?: string; exito?: string }> {
  if (!uuid.safeParse(planId).success || idem.length < 8 || idem.length > 80) return { error: "Plan no válido." };
  const { supabase } = await usuario();
  const { error } = await supabase.rpc("fn_comprar_plan", { p_plan_id: planId, p_idem: idem });
  if (error) {
    console.error("[billetera] plan:", error.message);
    if (/SALDO_INSUFICIENTE/.test(error.message)) return { error: "No te alcanza el saldo para este plan. Recargá tu billetera." };
    return { error: mensajeDeError(error) };
  }
  revalidateTag("publico", { expire: 0 });
  revalidatePath("/pro", "layout");
  revalidatePath("/profesional/[slug]", "page");
  revalidatePath("/servicios/[categoria]/[ciudad]", "page");
  return { exito: "¡Plan activado!" };
}
