"use client";

import { useActionState, useRef, useState } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { crearPedido, type EstadoCliente } from "@/app/(cliente)/cliente/acciones";
import { subirArchivo } from "@/lib/archivos";
import { createClient } from "@/lib/supabase/client";

const sel = "block h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900";
type Foto = { path: string; vista: string };

export function FormularioPedido(props: {
  servicios: { id: string; nombre: string; categoria: string }[];
  direcciones: { id: string; texto: string; principal: boolean }[];
  servicioInicial?: string;
  modo: "abierto" | "directo";
  profesionalSlug?: string;
}) {
  const [e, accion, pend] = useActionState<EstadoCliente, FormData>(crearPedido, undefined);
  // Controlados: React 19 reinicia el formulario tras cada acción y los <select> volvían a "Elegí…".
  const [servicio, setServicio] = useState(props.servicioInicial ?? "");
  const [direccion, setDireccion] = useState(props.direcciones.find((d) => d.principal)?.id ?? "");
  const [descripcion, setDescripcion] = useState("");
  const [fecha, setFecha] = useState("");
  const [franja, setFranja] = useState("cualquiera");
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [subiendo, setSubiendo] = useState(false);
  const [errFoto, setErrFoto] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const grupos = [...new Set(props.servicios.map((s) => s.categoria))];
  const hoy = new Date().toISOString().slice(0, 10);

  async function alElegir(ev: React.ChangeEvent<HTMLInputElement>) {
    const archivos = [...(ev.target.files ?? [])];
    ev.target.value = "";
    setErrFoto(null);
    for (const archivo of archivos) {
      if (fotos.length >= 8) { setErrFoto("Máximo 8 fotos."); break; }
      setSubiendo(true);
      try {
        const path = await subirArchivo({ bucket: "pedidos-adjuntos", prefijo: "pedido", archivo, maxLado: 1600 });
        setFotos((f) => [...f, { path, vista: URL.createObjectURL(archivo) }]);
      } catch (err) { setErrFoto(err instanceof Error ? err.message : "No pudimos subir la foto."); }
      finally { setSubiendo(false); }
    }
  }
  async function quitar(f: Foto) {
    setFotos((x) => x.filter((y) => y.path !== f.path));
    await createClient().storage.from("pedidos-adjuntos").remove([f.path]);
  }
  const err = (c: string) => e?.campos?.[c]?.[0];

  return (
    <form action={accion} className="space-y-5" noValidate>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <input type="hidden" name="modo" value={props.modo} />
      {props.profesionalSlug ? <input type="hidden" name="profesional_slug" value={props.profesionalSlug} /> : null}
      {fotos.map((f) => <input key={f.path} type="hidden" name="fotos" value={f.path} />)}

      <div className="space-y-1.5">
        <label htmlFor="servicio_id" className="block text-sm font-medium text-slate-700">¿Qué necesitás?</label>
        <select id="servicio_id" name="servicio_id" required value={servicio} onChange={(ev) => setServicio(ev.target.value)} className={sel}>
          <option value="" disabled>Elegí un servicio…</option>
          {grupos.map((g) => <optgroup key={g} label={g}>{props.servicios.filter((s) => s.categoria === g).map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}</optgroup>)}
        </select>
        {err("servicio_id") ? <p className="text-sm text-red-600">Elegí un servicio.</p> : null}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="descripcion" className="block text-sm font-medium text-slate-700">Contanos qué hay que hacer</label>
        <textarea id="descripcion" name="descripcion" rows={5} maxLength={3000} required value={descripcion} onChange={(ev) => setDescripcion(ev.target.value)} aria-invalid={!!err("descripcion")}
          className="block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-marca focus:ring-2 focus:ring-marca/20" />
        {err("descripcion") ? <p className="text-sm text-red-600">{err("descripcion")}</p> : <p className="text-xs text-slate-500">Cuanto más detalle, mejores cotizaciones. No pongas teléfonos ni enlaces: se comparten al aceptar una cotización.</p>}
      </div>

      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-slate-700">Fotos (opcional, hasta 8)</span>
        <input ref={ref} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Agregar fotos" data-testid="subir-pedido" onChange={alElegir} />
        <button type="button" disabled={subiendo || fotos.length >= 8} onClick={() => ref.current?.click()}
          className="inline-flex h-12 w-full items-center justify-center rounded-xl border-2 border-dashed border-marca/50 bg-marca-tinte px-4 font-semibold text-marca-oscuro disabled:opacity-60 sm:w-auto">
          {subiendo ? "Subiendo…" : "📷 Agregar fotos"}
        </button>
        <p className="text-xs text-slate-500">Evitá mostrar caras, patentes o el número de tu casa: las ven los profesionales de tu zona.</p>
        {errFoto ? <p role="alert" className="text-sm text-red-600">{errFoto}</p> : null}
        {fotos.length ? (
          <ul className="grid grid-cols-4 gap-2">
            {fotos.map((f) => (
              <li key={f.path} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.vista} alt="Foto del pedido" className="aspect-square w-full rounded-lg object-cover" />
                <button type="button" onClick={() => quitar(f)} aria-label="Quitar foto" className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-white/90 text-sm font-bold text-red-700 shadow">✕</button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="direccion_id" className="block text-sm font-medium text-slate-700">¿Dónde?</label>
        <select id="direccion_id" name="direccion_id" required value={direccion} onChange={(ev) => setDireccion(ev.target.value)} className={sel}>
          <option value="" disabled>Elegí una dirección…</option>
          {props.direcciones.map((d) => <option key={d.id} value={d.id}>{d.texto}</option>)}
        </select>
        {err("direccion_id") ? <p className="text-sm text-red-600">Elegí una dirección.</p> : <p className="text-xs text-slate-500">La dirección exacta solo la ve el profesional que elijas.</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <label htmlFor="fecha_preferida" className="block text-sm font-medium text-slate-700">Fecha preferida</label>
          <input id="fecha_preferida" name="fecha_preferida" type="date" min={hoy} value={fecha} onChange={(ev) => setFecha(ev.target.value)} className={sel} />
          {err("fecha_preferida") ? <p className="text-sm text-red-600">{err("fecha_preferida")}</p> : null}
        </div>
        <div className="space-y-1.5">
          <label htmlFor="franja" className="block text-sm font-medium text-slate-700">Horario</label>
          <select id="franja" name="franja" value={franja} onChange={(ev) => setFranja(ev.target.value)} className={sel}>
            <option value="cualquiera">Cualquiera</option><option value="manana">Mañana</option><option value="tarde">Tarde</option><option value="noche">Noche</option>
          </select>
        </div>
      </div>
      <Boton type="submit" disabled={pend || subiendo}>{pend ? "Enviando…" : props.modo === "directo" ? "Pedir cotización" : "Pedir cotizaciones"}</Boton>
    </form>
  );
}
