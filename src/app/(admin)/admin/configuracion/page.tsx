import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioConfig } from "@/components/admin/FormulariosAdmin";

export const metadata = { title: "Parámetros · Admin · Arburt" };

export default async function AdminConfiguracion() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/configuracion");
  const { data } = await supabase.from("configuracion").select("clave, valor, descripcion").order("clave");
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Parámetros del sistema</h1>
        <p className="text-sm text-slate-600">Límites, plazos y montos que usa la plataforma. Cada cambio queda registrado en la auditoría. Los números deben ser enteros positivos; las listas, en formato [1, 2, 3].</p>
        <Tarjeta titulo={`Parámetros (${data?.length ?? 0})`}>
          <div className="space-y-3">{(data ?? []).map((c) => <FormularioConfig key={c.clave} clave={c.clave} valor={c.valor} descripcion={c.descripcion} />)}</div>
        </Tarjeta>
      </main>
    </>
  );
}
