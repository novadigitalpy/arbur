import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioPlan } from "@/components/admin/FormulariosFinanzas";

export const metadata = { title: "Planes · Admin · Arburt" };

export default async function AdminPlanes() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/planes");
  const { data: planes } = await supabase.from("planes").select("id, nombre, slug, precio_gs, duracion_dias, beneficios, activo").order("precio_gs");
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Planes y destacados</h1>
        <p className="text-sm text-slate-600">Los cambios de precio y beneficios valen para las compras nuevas; los planes ya comprados siguen como se compraron.</p>
        <Tarjeta titulo="Planes">
          <div className="space-y-3">{(planes ?? []).map((p) => <FormularioPlan key={p.id} plan={{ id: p.id, nombre: p.nombre, slug: p.slug, precio_gs: p.precio_gs, duracion_dias: p.duracion_dias, activo: p.activo, beneficios: (p.beneficios ?? {}) as never }} />)}</div>
        </Tarjeta>
        <Tarjeta titulo="Crear un plan nuevo"><FormularioPlan /></Tarjeta>
      </main>
    </>
  );
}
