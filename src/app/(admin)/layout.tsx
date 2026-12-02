import { createClient } from "@/lib/supabase/server";
import { CierrePorInactividad } from "@/components/admin/FormulariosPanel";

/** Todo el panel cierra la sesión tras N minutos sin actividad (parámetro editable). */
export default async function LayoutAdmin({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.from("configuracion").select("valor").eq("clave", "minutos_inactividad_admin").maybeSingle();
  const minutos = Math.min(480, Math.max(5, Number(data?.valor ?? 30) || 30));
  return <>{children}<CierrePorInactividad minutos={minutos} /></>;
}
