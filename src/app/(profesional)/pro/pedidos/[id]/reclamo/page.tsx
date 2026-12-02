import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { uuid } from "@/lib/validacion/comunes";
import { cargarReclamo, puedeReclamar } from "@/lib/reclamos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { DetalleReclamo } from "@/components/resenas/DetalleReclamo";
import { FormularioReclamo, FormularioRespuestaReclamo } from "@/components/resenas/FormulariosReclamo";

export const metadata = { title: "Reclamo · Arburt" };

export default async function PaginaReclamo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, `/pro/pedidos/${id}/reclamo`);
  const { data: p } = await supabase.from("pedidos").select("id, estado, cliente_id, profesional_id, completado_en, servicios(nombre)").eq("id", id).maybeSingle();
  if (!p || (p.profesional_id !== ctx.userId)) notFound();
  const [rec, { data: cfg }] = await Promise.all([
    cargarReclamo(supabase, id, p.cliente_id),
    supabase.from("configuracion").select("clave, valor").in("clave", ["dias_plazo_reclamo", "horas_meta_reclamo"]),
  ]);
  const num = (c: string, d: number) => Number(cfg?.find((x) => x.clave === c)?.valor ?? d);
  const meta = num("horas_meta_reclamo", 72);
  const puede = puedeReclamar(p.estado, p.completado_en, num("dias_plazo_reclamo", 7), new Date().getTime());
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href={`/pro/pedidos/${id}`} className="text-sm font-semibold text-marca hover:underline">← Volver al pedido</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Reclamo · {p.servicios?.nombre}</h1>
        {rec ? (
          <>
            <DetalleReclamo r={rec.datos} firmadas={rec.firmadas} />
            {rec.abierto ? (
              <>
                <p className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-600">El equipo de Arburt revisa el reclamo y se compromete a responder en {meta} horas. Mientras tanto podés aportar más información.</p>
                <Tarjeta titulo="Tu respuesta"><FormularioRespuestaReclamo reclamoId={rec.datos.id} /></Tarjeta>
              </>
            ) : null}
          </>
        ) : puede ? (
          <Tarjeta titulo="Contanos qué pasó"><FormularioReclamo pedidoId={id} /></Tarjeta>
        ) : <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">Este trabajo ya no admite reclamos. Si necesitás ayuda, escribinos desde el chat de soporte.</p>}
      </main>
    </>
  );
}
