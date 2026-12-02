import Link from "next/link";
import { notFound } from "next/navigation";
import { cargarPaginaPro } from "@/lib/pro/pagina";
import { uuid } from "@/lib/validacion/comunes";
import { formatoGs } from "@/lib/dinero";
import { CONTACTO_LIBERADO, ESTADOS_PEDIDO, FRANJAS, numeroWhatsApp } from "@/lib/pedidos";
import { puedeReclamar } from "@/lib/reclamos";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioCotizar } from "@/components/pedidos/Acciones";
import { cancelarTrabajo, iniciarTrabajo, marcarTerminado, retirarCotizacion } from "../../pedidos-acciones";

export const metadata = { title: "Pedido · Arburt" };

export default async function DetallePedidoPro({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase, ctx, resumen } = await cargarPaginaPro(`/pro/pedidos/${id}`);
  // RLS decide si este pedido es visible para este profesional (zona/servicio, directo o suyo).
  const { data: p } = await supabase.from("pedidos")
    .select("id, estado, modo, descripcion, fotos, fecha_preferida, franja, servicio_id, profesional_id, cliente_id, monto_acordado_gs, comision_gs, expira_en, servicios(nombre), ciudades(nombre), direcciones(alias, calle, referencia), completado_en")
    .eq("id", id).maybeSingle();
  if (!p) notFound();
  const mio = p.profesional_id === ctx.userId;
  const liberado = mio && CONTACTO_LIBERADO.includes(p.estado);
  const abierto = p.estado === "abierto" || p.estado === "con_cotizaciones";

  const [{ data: miCot }, { data: bill }, firmadas, cliente] = await Promise.all([
    supabase.from("cotizaciones").select("id, monto_gs, mensaje, estado").eq("pedido_id", id).eq("profesional_id", ctx.userId).order("creado_en", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("billeteras").select("saldo_gs").eq("profesional_id", ctx.userId).maybeSingle(),
    p.fotos.length ? supabase.storage.from("pedidos-adjuntos").createSignedUrls(p.fotos, 300) : Promise.resolve({ data: [] as { signedUrl: string }[] }),
    liberado ? supabase.from("perfiles").select("nombre, apellido, telefono").eq("id", p.cliente_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const { count: sinLeer } = await supabase.from("mensajes").select("id", { count: "exact", head: true }).eq("pedido_id", id).eq("profesional_id", ctx.userId).neq("emisor_id", ctx.userId).is("leido_en", null);
  const hayHilo = mio || !!miCot;
  const est = ESTADOS_PEDIDO[p.estado];
  const wa = numeroWhatsApp(cliente.data?.telefono);
  const [{ data: reclamo }, { data: cfgRec }] = mio ? await Promise.all([
    supabase.from("reclamos").select("id, estado").eq("pedido_id", id).order("creado_en", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("configuracion").select("valor").eq("clave", "dias_plazo_reclamo").maybeSingle(),
  ]) : [{ data: null }, { data: null }];
  const puedeReclamarAhora = mio && !reclamo && puedeReclamar(p.estado, p.completado_en, Number(cfgRec?.valor ?? 7), new Date().getTime());
  const vencido = p.expira_en ? new Date(p.expira_en) < new Date() : false;

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/pro/pedidos" className="text-sm font-semibold text-marca hover:underline">← Pedidos</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">{p.servicios?.nombre}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${est.clase}`}>{est.texto.replace(": falta tu confirmación", "")}</span>
        </div>

        {liberado && cliente.data ? (
          <Tarjeta titulo="Tu cliente">
            <p className="text-lg font-semibold text-slate-900">{cliente.data.nombre} {cliente.data.apellido}</p>
            <p className="mt-1 text-slate-700">Teléfono: <b data-testid="telefono-cliente">{cliente.data.telefono}</b></p>
            {p.direcciones ? <p className="mt-1 text-slate-700">Dirección: <b data-testid="direccion-cliente">{p.direcciones.calle}</b>{p.direcciones.referencia ? ` (${p.direcciones.referencia})` : ""}</p> : null}
            {wa ? <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-12 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700">Escribir por WhatsApp</a> : null}
            <p className="mt-3 text-xs text-slate-500">Acordado: <b>{formatoGs(p.monto_acordado_gs ?? 0)}</b>. Cobrás el trabajo directo al cliente. Arburt te retuvo {formatoGs(p.comision_gs ?? 0)} de comisión.</p>
          </Tarjeta>
        ) : null}

        {p.estado === "en_disputa" ? (
          <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="aviso-disputa">Este trabajo tiene un reclamo en revisión. Tu comisión queda retenida hasta que se resuelva.</p>
        ) : null}
        {reclamo ? (
          <Link href={`/pro/pedidos/${id}/reclamo`} data-testid="ver-reclamo" className="flex min-h-12 items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-5 font-semibold text-amber-900"><span>Ver el reclamo</span><span aria-hidden>→</span></Link>
        ) : puedeReclamarAhora ? (
          <Link href={`/pro/pedidos/${id}/reclamo`} data-testid="tuve-un-problema" className="flex min-h-12 items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 font-semibold text-slate-800 hover:bg-slate-50"><span>Tuve un problema con este trabajo</span><span aria-hidden>→</span></Link>
        ) : null}

        {hayHilo ? (
          <Link href={`/pro/pedidos/${id}/chat`} data-testid="abrir-chat" className="flex min-h-12 items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 font-semibold text-slate-900 hover:bg-slate-50">
            <span>💬 Chat con el cliente{sinLeer ? ` (${sinLeer} nuevo${sinLeer === 1 ? "" : "s"})` : ""}</span><span aria-hidden>→</span>
          </Link>
        ) : null}

        <Tarjeta titulo="Qué necesita">
          <p className="whitespace-pre-line text-slate-800">{p.descripcion}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Dato etiqueta="Zona" valor={p.ciudades?.nombre} />
            <Dato etiqueta="Cuándo" valor={`${p.fecha_preferida ? new Date(p.fecha_preferida + "T12:00:00").toLocaleDateString("es-PY") : "A coordinar"} · ${FRANJAS[p.franja]}`} />
          </div>
          {!liberado ? <p className="mt-3 text-xs text-slate-500">La dirección exacta y el contacto del cliente se muestran cuando acepta tu cotización.</p> : null}
          {firmadas.data?.length ? (
            <ul className="mt-3 grid grid-cols-4 gap-2">
              {firmadas.data.map((f, i) => f.signedUrl ? (
                <li key={i}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={f.signedUrl} alt="Foto del pedido" className="aspect-square w-full rounded-lg object-cover" />
                </li>
              ) : null)}
            </ul>
          ) : null}
        </Tarjeta>

        {abierto && !vencido && resumen.estado === "aprobado" && !miCot?.estado?.startsWith("enviada") ? (
          <Tarjeta titulo="Enviar cotización"><FormularioCotizar pedidoId={id} servicioId={p.servicio_id} saldoGs={bill?.saldo_gs ?? 0} /></Tarjeta>
        ) : null}
        {miCot?.estado === "enviada" && abierto ? (
          <Tarjeta titulo="Tu cotización">
            <p className="text-slate-800">Enviaste <b data-testid="mi-monto">{formatoGs(miCot.monto_gs)}</b>. Esperando la respuesta del cliente.</p>
            {miCot.mensaje ? <p className="mt-1 text-sm text-slate-600">“{miCot.mensaje}”</p> : null}
            <form action={retirarCotizacion.bind(null, id, miCot.id)} className="mt-3"><button className="h-12 rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Retirar cotización</button></form>
          </Tarjeta>
        ) : null}

        {mio && (p.estado === "aceptado" || p.estado === "en_curso") ? (
          <Tarjeta titulo="Tu trabajo">
            <div className="flex flex-col gap-2 sm:flex-row">
              {p.estado === "aceptado" ? <form action={iniciarTrabajo.bind(null, id)}><button data-testid="iniciar" className="h-12 w-full rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Empezar el trabajo</button></form> : null}
              <form action={marcarTerminado.bind(null, id)}><button data-testid="terminar" className="h-12 w-full rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700">Marcar como terminado</button></form>
            </div>
            <p className="mt-2 text-xs text-slate-500">Cuando el cliente confirme (o pasadas 48 horas), tu comisión retenida se cobra.</p>
          </Tarjeta>
        ) : null}
        {mio && p.estado === "terminado_por_pro" ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">Marcaste el trabajo como terminado. Esperando la confirmación del cliente.</p> : null}

        {mio && (p.estado === "aceptado" || p.estado === "en_curso") ? (
          <form action={cancelarTrabajo.bind(null, id)} className="rounded-2xl border border-slate-200 bg-white p-4">
            <label className="block text-sm font-medium text-slate-700">Cancelar el trabajo
              <input name="motivo" maxLength={300} placeholder="Motivo (opcional)" className="mt-1 block h-12 w-full rounded-xl border border-slate-300 px-4 text-base" />
            </label>
            <button type="submit" className="mt-2 h-12 w-full rounded-xl border border-red-200 font-semibold text-red-700 hover:bg-red-50">Cancelar trabajo</button>
          </form>
        ) : null}
      </main>
    </>
  );
}
