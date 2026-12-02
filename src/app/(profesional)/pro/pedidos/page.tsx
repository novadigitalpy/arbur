import Link from "next/link";
import { cargarPaginaPro } from "@/lib/pro/pagina";
import { formatoGs } from "@/lib/dinero";
import { ESTADOS_PEDIDO, fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";

export const metadata = { title: "Pedidos · Arburt" };

type Pedido = {
  id: string; estado: keyof typeof ESTADOS_PEDIDO; modo: string; descripcion: string; creado_en: string;
  servicios: { nombre: string } | null; ciudades: { nombre: string } | null;
};

function Lista({ items, extra }: { items: Pedido[]; extra?: (id: string) => string | null }) {
  return (
    <ul className="divide-y divide-slate-100">
      {items.map((p) => (
        <li key={p.id}>
          <Link href={`/pro/pedidos/${p.id}`} className="block py-3 hover:bg-slate-50">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold text-slate-900">{p.servicios?.nombre} <span className="font-normal text-slate-500">· {p.ciudades?.nombre}</span>{p.modo === "directo" ? <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-800">Para vos</span> : null}</p>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS_PEDIDO[p.estado].clase}`}>{ESTADOS_PEDIDO[p.estado].texto.replace(": falta tu confirmación", "")}</span>
            </div>
            <p className="mt-0.5 line-clamp-2 text-sm text-slate-600">{p.descripcion}</p>
            <p className="mt-1 text-xs text-slate-500">{fechaHora(p.creado_en)}{extra?.(p.id) ? ` · ${extra(p.id)}` : ""}</p>
          </Link>
        </li>
      ))}
    </ul>
  
  );
}

export default async function PedidosPro() {
  const { supabase, ctx, resumen } = await cargarPaginaPro("/pro/pedidos");
  const [{ data: pedidos }, { data: mias }] = await Promise.all([
    // RLS: solo los pedidos abiertos de MI zona y servicios, los directos para mí y mis trabajos.
    supabase.from("pedidos").select("id, estado, modo, descripcion, profesional_id, creado_en, expira_en, monto_acordado_gs, servicios(nombre), ciudades(nombre)").order("creado_en", { ascending: false }).limit(100),
    supabase.from("cotizaciones").select("pedido_id, monto_gs, estado").eq("profesional_id", ctx.userId).eq("estado", "enviada"),
  ]);
  const cotizados = new Map((mias ?? []).map((c) => [c.pedido_id, c.monto_gs]));
  const ahora = new Date().getTime();
  const abiertos = (pedidos ?? []).filter((p) => (p.estado === "abierto" || p.estado === "con_cotizaciones") && (!p.expira_en || new Date(p.expira_en).getTime() > ahora));
  const paraCotizar = abiertos.filter((p) => !cotizados.has(p.id));
  const enviadas = abiertos.filter((p) => cotizados.has(p.id));
  const trabajos = (pedidos ?? []).filter((p) => p.profesional_id === ctx.userId && ["aceptado", "en_curso", "terminado_por_pro"].includes(p.estado));
  const historial = (pedidos ?? []).filter((p) => p.profesional_id === ctx.userId && ["completado", "cancelado"].includes(p.estado));

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold text-slate-900">Pedidos</h1>
        {resumen.estado !== "aprobado" ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Podés cotizar cuando tu perfil esté verificado. <Link href="/pro" className="font-semibold underline">Ver mi perfil</Link></p> : null}
        <Tarjeta titulo={`Para cotizar (${paraCotizar.length})`}>
          {paraCotizar.length ? <Lista items={paraCotizar} /> : <p className="text-sm text-slate-600">No hay pedidos nuevos en tu zona por ahora. Te avisamos cuando llegue uno.</p>}
        </Tarjeta>
        {enviadas.length ? <Tarjeta titulo={`Cotizaciones enviadas (${enviadas.length})`}><Lista items={enviadas} extra={(id) => `Tu precio: ${formatoGs(cotizados.get(id) ?? 0)}`} /></Tarjeta> : null}
        <Tarjeta titulo={`Mis trabajos (${trabajos.length})`}>
          {trabajos.length ? <Lista items={trabajos} extra={(id) => { const p = trabajos.find((x) => x.id === id); return p?.monto_acordado_gs ? formatoGs(p.monto_acordado_gs) : null; }} /> : <p className="text-sm text-slate-600">Cuando un cliente acepte tu cotización, el trabajo aparece acá.</p>}
        </Tarjeta>
        {historial.length ? <Tarjeta titulo="Historial"><Lista items={historial} /></Tarjeta> : null}
      </main>
    </>
  );
}
