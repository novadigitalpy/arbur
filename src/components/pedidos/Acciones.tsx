"use client";

import { useState, useTransition } from "react";
import { aceptarCotizacion } from "@/app/(cliente)/cliente/acciones";
import { enviarCotizacion, estimarComision, type EstadoCotizar } from "@/app/(profesional)/pro/pedidos-acciones";
import { useActionState } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { formatoGs } from "@/lib/dinero";

export function BotonAceptar({ pedidoId, cotizacionId }: { pedidoId: string; cotizacionId: string }) {
  const [pend, ir] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div>
      <button type="button" disabled={pend} data-testid={`aceptar-${cotizacionId}`}
        onClick={() => ir(async () => { const r = await aceptarCotizacion(pedidoId, cotizacionId); setError(r?.error ?? null); })}
        className="h-12 w-full rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro disabled:opacity-60">
        {pend ? "Aceptando…" : "Aceptar esta cotización"}
      </button>
      {error ? <p role="alert" className="mt-2 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}

/** Formulario de cotización con la comisión estimada en vivo. */
export function FormularioCotizar({ pedidoId, servicioId, saldoGs }: { pedidoId: string; servicioId: string; saldoGs: number }) {
  const [e, accion, pend] = useActionState<EstadoCotizar, FormData>(enviarCotizacion.bind(null, pedidoId), undefined);
  const [est, setEst] = useState<{ porcentaje: number; comision_gs: number } | null>(null);
  // Controlados: React 19 reinicia el formulario tras cada acción y se borraba lo escrito si había un error.
  const [monto, setMonto] = useState("");
  const [mensaje, setMensaje] = useState("");
  async function alCambiar(valor: string) {
    setMonto(valor);
    const n = Number(valor.replace(/[.\s]/g, ""));
    setEst(Number.isFinite(n) && n > 0 ? await estimarComision(servicioId, n) : null);
  }
  const falta = est ? est.comision_gs > saldoGs : false;
  if (e?.exito) return <Aviso tipo="exito">{e.exito}</Aviso>;
  return (
    <form action={accion} className="space-y-4" noValidate>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <div className="space-y-1.5">
        <label htmlFor="monto_gs" className="block text-sm font-medium text-slate-700">Tu precio por el trabajo (Gs.)</label>
        <input id="monto_gs" name="monto_gs" inputMode="numeric" placeholder="200000" required value={monto} onChange={(ev) => alCambiar(ev.target.value)}
          className="block h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-marca focus:ring-2 focus:ring-marca/20" />
        {e?.campos?.monto_gs ? <p className="text-sm text-red-600">{e.campos.monto_gs[0]}</p> : null}
        {est ? (
          <p className={`text-sm ${falta ? "text-red-700" : "text-slate-600"}`}>
            Si el cliente acepta, se te retiene una comisión de <b>{formatoGs(est.comision_gs)}</b> ({est.porcentaje}%). Tu saldo: {formatoGs(saldoGs)}.
            {falta ? " No te alcanza: recargá saldo para poder cotizar." : ""}
          </p>
        ) : <p className="text-xs text-slate-500">Tu saldo: {formatoGs(saldoGs)}. La comisión se retiene solo si el cliente acepta.</p>}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="mensaje" className="block text-sm font-medium text-slate-700">Mensaje para el cliente (opcional)</label>
        <textarea id="mensaje" name="mensaje" rows={3} maxLength={1000} value={mensaje} onChange={(ev) => setMensaje(ev.target.value)} placeholder="Qué incluye, tiempos, materiales…"
          className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-marca focus:ring-2 focus:ring-marca/20" />
        <p className="text-xs text-slate-500">No pongas teléfonos ni enlaces: el contacto se libera al aceptar.</p>
      </div>
      <Boton type="submit" disabled={pend || falta}>{pend ? "Enviando…" : "Enviar cotización"}</Boton>
    </form>
  );
}
