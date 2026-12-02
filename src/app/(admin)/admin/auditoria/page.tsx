import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { paginaDe, textoAccion } from "@/lib/validacion/admin";
import { Encabezado } from "@/components/ui/Encabezado";
import { ArchivarAuditoria } from "@/components/admin/FormulariosOperacion";

export const metadata = { title: "Auditoría · Admin · Arburt" };
type Q = { accion?: string; entidad?: string; desde?: string; hasta?: string; pagina?: string };
const POR_PAGINA = 50;
const fechaOk = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
const codigoOk = (v?: string) => (v && /^[a-z0-9_]{1,60}$/.test(v) ? v : null);

export default async function AdminAuditoria({ searchParams }: { searchParams: Promise<Q> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/auditoria");
  const pagina = paginaDe(sp.pagina);
  const desde = fechaOk(sp.desde), hasta = fechaOk(sp.hasta), accion = codigoOk(sp.accion), entidad = codigoOk(sp.entidad);
  let q = supabase.from("auditoria").select("id, creado_en, actor_id, accion, entidad, entidad_id, despues", { count: "exact" }).order("creado_en", { ascending: false }).order("id", { ascending: false }).range((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA - 1);
  if (desde) q = q.gte("creado_en", `${desde}T00:00:00-03:00`);
  if (hasta) q = q.lte("creado_en", `${hasta}T23:59:59-03:00`);
  if (accion) q = q.eq("accion", accion);
  if (entidad) q = q.eq("entidad", entidad);
  const { data, count } = await q;
  const ids = [...new Set((data ?? []).map((a) => a.actor_id).filter((x): x is string => !!x))];
  const { data: pers } = ids.length ? await supabase.from("perfiles").select("id, nombre, apellido").in("id", ids) : { data: [] };
  const nombre = new Map((pers ?? []).map((p) => [p.id, [p.nombre, p.apellido].filter(Boolean).join(" ")]));
  const paginas = Math.max(1, Math.ceil((count ?? 0) / POR_PAGINA));
  const params = (p: number) => new URLSearchParams({ ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}), ...(accion ? { accion } : {}), ...(entidad ? { entidad } : {}), pagina: String(p) });
  const csv = new URLSearchParams({ ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}), ...(accion ? { accion } : {}), ...(entidad ? { entidad } : {}) });
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Auditoría</h1>
        <p className="text-sm text-slate-600">Registro de lo que hizo cada persona del equipo y de los movimientos sensibles. No se puede editar ni borrar.</p>
        <form className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4" role="search">
          <input name="accion" defaultValue={accion ?? ""} placeholder="acción (ej.: bloquear_cuenta)" aria-label="Acción" data-testid="filtro-accion" className="col-span-2 h-11 rounded-lg border border-slate-300 px-3" />
          <input name="entidad" defaultValue={entidad ?? ""} placeholder="entidad (ej.: perfiles)" aria-label="Entidad" className="col-span-2 h-11 rounded-lg border border-slate-300 px-3" />
          <input type="date" name="desde" defaultValue={desde ?? ""} aria-label="Desde" className="col-span-1 h-11 rounded-lg border border-slate-300 px-3" />
          <input type="date" name="hasta" defaultValue={hasta ?? ""} aria-label="Hasta" className="col-span-1 h-11 rounded-lg border border-slate-300 px-3" />
          <button type="submit" className="col-span-2 h-11 rounded-lg bg-marca font-semibold text-white" data-testid="filtrar-auditoria">Filtrar</button>
        </form>
        <div className="flex items-center justify-between gap-2"><p className="text-sm text-slate-600" data-testid="total-auditoria">{count ?? 0} registro{count === 1 ? "" : "s"}</p><a href={`/admin/exportar/auditoria?${csv}`} className="text-sm font-semibold text-marca underline" data-testid="exportar-auditoria">Exportar a CSV</a></div>
        <ul className="space-y-2">
          {(data ?? []).map((a) => {
            const motivo = (a.despues as { motivo?: string } | null)?.motivo;
            return (
              <li key={a.id} className="rounded-xl border border-slate-200 bg-white p-3 text-sm" data-testid="fila-auditoria">
                <p className="font-semibold text-slate-900">{textoAccion(a.accion)}</p>
                <p className="text-slate-600">{a.actor_id ? (nombre.get(a.actor_id) || a.actor_id) : "Sistema"} · {a.entidad}{a.entidad_id ? ` ${a.entidad_id.slice(0, 8)}…` : ""}</p>
                {motivo ? <p className="mt-1 text-slate-700">Motivo: {motivo}</p> : null}
                <p className="text-xs text-slate-500">{fechaHora(a.creado_en)}</p>
              </li>
            );
          })}
        </ul>
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><p className="mb-2 text-sm text-slate-600">La auditoría se conserva 2 años en línea. Después se mueve a un archivo que sigue siendo inmutable y solo lo lee la administración.</p><ArchivarAuditoria /></div>
        <nav className="flex items-center justify-between gap-2" aria-label="Páginas">
          {pagina > 1 ? <Link href={`/admin/auditoria?${params(pagina - 1)}`} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">← Anterior</Link> : <span />}
          <span className="text-sm text-slate-600">Página {pagina} de {paginas}</span>
          {pagina < paginas ? <Link href={`/admin/auditoria?${params(pagina + 1)}`} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Siguiente →</Link> : <span />}
        </nav>
      </main>
    </>
  );
}
