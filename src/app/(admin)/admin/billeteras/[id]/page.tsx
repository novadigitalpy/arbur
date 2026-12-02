import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { uuid } from "@/lib/validacion/comunes";
import { formatoGs } from "@/lib/dinero";
import { describirMovimiento } from "@/lib/billetera";
import { fechaHora } from "@/lib/pedidos";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioAjuste, FormularioReembolso } from "@/components/admin/FormulariosFinanzas";

export const metadata = { title: "Billetera · Admin · Arburt" };
const POR_PAGINA = 30;

export default async function AdminBilleteraDetalle({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ pagina?: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const pagina = Math.min(300, Math.max(1, Math.trunc(Number((await searchParams).pagina)) || 1));
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, `/admin/billeteras/${id}`);
  const { data: b } = await supabase.from("billeteras").select("saldo_gs, retenido_gs, profesionales(nombre_publico)").eq("profesional_id", id).maybeSingle();
  if (!b) notFound();
  const desde = (pagina - 1) * POR_PAGINA;
  const [{ data: movs, count }, { data: completados }, { data: yaReembolsados }] = await Promise.all([
    supabase.from("movimientos").select("id, tipo, delta_saldo_gs, delta_retenido_gs, saldo_post_gs, retenido_post_gs, pedido_id, motivo, creado_en, creado_por", { count: "exact" }).eq("billetera_id", id).order("creado_en", { ascending: false }).range(desde, desde + POR_PAGINA - 1),
    supabase.from("pedidos").select("id, comision_gs, monto_acordado_gs, completado_en, servicios(nombre)").eq("profesional_id", id).eq("estado", "completado").gt("comision_gs", 0).order("completado_en", { ascending: false }).limit(30),
    supabase.from("movimientos").select("pedido_id").eq("billetera_id", id).eq("tipo", "reembolso"),
  ]);
  const hechos = new Set((yaReembolsados ?? []).map((m) => m.pedido_id));
  const paginas = Math.max(1, Math.ceil((count ?? 0) / POR_PAGINA));
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin/billeteras" className="text-sm font-semibold text-marca hover:underline">← Billeteras</Link>
        <h1 className="text-2xl font-semibold text-slate-900">{b.profesionales?.nombre_publico}</h1>
        <div className="grid grid-cols-2 gap-3"><Dato etiqueta="Disponible" valor={formatoGs(b.saldo_gs)} /><Dato etiqueta="Retenido" valor={formatoGs(b.retenido_gs)} /></div>
        <Tarjeta titulo="Ajuste manual"><p className="mb-3 text-sm text-slate-600">Suma o descuenta saldo con un motivo obligatorio. Queda en el libro de movimientos y en la auditoría.</p><FormularioAjuste profesionalId={id} /></Tarjeta>
        <Tarjeta titulo="Reembolsar comisión de un trabajo"><FormularioReembolso pedidos={(completados ?? []).filter((p) => !hechos.has(p.id)).map((p) => ({ id: p.id, texto: `${p.servicios?.nombre} · comisión ${formatoGs(p.comision_gs ?? 0)} · ${p.completado_en ? new Date(p.completado_en).toLocaleDateString("es-PY") : ""}` }))} /></Tarjeta>
        <Tarjeta titulo={`Movimientos (${count ?? 0})`}>
          <ul className="divide-y divide-slate-100" data-testid="movimientos-admin">
            {(movs ?? []).map((m) => { const d = describirMovimiento(m); return (
              <li key={m.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                <div className="min-w-0"><p className="font-medium text-slate-900">{d.titulo}</p><p className="text-xs text-slate-500">{fechaHora(m.creado_en)} · saldo {formatoGs(m.saldo_post_gs)} · retenido {formatoGs(m.retenido_post_gs)}{m.motivo ? ` · ${m.motivo}` : ""}</p></div>
                <p className="shrink-0 font-semibold text-slate-900">{d.texto}{m.delta_retenido_gs ? <span className="block text-xs font-normal text-slate-500">retenido {m.delta_retenido_gs > 0 ? "+" : "−"}{formatoGs(Math.abs(m.delta_retenido_gs))}</span> : null}</p>
              </li>); })}
          </ul>
          {paginas > 1 ? (
            <nav aria-label="Páginas" className="mt-3 flex items-center justify-between text-sm">
              {pagina > 1 ? <Link href={`/admin/billeteras/${id}?pagina=${pagina - 1}`} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold">← Anteriores</Link> : <span />}
              <span className="text-slate-500">Página {pagina} de {paginas}</span>
              {pagina < paginas ? <Link href={`/admin/billeteras/${id}?pagina=${pagina + 1}`} className="rounded-lg border border-slate-300 px-3 py-2 font-semibold">Siguientes →</Link> : <span />}
            </nav>
          ) : null}
        </Tarjeta>
      </main>
    </>
  );
}
