import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { uuid } from "@/lib/validacion/comunes";
import { formatoGs } from "@/lib/dinero";
import { CONTACTO_LIBERADO, ESTADOS_PEDIDO, FRANJAS, fechaHora, numeroWhatsApp } from "@/lib/pedidos";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { Estrellas } from "@/components/publico/Estrellas";
import { BotonAceptar } from "@/components/pedidos/Acciones";
import { FormularioResena } from "@/components/resenas/FormulariosResena";
import { puedeReclamar } from "@/lib/reclamos";
import { cancelarPedido, confirmarTrabajo } from "../../acciones";

export const metadata = { title: "Mi pedido · Arburt" };

export default async function DetallePedido({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, `/cliente/pedidos/${id}`);
  const { data: p } = await supabase.from("pedidos")
    .select("id, estado, descripcion, fotos, fecha_preferida, franja, modo, profesional_id, monto_acordado_gs, comision_gs, creado_en, expira_en, cliente_id, completado_en, servicios(nombre), ciudades(nombre), direcciones(alias, calle, referencia)")
    .eq("id", id).eq("cliente_id", ctx.userId).maybeSingle();
  if (!p) notFound();
  const est = ESTADOS_PEDIDO[p.estado];
  const abierto = p.estado === "abierto" || p.estado === "con_cotizaciones";

  const [{ data: cots }, { data: hist }, firmadas, contacto] = await Promise.all([
    supabase.from("cotizaciones").select("id, monto_gs, mensaje, estado, valida_hasta, profesional_id, profesionales(nombre_publico, slug, calificacion_prom, resenas_total, trabajos_completados, fundador, insignia_antecedentes)").eq("pedido_id", id).order("monto_gs"),
    supabase.from("pedidos_estados").select("a, motivo, creado_en").eq("pedido_id", id).order("creado_en"),
    p.fotos.length ? supabase.storage.from("pedidos-adjuntos").createSignedUrls(p.fotos, 300) : Promise.resolve({ data: [] as { signedUrl: string }[] }),
    CONTACTO_LIBERADO.includes(p.estado) && p.profesional_id
      ? supabase.from("perfiles").select("nombre, apellido, telefono").eq("id", p.profesional_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const { data: sinLeer } = await supabase.from("mensajes").select("profesional_id").eq("pedido_id", id).neq("emisor_id", ctx.userId).is("leido_en", null);
  const noLeidos = (pro: string) => (sinLeer ?? []).filter((m) => m.profesional_id === pro).length;
  const vigentes = (cots ?? []).filter((c) => c.estado === "enviada" && new Date(c.valida_hasta) > new Date());
  const elegida = (cots ?? []).find((c) => c.estado === "aceptada");
  const wa = numeroWhatsApp(contacto.data?.telefono);

  // Reseña y reclamo (M7)
  const [{ data: resena }, { data: reclamo }, { data: cfg }] = await Promise.all([
    supabase.from("resenas").select("id, calificacion, comentario, mostrar_nombre, creado_en, editada_en, visible, respuesta_pro").eq("pedido_id", id).maybeSingle(),
    supabase.from("reclamos").select("id, estado").eq("pedido_id", id).order("creado_en", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("configuracion").select("clave, valor").in("clave", ["dias_plazo_resena", "horas_edicion_resena", "dias_plazo_reclamo"]),
  ]);
  const num = (c: string, d: number) => Number(cfg?.find((x) => x.clave === c)?.valor ?? d);
  const ahora = new Date().getTime();
  const puedeResenar = p.estado === "completado" && !resena && !!p.completado_en && new Date(p.completado_en).getTime() >= ahora - num("dias_plazo_resena", 30) * 86_400_000;
  const puedeEditar = !!resena && resena.visible && !resena.editada_en && new Date(resena.creado_en).getTime() >= ahora - num("horas_edicion_resena", 48) * 3_600_000;
  const puedeReclamarAhora = !reclamo && puedeReclamar(p.estado, p.completado_en, num("dias_plazo_reclamo", 7), ahora);

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Cliente" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/cliente/pedidos" className="text-sm font-semibold text-marca hover:underline">← Mis pedidos</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">{p.servicios?.nombre}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${est.clase}`}>{est.texto}</span>
        </div>

        {p.estado === "terminado_por_pro" ? (
          <Tarjeta titulo="El profesional terminó el trabajo">
            <p className="mb-3 text-sm text-slate-600">Si está todo bien, confirmalo. Si no hacés nada, se confirma solo pasadas 48 horas.</p>
            <form action={confirmarTrabajo.bind(null, id)}><button type="submit" data-testid="confirmar" className="h-12 w-full rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-700">Confirmar que está todo bien</button></form>
          </Tarjeta>
        ) : null}

        {p.estado === "en_disputa" ? (
          <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="aviso-disputa">Este trabajo tiene un reclamo en revisión. El equipo de Arburt lo está mirando.</p>
        ) : null}

        {puedeResenar ? (
          <Tarjeta titulo="¿Cómo te fue?"><FormularioResena pedidoId={id} /></Tarjeta>
        ) : null}
        {resena ? (
          <Tarjeta titulo="Tu reseña">
            <p className="text-amber-500" aria-label={`${resena.calificacion} estrellas`} data-testid="mi-resena">{"★".repeat(resena.calificacion)}<span className="text-slate-300">{"★".repeat(5 - resena.calificacion)}</span></p>
            {resena.comentario ? <p className="mt-1 text-slate-800">{resena.comentario}</p> : null}
            <p className="mt-1 text-xs text-slate-500">{resena.mostrar_nombre ? "Se muestra tu nombre de pila." : "Se publica como “Cliente verificado”."}{resena.visible ? "" : " Está oculta por el equipo de Arburt."}</p>
            {resena.respuesta_pro ? <p className="mt-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><b>Respuesta del profesional:</b> {resena.respuesta_pro}</p> : null}
            {puedeEditar ? <details className="mt-3"><summary className="cursor-pointer text-sm font-semibold text-marca">Editar mi reseña (una sola vez)</summary><div className="mt-3"><FormularioResena pedidoId={id} resena={{ id: resena.id, calificacion: resena.calificacion, comentario: resena.comentario, mostrarNombre: resena.mostrar_nombre }} /></div></details> : null}
          </Tarjeta>
        ) : null}

        {contacto.data ? (
          <Tarjeta titulo="Tu profesional">
            <p className="text-lg font-semibold text-slate-900">{elegida?.profesionales?.nombre_publico ?? `${contacto.data.nombre ?? ""} ${contacto.data.apellido ?? ""}`}</p>
            <p className="mt-1 text-slate-700">Teléfono: <b data-testid="telefono-pro">{contacto.data.telefono}</b></p>
            {wa ? <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="mt-3 inline-flex h-12 items-center rounded-xl bg-emerald-600 px-5 font-semibold text-white hover:bg-emerald-700">Escribir por WhatsApp</a> : null}
            {p.profesional_id ? (
              <Link href={`/cliente/pedidos/${id}/chat/${p.profesional_id}`} data-testid="abrir-chat" className="mt-3 ml-0 inline-flex h-12 items-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50 sm:ml-2">
                💬 Chat{noLeidos(p.profesional_id) ? ` (${noLeidos(p.profesional_id)} nuevo${noLeidos(p.profesional_id) === 1 ? "" : "s"})` : ""}
              </Link>
            ) : null}
            <p className="mt-3 text-xs text-slate-500">Acordá con el profesional los detalles. El pago del trabajo es directo entre ustedes; Arburt no te cobra nada.</p>
          </Tarjeta>
        ) : null}

        <Tarjeta titulo="Tu pedido">
          <p className="whitespace-pre-line text-slate-800">{p.descripcion}</p>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Dato etiqueta="Ciudad" valor={p.ciudades?.nombre} />
            <Dato etiqueta="Cuándo" valor={`${p.fecha_preferida ? new Date(p.fecha_preferida + "T12:00:00").toLocaleDateString("es-PY") : "A coordinar"} · ${FRANJAS[p.franja]}`} />
          </div>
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

        {abierto ? (
          <Tarjeta titulo={`Cotizaciones (${vigentes.length})`}>
            {vigentes.length ? (
              <ul className="space-y-3">
                {vigentes.map((c) => (
                  <li key={c.id} className="rounded-xl border border-slate-200 p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <Link href={`/profesional/${c.profesionales?.slug}`} target="_blank" className="text-lg font-semibold text-slate-900 hover:underline">{c.profesionales?.nombre_publico}</Link>
                        <div className="mt-1"><Estrellas valor={Number(c.profesionales?.calificacion_prom ?? 0)} total={c.profesionales?.resenas_total ?? 0} /></div>
                        <p className="mt-1 text-xs text-slate-500">{c.profesionales?.trabajos_completados ?? 0} trabajos completados{c.profesionales?.fundador ? " · ⭐ Fundador" : ""}{c.profesionales?.insignia_antecedentes ? " · ✔ Antecedentes" : ""}</p>
                      </div>
                      <p className="text-right text-xl font-bold text-slate-900" data-testid="monto">{formatoGs(c.monto_gs)}</p>
                    </div>
                    {c.mensaje ? <p className="mt-2 text-sm text-slate-700">“{c.mensaje}”</p> : null}
                    <p className="mt-2 text-xs text-slate-500">Válida hasta {fechaHora(c.valida_hasta)}</p>
                    <div className="mt-3 space-y-2">
                      <Link href={`/cliente/pedidos/${id}/chat/${c.profesional_id}`} data-testid={`chat-${c.profesional_id}`} className="inline-flex h-12 w-full items-center justify-center rounded-xl border border-slate-300 font-semibold text-slate-800 hover:bg-slate-50">
                        💬 Preguntar al profesional{noLeidos(c.profesional_id) ? ` (${noLeidos(c.profesional_id)} nuevo${noLeidos(c.profesional_id) === 1 ? "" : "s"})` : ""}
                      </Link>
                      <BotonAceptar pedidoId={id} cotizacionId={c.id} />
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-600">Todavía no recibiste cotizaciones. Te avisamos apenas llegue la primera.</p>}
            {p.expira_en ? <p className="mt-3 text-xs text-slate-500">Este pedido vence el {fechaHora(p.expira_en)}.</p> : null}
          </Tarjeta>
        ) : p.monto_acordado_gs ? (
          <Tarjeta titulo="Acuerdo">
            <p className="text-slate-800">Precio acordado: <b>{formatoGs(p.monto_acordado_gs)}</b></p>
          </Tarjeta>
        ) : null}

        <Tarjeta titulo="Historial">
          <ol className="space-y-1 text-sm">
            {(hist ?? []).map((h, i) => <li key={i} className="flex justify-between gap-3"><span className="text-slate-800">{ESTADOS_PEDIDO[h.a].texto}{h.motivo ? ` — ${h.motivo}` : ""}</span><span className="text-slate-500">{fechaHora(h.creado_en)}</span></li>)}
          </ol>
        </Tarjeta>

        {reclamo ? (
          <Link href={`/cliente/pedidos/${id}/reclamo`} data-testid="ver-reclamo" className="flex min-h-12 items-center justify-between rounded-2xl border border-amber-200 bg-amber-50 px-5 font-semibold text-amber-900"><span>Ver mi reclamo</span><span aria-hidden>→</span></Link>
        ) : puedeReclamarAhora ? (
          <Link href={`/cliente/pedidos/${id}/reclamo`} data-testid="tuve-un-problema" className="flex min-h-12 items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 font-semibold text-slate-800 hover:bg-slate-50"><span>Tuve un problema con este trabajo</span><span aria-hidden>→</span></Link>
        ) : null}

        {abierto || p.estado === "aceptado" || p.estado === "en_curso" ? (
          <form action={cancelarPedido.bind(null, id)} className="rounded-2xl border border-slate-200 bg-white p-4">
            <label className="block text-sm font-medium text-slate-700">Cancelar el pedido
              <input name="motivo" maxLength={300} placeholder="Motivo (opcional)" className="mt-1 block h-12 w-full rounded-xl border border-slate-300 px-4 text-base" />
            </label>
            <button type="submit" className="mt-2 h-12 w-full rounded-xl border border-red-200 font-semibold text-red-700 hover:bg-red-50">Cancelar pedido</button>
          </form>
        ) : null}
      </main>
    </>
  );
}
