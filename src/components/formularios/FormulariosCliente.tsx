"use client";

import { useActionState, useState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui/campos";
import { agregarDireccion, completarTelefono, guardarPerfil, type EstadoCliente } from "@/app/(cliente)/cliente/acciones";

export function FormularioPerfil({ inicial }: { inicial: { nombre: string; apellido: string; telefono: string } }) {
  const [e, accion, pend] = useActionState<EstadoCliente, FormData>(guardarPerfil, undefined);
  const v = e?.valores ?? inicial;
  return (
    <form action={accion} className="space-y-4" noValidate>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Nombre" name="nombre" autoComplete="given-name" defaultValue={v.nombre} errores={e?.campos?.nombre} required />
        <Campo etiqueta="Apellido" name="apellido" autoComplete="family-name" defaultValue={v.apellido} errores={e?.campos?.apellido} required />
      </div>
      <Campo etiqueta="Teléfono" name="telefono" type="tel" autoComplete="tel" defaultValue={v.telefono} errores={e?.campos?.telefono} required />
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Guardar"}</Boton>
    </form>
  );
}

export function FormularioTelefono({ next }: { next: string }) {
  const [e, accion, pend] = useActionState<EstadoCliente, FormData>(completarTelefono, undefined);
  return (
    <form action={accion} className="space-y-4" noValidate>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <input type="hidden" name="next" value={next} />
      <Campo etiqueta="Tu teléfono" name="telefono" type="tel" autoComplete="tel" placeholder="0981 123 456" defaultValue={e?.valores?.telefono} errores={e?.campos?.telefono} required />
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Continuar"}</Boton>
    </form>
  );
}

export function FormularioDireccion({ ciudades }: { ciudades: { id: string; nombre: string }[] }) {
  const [e, accion, pend] = useActionState<EstadoCliente, FormData>(agregarDireccion, undefined);
  const [ciudad, setCiudad] = useState(""); // controlado: React 19 reinicia el formulario tras cada acción
  return (
    <form action={accion} className="space-y-4" noValidate key={e?.exito ? "ok" : "f"}>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <Campo etiqueta="Nombre (ej.: Casa, Oficina)" name="alias" defaultValue="Casa" errores={e?.campos?.alias} required />
      <div className="space-y-1.5">
        <label htmlFor="ciudad_id" className="block text-sm font-medium text-slate-700">Ciudad</label>
        <select id="ciudad_id" name="ciudad_id" required value={ciudad} onChange={(ev) => setCiudad(ev.target.value)} className="block h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
          <option value="" disabled>Elegí tu ciudad…</option>
          {ciudades.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
        {e?.campos?.ciudad_id ? <p className="text-sm text-red-600">Elegí tu ciudad.</p> : null}
      </div>
      <Campo etiqueta="Calle y número" name="calle" autoComplete="street-address" errores={e?.campos?.calle} required />
      <Campo etiqueta="Referencia (opcional)" name="referencia" placeholder="Portón verde, frente a la plaza…" errores={e?.campos?.referencia} />
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Guardar dirección"}</Boton>
    </form>
  );
}
