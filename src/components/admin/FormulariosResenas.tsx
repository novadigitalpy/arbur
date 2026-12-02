"use client";

import { useActionState, useState, useTransition } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { escribirEnReclamo, moderarResena, resolverDenuncia, resolverReclamo, tomarReclamo } from "@/app/(admin)/admin/resenas-acciones";
import type { EstadoFin } from "@/app/(admin)/admin/finanzas-acciones";
import { RESULTADOS_RECLAMO } from "@/lib/validacion/resenas";

const area = "block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base";

/** Ocultar (con motivo obligatorio) o volver a mostrar una reseña. */
export function ModerarResena({ id, visible }: { id: string; visible: boolean }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(moderarResena.bind(null, id, visible), undefined);
  const [motivo, setMotivo] = useState("");
  return (
    <form action={accion} className="mt-2 space-y-2">
      {visible ? <input name="motivo" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} maxLength={300} placeholder="Motivo para ocultarla (lo ve el profesional)" aria-label="Motivo" data-testid={`motivo-ocultar-${id}`} className="block h-11 w-full rounded-lg border border-slate-300 px-3 text-sm" /> : null}
      {e?.campos?.motivo ? <p className="text-sm text-red-600">{e.campos.motivo[0]}</p> : null}
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <button type="submit" disabled={pend} data-testid={`${visible ? "ocultar" : "mostrar"}-${id}`}
        className={`h-11 w-full rounded-lg border px-4 text-sm font-semibold disabled:opacity-60 ${visible ? "border-red-200 text-red-700 hover:bg-red-50" : "border-slate-300 text-slate-800 hover:bg-slate-50"}`}>
        {visible ? "Ocultar reseña" : "Volver a mostrar"}
      </button>
    </form>
  );
}

export function ResolverDenuncia({ id }: { id: string }) {
  const [ocultar, setOcultar] = useState<boolean | null>(null);
  const [e, accion, pend] = useActionState<EstadoFin, FormData>((prev, fd) => resolverDenuncia(id, ocultar === true, prev, fd), undefined);
  const [motivo, setMotivo] = useState("");
  return (
    <form action={accion} className="mt-2 space-y-2">
      <input name="motivo" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} maxLength={300} placeholder="Explicá la decisión (la ve el profesional)" aria-label="Decisión" data-testid={`motivo-denuncia-${id}`} className="block h-11 w-full rounded-lg border border-slate-300 px-3 text-sm" />
      {e?.campos?.motivo ? <p className="text-sm text-red-600">{e.campos.motivo[0]}</p> : null}
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <div className="flex gap-2">
        <button type="submit" onClick={() => setOcultar(true)} disabled={pend} data-testid={`ocultar-denuncia-${id}`} className="h-11 flex-1 rounded-lg border border-red-200 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">Ocultar la reseña</button>
        <button type="submit" onClick={() => setOcultar(false)} disabled={pend} data-testid={`mantener-denuncia-${id}`} className="h-11 flex-1 rounded-lg border border-slate-300 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">Mantenerla</button>
      </div>
    </form>
  );
}

export function BotonTomarReclamo({ id }: { id: string }) {
  const [pend, ir] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div>
      <button type="button" disabled={pend} data-testid="tomar-reclamo" onClick={() => ir(async () => { const r = await tomarReclamo(id); setMsg(r?.error ?? null); })}
        className="h-12 w-full rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro disabled:opacity-60">{pend ? "Tomando…" : "Tomar este reclamo"}</button>
      {msg ? <p role="alert" className="mt-2 text-sm text-red-600">{msg}</p> : null}
    </div>
  );
}

export function ResolverReclamo({ id, resultados }: { id: string; resultados: (keyof typeof RESULTADOS_RECLAMO)[] }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(resolverReclamo.bind(null, id), undefined);
  const [resultado, setResultado] = useState("");
  const [texto, setTexto] = useState("");
  return (
    <form action={accion} className="space-y-3" data-testid="form-resolver-reclamo">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">¿Cómo se resuelve?</legend>
        {resultados.map((k) => (
          <label key={k} className="flex min-h-11 items-start gap-3 rounded-lg border border-slate-200 p-3 text-sm">
            <input type="radio" name="resultado" value={k} checked={resultado === k} onChange={() => setResultado(k)} data-testid={`resultado-${k}`} className="mt-1 h-4 w-4" />
            <span>{RESULTADOS_RECLAMO[k]}</span>
          </label>
        ))}
        {e?.campos?.resultado ? <p className="text-sm text-red-600">{e.campos.resultado[0]}</p> : null}
      </fieldset>
      <div className="space-y-1">
        <label htmlFor="resolucion" className="block text-sm font-medium text-slate-700">Explicación (la ven el cliente y el profesional)</label>
        <textarea id="resolucion" name="resolucion" rows={4} maxLength={1000} value={texto} onChange={(ev) => setTexto(ev.target.value)} data-testid="texto-resolucion" className={area} />
        {e?.campos?.resolucion ? <p className="text-sm text-red-600">{e.campos.resolucion[0]}</p> : null}
      </div>
      <Boton type="submit" disabled={pend} data-testid="resolver-reclamo">{pend ? "Resolviendo…" : "Resolver reclamo"}</Boton>
    </form>
  );
}

export function EscribirEnReclamo({ id }: { id: string }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(escribirEnReclamo.bind(null, id), undefined);
  const [texto, setTexto] = useState("");
  return (
    <form action={accion} className="space-y-2">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <label htmlFor="cuerpo-admin" className="block text-sm font-medium text-slate-700">Escribir a las dos partes</label>
      <textarea id="cuerpo-admin" name="cuerpo" rows={3} maxLength={2000} value={texto} onChange={(ev) => setTexto(ev.target.value)} data-testid="mensaje-admin" className={area} />
      {e?.campos?.cuerpo ? <p className="text-sm text-red-600">{e.campos.cuerpo[0]}</p> : null}
      <Boton type="submit" variante="secundario" disabled={pend} data-testid="enviar-mensaje-admin">{pend ? "Enviando…" : "Enviar mensaje"}</Boton>
    </form>
  );
}
