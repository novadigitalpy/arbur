"use client";

import { useActionState, useState, useTransition } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { archivarAuditoria, atenderSolicitud, chequearAhora } from "@/app/(admin)/admin/operacion-acciones";
import type { EstadoFin } from "@/app/(admin)/admin/finanzas-acciones";

export function AtenderSolicitud({ id }: { id: string }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(atenderSolicitud.bind(null, id), undefined);
  const [nota, setNota] = useState("");
  return (
    <form action={accion} className="mt-3 space-y-2">
      <textarea name="nota" rows={3} maxLength={1000} value={nota} onChange={(ev) => setNota(ev.target.value)} placeholder="Qué se hizo y qué se conserva por obligación legal" aria-label="Nota" data-testid={`nota-${id}`} className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-base" />
      {e?.campos?.nota ? <p className="text-sm text-red-600">{e.campos.nota[0]}</p> : null}
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <Boton type="submit" disabled={pend} data-testid={`atender-${id}`}>{pend ? "Guardando…" : "Marcar como atendida"}</Boton>
    </form>
  );
}

/** Botón que ejecuta una acción del servidor y muestra el resultado (se conserva aunque la página se refresque). */
export function BotonOperacion({ etiqueta, accion, testid }: { etiqueta: string; accion: () => Promise<EstadoFin>; testid: string }) {
  const [pend, ir] = useTransition();
  const [r, setR] = useState<EstadoFin>(undefined);
  return (
    <div className="space-y-2">
      <button type="button" disabled={pend} data-testid={testid} onClick={() => ir(async () => setR(await accion()))} className="h-11 w-full rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">{pend ? "Trabajando…" : etiqueta}</button>
      {r?.error ? <Aviso tipo="error">{r.error}</Aviso> : null}
      {r?.exito ? <Aviso tipo="exito">{r.exito}</Aviso> : null}
    </div>
  );
}
export const ChequearAhora = () => <BotonOperacion etiqueta="Chequear ahora" accion={chequearAhora} testid="chequear-ahora" />;
export const ArchivarAuditoria = () => <BotonOperacion etiqueta="Archivar auditoría de más de 2 años" accion={archivarAuditoria} testid="archivar-auditoria" />;
