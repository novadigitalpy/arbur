import { cargarPaginaPro } from "@/lib/pro/pagina";
import { formatoGs } from "@/lib/dinero";
import { obtenerCategorias, obtenerServicios } from "@/lib/publico/datos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { PasosPro } from "@/components/pro/PasosPro";
import { BotonAccion, FormularioServicio } from "@/components/pro/FormulariosPro";

export const metadata = { title: "Servicios y precios · Arburt" };

export default async function ServiciosPro() {
  const { supabase, ctx, resumen } = await cargarPaginaPro("/pro/servicios");
  const [cats, srvs, { data: mios }] = await Promise.all([
    obtenerCategorias(), obtenerServicios(),
    supabase.from("profesional_servicios").select("id, titulo, precio_desde_gs, unidad, activo").eq("profesional_id", ctx.userId).order("creado_en"),
  ]);
  const catPorId = new Map(cats.map((c) => [c.id, c.nombre]));
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <PasosPro resumen={resumen} actual="servicios" />
        <Tarjeta titulo="Tus servicios">
          {mios?.length ? (
            <ul className="space-y-3">
              {mios.map((s) => (
                <li key={s.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{s.titulo}</p>
                      <p className="text-sm text-slate-600">{s.precio_desde_gs != null ? `Desde ${formatoGs(s.precio_desde_gs)}${s.unidad ? ` · ${s.unidad}` : ""}` : "Precio a consultar"}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${s.activo ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-700"}`}>{s.activo ? "Visible" : "Oculto"}</span>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <BotonAccion id={s.id} accion={s.activo ? "desactivar" : "activar"} texto={s.activo ? "Ocultar" : "Mostrar"} />
                    <BotonAccion id={s.id} accion="borrarServicio" texto="Borrar" peligro />
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">Todavía no agregaste servicios. Agregá al menos uno.</p>}
        </Tarjeta>
        <Tarjeta titulo="Agregar un servicio">
          <FormularioServicio servicios={srvs.map((s) => ({ id: s.id, nombre: s.nombre, categoria: catPorId.get(s.categoria_id) ?? "Otros" }))} />
        </Tarjeta>
      </main>
    </>
  );
}
