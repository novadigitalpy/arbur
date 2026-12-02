import Link from "next/link";
import { cargarPaginaPro } from "@/lib/pro/pagina";
import { formatoGs } from "@/lib/dinero";
import { describirMovimiento, ESTADOS_RECARGA } from "@/lib/billetera";
import { fechaHora } from "@/lib/pedidos";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";

export const metadata = { title: "Mi billetera · Arburt" };
const POR_PAGINA = 20;

export default async function Billetera({ searchParams }: { searchParams: Promise<{ pagina?: string; recarga?: string }> }) {
  const sp = await searchParams;
  const pagina = Math.min(200, Math.max(1, Math.trunc(Number(sp.pagina)) || 1));
  const { supabase, ctx } = await cargarPaginaPro("/pro/billetera");
  const desde = (pagina - 1) * POR_PAGINA;
  const [{ data: b }, { data: cfg }, { data: movs, count }, { data: recargas }, { data: subs }] = await Promise.all([
    supabase.from("billeteras").select("saldo_gs, retenido_gs").eq("profesional_id", ctx.userId).maybeSingle(),
    supabase.from("configuracion").select("clave, valor").in("clave", ["alerta_saldo_bajo_gs"]),
    supabase.from("movimientos").select("id, tipo, delta_saldo_gs, delta_retenido_gs, saldo_post_gs, pedido_id, motivo, creado_en", { count: "exact" })
      .eq("billetera_id", ctx.userId).order("creado_en", { ascending: false }).range(desde, desde + POR_PAGINA - 1),
    supabase.from("recargas").select("id, monto_gs, metodo, estado, motivo_rechazo, creado_en, ref_externa").eq("profesional_id", ctx.userId).order("creado_en", { ascending: false }).limit(8),
    supabase.from("suscripciones").select("hasta, planes(nombre)").eq("profesional_id", ctx.userId).eq("estado", "activa").gt("hasta", new Date().toISOString()).order("hasta", { ascending: false }).limit(1),
  ]);
  const saldo = b?.saldo_gs ?? 0;
  const umbral = Number(cfg?.find((c) => c.clave === "alerta_saldo_bajo_gs")?.valor ?? 20000);
  const total = count ?? 0;
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const plan = subs?.[0];

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/pro" className="text-sm font-semibold text-marca hover:underline">← Mi panel</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Mi billetera</h1>
        {sp.recarga === "ok" ? <p role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">¡Recibimos tu comprobante! Lo revisamos y te avisamos apenas se acredite.</p> : null}
        {saldo < umbral ? <p role="alert" data-testid="alerta-saldo" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><b>Tu saldo está bajo.</b> Para cotizar necesitás saldo suficiente para la comisión. <Link href="/pro/billetera/recargar" className="font-semibold underline">Recargar ahora</Link></p> : null}

        <Tarjeta titulo="Tu saldo">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Disponible" valor={formatoGs(saldo)} />
            <Dato etiqueta="Retenido" valor={formatoGs(b?.retenido_gs ?? 0)} />
          </div>
          <p className="mt-3 text-xs text-slate-500">El saldo retenido es la comisión de trabajos aceptados que todavía no terminaron: se cobra al completarse o vuelve a tu saldo si se cancela. El trabajo lo cobrás directo al cliente.</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Link href="/pro/billetera/recargar" className="inline-flex h-12 items-center justify-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Recargar saldo</Link>
            <Link href="/pro/planes" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">{plan ? `Plan ${plan.planes?.nombre} hasta el ${new Date(plan.hasta).toLocaleDateString("es-PY")}` : "Planes y destacados"}</Link>
          </div>
        </Tarjeta>

        <p className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600" data-testid="facturas-proximamente">🧾 <b className="text-slate-900">Facturas de tus comisiones: próximamente.</b> Cuando estén disponibles las vas a descargar desde acá.</p>

        {recargas?.length ? (
          <Tarjeta titulo="Tus recargas">
            <ul className="divide-y divide-slate-100">
              {recargas.map((r) => (
                <li key={r.id} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div><p className="font-semibold text-slate-900">{formatoGs(r.monto_gs)}</p><p className="text-xs text-slate-500">{r.metodo} · ref. {r.ref_externa} · {fechaHora(r.creado_en)}</p></div>
                    <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS_RECARGA[r.estado].clase}`}>{ESTADOS_RECARGA[r.estado].texto}</span>
                  </div>
                  {r.estado === "rechazada" && r.motivo_rechazo ? <p className="mt-1 text-sm text-red-700">Motivo: {r.motivo_rechazo}</p> : null}
                </li>
              ))}
            </ul>
          </Tarjeta>
        ) : null}

        <Tarjeta titulo="Movimientos">
          {movs?.length ? (
            <ul className="divide-y divide-slate-100" data-testid="movimientos">
              {movs.map((m) => {
                const d = describirMovimiento(m);
                return (
                  <li key={m.id} className="flex items-start justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900">{d.titulo}</p>
                      <p className="text-xs text-slate-500">{fechaHora(m.creado_en)} · saldo {formatoGs(m.saldo_post_gs)}{m.pedido_id ? <> · <Link href={`/pro/pedidos/${m.pedido_id}`} className="underline">ver pedido</Link></> : null}</p>
                      {m.tipo === "ajuste_admin" && m.motivo ? <p className="text-xs text-slate-500">{m.motivo}</p> : null}
                    </div>
                    <p className={`shrink-0 text-right font-semibold ${d.delta > 0 ? "text-green-700" : d.delta < 0 ? "text-slate-900" : "text-slate-500"}`}>{d.texto}</p>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-slate-600">Todavía no tenés movimientos.</p>}
          {paginas > 1 ? (
            <nav aria-label="Páginas" className="mt-4 flex items-center justify-between text-sm">
              {pagina > 1 ? <Link href={`/pro/billetera?pagina=${pagina - 1}`} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold">← Anteriores</Link> : <span />}
              <span className="text-slate-500">Página {pagina} de {paginas}</span>
              {pagina < paginas ? <Link href={`/pro/billetera?pagina=${pagina + 1}`} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold">Siguientes →</Link> : <span />}
            </nav>
          ) : null}
        </Tarjeta>
      </main>
    </>
  );
}
