import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { formatoGs } from "@/lib/dinero";
import { ESTADOS_RECARGA } from "@/lib/billetera";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { AccionesRecarga } from "@/components/admin/FormulariosFinanzas";

export const metadata = { title: "Recargas · Admin · Arburt" };

export default async function AdminRecargas() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/recargas");
  const [{ data: pend }, { data: hist }, { data: cfg }] = await Promise.all([
    supabase.from("recargas").select("id, profesional_id, monto_gs, metodo, ref_externa, comprobante_path, creado_en, profesionales(nombre_publico)").eq("estado", "pendiente").order("creado_en"),
    supabase.from("recargas").select("id, monto_gs, metodo, ref_externa, estado, motivo_rechazo, revisado_en, profesionales(nombre_publico)").neq("estado", "pendiente").order("revisado_en", { ascending: false }).limit(30),
    supabase.from("configuracion").select("valor").eq("clave", "horas_meta_recarga").maybeSingle(),
  ]);
  const meta = Number(cfg?.valor ?? 24);
  // Los comprobantes se firman por 2 minutos y cada vista queda en la auditoría.
  const firmadas = new Map<string, string>();
  if (pend?.length) {
    const { data } = await supabase.storage.from("comprobantes").createSignedUrls(pend.map((r) => r.comprobante_path!).filter(Boolean), 120);
    for (const f of data ?? []) if (f.path && f.signedUrl) firmadas.set(f.path, f.signedUrl);
    for (const id of new Set(pend.map((r) => r.profesional_id))) await supabase.rpc("fn_registrar_vista_documentos", { p_profesional_id: id });
  }
  const horas = (iso: string) => Math.floor((new Date().getTime() - new Date(iso).getTime()) / 3_600_000);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Recargas</h1>
        <p className="text-sm text-slate-600">Antes de aprobar, comprobá en el extracto del banco o de la billetera que el pago existe y que el monto y el número de operación coinciden.</p>
        <Tarjeta titulo={`Pendientes (${pend?.length ?? 0})`}>
          {pend?.length ? (
            <ul className="space-y-4">
              {pend.map((r) => {
                const h = horas(r.creado_en); const url = r.comprobante_path ? firmadas.get(r.comprobante_path) : undefined;
                return (
                  <li key={r.id} className="rounded-xl border border-slate-200 p-3" data-testid={`recarga-${r.id}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div><p className="font-semibold text-slate-900">{r.profesionales?.nombre_publico}</p><p className="text-xs text-slate-500">{r.metodo} · ref. <b>{r.ref_externa}</b> · {fechaHora(r.creado_en)}</p></div>
                      <p className="text-right text-lg font-bold text-slate-900">{formatoGs(r.monto_gs)}</p>
                    </div>
                    {h >= meta ? <p className="mt-1 text-xs font-semibold text-red-700">⏰ Lleva {h} horas esperando (la meta es {meta})</p> : <p className="mt-1 text-xs text-slate-500">Hace {h} h</p>}
                    {url ? (r.comprobante_path!.endsWith(".pdf")
                      ? <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-marca underline">Abrir comprobante (PDF)</a>
                      // eslint-disable-next-line @next/next/no-img-element
                      : <img src={url} alt="Comprobante de pago" className="mt-2 max-h-80 w-full rounded-lg bg-slate-100 object-contain" />) : <p className="mt-2 text-xs text-slate-500">Comprobante no disponible.</p>}
                    <AccionesRecarga id={r.id} />
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-slate-600">No hay recargas pendientes. 🎉</p>}
        </Tarjeta>
        <Tarjeta titulo="Últimas resueltas">
          <ul className="divide-y divide-slate-100">
            {(hist ?? []).map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div><p className="font-medium text-slate-900">{r.profesionales?.nombre_publico} · {formatoGs(r.monto_gs)}</p><p className="text-xs text-slate-500">{r.metodo} · ref. {r.ref_externa}{r.motivo_rechazo ? ` · ${r.motivo_rechazo}` : ""}</p></div>
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS_RECARGA[r.estado].clase}`}>{ESTADOS_RECARGA[r.estado].texto}</span>
              </li>
            ))}
            {!hist?.length ? <li className="py-2 text-sm text-slate-600">Todavía no resolviste recargas.</li> : null}
          </ul>
        </Tarjeta>
        <Link href="/admin/cuentas" className="inline-block text-sm font-semibold text-marca hover:underline">Datos de cobro que ven los profesionales →</Link>
      </main>
    </>
  );
}
