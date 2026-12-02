import Link from "next/link";
import { cargarPaginaPro } from "@/lib/pro/pagina";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { Estrellas } from "@/components/publico/Estrellas";
import { PanelResenaPro } from "@/components/resenas/FormulariosResena";
import { MOTIVOS_DENUNCIA } from "@/lib/validacion/resenas";

export const metadata = { title: "Mis reseñas · Arburt" };

export default async function MisResenas() {
  const { supabase, ctx } = await cargarPaginaPro("/pro/resenas");
  const [{ data: res }, { data: reportes }, { data: cfg }, { data: prof }] = await Promise.all([
    supabase.from("resenas").select("id, calificacion, comentario, creado_en, visible, respuesta_pro, respuesta_en, mostrar_nombre, pedidos(servicios(nombre))").eq("profesional_id", ctx.userId).order("creado_en", { ascending: false }).limit(50),
    supabase.from("resenas_reportes").select("resena_id, estado, motivo, resolucion").eq("reportado_por", ctx.userId).order("creado_en", { ascending: false }),
    supabase.from("configuracion").select("valor").eq("clave", "horas_edicion_respuesta").maybeSingle(),
    supabase.from("profesionales").select("calificacion_prom, resenas_total").eq("perfil_id", ctx.userId).maybeSingle(),
  ]);
  const horas = Number(cfg?.valor ?? 24);
  const ahora = new Date().getTime();
  const reporteDe = (id: string) => (reportes ?? []).find((r) => r.resena_id === id);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/pro" className="text-sm font-semibold text-marca hover:underline">← Inicio</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Mis reseñas</h1>
        <div className="rounded-2xl border border-slate-200 bg-white p-4"><Estrellas valor={Number(prof?.calificacion_prom ?? 0)} total={prof?.resenas_total ?? 0} tamano="lg" /></div>
        <p className="text-sm text-slate-600">Respondé con respeto: tu respuesta es pública. Si una reseña incumple las reglas (insultos, datos personales, no corresponde al trabajo, spam) podés denunciarla; el equipo de Arburt decide. Una reseña no se oculta por ser negativa.</p>
        {res?.length ? (
          <ul className="space-y-3">
            {res.map((r) => {
              const rep = reporteDe(r.id);
              const abierta = rep?.estado === "abierto";
              const puedeResponder = r.visible && (!r.respuesta_en || new Date(r.respuesta_en).getTime() >= ahora - horas * 3_600_000);
              return (
                <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-4" data-testid={`resena-${r.id}`}>
                  <div className="flex items-center justify-between gap-3">
                    <Estrellas valor={r.calificacion} total={1} />
                    <time dateTime={r.creado_en} className="text-xs text-slate-500">{fechaHora(r.creado_en)}</time>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{r.pedidos?.servicios?.nombre} · {r.mostrar_nombre ? "con nombre" : "anónima"}{r.visible ? "" : " · OCULTA por el equipo de Arburt"}</p>
                  {r.comentario ? <p className="mt-2 text-slate-800">{r.comentario}</p> : <p className="mt-2 text-sm text-slate-500">Sin comentario.</p>}
                  {rep ? <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-slate-600">Denuncia ({MOTIVOS_DENUNCIA[rep.motivo as keyof typeof MOTIVOS_DENUNCIA] ?? rep.motivo}): {abierta ? "en revisión" : `resuelta — ${rep.resolucion ?? ""}`}</p> : null}
                  <PanelResenaPro resenaId={r.id} respuesta={r.respuesta_pro} puedeResponder={puedeResponder} puedeDenunciar={!abierta && r.visible} />
                </li>
              );
            })}
          </ul>
        ) : (
          <Tarjeta titulo="Todavía no tenés reseñas"><p className="text-sm text-slate-600">Cuando un cliente confirme un trabajo, te va a poder calificar. Un buen trabajo y buen trato son tu mejor publicidad.</p></Tarjeta>
        )}
      </main>
    </>
  );
}
