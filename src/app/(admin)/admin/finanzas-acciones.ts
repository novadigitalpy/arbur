"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, uuid } from "@/lib/validacion/comunes";
import { ajusteSchema, comisionSchema, cuentasSchema, datosFiscalesSchema, planSchema } from "@/lib/validacion/billetera";

export type EstadoFin = { error?: string; exito?: string; campos?: Record<string, string[] | undefined> } | undefined;

export async function aprobarRecarga(id: string): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Recarga no válida." };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/recargas");
  const { error } = await supabase.rpc("fn_aprobar_recarga", { p_recarga_id: id });
  if (error) { console.error("[admin] aprobar recarga:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin", "layout");
  return { exito: "Recarga acreditada." };
}

export async function rechazarRecarga(id: string, _: EstadoFin, fd: FormData): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Recarga no válida." };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/recargas");
  const { error } = await supabase.rpc("fn_rechazar_recarga", { p_recarga_id: id, p_motivo: String(fd.get("motivo") ?? "") });
  if (error) { console.error("[admin] rechazar recarga:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin", "layout");
  return { exito: "Recarga rechazada." };
}

export async function ajustarSaldo(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const parsed = ajusteSchema.safeParse({ profesional_id: fd.get("profesional_id"), delta_gs: fd.get("delta_gs"), motivo: fd.get("motivo"), idem: fd.get("idem") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/billeteras");
  const d = parsed.data;
  const { error } = await supabase.rpc("fn_ajuste_admin", { p_profesional_id: d.profesional_id, p_delta_gs: d.delta_gs, p_motivo: d.motivo, p_idem: `ajuste:${d.idem}` });
  if (error) {
    console.error("[admin] ajuste:", error.message);
    return { error: /SALDO_INSUFICIENTE/.test(error.message) ? "El ajuste dejaría el saldo en negativo." : mensajeDeError(error) };
  }
  revalidatePath("/admin", "layout");
  return { exito: "Ajuste registrado." };
}

export async function reembolsarComision(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const pedido = String(fd.get("pedido_id") ?? "");
  if (!uuid.safeParse(pedido).success) return { error: "Elegí un pedido." };
  const motivo = String(fd.get("motivo") ?? "").trim();
  if (motivo.length < 5) return { campos: { motivo: ["Explicá el motivo (mínimo 5 letras)."] } };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/billeteras");
  const { error } = await supabase.rpc("fn_reembolso", { p_pedido_id: pedido, p_motivo: motivo });
  if (error) { console.error("[admin] reembolso:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin", "layout");
  return { exito: "Comisión reembolsada." };
}

export async function guardarPlanAdmin(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const parsed = planSchema.safeParse({
    id: fd.get("id") ?? "", nombre: fd.get("nombre"), slug: fd.get("slug"), precio_gs: fd.get("precio_gs"), duracion_dias: fd.get("duracion_dias"),
    destacado: fd.get("destacado") === "on", insignia: fd.get("insignia") === "on", prioridad_avisos: fd.get("prioridad_avisos") === "on",
    etiqueta: fd.get("etiqueta") ?? undefined, fotos_extra: fd.get("fotos_extra") || 0, activo: fd.get("activo") === "on",
  });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const d = parsed.data;
  const beneficios: Record<string, unknown> = {};
  if (d.destacado) beneficios.destacado = true;
  if (d.insignia) beneficios.insignia = true;
  if (d.prioridad_avisos) beneficios.prioridad_avisos = true;
  if (d.etiqueta) beneficios.etiqueta = d.etiqueta;
  if (d.fotos_extra > 0) beneficios.fotos_extra = d.fotos_extra;
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/planes");
  const { error } = await supabase.rpc("fn_guardar_plan", {
    p_id: (d.id ?? null) as string, p_nombre: d.nombre, p_slug: d.slug, p_precio_gs: d.precio_gs, p_duracion_dias: d.duracion_dias,
    p_beneficios: beneficios as never, p_activo: d.activo,
  });
  if (error) {
    console.error("[admin] plan:", error.message);
    return { error: /duplicate key/.test(error.message) ? "Ya existe un plan con ese identificador." : mensajeDeError(error) };
  }
  revalidatePath("/admin/planes"); revalidatePath("/pro/planes");
  return { exito: d.id ? "Plan guardado." : "Plan creado." };
}

export async function guardarComisionAdmin(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const parsed = comisionSchema.safeParse({ categoria: fd.get("categoria") ?? "", porcentaje: fd.get("porcentaje"), min_gs: fd.get("min_gs") ?? "", max_gs: fd.get("max_gs") ?? "" });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/comisiones");
  const d = parsed.data;
  const { error } = await supabase.rpc("fn_guardar_comision", { p_categoria: d.categoria as string, p_porcentaje: d.porcentaje, p_min_gs: d.min_gs as number, p_max_gs: d.max_gs as number });
  if (error) { console.error("[admin] comisión:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin/comisiones");
  return { exito: "Comisión actualizada. Vale para los pedidos que se acepten desde ahora." };
}

export async function guardarCuentas(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const metodos = fd.getAll("metodo").map(String), titulares = fd.getAll("titular").map(String), cuentas = fd.getAll("cuenta").map(String), detalles = fd.getAll("detalle").map(String);
  const activos = new Set(fd.getAll("activo").map(String));
  const filas = metodos.map((m, i) => ({ metodo: m, titular: titulares[i] ?? "", cuenta: cuentas[i] ?? "", detalle: detalles[i] ?? "", activo: activos.has(String(i)) })).filter((f) => f.metodo.trim() || f.titular.trim() || f.cuenta.trim());
  const parsed = cuentasSchema.safeParse(filas);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisá los datos." };
  const nums = {
    recarga_minima_gs: Number(String(fd.get("minima") ?? "").replace(/[.\s]/g, "")),
    recarga_maxima_gs: Number(String(fd.get("maxima") ?? "").replace(/[.\s]/g, "")),
    horas_meta_recarga: Number(fd.get("horas")),
  };
  const sugeridos = String(fd.get("sugeridos") ?? "").split(/[,;\s]+/).filter(Boolean).map((x) => Number(x.replace(/\./g, "")));
  if (Object.values(nums).some((n) => !Number.isInteger(n) || n <= 0) || nums.recarga_minima_gs > nums.recarga_maxima_gs) return { error: "Revisá los montos: deben ser enteros positivos y el mínimo no puede superar al máximo." };
  if (!sugeridos.length || sugeridos.some((n) => !Number.isInteger(n) || n <= 0)) return { error: "Los montos sugeridos deben ser números separados por comas." };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/cuentas");
  const cambios: [string, unknown][] = [["recarga_cuentas", parsed.data], ["recarga_montos_sugeridos_gs", sugeridos], ...Object.entries(nums)];
  for (const [clave, valor] of cambios) {
    const { error } = await supabase.rpc("fn_guardar_configuracion", { p_clave: clave, p_valor: valor as never });
    if (error) { console.error("[admin] cuentas:", clave, error.message); return { error: mensajeDeError(error) }; }
  }
  revalidatePath("/admin/cuentas"); revalidatePath("/pro/billetera/recargar");
  return { exito: "Datos de cobro guardados." };
}

/** RUC y razón social para la facturación de comisiones. Mientras estén vacíos queda como "pendiente". */
export async function guardarDatosFiscales(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const parsed = datosFiscalesSchema.safeParse({ razon_social: fd.get("razon_social") ?? "", ruc: fd.get("ruc") ?? "" });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/cuentas");
  const d = parsed.data;
  const estado = d.razon_social && d.ruc ? "completo" : "pendiente";
  const { error } = await supabase.rpc("fn_guardar_configuracion", { p_clave: "datos_fiscales", p_valor: { razon_social: d.razon_social, ruc: d.ruc, estado } as never });
  if (error) { console.error("[admin] datos fiscales:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin/cuentas");
  return { exito: estado === "completo" ? "Datos fiscales guardados. La facturación se activa cuando tu contador lo defina." : "Guardado como pendiente: falta completar el RUC y la razón social." };
}
