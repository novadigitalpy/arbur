import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { cargarResumenPro } from "./estado";

/** Para las pantallas del asistente: exige sesión, que exista el perfil profesional y trae el resumen. */
export async function cargarPaginaPro(destino: string) {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, destino);
  const resumen = await cargarResumenPro(supabase, ctx.userId);
  if (!resumen) redirect("/pro");
  return { supabase, ctx, resumen };
}
