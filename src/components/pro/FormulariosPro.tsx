"use client";

import { useActionState, useState, useTransition } from "react";
import { Aviso, Boton, Campo } from "@/components/ui/campos";
import { agregarServicio, borrarDocumento, borrarFotoTrabajo, borrarServicio, cambiarServicio, enviarVerificacion, guardarDatos, guardarZonas, type EstadoPro } from "@/app/(profesional)/pro/acciones";

const area = "block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-marca focus:ring-2 focus:ring-marca/20";

export function FormularioDatos({ inicial }: { inicial: { nombre_publico: string; descripcion: string; anios: string; telefono: string } }) {
  const [e, accion, pend] = useActionState<EstadoPro, FormData>(guardarDatos, undefined);
  const v = e?.valores ?? inicial;
  return (
    <form action={accion} className="space-y-4" noValidate>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <Campo etiqueta="Nombre con el que te ven los clientes" name="nombre_publico" defaultValue={v.nombre_publico} errores={e?.campos?.nombre_publico} required />
      <div className="space-y-1.5">
        <label htmlFor="descripcion" className="block text-sm font-medium text-slate-700">Contá quién sos y qué hacés</label>
        <textarea id="descripcion" name="descripcion" rows={5} maxLength={2000} defaultValue={v.descripcion} required className={area} aria-invalid={!!e?.campos?.descripcion} />
        {e?.campos?.descripcion ? <p className="text-sm text-red-600">{e.campos.descripcion[0]}</p> : <p className="text-xs text-slate-500">Mínimo 20 caracteres. No pongas teléfonos ni enlaces: el contacto se libera al aceptar un trabajo.</p>}
      </div>
      <Campo etiqueta="Años de experiencia (opcional)" name="anios_experiencia" inputMode="numeric" defaultValue={v.anios} errores={e?.campos?.anios_experiencia} />
      <Campo etiqueta="Tu teléfono (no se muestra públicamente)" name="telefono" type="tel" autoComplete="tel" defaultValue={v.telefono} errores={e?.campos?.telefono} required />
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Guardar"}</Boton>
    </form>
  );
}

export function FormularioServicio({ servicios }: { servicios: { id: string; nombre: string; categoria: string }[] }) {
  const [e, accion, pend] = useActionState<EstadoPro, FormData>(agregarServicio, undefined);
  const grupos = [...new Set(servicios.map((s) => s.categoria))];
  // Controlados: React 19 reinicia el formulario tras cada acción y el <select> volvía a "Elegí uno…".
  const [servicioId, setServicioId] = useState("");
  const [unidad, setUnidad] = useState("por trabajo");
  return (
    <form action={accion} className="space-y-4" noValidate key={e?.exito ? "ok" : "form"}>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <div className="space-y-1.5">
        <label htmlFor="servicio_id" className="block text-sm font-medium text-slate-700">Tipo de servicio</label>
        <select id="servicio_id" name="servicio_id" required value={servicioId} onChange={(ev) => setServicioId(ev.target.value)} className="block h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
          <option value="" disabled>Elegí uno…</option>
          {grupos.map((g) => <optgroup key={g} label={g}>{servicios.filter((s) => s.categoria === g).map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</optgroup>)}
        </select>
        {e?.campos?.servicio_id ? <p className="text-sm text-red-600">Elegí un tipo de servicio.</p> : null}
      </div>
      <Campo etiqueta="Título (cómo lo ven los clientes)" name="titulo" maxLength={80} errores={e?.campos?.titulo} required />
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Precio desde (Gs.)" name="precio_desde_gs" inputMode="numeric" placeholder="150000" errores={e?.campos?.precio_desde_gs} />
        <div className="space-y-1.5">
          <label htmlFor="unidad" className="block text-sm font-medium text-slate-700">Se cobra</label>
          <select id="unidad" name="unidad" value={unidad} onChange={(ev) => setUnidad(ev.target.value)} className="block h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
            {["por trabajo", "por hora", "por día", "por m²"].map((u) => <option key={u}>{u}</option>)}
          </select>
        </div>
      </div>
      <div className="space-y-1.5">
        <label htmlFor="sdesc" className="block text-sm font-medium text-slate-700">Detalle (opcional)</label>
        <textarea id="sdesc" name="descripcion" rows={3} maxLength={1000} className={area} />
      </div>
      <Boton type="submit" disabled={pend}>{pend ? "Agregando…" : "Agregar servicio"}</Boton>
    </form>
  );
}

export function FormularioZonas({ departamentos, elegidas }: { departamentos: { nombre: string; ciudades: { id: string; nombre: string }[] }[]; elegidas: string[] }) {
  const [e, accion, pend] = useActionState<EstadoPro, FormData>(guardarZonas, undefined);
  return (
    <form action={accion} className="space-y-4">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      {departamentos.map((d) => (
        <fieldset key={d.nombre} className="rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold text-slate-800">{d.nombre}</legend>
          <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {d.ciudades.map((c) => (
              <label key={c.id} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-2 text-base hover:bg-slate-50">
                <input type="checkbox" name="ciudad" value={c.id} defaultChecked={elegidas.includes(c.id)} className="h-5 w-5 accent-[#6D28D9]" />
                {c.nombre}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Guardar zonas"}</Boton>
    </form>
  );
}

/** Botón chico que ejecuta una server action con un id (activar/desactivar/borrar). */
export function BotonAccion({ id, accion, texto, peligro }: { id: string; accion: "activar" | "desactivar" | "borrarServicio" | "borrarFoto" | "borrarDoc"; texto: string; peligro?: boolean }) {
  const [pend, iniciar] = useTransition();
  const ir = () => iniciar(async () => {
    if (accion === "activar") await cambiarServicio(id, true);
    else if (accion === "desactivar") await cambiarServicio(id, false);
    else if (accion === "borrarServicio") await borrarServicio(id);
    else if (accion === "borrarFoto") await borrarFotoTrabajo(id);
    else await borrarDocumento(id);
  });
  return (
    <button type="button" onClick={ir} disabled={pend}
      className={`h-10 rounded-lg border px-3 text-sm font-semibold disabled:opacity-60 ${peligro ? "border-red-200 text-red-700 hover:bg-red-50" : "border-slate-300 text-slate-700 hover:bg-slate-50"}`}>
      {pend ? "…" : texto}
    </button>
  );
}

export function BotonEnviarVerificacion({ deshabilitado }: { deshabilitado?: boolean }) {
  const [e, accion, pend] = useActionState<EstadoPro, FormData>(async () => enviarVerificacion(), undefined);
  return (
    <form action={accion} className="space-y-3">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <Boton type="submit" disabled={pend || deshabilitado}>{pend ? "Enviando…" : "Enviar para revisión"}</Boton>
    </form>
  );
}
