import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioCatalogo } from "@/components/admin/FormulariosPanel";

export const metadata = { title: "Catálogo · Admin · Arburt" };

export default async function AdminCatalogo() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/catalogo");
  const [{ data: cats }, { data: servs }, { data: deps }, { data: ciu }] = await Promise.all([
    supabase.from("categorias").select("id, nombre, slug, descripcion, orden, activo").order("orden").order("nombre"),
    supabase.from("servicios").select("id, categoria_id, nombre, slug, descripcion, activo").order("nombre"),
    supabase.from("departamentos").select("id, nombre").order("codigo"),
    supabase.from("ciudades").select("id, departamento_id, nombre, slug, activo").order("nombre"),
  ]);
  const opcionesCat = (cats ?? []).map((c) => ({ id: c.id, nombre: c.nombre }));
  const opcionesDep = (deps ?? []).map((d) => ({ id: d.id, nombre: d.nombre }));
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Catálogo</h1>
        <p className="text-sm text-slate-600">Categorías, servicios y ciudades. Nada se borra: lo que ya no querés ofrecer se pausa (los pedidos y perfiles existentes no se tocan). Cada cambio queda en la auditoría.</p>

        <Tarjeta titulo={`Categorías y servicios (${cats?.length ?? 0})`}>
          <ul className="space-y-3" data-testid="lista-categorias">
            {(cats ?? []).map((c) => {
              const hijos = (servs ?? []).filter((s) => s.categoria_id === c.id);
              return (
                <li key={c.id} className="rounded-xl border border-slate-200 p-3">
                  <details>
                    <summary className="cursor-pointer font-semibold text-slate-900">{c.nombre} {c.activo ? "" : <span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs">Pausada</span>} <span className="text-xs font-normal text-slate-500">· {hijos.length} servicio{hijos.length === 1 ? "" : "s"}</span></summary>
                    <div className="mt-3 space-y-4">
                      <FormularioCatalogo tipo="categoria" valores={{ id: c.id, nombre: c.nombre, slug: c.slug, descripcion: c.descripcion, orden: c.orden, activo: c.activo }} etiquetaBoton="Guardar categoría" />
                      <div className="space-y-3 border-t border-slate-100 pt-3">
                        {hijos.map((s) => (
                          <details key={s.id} className="rounded-lg bg-slate-50 p-3">
                            <summary className="cursor-pointer text-sm font-medium text-slate-800">{s.nombre} {s.activo ? "" : <span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs">Pausado</span>}</summary>
                            <div className="mt-3"><FormularioCatalogo tipo="servicio" opciones={opcionesCat} valores={{ id: s.id, categoria_id: s.categoria_id, nombre: s.nombre, slug: s.slug, descripcion: s.descripcion, activo: s.activo }} etiquetaBoton="Guardar servicio" /></div>
                          </details>
                        ))}
                      </div>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        </Tarjeta>
        <Tarjeta titulo="Nueva categoría"><FormularioCatalogo tipo="categoria" etiquetaBoton="Crear categoría" /></Tarjeta>
        <Tarjeta titulo="Nuevo servicio"><FormularioCatalogo tipo="servicio" opciones={opcionesCat} etiquetaBoton="Crear servicio" /></Tarjeta>

        <Tarjeta titulo={`Ciudades (${ciu?.length ?? 0})`}>
          <div className="space-y-2" data-testid="lista-ciudades">
            {(deps ?? []).map((d) => {
              const lista = (ciu ?? []).filter((c) => c.departamento_id === d.id);
              if (!lista.length) return null;
              return (
                <details key={d.id} className="rounded-xl border border-slate-200 p-3">
                  <summary className="cursor-pointer font-semibold text-slate-900">{d.nombre} <span className="text-xs font-normal text-slate-500">· {lista.length}</span></summary>
                  <div className="mt-3 space-y-2">
                    {lista.map((c) => (
                      <details key={c.id} className="rounded-lg bg-slate-50 p-3">
                        <summary className="cursor-pointer text-sm font-medium text-slate-800">{c.nombre} {c.activo ? "" : <span className="ml-1 rounded-full bg-slate-200 px-2 py-0.5 text-xs">Pausada</span>}</summary>
                        <div className="mt-3"><FormularioCatalogo tipo="ciudad" opciones={opcionesDep} valores={{ id: c.id, departamento_id: c.departamento_id, nombre: c.nombre, slug: c.slug, activo: c.activo }} etiquetaBoton="Guardar ciudad" /></div>
                      </details>
                    ))}
                  </div>
                </details>
              );
            })}
          </div>
        </Tarjeta>
        <Tarjeta titulo="Nueva ciudad o distrito"><FormularioCatalogo tipo="ciudad" opciones={opcionesDep} etiquetaBoton="Crear ciudad" /></Tarjeta>
      </main>
    </>
  );
}
