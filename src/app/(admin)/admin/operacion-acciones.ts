"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { mensajeDeError } from "@/lib/errores";
import { uuid } from "@/lib/validacion/comunes";
import type { EstadoFin } from "./finanzas-acciones";

export async function atenderSolicitud(id: string, _: EstadoFin, fd: FormData): Promise<EstadoFin> {
  if (!uuid.safeParse(id).success) return { error: "Solicitud no válida." };
  const nota = String(fd.get("nota") ?? "").trim();
  if (nota.length < 10) return { campos: { nota: ["Explicale a la persona qué se hizo y qué se conserva (mínimo 10 caracteres)."] } };
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/privacidad");
  const { error } = await supabase.rpc("fn_atender_solicitud", { p_id: id, p_nota: nota.slice(0, 1000) });
  if (error) { console.error("[admin] atender solicitud:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin", "layout");
  return { exito: "Solicitud atendida." };
}

export async function chequearAhora(): Promise<EstadoFin> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin");
  const { data, error } = await supabase.rpc("fn_chequear_ahora");
  if (error) { console.error("[admin] chequear:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin");
  return { exito: data ? `Hay ${data} chequeo${data === 1 ? "" : "s"} con problemas.` : "Todo en orden." };
}

export async function archivarAuditoria(): Promise<EstadoFin> {
  const supabase = await createClient();
  await exigirAdmin(supabase, "/admin/auditoria");
  const limite = new Date(); limite.setFullYear(limite.getFullYear() - 2); limite.setDate(limite.getDate() - 1);
  const { data, error } = await supabase.rpc("fn_archivar_auditoria", { p_hasta: limite.toISOString() });
  if (error) { console.error("[admin] archivar auditoría:", error.message); return { error: mensajeDeError(error) }; }
  revalidatePath("/admin/auditoria");
  return { exito: data ? `Se archivaron ${data} registros con más de 2 años.` : "No hay registros con más de 2 años para archivar." };
}
