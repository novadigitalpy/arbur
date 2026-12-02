"use client";

import { useActionState } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { crearInvitacion, resolverVerificacion, suspenderProfesional, type EstadoAdmin } from "@/app/(admin)/admin/acciones";

const area = "block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-marca focus:ring-2 focus:ring-marca/20";

export function FormularioResolver({ id }: { id: string }) {
  const [e, accion, pend] = useActionState<EstadoAdmin, FormData>(resolverVerificacion.bind(null, id), undefined);
  return (
    <form action={accion} className="space-y-3">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <label className="block text-sm font-medium text-slate-700">Motivo (obligatorio solo si rechazás)
        <textarea name="motivo" rows={3} maxLength={500} className={`${area} mt-1`} placeholder="Ej.: La foto de la cédula está borrosa." />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button name="decision" value="aprobar" disabled={pend} className="h-12 rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">Aprobar</button>
        <button name="decision" value="rechazar" disabled={pend} className="h-12 rounded-xl bg-red-600 font-semibold text-white hover:bg-red-700 disabled:opacity-60">Rechazar</button>
      </div>
    </form>
  );
}

export function FormularioSuspender({ id, suspendido }: { id: string; suspendido: boolean }) {
  const [e, accion, pend] = useActionState<EstadoAdmin, FormData>(suspenderProfesional.bind(null, id, !suspendido), undefined);
  return (
    <form action={accion} className="space-y-3">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      {!suspendido ? <textarea name="motivo" rows={2} maxLength={500} required className={area} placeholder="Motivo de la suspensión" aria-label="Motivo de la suspensión" /> : null}
      <Boton type="submit" disabled={pend} variante={suspendido ? "primario" : "secundario"}>{suspendido ? "Reactivar perfil" : "Suspender perfil"}</Boton>
    </form>
  );
}

export function FormularioInvitacion({ ciudades, categorias }: { ciudades: { slug: string; nombre: string }[]; categorias: { slug: string; nombre: string }[] }) {
  const [e, accion, pend] = useActionState<EstadoAdmin, FormData>(crearInvitacion, undefined);
  const sel = "block h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base";
  return (
    <form action={accion} className="space-y-3">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito} Código: <b>{e.codigo}</b></Aviso> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">Ciudad (opcional)
          <select name="ciudad" defaultValue="" className={`${sel} mt-1`}><option value="">Cualquiera</option>{ciudades.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}</select>
        </label>
        <label className="text-sm font-medium text-slate-700">Categoría (opcional)
          <select name="categoria" defaultValue="" className={`${sel} mt-1`}><option value="">Cualquiera</option>{categorias.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}</select>
        </label>
        <label className="text-sm font-medium text-slate-700">Cuántas personas pueden usarla
          <input name="usos" type="number" min={1} max={1000} defaultValue={1} className={`${sel} mt-1`} />
        </label>
        <label className="text-sm font-medium text-slate-700">Nota interna
          <input name="nota" maxLength={200} className={`${sel} mt-1`} placeholder="Ej.: Primeros 3 de CDE" />
        </label>
      </div>
      <Boton type="submit" disabled={pend}>{pend ? "Creando…" : "Crear invitación"}</Boton>
    </form>
  );
}
