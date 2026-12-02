"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { destinoSeguro } from "@/lib/permisos";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, telefonoPY, uuid } from "@/lib/validacion/comunes";
import { direccionSchema, perfilClienteSchema, rutaValida } from "@/lib/validacion/perfiles";
import { motivoSchema, pedidoSchema } from "@/lib/validacion/pedidos";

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

/** Crea un pedido (abierto a la zona, o directo a un profesional). Las fotos ya están subidas; se validan sus rutas. */
export async function crearPedido(_: EstadoCliente, fd: FormData): Promise<EstadoCliente> {
  const parsed = pedidoSchema.safeParse({
    servicio_id: fd.get("servicio_id"), direccion_id: fd.get("direccion_id"), descripcion: fd.get("descripcion"),
    fecha_preferida: fd.get("fecha_preferida") ?? "", franja: fd.get("franja") ?? undefined, modo: fd.get("modo") ?? undefined,
    profesional_slug: String(fd.get("profesional_slug") ?? "") || undefined,
  });
  const valores = Object.fromEntries(["servicio_id", "direccion_id", "descripcion", "fecha_preferida", "franja"].map((k) => [k, String(fd.get(k) ?? "")]));
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error), valores };
  const d = parsed.data;
  const { supabase, user } = await usuario();

  const fotos = fd.getAll("fotos").map(String);
  if (fotos.length > 8 || !fotos.every((f) => rutaValida(user.id, "pedido", f))) return { error: "Alguna foto no es válida. Quitala y subila de nuevo.", valores };
  if (d.fecha_preferida && d.fecha_preferida < new Date().toISOString().slice(0, 10)) return { campos: { fecha_preferida: ["La fecha no puede ser anterior a hoy."] }, valores };

  const { data: dir } = await supabase.from("direcciones").select("ciudad_id").eq("id", d.direccion_id).eq("perfil_id", user.id).maybeSingle();
  if (!dir) return { error: "Elegí una de tus direcciones.", valores };

  let profesional_id: string | null = null;
  if (d.modo === "directo") {
    const { data: pro } = d.profesional_slug ? await supabase.from("profesionales").select("perfil_id").eq("slug", d.profesional_slug).maybeSingle() : { data: null };
    if (!pro) return { error: "No encontramos a ese profesional.", valores };
    profesional_id = pro.perfil_id;
  }

  const { data: pedido, error } = await supabase.from("pedidos").insert({
    cliente_id: user.id, servicio_id: d.servicio_id, direccion_id: d.direccion_id, ciudad_id: dir.ciudad_id, descripcion: d.descripcion,
    fotos, fecha_preferida: d.fecha_preferida, franja: d.franja, modo: d.modo, profesional_id,
  }).select("id").single();
  if (error || !pedido) {
    console.error("[pedido] crear:", error?.code, error?.message);
    if (/CONTACTO_BLOQUEADO/.test(error?.message ?? "")) return { error: "Por seguridad, no se pueden incluir teléfonos, correos ni enlaces en el pedido. Los datos de contacto se comparten recién al aceptar una cotización.", valores };
    return { error: mensajeDeError(error), valores };
  }
  redirect(`/cliente/pedidos/${pedido.id}`);
}

export async function aceptarCotizacion(pedidoId: string, cotizacionId: string): Promise<{ error?: string } | undefined> {
  if (!uuid.safeParse(pedidoId).success || !uuid.safeParse(cotizacionId).success) return { error: "Cotización no válida." };
  const { supabase } = await usuario();
  const { error } = await supabase.rpc("fn_aceptar_cotizacion", { p_cotizacion_id: cotizacionId, p_idem: `aceptar:${cotizacionId}` });
  if (error) {
    console.error("[pedido] aceptar:", error.message);
    // Acá "saldo insuficiente" es del PROFESIONAL (la comisión que se le retiene), no del cliente.
    if (/SALDO_INSUFICIENTE/.test(error.message)) return { error: "Este profesional no puede tomar el trabajo en este momento. Elegí otra cotización o esperá a que recargue." };
    return { error: mensajeDeError(error) };
  }
  revalidatePath(`/cliente/pedidos/${pedidoId}`);
}

export async function cancelarPedido(pedidoId: string, formData: FormData): Promise<void> {
  if (!uuid.safeParse(pedidoId).success) return;
  const { supabase } = await usuario();
  const motivo = motivoSchema.safeParse(formData.get("motivo"));
  const { error } = await supabase.rpc("fn_cancelar_pedido", { p_pedido_id: pedidoId, p_motivo: motivo.success ? motivo.data ?? undefined : undefined });
  if (error) console.error("[pedido] cancelar:", error.message);
  revalidatePath(`/cliente/pedidos/${pedidoId}`);
}

export async function confirmarTrabajo(pedidoId: string): Promise<void> {
  if (!uuid.safeParse(pedidoId).success) return;
  const { supabase } = await usuario();
  const { error } = await supabase.rpc("fn_completar_pedido", { p_pedido_id: pedidoId });
  if (error) console.error("[pedido] confirmar:", error.message);
  revalidatePath(`/cliente/pedidos/${pedidoId}`);
}
