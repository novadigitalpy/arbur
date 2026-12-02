"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";
import { codigoRespaldoSchema } from "@/lib/validacion/admin";

export type EstadoSeg = { error?: string; campos?: Record<string, string[] | undefined> } | undefined;

/** Un administrador que perdió su celular entra con contraseña + un código de respaldo: se reinicia la verificación y la registra de nuevo. */
export async function recuperarMfa(_: EstadoSeg, fd: FormData): Promise<EstadoSeg> {
  const p = codigoRespaldoSchema.safeParse(fd.get("codigo"));
  if (!p.success) return { campos: { codigo: [p.error.issues[0]?.message ?? "Código no válido."] } };
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/seguridad");
  const { data, error } = await supabase.rpc("fn_recuperar_mfa", { p_codigo: p.data });
  if (error) { console.error("[seguridad] recuperar:", error.message); return { error: mensajeDeError(error) }; }
  if (!data) return { error: "Ese código no sirve (ya se usó o está mal escrito)." };
  redirect("/seguridad?reiniciada=1");
}
