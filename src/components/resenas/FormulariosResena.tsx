"use client";

import { useActionState, useState } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { crearResena, denunciarResena, editarResena, responderResena, type EstadoRes } from "@/app/resenas-acciones";
import { MOTIVOS_DENUNCIA } from "@/lib/validacion/resenas";

const area = "block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-marca focus:ring-2 focus:ring-marca/20";

/** Reseña del cliente (crear o, una sola vez y dentro del plazo, editar). Controlado: React 19 reinicia el formulario tras cada acción. */
export function FormularioResena({ pedidoId, resena }: { pedidoId: string; resena?: { id: string; calificacion: number; comentario: string | null; mostrarNombre: boolean } }) {
  const accion = resena ? editarResena.bind(null, resena.id, pedidoId) : crearResena.bind(null, pedidoId);
  const [e, enviar, pend] = useActionState<EstadoRes, FormData>(accion, undefined);
  const [cal, setCal] = useState(resena?.calificacion ?? 0);
  const [texto, setTexto] = useState(resena?.comentario ?? "");
  const [nombre, setNombre] = useState(resena?.mostrarNombre ?? false);
  if (e?.exito) return <Aviso tipo="exito">{e.exito}</Aviso>;
  return (
    <form action={enviar} className="space-y-4" noValidate data-testid="form-resena">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-slate-700">¿Cómo fue el trabajo?</legend>
        <input type="hidden" name="calificacion" value={cal || ""} />
        <div className="flex gap-1" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="cursor-pointer">
              <input type="radio" value={n} checked={cal === n} onChange={() => setCal(n)} className="sr-only" data-testid={`estrella-${n}`} aria-label={`${n} estrella${n === 1 ? "" : "s"}`} />
              <span aria-hidden className={`inline-flex h-12 w-12 items-center justify-center text-4xl ${n <= cal ? "text-amber-500" : "text-slate-300"}`}>★</span>
            </label>
          ))}
        </div>
        {e?.campos?.calificacion ? <p className="text-sm text-red-600">{e.campos.calificacion[0]}</p> : null}
      </fieldset>
      <div className="space-y-1.5">
        <label htmlFor="comentario" className="block text-sm font-medium text-slate-700">Tu comentario (opcional)</label>
        <textarea id="comentario" name="comentario" rows={4} maxLength={1500} value={texto} onChange={(ev) => setTexto(ev.target.value)} placeholder="Contá cómo fue: puntualidad, trato, calidad…" className={area} />
        <p className="text-xs text-slate-500">No pongas teléfonos ni enlaces.</p>
        {e?.campos?.comentario ? <p className="text-sm text-red-600">{e.campos.comentario[0]}</p> : null}
      </div>
      <label className="flex min-h-11 items-start gap-3 text-sm text-slate-700">
        <input type="checkbox" name="mostrar_nombre" checked={nombre} onChange={(ev) => setNombre(ev.target.checked)} className="mt-1 h-5 w-5" data-testid="mostrar-nombre" />
        <span>Mostrar mi nombre de pila en la reseña. Si no lo marcás, se publica como “Cliente verificado”.</span>
      </label>
      {resena ? <p className="text-xs text-slate-500">Podés editar tu reseña una sola vez.</p> : null}
      <Boton type="submit" disabled={pend} data-testid="enviar-resena">{pend ? "Enviando…" : resena ? "Guardar cambios" : "Publicar reseña"}</Boton>
    </form>
  );
}

/** Respuesta del profesional a una reseña (editable 24 h) + denuncia con motivo. */
export function PanelResenaPro({ resenaId, respuesta, puedeResponder, puedeDenunciar }: { resenaId: string; respuesta: string | null; puedeResponder: boolean; puedeDenunciar: boolean }) {
  const [e, enviar, pend] = useActionState<EstadoRes, FormData>(responderResena, undefined);
  const [d, denunciar, pendD] = useActionState<EstadoRes, FormData>(denunciarResena, undefined);
  const [texto, setTexto] = useState(respuesta ?? "");
  const [motivo, setMotivo] = useState("");
  const [detalle, setDetalle] = useState("");
  const [abierto, setAbierto] = useState(false);
  return (
    <div className="mt-3 space-y-3">
      {puedeResponder ? (
        <form action={enviar} className="space-y-2">
          <input type="hidden" name="resena_id" value={resenaId} />
          <label className="block text-sm font-medium text-slate-700" htmlFor={`resp-${resenaId}`}>{respuesta ? "Tu respuesta (editable por 24 horas)" : "Responder públicamente"}</label>
          <textarea id={`resp-${resenaId}`} name="texto" rows={3} maxLength={1500} value={texto} onChange={(ev) => setTexto(ev.target.value)} className={area} placeholder="Agradecé y respondé con respeto, sin teléfonos ni enlaces." data-testid={`respuesta-${resenaId}`} />
          {e?.campos?.texto ? <p className="text-sm text-red-600">{e.campos.texto[0]}</p> : null}
          {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
          {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
          <Boton type="submit" disabled={pend} data-testid={`responder-${resenaId}`}>{pend ? "Publicando…" : respuesta ? "Guardar respuesta" : "Publicar respuesta"}</Boton>
        </form>
      ) : respuesta ? <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700"><b>Tu respuesta:</b> {respuesta}</p> : null}
      {puedeDenunciar ? (
        <div>
          {!abierto ? <button type="button" onClick={() => setAbierto(true)} data-testid={`abrir-denuncia-${resenaId}`} className="text-sm font-semibold text-red-700 underline">Denunciar esta reseña</button> : (
            <form action={denunciar} className="space-y-2 rounded-xl border border-red-200 p-3">
              <input type="hidden" name="resena_id" value={resenaId} />
              <p className="text-xs text-slate-600">El equipo de Arburt revisa cada denuncia. Una reseña no se oculta por ser negativa, solo si incumple las reglas.</p>
              <select name="motivo" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} aria-label="Motivo de la denuncia" data-testid={`motivo-denuncia-${resenaId}`} className="block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base">
                <option value="">Elegí un motivo…</option>
                {Object.entries(MOTIVOS_DENUNCIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              {d?.campos?.motivo ? <p className="text-sm text-red-600">{d.campos.motivo[0]}</p> : null}
              <textarea name="detalle" rows={2} maxLength={500} value={detalle} onChange={(ev) => setDetalle(ev.target.value)} placeholder="Detalle (opcional)" className={area} />
              {d?.error ? <Aviso tipo="error">{d.error}</Aviso> : null}
              {d?.exito ? <Aviso tipo="exito">{d.exito}</Aviso> : null}
              <button type="submit" disabled={pendD} data-testid={`enviar-denuncia-${resenaId}`} className="h-11 w-full rounded-lg border border-red-200 font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">{pendD ? "Enviando…" : "Enviar denuncia"}</button>
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}
