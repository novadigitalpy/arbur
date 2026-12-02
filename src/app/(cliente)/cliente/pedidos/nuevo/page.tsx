import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { obtenerCategorias, obtenerServicios } from "@/lib/publico/datos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioPedido } from "@/components/pedidos/FormularioPedido";

export const metadata = { title: "Pedir un servicio · Arburt" };
type SP = { profesional?: string; servicio?: string; categoria?: string };

export default async function NuevoPedido({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const slugPro = sp.profesional && /^[a-z0-9-]{1,120}$/.test(sp.profesional) ? sp.profesional : undefined;
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string") as [string, string][]).toString();
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, `/cliente/pedidos/nuevo${qs ? `?${qs}` : ""}`);

  const [categorias, servicios, { data: dirs }] = await Promise.all([
    obtenerCategorias(), obtenerServicios(),
    supabase.from("direcciones").select("id, alias, calle, es_principal, ciudades(nombre)").eq("perfil_id", ctx.userId).order("creado_en"),
  ]);
  const cat = new Map(categorias.map((c) => [c.id, c]));

  // Pedido directo: solo los servicios que ese profesional ofrece.
  let pro: { nombre: string; servicios: Set<string> } | null = null;
  if (slugPro) {
    const { data } = await supabase.from("profesionales").select("perfil_id, nombre_publico").eq("slug", slugPro).maybeSingle();
    if (data) {
      const { data: ps } = await supabase.from("profesional_servicios").select("servicio_id").eq("profesional_id", data.perfil_id).eq("activo", true);
      pro = { nombre: data.nombre_publico, servicios: new Set((ps ?? []).map((x) => x.servicio_id)) };
    }
  }
  let lista = servicios.filter((s) => !pro || pro.servicios.has(s.id));
  if (!pro && sp.categoria) { const c = categorias.find((x) => x.slug === sp.categoria); if (c) lista = lista.filter((s) => s.categoria_id === c.id); }
  const inicial = sp.servicio ? servicios.find((s) => s.slug === sp.servicio)?.id : lista.length === 1 ? lista[0]!.id : undefined;

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Cliente" />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <Link href="/cliente/pedidos" className="text-sm font-semibold text-marca hover:underline">← Mis pedidos</Link>
        <h1 className="text-2xl font-semibold text-slate-900">{pro ? `Pedir cotización a ${pro.nombre}` : "Pedí cotizaciones"}</h1>
        {slugPro && !pro ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">No encontramos a ese profesional. Podés pedir cotizaciones a todos los de tu zona.</p> : null}
        {!dirs?.length ? (
          <Tarjeta titulo="Primero, tu dirección">
            <p className="mb-3 text-sm text-slate-600">Necesitamos saber en qué ciudad es el trabajo. La dirección exacta solo la ve el profesional que elijas.</p>
            <Link href="/cliente/direcciones" className="inline-flex h-12 items-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Agregar una dirección</Link>
          </Tarjeta>
        ) : (
          <Tarjeta titulo="Tu pedido">
            <FormularioPedido modo={pro ? "directo" : "abierto"} profesionalSlug={pro ? slugPro : undefined} servicioInicial={inicial}
              servicios={lista.map((s) => ({ id: s.id, nombre: s.nombre, categoria: cat.get(s.categoria_id)?.nombre ?? "Otros" }))}
              direcciones={dirs.map((d) => ({ id: d.id, texto: `${d.alias} · ${d.calle} (${d.ciudades?.nombre})`, principal: d.es_principal }))} />
          </Tarjeta>
        )}
      </main>
    </>
  );
}
