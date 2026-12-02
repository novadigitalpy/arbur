import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { Estrellas } from "@/components/publico/Estrellas";
import { ModerarResena, ResolverDenuncia } from "@/components/admin/FormulariosResenas";
import { MOTIVOS_DENUNCIA } from "@/lib/validacion/resenas";

export const metadata = { title: "Reseñas · Admin · Arburt" };

export default async function AdminResenas() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/resenas");
  const [{ data: den }, { data: alertas }, { data: bajas }, { data: ocultas }] = await Promise.all([
    supabase.from("resenas_reportes").select("id, motivo, detalle, creado_en, resenas(id, calificacion, comentario, visible, profesionales(nombre_publico))").eq("estado", "abierto").order("creado_en"),
    supabase.rpc("fn_alertas_resenas"),
    supabase.from("resenas").select("id, calificacion, comentario, creado_en, visible, profesionales(nombre_publico)").lte("calificacion", 2).eq("visible", true).order("creado_en", { ascending: false }).limit(20),
    supabase.from("resenas").select("id, calificacion, comentario, moderacion_motivo, profesionales(nombre_publico)").eq("visible", false).order("creado_en", { ascending: false }).limit(20),
  ]);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Reseñas</h1>
        <p className="text-sm text-slate-600">Una reseña se oculta solo si incumple las reglas (insultos, datos personales, no corresponde al trabajo, spam), nunca por ser negativa. Todo queda en la auditoría.</p>

        <Tarjeta titulo={`Denuncias abiertas (${den?.length ?? 0})`}>
          {den?.length ? (
            <ul className="space-y-4">
              {den.map((d) => (
                <li key={d.id} className="rounded-xl border border-slate-200 p-3" data-testid={`denuncia-${d.id}`}>
                  <p className="text-xs text-slate-500">{d.resenas?.profesionales?.nombre_publico} · {MOTIVOS_DENUNCIA[d.motivo as keyof typeof MOTIVOS_DENUNCIA] ?? d.motivo} · {fechaHora(d.creado_en)}</p>
                  {d.detalle ? <p className="mt-1 text-sm text-slate-700">Detalle del profesional: “{d.detalle}”</p> : null}
                  <div className="mt-2 rounded-lg bg-slate-50 p-2"><Estrellas valor={d.resenas?.calificacion ?? 0} total={1} /><p className="mt-1 text-slate-800">{d.resenas?.comentario ?? "Sin comentario."}</p></div>
                  <ResolverDenuncia id={d.id} />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No hay denuncias pendientes.</p>}
        </Tarjeta>

        <Tarjeta titulo={`Patrones sospechosos (${alertas?.length ?? 0})`}>
          {alertas?.length ? (
            <ul className="space-y-2 text-sm">
              {alertas.map((a) => (
                <li key={`${a.cliente_id}-${a.profesional_id}`} className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  Un mismo cliente dejó <b>{a.cantidad}</b> reseñas a <b>{a.nombre_profesional}</b> (promedio {Number(a.promedio).toFixed(1)}). Puede ser legítimo (trabajos repetidos) o una reseña inflada: revisalas.
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">Sin patrones raros.</p>}
        </Tarjeta>

        <Tarjeta titulo="Reseñas de 1 y 2 estrellas (para vigilar el trato)">
          {bajas?.length ? (
            <ul className="space-y-3">
              {bajas.map((r) => (
                <li key={r.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">{r.profesionales?.nombre_publico} · {fechaHora(r.creado_en)}</p>
                  <Estrellas valor={r.calificacion} total={1} /><p className="mt-1 text-slate-800">{r.comentario ?? "Sin comentario."}</p>
                  <ModerarResena id={r.id} visible />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No hay reseñas bajas.</p>}
        </Tarjeta>

        <Tarjeta titulo={`Ocultas (${ocultas?.length ?? 0})`}>
          {ocultas?.length ? (
            <ul className="space-y-3">
              {ocultas.map((r) => (
                <li key={r.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-xs text-slate-500">{r.profesionales?.nombre_publico} · Motivo: {r.moderacion_motivo}</p>
                  <p className="mt-1 text-slate-800">{r.comentario ?? "Sin comentario."}</p>
                  <ModerarResena id={r.id} visible={false} />
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No hay reseñas ocultas.</p>}
        </Tarjeta>
      </main>
    </>
  );
}
