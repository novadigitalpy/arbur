import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { formatoGs } from "@/lib/dinero";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";

export const metadata = { title: "Finanzas · Admin · Arburt" };

export default async function AdminFinanzas() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/finanzas");
  const [{ data: r }, { data: problemas }] = await Promise.all([supabase.rpc("fn_resumen_financiero"), supabase.rpc("fn_verificar_ledger")]);
  const n = (k: string) => Number((r as Record<string, number> | null)?.[k] ?? 0);
  const hoy = new Date().toISOString().slice(0, 10);
  const inicioMes = `${hoy.slice(0, 8)}01`;
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Finanzas</h1>
        <Tarjeta titulo="Control de integridad">
          {problemas?.length ? (
            <div role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-900" data-testid="ledger-mal">
              <p className="font-semibold">⚠ {problemas.length} billetera(s) no coinciden con sus movimientos.</p>
              <ul className="mt-1 list-disc pl-5">{problemas.map((p) => <li key={p.profesional_id}>{p.nombre}: saldo {formatoGs(p.saldo_gs)} vs. movimientos {formatoGs(p.saldo_calculado)}</li>)}</ul>
            </div>
          ) : <p className="rounded-xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-800" data-testid="ledger-ok">✔ Íntegro: los movimientos de cada billetera suman exactamente su saldo.</p>}
        </Tarjeta>
        <Tarjeta titulo="Dinero en la plataforma">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Saldos de profesionales" valor={formatoGs(n("saldos_total_gs"))} />
            <Dato etiqueta="Retenido en trabajos" valor={formatoGs(n("retenido_total_gs"))} />
            <Dato etiqueta="Recargas por revisar" valor={`${n("recargas_pendientes")} (${formatoGs(n("recargas_pendientes_gs"))})`} />
            <Dato etiqueta="Planes activos" valor={n("planes_activos")} />
          </div>
        </Tarjeta>
        <Tarjeta titulo="Este mes">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Comisiones cobradas" valor={formatoGs(n("comisiones_mes_gs"))} />
            <Dato etiqueta="Planes vendidos" valor={formatoGs(n("planes_mes_gs"))} />
            <Dato etiqueta="Recargas acreditadas" valor={formatoGs(n("recargas_mes_gs"))} />
            <Dato etiqueta="Reembolsos" valor={formatoGs(n("reembolsos_mes_gs"))} />
          </div>
        </Tarjeta>
        <Tarjeta titulo="Facturación de comisiones (próximamente)">
          <p className="text-sm text-slate-600">Para emitir facturas hace falta: (1) cargar el RUC y la razón social, (2) que tu contador defina cómo se factura la comisión y la facturación electrónica que corresponda, y (3) activar la función. Hasta entonces los movimientos se pueden exportar a CSV.</p>
          <Link href="/admin/cuentas#fiscal" className="mt-2 inline-block text-sm font-semibold text-marca underline">Cargar datos fiscales</Link>
        </Tarjeta>
        <Tarjeta titulo="Exportar movimientos (para tu contador)">
          <form action="/admin/exportar/movimientos" method="get" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <label className="text-sm font-medium text-slate-700">Desde<input type="date" name="desde" defaultValue={inicioMes} className="mt-1 block h-12 w-full rounded-xl border border-slate-300 px-3 text-base" /></label>
            <label className="text-sm font-medium text-slate-700">Hasta<input type="date" name="hasta" defaultValue={hoy} className="mt-1 block h-12 w-full rounded-xl border border-slate-300 px-3 text-base" /></label>
            <button className="h-12 self-end rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Descargar CSV</button>
          </form>
        </Tarjeta>
        <div className="flex flex-wrap gap-2 text-sm font-semibold text-marca"><Link href="/admin/recargas" className="underline">Recargas</Link><Link href="/admin/billeteras" className="underline">Billeteras</Link><Link href="/admin/planes" className="underline">Planes</Link><Link href="/admin/comisiones" className="underline">Comisiones</Link></div>
      </main>
    </>
  );
}
