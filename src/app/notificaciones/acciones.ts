"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";
import { TIPOS_USUARIO } from "@/lib/notificaciones/tipos";

export type EstadoPref = { error?: string; exito?: string } | undefined;

async function usuario() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/notificaciones");
  return { supabase, user };
}

export async function guardarPreferencias(_: EstadoPref, fd: FormData): Promise<EstadoPref> {
  const { supabase, user } = await usuario();
  const recibir = new Set(fd.getAll("recibir").map(String));
  // Se guardan los tipos que la persona DESACTIVÓ (solo los que existen en la lista).
  const silenciados = Object.keys(TIPOS_USUARIO).filter((t) => !recibir.has(t));
  const { error } = await supabase.from("preferencias_notificacion").upsert({
    perfil_id: user.id, email: fd.get("email") === "on", push: fd.get("push") === "on", silenciados, actualizado_en: new Date().toISOString(),
  });
  if (error) { console.error("[avisos] preferencias:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/notificaciones");
  return { exito: "Guardado." };
}

const suscripcionSchema = z.object({
  endpoint: z.string().url().startsWith("https://").max(1000),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(5).max(100) }),
});

export async function guardarSuscripcionPush(datos: unknown, agente: string): Promise<{ error?: string }> {
  const parsed = suscripcionSchema.safeParse(datos);
  if (!parsed.success) return { error: "Este dispositivo no pudo registrarse." };
  const { supabase, user } = await usuario();
  // Si el dispositivo estaba registrado a otra cuenta, pasa a esta (misma persona, mismo celular).
  await supabase.from("push_suscripciones").delete().eq("endpoint", parsed.data.endpoint);
  const { error } = await supabase.from("push_suscripciones").insert({
    perfil_id: user.id, endpoint: parsed.data.endpoint, p256dh: parsed.data.keys.p256dh, auth: parsed.data.keys.auth, agente: agente.slice(0, 200),
  });
  if (error) { console.error("[avisos] suscripción:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/notificaciones");
  return {};
}

export async function borrarSuscripcionPush(endpoint: string): Promise<void> {
  const { supabase, user } = await usuario();
  await supabase.from("push_suscripciones").delete().eq("endpoint", endpoint).eq("perfil_id", user.id);
  revalidatePath("/notificaciones");
}

export async function marcarLeida(id: string): Promise<void> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const { supabase, user } = await usuario();
  await supabase.from("notificaciones").update({ leida: true }).eq("id", id).eq("perfil_id", user.id);
  revalidatePath("/", "layout");
}
