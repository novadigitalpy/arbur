import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { formatoGs } from "@/lib/dinero";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";

export const metadata = { title: "Billeteras · Admin · Arburt" };

export default async function AdminBilleteras({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const texto = (q ?? "").trim().slice(0, 60).replace(/[%_\\]/g, "");
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/billeteras");
  let consulta = supabase.from("billeteras").select("profesional_id, saldo_gs, retenido_gs, profesionales!inner(nombre_publico, estado_verificacion)").order("saldo_gs", { ascending: false }).limit(100);
  if (texto) consulta = consulta.ilike("profesionales.nombre_publico", `%${texto}%`);
  const { data } = await consulta;
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Billeteras</h1>
        <form className="flex gap-2" role="search">
          <input name="q" defaultValue={texto} placeholder="Buscar profesional…" aria-label="Buscar" className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-base" />
          <button className="h-12 rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Buscar</button>
        </form>
        <Tarjeta titulo={`Profesionales (${data?.length ?? 0})`}>
          <ul className="divide-y divide-slate-100">
            {(data ?? []).map((b) => (
              <li key={b.profesional_id}>
                <Link href={`/admin/billeteras/${b.profesional_id}`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:bg-slate-50">
                  <span className="font-medium text-slate-900">{b.profesionales?.nombre_publico}</span>
                  <span className="text-right text-sm"><b className="text-slate-900">{formatoGs(b.saldo_gs)}</b><br /><span className="text-xs text-slate-500">retenido {formatoGs(b.retenido_gs)}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
      </main>
    </>
  );
}
