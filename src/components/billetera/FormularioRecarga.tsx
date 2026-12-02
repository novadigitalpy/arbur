"use client";

import { useActionState, useRef, useState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui/campos";
import { solicitarRecarga, type EstadoRecarga } from "@/app/(profesional)/pro/billetera-acciones";
import { subirArchivo } from "@/lib/archivos";
import { createClient } from "@/lib/supabase/client";
import { formatoGs } from "@/lib/dinero";

type Cuenta = { metodo: string; titular: string; cuenta: string; detalle: string };

export function FormularioRecarga({ cuentas, minimo, maximo, sugeridos, horasMeta }: { cuentas: Cuenta[]; minimo: number; maximo: number; sugeridos: number[]; horasMeta: number }) {
  const [e, accion, pend] = useActionState<EstadoRecarga, FormData>(solicitarRecarga, undefined);
  const [monto, setMonto] = useState("");
  const [metodo, setMetodo] = useState(cuentas[0]?.metodo ?? "");
  const [ref, setRef] = useState("");
  const [comprobante, setComprobante] = useState<{ path: string; nombre: string } | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const [errSubida, setErrSubida] = useState<string | null>(null);
  const [idem] = useState(() => crypto.randomUUID());       // un doble toque no crea dos solicitudes
  const archivo = useRef<HTMLInputElement>(null);
  // Un error de campo se oculta apenas la persona lo corrige (se vuelve a mostrar si el servidor lo vuelve a rechazar).
  const [tocados, setTocados] = useState<Set<string>>(new Set());
  const tocar = (c: string) => setTocados((t) => new Set(t).add(c));
  const errCampo = (c: string) => (tocados.has(c) ? undefined : e?.campos?.[c]);
  const cuenta = cuentas.find((c) => c.metodo === metodo);

  async function alElegir(ev: React.ChangeEvent<HTMLInputElement>) {
    const f = ev.target.files?.[0]; ev.target.value = "";
    if (!f) return;
    setErrSubida(null); setSubiendo(true);
    try {
      if (comprobante) await createClient().storage.from("comprobantes").remove([comprobante.path]);
      const path = await subirArchivo({ bucket: "comprobantes", prefijo: "recarga", archivo: f, maxLado: 2000, permitirPdf: true });
      setComprobante({ path, nombre: f.name }); tocar("comprobante");
    } catch (err) { setErrSubida(err instanceof Error ? err.message : "No pudimos subir el comprobante."); }
    setSubiendo(false);
  }

  return (
    <form action={(fd) => { setTocados(new Set()); accion(fd); }} className="space-y-5" noValidate>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <input type="hidden" name="idem" value={idem} />
      <input type="hidden" name="comprobante" value={comprobante?.path ?? ""} />

      <section className="space-y-2" aria-labelledby="h-paso1">
        <h3 id="h-paso1" className="font-semibold text-slate-900">1. ¿Cuánto querés recargar?</h3>
        <div className="flex flex-wrap gap-2">
          {sugeridos.map((s) => (
            <button key={s} type="button" onClick={() => setMonto(String(s))} aria-pressed={monto === String(s)}
              className={`h-11 rounded-xl border px-4 text-sm font-semibold ${monto === String(s) ? "border-marca bg-marca-tinte text-marca-oscuro" : "border-slate-300 text-slate-800 hover:bg-slate-50"}`}>{formatoGs(s)}</button>
          ))}
        </div>
        <Campo etiqueta={`Otro monto (Gs.) · mínimo ${formatoGs(minimo)} · máximo ${formatoGs(maximo)}`} name="monto_gs" inputMode="numeric" value={monto} onChange={(ev) => { setMonto(ev.target.value); tocar("monto_gs"); }} errores={errCampo("monto_gs")} required />
      </section>

      <section className="space-y-2" aria-labelledby="h-paso2">
        <h3 id="h-paso2" className="font-semibold text-slate-900">2. Transferí a esta cuenta</h3>
        <div className="space-y-1.5">
          <label htmlFor="metodo" className="block text-sm font-medium text-slate-700">Método</label>
          <select id="metodo" name="metodo" value={metodo} onChange={(ev) => setMetodo(ev.target.value)} className="block h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-base">
            {cuentas.map((c) => <option key={c.metodo}>{c.metodo}</option>)}
          </select>
        </div>
        {cuenta ? (
          <dl className="rounded-xl bg-slate-50 p-4 text-sm" data-testid="datos-cuenta">
            <dt className="text-xs uppercase tracking-wide text-slate-500">Titular</dt><dd className="mb-2 font-semibold text-slate-900">{cuenta.titular}</dd>
            <dt className="text-xs uppercase tracking-wide text-slate-500">Cuenta o número</dt><dd className="mb-2 break-words font-semibold text-slate-900">{cuenta.cuenta}</dd>
            {cuenta.detalle ? <dd className="text-slate-600">{cuenta.detalle}</dd> : null}
          </dl>
        ) : null}
      </section>

      <section className="space-y-2" aria-labelledby="h-paso3">
        <h3 id="h-paso3" className="font-semibold text-slate-900">3. Subí tu comprobante</h3>
        <Campo etiqueta="Número de operación o referencia" name="referencia" value={ref} onChange={(ev) => { setRef(ev.target.value); tocar("referencia"); }} errores={errCampo("referencia")} required />
        <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" tabIndex={-1} aria-label="Subir comprobante" data-testid="subir-comprobante" onChange={alElegir} />
        <button type="button" onClick={() => archivo.current?.click()} disabled={subiendo}
          className="inline-flex h-12 w-full items-center justify-center rounded-xl border-2 border-dashed border-marca/50 bg-marca-tinte px-4 font-semibold text-marca-oscuro disabled:opacity-60 sm:w-auto">
          {subiendo ? "Subiendo…" : comprobante ? "📎 Cambiar comprobante" : "📷 Subir foto o PDF del comprobante"}
        </button>
        {comprobante ? <p className="text-sm text-emerald-700" data-testid="comprobante-ok">✔ {comprobante.nombre}</p> : errCampo("comprobante") ? <p className="text-sm text-red-600">{errCampo("comprobante")![0]}</p> : null}
        {errSubida ? <p role="alert" className="text-sm text-red-600">{errSubida}</p> : null}
      </section>

      <Boton type="submit" disabled={pend || subiendo}>{pend ? "Enviando…" : "Enviar recarga para revisión"}</Boton>
      <p className="text-center text-xs text-slate-500">Revisamos tu comprobante en un plazo de {horasMeta} horas y te avisamos apenas se acredite.</p>
    </form>
  );
}
