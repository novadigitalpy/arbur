"use client";

import { useActionState, useState } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { crearInvitacion, enviarAvisoMasivo, generarSecretoDespachador, guardarConfiguracion, guardarPlantilla, moderarMensaje, resolverVerificacion, suspenderProfesional, type EstadoAdmin } from "@/app/(admin)/admin/acciones";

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

// ---------- M5 ----------

export function FormularioPlantilla({ p }: { p: { tipo: string; nombre: string; titulo: string | null; cuerpo: string | null; activa: boolean; canal_push: boolean; canal_email: boolean } }) {
  const [e, accion, pend] = useActionState<EstadoAdmin, FormData>(guardarPlantilla.bind(null, p.tipo), undefined);
  return (
    <form action={accion} className="space-y-2 rounded-xl border border-slate-200 p-3">
      <p className="font-semibold text-slate-900">{p.nombre} <span className="font-mono text-xs font-normal text-slate-400">{p.tipo}</span></p>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <label className="block text-xs font-medium text-slate-600">Título
        <input name="titulo" defaultValue={p.titulo ?? ""} maxLength={120} disabled={p.tipo === "aviso_admin"} className="mt-0.5 block h-11 w-full rounded-lg border border-slate-300 px-3 text-base disabled:bg-slate-50" />
      </label>
      <label className="block text-xs font-medium text-slate-600">Texto <span className="font-normal">(usá {"{detalle}"} para el dato variable, ej.: el servicio)</span>
        <input name="cuerpo" defaultValue={p.cuerpo ?? ""} maxLength={500} disabled={p.tipo === "aviso_admin"} className="mt-0.5 block h-11 w-full rounded-lg border border-slate-300 px-3 text-base disabled:bg-slate-50" />
      </label>
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <label className="flex min-h-10 items-center gap-2"><input type="checkbox" name="activa" defaultChecked={p.activa} className="h-5 w-5 accent-[#6D28D9]" />Activo</label>
        <label className="flex min-h-10 items-center gap-2"><input type="checkbox" name="push" defaultChecked={p.canal_push} className="h-5 w-5 accent-[#6D28D9]" />Push</label>
        <label className="flex min-h-10 items-center gap-2"><input type="checkbox" name="email" defaultChecked={p.canal_email} className="h-5 w-5 accent-[#6D28D9]" />Correo</label>
        <button type="submit" disabled={pend} className="ml-auto h-10 rounded-lg bg-marca px-4 font-semibold text-white hover:bg-marca-oscuro disabled:opacity-60">{pend ? "…" : "Guardar"}</button>
      </div>
    </form>
  );
}

export function FormularioAvisoMasivo({ ciudades }: { ciudades: { slug: string; nombre: string }[] }) {
  const [e, accion, pend] = useActionState<EstadoAdmin, FormData>(enviarAvisoMasivo, undefined);
  const sel = "mt-1 block h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base";
  const [audiencia, setAudiencia] = useState("profesionales");
  const [ciudad, setCiudad] = useState("");
  return (
    <form action={accion} className="space-y-3">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <label className="block text-sm font-medium text-slate-700">Título<input name="titulo" required maxLength={120} className={sel} /></label>
      <label className="block text-sm font-medium text-slate-700">Texto (opcional)<textarea name="cuerpo" rows={2} maxLength={500} className={`${sel} h-auto py-3`} /></label>
      <label className="block text-sm font-medium text-slate-700">Enlace interno (opcional)<input name="url" placeholder="/servicios" className={sel} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">A quiénes
          <select name="audiencia" value={audiencia} onChange={(ev) => setAudiencia(ev.target.value)} className={sel}><option value="profesionales">Profesionales</option><option value="clientes">Clientes</option><option value="todos">Todos</option></select>
        </label>
        <label className="block text-sm font-medium text-slate-700">Ciudad (opcional)
          <select name="ciudad" value={ciudad} onChange={(ev) => setCiudad(ev.target.value)} className={sel}><option value="">Todo el país</option>{ciudades.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}</select>
        </label>
      </div>
      <Boton type="submit" disabled={pend}>{pend ? "Enviando…" : "Enviar aviso"}</Boton>
    </form>
  );
}

export function GenerarSecreto() {
  const [e, accion, pend] = useActionState<EstadoAdmin, FormData>(async () => generarSecretoDespachador(), undefined);
  return (
    <form action={accion} className="space-y-2">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.codigo ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">{e.exito}</p>
          <p className="mt-1">Guardala como variable <code>DESPACHADOR_SECRETO</code> en el hosting:</p>
          <p className="mt-1 break-all rounded bg-white p-2 font-mono text-xs" data-testid="secreto">{e.codigo}</p>
        </div>
      ) : null}
      <button type="submit" disabled={pend} className="h-11 rounded-xl border border-slate-300 px-4 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">{pend ? "Generando…" : "Generar clave nueva del despachador"}</button>
    </form>
  );
}

export function FormularioModerar({ id, oculto }: { id: string; oculto: boolean }) {
  const [e, accion, pend] = useActionState<EstadoAdmin, FormData>(moderarMensaje.bind(null, id, !oculto), undefined);
  return (
    <form action={accion} className="mt-2 flex flex-wrap items-center gap-2">
      {!oculto ? <input name="motivo" required maxLength={300} placeholder="Motivo para ocultar" aria-label="Motivo" className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" /> : null}
      <button type="submit" disabled={pend} className={`h-10 rounded-lg px-3 text-sm font-semibold disabled:opacity-60 ${oculto ? "border border-slate-300 text-slate-800 hover:bg-slate-50" : "border border-red-200 text-red-700 hover:bg-red-50"}`}>{oculto ? "Mostrar de nuevo" : "Ocultar"}</button>
      {e?.error ? <span role="alert" className="w-full text-xs text-red-600">{e.error}</span> : null}
    </form>
  );
}

export function FormularioConfig({ clave, valor, descripcion }: { clave: string; valor: unknown; descripcion: string | null }) {
  const [e, accion, pend] = useActionState<EstadoAdmin, FormData>(guardarConfiguracion.bind(null, clave), undefined);
  return (
    <form action={accion} className="rounded-xl border border-slate-200 p-3">
      <p className="font-mono text-xs text-slate-500">{clave}</p>
      {descripcion ? <p className="text-sm text-slate-700">{descripcion}</p> : null}
      <div className="mt-2 flex gap-2">
        <input name="valor" defaultValue={JSON.stringify(valor)} aria-label={clave} className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 font-mono text-sm" />
        <button type="submit" disabled={pend} className="h-11 rounded-lg bg-marca px-4 font-semibold text-white hover:bg-marca-oscuro disabled:opacity-60">{pend ? "…" : "Guardar"}</button>
      </div>
      {e?.error ? <p role="alert" className="mt-1 text-xs text-red-600">{e.error}</p> : null}
      {e?.exito ? <p role="status" className="mt-1 text-xs text-emerald-700">{e.exito}</p> : null}
    </form>
  );
}
