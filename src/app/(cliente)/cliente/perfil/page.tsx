import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioPerfil } from "@/components/formularios/FormulariosCliente";

export const metadata = { title: "Mis datos · Arburt" };

export default async function PerfilCliente() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/cliente/perfil");
  const { data } = await supabase.from("perfiles").select("nombre, apellido, telefono").eq("id", ctx.userId).maybeSingle();
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Cliente" />
      <main className="mx-auto max-w-md space-y-4 px-4 py-6">
        <Link href="/cliente" className="text-sm font-semibold text-marca hover:underline">← Mi cuenta</Link>
        <Tarjeta titulo="Mis datos">
          <FormularioPerfil inicial={{ nombre: data?.nombre ?? "", apellido: data?.apellido ?? "", telefono: data?.telefono ?? "" }} />
        </Tarjeta>
      </main>
    </>
  );
}
