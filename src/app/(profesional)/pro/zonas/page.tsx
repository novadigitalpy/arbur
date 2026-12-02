import { cargarPaginaPro } from "@/lib/pro/pagina";
import { obtenerCiudades } from "@/lib/publico/datos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { PasosPro } from "@/components/pro/PasosPro";
import { FormularioZonas } from "@/components/pro/FormulariosPro";

export const metadata = { title: "Zonas de trabajo · Arburt" };

export default async function ZonasPro() {
  const { supabase, ctx, resumen } = await cargarPaginaPro("/pro/zonas");
  const [ciudades, { data: cob }] = await Promise.all([
    obtenerCiudades(),
    supabase.from("profesional_cobertura").select("ciudad_id").eq("profesional_id", ctx.userId),
  ]);
  const porDepto = new Map<string, { id: string; nombre: string }[]>();
  for (const c of ciudades) porDepto.set(c.departamento, [...(porDepto.get(c.departamento) ?? []), { id: c.id, nombre: c.nombre }]);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <PasosPro resumen={resumen} actual="zonas" />
        <Tarjeta titulo="¿Dónde trabajás?">
          <p className="mb-3 text-sm text-slate-600">Marcá las ciudades donde aceptás trabajos. Solo vas a recibir pedidos de esas zonas.</p>
          <FormularioZonas departamentos={[...porDepto].map(([nombre, ciudades]) => ({ nombre, ciudades }))} elegidas={(cob ?? []).map((c) => c.ciudad_id)} />
        </Tarjeta>
      </main>
    </>
  );
}
