"use client";

import { useActionState, useState } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { solicitarBaja, type EstadoPriv } from "@/app/cuenta/privacidad/acciones";

export function FormularioBaja() {
  const [e, accion, pend] = useActionState<EstadoPriv, FormData>(solicitarBaja, undefined);
  const [motivo, setMotivo] = useState("");
  return (
    <form action={accion} className="space-y-2" data-testid="form-baja">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <label htmlFor="motivo-baja" className="block text-sm font-medium text-slate-700">Motivo (opcional)</label>
      <textarea id="motivo-baja" name="motivo" rows={3} maxLength={500} value={motivo} onChange={(ev) => setMotivo(ev.target.value)} className="block w-full rounded-xl border border-slate-300 px-4 py-3 text-base" data-testid="motivo-baja" />
      <Boton type="submit" variante="secundario" disabled={pend} data-testid="pedir-baja">{pend ? "Enviando…" : "Pedir la baja"}</Boton>
    </form>
  );
}
