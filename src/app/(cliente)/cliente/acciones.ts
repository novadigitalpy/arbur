"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { destinoSeguro } from "@/lib/permisos";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, telefonoPY, uuid } from "@/lib/validacion/comunes";
import { direccionSchema, perfilClienteSchema } from "@/lib/validacion/perfiles";

export type EstadoCliente = { error?: string; exito?: string; campos?: Record<string, string[] | undefined>; valores?: Record<string, string> } | undefined;

async function usuario() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/cliente");
  return { supabase, user };
}

export async function guardarPerfil(_: EstadoCliente, fd: FormData): Promise<EstadoCliente> {
  const valores = Object.fromEntries(["nombre", "apellido", "telefono"].map((k) => [k, String(fd.get(k) ?? "")]));
  const parsed = perfilClienteSchema.safeParse(valores);
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error), valores };
  const { supabase, user } = await usuario();
  const { error } = await supabase.from("perfiles").update(parsed.data).eq("id", user.id);
  if (error) { console.error("[cliente] perfil:", error.message); return { error: mensajeDeError(error), valores }; }
  revalidatePath("/", "layout");
  return { exito: "Guardado.", valores };
}

/** Pantalla única que pide solo el teléfono (quienes entran con Google no lo tienen). */
export async function completarTelefono(_: EstadoCliente, fd: FormData): Promise<EstadoCliente> {
  const parsed = telefonoPY.safeParse(String(fd.get("telefono") ?? ""));
  if (!parsed.success) return { campos: { telefono: [parsed.error.issues[0]?.message ?? "Teléfono no válido."] }, valores: { telefono: String(fd.get("telefono") ?? "") } };
  const { supabase, user } = await usuario();
  const { error } = await supabase.from("perfiles").update({ telefono: parsed.data }).eq("id", user.id);
  if (error) { console.error("[cliente] teléfono:", error.message); return { error: mensajeDeError(error) }; }
  redirect(destinoSeguro(String(fd.get("next") ?? "")) ?? "/cuenta");
}

export async function agregarDireccion(_: EstadoCliente, fd: FormData): Promise<EstadoCliente> {
  const parsed = direccionSchema.safeParse({ alias: fd.get("alias"), ciudad_id: fd.get("ciudad_id"), calle: fd.get("calle"), referencia: fd.get("referencia") ?? undefined });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const { supabase, user } = await usuario();
  const { count } = await supabase.from("direcciones").select("id", { count: "exact", head: true }).eq("perfil_id", user.id);
  if ((count ?? 0) >= 10) return { error: "Podés guardar hasta 10 direcciones." };
  const { error } = await supabase.from("direcciones").insert({ ...parsed.data, perfil_id: user.id, es_principal: (count ?? 0) === 0 });
  if (error) { console.error("[cliente] dirección:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/cliente/direcciones");
  return { exito: "Dirección guardada." };
}

export async function hacerPrincipal(id: string): Promise<void> {
  if (!uuid.safeParse(id).success) return;
  const { supabase, user } = await usuario();
  await supabase.from("direcciones").update({ es_principal: false }).eq("perfil_id", user.id).eq("es_principal", true);
  await supabase.from("direcciones").update({ es_principal: true }).eq("id", id).eq("perfil_id", user.id);
  revalidatePath("/cliente/direcciones");
}

export async function borrarDireccion(id: string): Promise<void> {
  if (!uuid.safeParse(id).success) return;
  const { supabase, user } = await usuario();
  await supabase.from("direcciones").delete().eq("id", id).eq("perfil_id", user.id);
  revalidatePath("/cliente/direcciones");
}
