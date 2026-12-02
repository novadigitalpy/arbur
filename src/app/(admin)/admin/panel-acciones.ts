"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos, uuid } from "@/lib/validacion/comunes";
import { categoriaSchema, ciudadSchema, motivoAdminSchema, servicioSchema } from "@/lib/validacion/admin";
import type { EstadoFin } from "./finanzas-acciones";

function refrescar() {
  revalidateTag("publico", { expire: 0 });
  revalidatePath("/admin", "layout");
}

export async function bloquearCuenta(id: string, bloquear: boolean, _: EstadoFin, fd: FormData): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Cuenta no válida." };
  const m = motivoAdminSchema.safeParse(fd.get("motivo"));
  if (!m.success) return { campos: { motivo: [m.error.issues[0]?.message ?? "Explicá el motivo."] } };
  const supabase = await createClient();
  await exigirAdmin(supabase, `/admin/usuarios/${id}`);
  const { data, error } = await supabase.rpc("fn_bloquear_cuenta", { p_perfil: id, p_bloquear: bloquear, p_motivo: m.data });
  if (error) { console.error("[admin] bloquear:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: bloquear ? `Cuenta bloqueada.${data ? ` Avisamos a la otra parte de ${data} pedido${data === 1 ? "" : "s"} activo${data === 1 ? "" : "s"}.` : ""}` : "Cuenta desbloqueada. Si es profesional, reactivá su perfil desde Verificaciones." };
}

export async function darAdmin(id: string, dar: boolean, _: EstadoFin, fd: FormData): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Cuenta no válida." };
  const m = motivoAdminSchema.safeParse(fd.get("motivo"));
  if (!m.success) return { campos: { motivo: [m.error.issues[0]?.message ?? "Explicá el motivo."] } };
  const supabase = await createClient();
  await exigirAdmin(supabase, `/admin/usuarios/${id}`);
  const { error } = await supabase.rpc("fn_dar_admin", { p_perfil: id, p_dar: dar, p_motivo: m.data });
  if (error) { console.error("[admin] dar admin:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: dar ? "Listo: ahora es administradora o administrador." : "Se retiró el acceso de administración." };
}

function leerCampos(fd: FormData, claves: string[]) { return Object.fromEntries(claves.map((k) => [k, fd.get(k) ?? undefined])); }

export async function guardarCategoria(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const p = categoriaSchema.safeParse(leerCampos(fd, ["id", "nombre", "slug", "descripcion", "orden", "activo"]));
  if (!p.success) return { campos: erroresDeCampos(p.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/catalogo");
  const d = p.data;
  const { error } = await supabase.rpc("fn_guardar_categoria", { p_id: d.id, p_nombre: d.nombre, p_slug: d.slug, p_descripcion: d.descripcion, p_orden: d.orden, p_activo: d.activo });
  if (error) { console.error("[admin] categoría:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: d.id ? "Categoría actualizada." : "Categoría creada." };
}

export async function guardarServicio(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const p = servicioSchema.safeParse(leerCampos(fd, ["id", "categoria_id", "nombre", "slug", "descripcion", "activo"]));
  if (!p.success) return { campos: erroresDeCampos(p.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/catalogo");
  const d = p.data;
  const { error } = await supabase.rpc("fn_guardar_servicio", { p_id: d.id, p_categoria_id: d.categoria_id, p_nombre: d.nombre, p_slug: d.slug, p_descripcion: d.descripcion, p_activo: d.activo });
  if (error) { console.error("[admin] servicio:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: d.id ? "Servicio actualizado." : "Servicio creado." };
}

export async function guardarCiudad(_: EstadoFin, fd: FormData): Promise<EstadoFin> {
  const p = ciudadSchema.safeParse(leerCampos(fd, ["id", "departamento_id", "nombre", "slug", "activo"]));
  if (!p.success) return { campos: erroresDeCampos(p.error) };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/catalogo");
  const d = p.data;
  const { error } = await supabase.rpc("fn_guardar_ciudad", { p_id: d.id, p_departamento_id: d.departamento_id, p_nombre: d.nombre, p_slug: d.slug, p_activo: d.activo });
  if (error) { console.error("[admin] ciudad:", error.message); return { error: mensajeDeError(error) }; }
  refrescar();
  return { exito: d.id ? "Ciudad actualizada." : "Ciudad creada." };
}

/** Genera 8 códigos nuevos (descarta los anteriores). Se devuelven una sola vez: no quedan guardados en claro. */
export async function generarCodigosRespaldo(): Promise<{ error?: string; codigos?: string[] }> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/seguridad");
  const { data, error } = await supabase.rpc("fn_generar_codigos_respaldo");
  if (error) { console.error("[admin] códigos:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin/seguridad");
  return { codigos: data };
}
