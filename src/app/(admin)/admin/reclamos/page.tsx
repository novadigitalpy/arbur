import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { ESTADOS_RECLAMO, MOTIVOS_RECLAMO, horasDesde } from "@/lib/validacion/resenas";

export const metadata = { title: "Reclamos · Admin · Arburt" };

export default async function AdminReclamos() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/reclamos");
  const [{ data: abiertos }, { data: cerrados }, { data: cfg }] = await Promise.all([
    supabase.from("reclamos").select("id, estado, motivo, creado_en, pedidos(profesional_id, servicios(nombre), profesionales(nombre_publico))").in("estado", ["abierto", "en_revision"]).order("creado_en"),
    supabase.from("reclamos").select("id, estado, motivo, resultado, resuelto_en, pedidos(servicios(nombre), profesionales(nombre_publico))").in("estado", ["resuelto", "rechazado"]).order("resuelto_en", { ascending: false }).limit(20),
    supabase.from("configuracion").select("valor").eq("clave", "horas_meta_reclamo").maybeSingle(),
  ]);
  const meta = Number(cfg?.valor ?? 72);
  const ahora = new Date().getTime();
  // Cuántos reclamos acumula cada profesional (señal de alerta).
  const { data: todos } = await supabase.from("reclamos").select("pedidos(profesional_id)");
  const porPro = new Map<string, number>();
  for (const r of todos ?? []) { const k = r.pedidos?.profesional_id; if (k) porPro.set(k, (porPro.get(k) ?? 0) + 1); }
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Reclamos</h1>
        <p className="text-sm text-slate-600">Meta de respuesta: {meta} horas. Solo el equipo de Arburt resuelve; cada resolución mueve el pedido y la comisión con las funciones del libro y queda auditada.</p>
        <Tarjeta titulo={`Abiertos (${abiertos?.length ?? 0})`}>
          {abiertos?.length ? (
            <ul className="space-y-3">
              {abiertos.map((r) => {
                const h = horasDesde(r.creado_en, ahora); const n = porPro.get(r.pedidos?.profesional_id ?? "") ?? 0;
                return (
                  <li key={r.id}>
                    <Link href={`/admin/reclamos/${r.id}`} data-testid={`reclamo-${r.id}`} className="block rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ESTADOS_RECLAMO[r.estado].clase}`}>{ESTADOS_RECLAMO[r.estado].texto}</span>
                        <span className="font-semibold text-slate-900">{r.pedidos?.servicios?.nombre}</span>
                        <span className="text-sm text-slate-600">· {r.pedidos?.profesionales?.nombre_publico}</span>
                      </div>
                      <p className="mt-1 text-sm text-slate-700">{MOTIVOS_RECLAMO[r.motivo as keyof typeof MOTIVOS_RECLAMO] ?? r.motivo}</p>
                      <p className={`mt-1 text-xs ${h >= meta ? "font-semibold text-red-700" : "text-slate-500"}`}>{h >= meta ? `⏰ Pasó la meta: ${h} h` : `Hace ${h} h`} · {fechaHora(r.creado_en)}{n >= 2 ? ` · ⚠ ${n} reclamos en total contra este profesional` : ""}</p>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : <p className="text-sm text-slate-600">No hay reclamos abiertos. 🎉</p>}
        </Tarjeta>
        <Tarjeta titulo="Últimos resueltos">
          <ul className="divide-y divide-slate-100 text-sm">
            {(cerrados ?? []).map((r) => (
              <li key={r.id}><Link href={`/admin/reclamos/${r.id}`} className="flex flex-wrap justify-between gap-2 py-2 hover:underline"><span>{r.pedidos?.servicios?.nombre} · {r.pedidos?.profesionales?.nombre_publico}</span><span className="text-slate-500">{ESTADOS_RECLAMO[r.estado].texto}{r.resuelto_en ? ` · ${fechaHora(r.resuelto_en)}` : ""}</span></Link></li>
            ))}
            {!cerrados?.length ? <li className="py-2 text-slate-600">Todavía no hay reclamos resueltos.</li> : null}
          </ul>
        </Tarjeta>
      </main>
    </>
  );
}
