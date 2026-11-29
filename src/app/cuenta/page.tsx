import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion, panelPorRol } from "@/lib/permisos";

/** Puerta de entrada tras ingresar: manda a cada persona a su panel según su rol. */
export default async function CuentaPage() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/cuenta");
  redirect(panelPorRol(ctx));
}
