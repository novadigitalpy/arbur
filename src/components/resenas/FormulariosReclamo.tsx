"use client";

import { useRef, useState, useTransition } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { abrirReclamo, responderReclamo } from "@/app/resenas-acciones";
import { subirArchivo } from "@/lib/archivos";
import { MOTIVOS_RECLAMO } from "@/lib/validacion/resenas";

const area = "block w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-base outline-none focus:border-marca focus:ring-2 focus:ring-marca/20";

/** Hasta 3 fotos al bucket privado "reclamos" (carpeta propia). Avisa al formulario las rutas subidas y si está subiendo. */
function CampoFotos({ onCambio }: { onCambio: (rutas: string[], subiendo: boolean) => void }) {
  const [rutas, setRutas] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function agregar(lista: FileList | null) {
    if (!lista?.length) return;
    setError(null); setSubiendo(true); onCambio(rutas, true);
    let actuales = rutas;
    try {
      const nuevas: string[] = [];
      for (const f of Array.from(lista).slice(0, 3 - rutas.length)) nuevas.push(await subirArchivo({ bucket: "reclamos", prefijo: "reclamo", archivo: f, maxLado: 1600 }));
      actuales = [...rutas, ...nuevas].slice(0, 3);
      setRutas(actuales);
    } catch (e) { setError(e instanceof Error ? e.message : "No pudimos subir la foto."); }
    finally { setSubiendo(false); onCambio(actuales, false); if (input.current) input.current.value = ""; }
  }
  function quitar() { setRutas([]); onCambio([], false); }
  return (
    <div className="space-y-1.5">
      <label htmlFor="fotos-reclamo" className="block text-sm font-medium text-slate-700">Fotos (opcional, hasta 3)</label>
      <input ref={input} id="fotos-reclamo" type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={subiendo || rutas.length >= 3}
        onChange={(ev) => agregar(ev.target.files)} data-testid="fotos-reclamo" className="block w-full text-sm" />
      {subiendo ? <p className="text-xs text-slate-500">Subiendo…</p> : null}
      {rutas.length ? <p className="text-xs text-emerald-700" data-testid="fotos-subidas">{rutas.length} foto{rutas.length === 1 ? "" : "s"} lista{rutas.length === 1 ? "" : "s"}. <button type="button" className="underline" onClick={quitar}>Quitar</button></p> : null}
      {error ? <p role="alert" className="text-sm text-red-600">{error}</p> : null}
    </div>
  );
}

export function FormularioReclamo({ pedidoId }: { pedidoId: string }) {
  const [pend, ir] = useTransition();
  const [motivo, setMotivo] = useState("");
  const [desc, setDesc] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [campos, setCampos] = useState<Record<string, string[] | undefined>>({});
  const [fotos, setFotos] = useState<{ rutas: string[]; subiendo: boolean }>({ rutas: [], subiendo: false });
  function enviar() {
    setError(null); setCampos({});
    ir(async () => {
      const r = await abrirReclamo(pedidoId, { motivo, descripcion: desc, fotos: fotos.rutas });
      if (r?.error) setError(r.error);
      if (r?.campos) setCampos(r.campos);
    });
  }
  return (
    <form onSubmit={(ev) => { ev.preventDefault(); enviar(); }} className="space-y-4" noValidate data-testid="form-reclamo">
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      <div className="space-y-1.5">
        <label htmlFor="motivo" className="block text-sm font-medium text-slate-700">¿Qué pasó?</label>
        <select id="motivo" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} data-testid="motivo-reclamo" className="block h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base">
          <option value="">Elegí un motivo…</option>
          {Object.entries(MOTIVOS_RECLAMO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {campos.motivo ? <p className="text-sm text-red-600">{campos.motivo[0]}</p> : null}
      </div>
      <div className="space-y-1.5">
        <label htmlFor="descripcion" className="block text-sm font-medium text-slate-700">Contanos los detalles</label>
        <textarea id="descripcion" rows={5} maxLength={2000} value={desc} onChange={(ev) => setDesc(ev.target.value)} data-testid="descripcion-reclamo" className={area} placeholder="Qué se acordó, qué pasó y qué esperás que se resuelva." />
        {campos.descripcion ? <p className="text-sm text-red-600">{campos.descripcion[0]}</p> : null}
      </div>
      <CampoFotos onCambio={(rutas, subiendo) => setFotos({ rutas, subiendo })} />
      <p className="text-xs text-slate-500">El equipo de Arburt revisa el reclamo y responde dentro de las horas indicadas. La otra parte puede dar su versión.</p>
      <Boton type="submit" disabled={pend || fotos.subiendo} data-testid="enviar-reclamo">{pend ? "Enviando…" : "Enviar reclamo"}</Boton>
    </form>
  );
}

export function FormularioRespuestaReclamo({ reclamoId }: { reclamoId: string }) {
  const [pend, ir] = useTransition();
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [fotos, setFotos] = useState<{ rutas: string[]; subiendo: boolean }>({ rutas: [], subiendo: false });
  const [version, setVersion] = useState(0);
  function enviar() {
    setError(null); setOk(false);
    ir(async () => {
      const r = await responderReclamo(reclamoId, { cuerpo: texto, fotos: fotos.rutas });
      if (r?.error) setError(r.error);
      else if (r?.campos?.cuerpo) setError(r.campos.cuerpo[0] ?? "Revisá el mensaje.");
      else { setTexto(""); setFotos({ rutas: [], subiendo: false }); setVersion((v) => v + 1); setOk(true); }
    });
  }
  return (
    <form onSubmit={(ev) => { ev.preventDefault(); enviar(); }} className="space-y-3" noValidate data-testid="form-respuesta-reclamo">
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {ok ? <Aviso tipo="exito">Mensaje enviado.</Aviso> : null}
      <label htmlFor="cuerpo-reclamo" className="block text-sm font-medium text-slate-700">Agregar un mensaje</label>
      <textarea id="cuerpo-reclamo" rows={3} maxLength={2000} value={texto} onChange={(ev) => setTexto(ev.target.value)} data-testid="mensaje-reclamo" className={area} />
      <CampoFotos key={version} onCambio={(rutas, subiendo) => setFotos({ rutas, subiendo })} />
      <Boton type="submit" disabled={pend || fotos.subiendo} data-testid="enviar-mensaje-reclamo">{pend ? "Enviando…" : "Enviar mensaje"}</Boton>
    </form>
  );
}
