import { redirect } from "next/navigation";
import { FormularioNuevaPassword } from "@/components/formularios/FormularioAuth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Nueva contraseña · Arburt" };

export default async function NuevaPasswordPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?error=callback");
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Elegí tu contraseña nueva</h1>
      <FormularioNuevaPassword />
    </div>
  );
}
