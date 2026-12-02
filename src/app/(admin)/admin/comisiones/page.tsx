import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { obtenerCategorias } from "@/lib/publico/datos";
import { formatoGs } from "@/lib/dinero";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioComision } from "@/components/admin/FormulariosFinanzas";

export const metadata = { title: "Comisiones · Admin · Arburt" };

export default async function AdminComisiones() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/comisiones");
  const [categorias, { data: filas }] = await Promise.all([
    obtenerCategorias(),
    supabase.from("comisiones_config").select("id, categoria_id, porcentaje, monto_min_gs, monto_max_gs, vigente_desde").order("vigente_desde", { ascending: false }).limit(200),
  ]);
  const nombre = new Map(categorias.map((c) => [c.id, c.nombre]));
  const ahora = new Date().getTime();
  // Vigente por alcance: la fila más reciente que ya empezó.
  const vigentes = new Map<string, string>();
  for (const f of filas ?? []) { const k = f.categoria_id ?? "global"; if (!vigentes.has(k) && new Date(f.vigente_desde).getTime() <= ahora) vigentes.set(k, f.id); }
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Comisiones</h1>
        <p className="text-sm text-slate-600">La comisión de una categoría manda sobre la global. Cada cambio crea una versión nueva: no afecta pedidos ya aceptados y el historial no se borra.</p>
        <Tarjeta titulo="Cambiar una comisión"><FormularioComision categorias={categorias.map((c) => ({ slug: c.slug, nombre: c.nombre }))} /></Tarjeta>
        <Tarjeta titulo="Historial">
          <ul className="divide-y divide-slate-100" data-testid="historial-comisiones">
            {(filas ?? []).map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div><p className="font-medium text-slate-900">{f.categoria_id ? nombre.get(f.categoria_id) ?? "Categoría" : "Global (todas las categorías)"}</p><p className="text-xs text-slate-500">desde {fechaHora(f.vigente_desde)}{f.monto_min_gs != null ? ` · mín. ${formatoGs(f.monto_min_gs)}` : ""}{f.monto_max_gs != null ? ` · máx. ${formatoGs(f.monto_max_gs)}` : ""}</p></div>
                <div className="text-right"><p className="font-semibold text-slate-900">{String(f.porcentaje).replace(".", ",")} %</p>{vigentes.get(f.categoria_id ?? "global") === f.id ? <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">Vigente</span> : null}</div>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </main>
    </>
  );
}
