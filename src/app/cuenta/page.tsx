import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion, panelPorRol } from "@/lib/permisos";

/** Puerta de entrada tras ingresar: manda a cada persona a su panel según su rol. */
export default async function CuentaPage() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/cuenta");
  // Quien entró con Google no tiene teléfono: se lo pedimos una vez (lo necesita el profesional y las coordinaciones).
  if (!ctx.telefono && !ctx.esAdmin) redirect(`/completar-perfil?next=${encodeURIComponent(panelPorRol(ctx))}`);
  redirect(panelPorRol(ctx));
}
