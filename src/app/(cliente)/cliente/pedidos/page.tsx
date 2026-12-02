import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { ESTADOS_PEDIDO, fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";

export const metadata = { title: "Mis pedidos · Arburt" };

export default async function MisPedidos() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/cliente/pedidos");
  const { data: pedidos } = await supabase.from("pedidos").select("id, estado, descripcion, creado_en, servicios(nombre), ciudades(nombre)")
    .eq("cliente_id", ctx.userId).order("creado_en", { ascending: false }).limit(100);
  const ids = (pedidos ?? []).map((p) => p.id);
  const { data: cots } = ids.length ? await supabase.from("cotizaciones").select("pedido_id").eq("estado", "enviada").in("pedido_id", ids) : { data: [] };
  const conteo = new Map<string, number>();
  for (const c of cots ?? []) conteo.set(c.pedido_id, (conteo.get(c.pedido_id) ?? 0) + 1);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Cliente" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">Mis pedidos</h1>
          <Link href="/cliente/pedidos/nuevo" className="inline-flex h-12 items-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Pedir un servicio</Link>
        </div>
        <Tarjeta titulo="Todos">
          {pedidos?.length ? (
            <ul className="divide-y divide-slate-100">
              {pedidos.map((p) => {
                const est = ESTADOS_PEDIDO[p.estado];
                const n = conteo.get(p.id) ?? 0;
                return (
                  <li key={p.id}>
                    <Link href={`/cliente/pedidos/${p.id}`} className="block py-3 hover:bg-slate-50">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold text-slate-900">{p.servicios?.nombre} <span className="font-normal text-slate-500">· {p.ciudades?.nombre}</span></p>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${est.clase}`}>{est.texto}</span>
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{p.descripcion}</p>
                      <p className="mt-1 text-xs text-slate-500">{fechaHora(p.creado_en)}{n > 0 && (p.estado === "abierto" || p.estado === "con_cotizaciones") ? ` · ${n} cotización${n === 1 ? "" : "es"} para elegir` : ""}</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-slate-600">Todavía no pediste ningún servicio.</p>}
        </Tarjeta>
      </main>
    </>
  );
}
