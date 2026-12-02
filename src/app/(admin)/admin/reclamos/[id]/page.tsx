import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { uuid } from "@/lib/validacion/comunes";
import { formatoGs } from "@/lib/dinero";
import { ESTADOS_PEDIDO, fechaHora } from "@/lib/pedidos";
import { cargarReclamo } from "@/lib/reclamos";
import { resultadosPosibles } from "@/lib/validacion/resenas";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { DetalleReclamo } from "@/components/resenas/DetalleReclamo";
import { BotonTomarReclamo, EscribirEnReclamo, ResolverReclamo } from "@/components/admin/FormulariosResenas";

export const metadata = { title: "Reclamo · Admin · Arburt" };

export default async function AdminReclamo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, `/admin/reclamos/${id}`);
  const { data: r } = await supabase.from("reclamos").select("id, estado, pedido_id").eq("id", id).maybeSingle();
  if (!r) notFound();
  const { data: p } = await supabase.from("pedidos")
    .select("id, estado, cliente_id, profesional_id, monto_acordado_gs, comision_gs, descripcion, servicios(nombre), ciudades(nombre), profesionales(nombre_publico)").eq("id", r.pedido_id).maybeSingle();
  if (!p) notFound();
  const [rec, { data: cli }, { data: hist }, { data: chat }, { count: total }] = await Promise.all([
    cargarReclamo(supabase, p.id, p.cliente_id),
    supabase.from("perfiles").select("nombre, apellido, telefono").eq("id", p.cliente_id).maybeSingle(),
    supabase.from("pedidos_estados").select("a, motivo, creado_en").eq("pedido_id", p.id).order("creado_en"),
    supabase.from("mensajes").select("id, emisor_id, cuerpo, creado_en").eq("pedido_id", p.id).order("creado_en").limit(60),
    supabase.from("reclamos").select("id, pedidos!inner(profesional_id)", { count: "exact", head: true }).eq("pedidos.profesional_id", p.profesional_id ?? ""),
  ]);
  if (!rec) notFound();
  const est = ESTADOS_PEDIDO[p.estado];
  const posibles = resultadosPosibles(p.estado, p.comision_gs ?? 0);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin/reclamos" className="text-sm font-semibold text-marca hover:underline">← Reclamos</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Reclamo · {p.servicios?.nombre}</h1>
        <Tarjeta titulo="El trabajo">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Estado del pedido" valor={est.texto} />
            <Dato etiqueta="Precio acordado" valor={p.monto_acordado_gs ? formatoGs(p.monto_acordado_gs) : "—"} />
            <Dato etiqueta="Comisión" valor={formatoGs(p.comision_gs ?? 0)} />
            <Dato etiqueta="Ciudad" valor={p.ciudades?.nombre} />
            <Dato etiqueta="Cliente" valor={`${cli?.nombre ?? ""} ${cli?.apellido ?? ""}`} />
            <Dato etiqueta="Profesional" valor={p.profesionales?.nombre_publico} />
          </div>
          <p className="mt-3 text-sm text-slate-700">Este profesional acumula <b data-testid="total-reclamos-pro">{total ?? 0}</b> reclamo{total === 1 ? "" : "s"}.</p>
          <p className="mt-2 whitespace-pre-line text-sm text-slate-600">{p.descripcion}</p>
        </Tarjeta>

        <DetalleReclamo r={rec.datos} firmadas={rec.firmadas} />

        {rec.abierto ? (
          <>
            {r.estado === "abierto" ? <BotonTomarReclamo id={id} /> : null}
            <Tarjeta titulo="Conversación"><EscribirEnReclamo id={id} /></Tarjeta>
            <Tarjeta titulo="Resolver"><ResolverReclamo id={id} resultados={posibles} /></Tarjeta>
          </>
        ) : null}

        <Tarjeta titulo="Chat del pedido (solo lectura)">
          {chat?.length ? (
            <ul className="space-y-1.5 text-sm">
              {chat.map((m) => <li key={m.id}><b className="text-slate-600">{m.emisor_id === p.cliente_id ? "Cliente" : m.emisor_id === p.profesional_id ? "Profesional" : "Otro"}:</b> {m.cuerpo} <span className="text-xs text-slate-400">{fechaHora(m.creado_en)}</span></li>)}
            </ul>
          ) : <p className="text-sm text-slate-600">No hay mensajes.</p>}
        </Tarjeta>
        <Tarjeta titulo="Historial del pedido">
          <ol className="space-y-1 text-sm">{(hist ?? []).map((h, i) => <li key={i} className="flex justify-between gap-3"><span>{ESTADOS_PEDIDO[h.a].texto}{h.motivo ? ` — ${h.motivo}` : ""}</span><span className="text-slate-500">{fechaHora(h.creado_en)}</span></li>)}</ol>
        </Tarjeta>
      </main>
    </>
  );
}
