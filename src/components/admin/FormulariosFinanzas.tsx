"use client";

import { useActionState, useState, useTransition } from "react";
import { Aviso, Boton, Campo } from "@/components/ui/campos";
import { aprobarRecarga, ajustarSaldo, guardarComisionAdmin, guardarCuentas, guardarDatosFiscales, guardarPlanAdmin, rechazarRecarga, reembolsarComision, type EstadoFin } from "@/app/(admin)/admin/finanzas-acciones";
import { formatoGs } from "@/lib/dinero";

/** Valores controlados: React 19 reinicia el formulario tras cada acción y se perdía lo escrito si había un error. */
function useCampos<T extends Record<string, string | number | boolean>>(inicial: T) {
  const [v, setV] = useState<T>(inicial);
  const poner = (k: keyof T) => (ev: { target: { value: string } }) => setV((x) => ({ ...x, [k]: ev.target.value }));
  return { v, setV, poner };
}

const sel = "mt-1 block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";

export function AccionesRecarga({ id }: { id: string }) {
  const [pend, ir] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [e, accion, pendR] = useActionState<EstadoFin, FormData>(rechazarRecarga.bind(null, id), undefined);
  return (
    <div className="mt-3 space-y-2">
      {msg ? <p role="alert" className="text-sm text-red-600">{msg}</p> : null}
      <button type="button" disabled={pend} data-testid={`aprobar-${id}`} onClick={() => ir(async () => { const r = await aprobarRecarga(id); setMsg(r?.error ?? null); })}
        className="h-12 w-full rounded-xl bg-emerald-600 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">{pend ? "Acreditando…" : "Aprobar y acreditar"}</button>
      <form action={accion} className="flex gap-2">
        <input name="motivo" required maxLength={300} placeholder="Motivo si la rechazás" aria-label="Motivo del rechazo" className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm" />
        <button type="submit" disabled={pendR} data-testid={`rechazar-${id}`} className="h-11 rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60">Rechazar</button>
      </form>
      {e?.error ? <p role="alert" className="text-sm text-red-600">{e.error}</p> : null}
    </div>
  );
}

export function FormularioAjuste({ profesionalId }: { profesionalId: string }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(ajustarSaldo, undefined);
  const [idem] = useState(() => crypto.randomUUID());
  const { v, poner } = useCampos({ delta_gs: "", motivo: "" });
  return (
    <form action={accion} className="space-y-3">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <input type="hidden" name="profesional_id" value={profesionalId} /><input type="hidden" name="idem" value={idem} />
      <Campo etiqueta="Monto en Gs. (negativo para descontar)" name="delta_gs" inputMode="numeric" placeholder="50000 o -20000" value={v.delta_gs} onChange={poner("delta_gs")} errores={e?.campos?.delta_gs} required />
      <Campo etiqueta="Motivo (queda en la auditoría)" name="motivo" maxLength={300} value={v.motivo} onChange={poner("motivo")} errores={e?.campos?.motivo} required />
      <Boton type="submit" disabled={pend}>{pend ? "Registrando…" : "Registrar ajuste"}</Boton>
    </form>
  );
}

export function FormularioReembolso({ pedidos }: { pedidos: { id: string; texto: string }[] }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(reembolsarComision, undefined);
  const [pedido, setPedido] = useState("");
  const { v, poner } = useCampos({ motivo: "" });
  if (!pedidos.length) return <p className="text-sm text-slate-600">No hay trabajos completados con comisión para reembolsar.</p>;
  return (
    <form action={accion} className="space-y-3">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <label className="block text-sm font-medium text-slate-700">Trabajo
        <select name="pedido_id" value={pedido} onChange={(ev) => setPedido(ev.target.value)} className={sel} required><option value="">Elegí un trabajo…</option>{pedidos.map((p) => <option key={p.id} value={p.id}>{p.texto}</option>)}</select>
      </label>
      <Campo etiqueta="Motivo" name="motivo" maxLength={300} value={v.motivo} onChange={poner("motivo")} errores={e?.campos?.motivo} required />
      <Boton type="submit" disabled={pend}>{pend ? "Reembolsando…" : "Reembolsar comisión"}</Boton>
    </form>
  );
}

type PlanForm = { id?: string; nombre: string; slug: string; precio_gs: number; duracion_dias: number; activo: boolean; beneficios: { destacado?: boolean; insignia?: boolean; prioridad_avisos?: boolean; etiqueta?: string; fotos_extra?: number } };
export function FormularioPlan({ plan }: { plan?: PlanForm }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(guardarPlanAdmin, undefined);
  const b = plan?.beneficios ?? {};
  const { v, setV, poner } = useCampos({
    nombre: plan?.nombre ?? "", slug: plan?.slug ?? "", precio_gs: String(plan?.precio_gs ?? ""), duracion_dias: String(plan?.duracion_dias ?? 30),
    etiqueta: b.etiqueta ?? "", fotos_extra: String(b.fotos_extra ?? 0),
    destacado: !!b.destacado, insignia: !!b.insignia, prioridad_avisos: !!b.prioridad_avisos, activo: plan?.activo ?? true,
  });
  return (
    <form action={accion} className="space-y-3 rounded-xl border border-slate-200 p-3" aria-label={plan ? `Plan ${plan.nombre}` : "Plan nuevo"}>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <input type="hidden" name="id" value={plan?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Nombre" name="nombre" value={v.nombre} onChange={poner("nombre")} errores={e?.campos?.nombre} required />
        <Campo etiqueta="Identificador (slug)" name="slug" value={v.slug} onChange={poner("slug")} errores={e?.campos?.slug} required />
        <Campo etiqueta="Precio (Gs.)" name="precio_gs" inputMode="numeric" value={v.precio_gs} onChange={poner("precio_gs")} errores={e?.campos?.precio_gs} required />
        <Campo etiqueta="Duración (días)" name="duracion_dias" inputMode="numeric" value={v.duracion_dias} onChange={poner("duracion_dias")} errores={e?.campos?.duracion_dias} required />
        <Campo etiqueta="Etiqueta pública" name="etiqueta" value={v.etiqueta} onChange={poner("etiqueta")} maxLength={30} errores={e?.campos?.etiqueta} />
        <Campo etiqueta="Fotos extra" name="fotos_extra" inputMode="numeric" value={v.fotos_extra} onChange={poner("fotos_extra")} />
      </div>
      <div className="flex flex-wrap gap-x-5 text-sm">
        {([["destacado", "Aparece primero"], ["insignia", "Insignia"], ["prioridad_avisos", "Avisos primero"], ["activo", "Disponible para comprar"]] as const).map(([n, t]) => (
          <label key={n} className="flex min-h-10 items-center gap-2"><input type="checkbox" name={n} checked={v[n]} onChange={(ev) => setV((x) => ({ ...x, [n]: ev.target.checked }))} className="h-5 w-5 accent-[#6D28D9]" />{t}</label>
        ))}
      </div>
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : plan ? "Guardar plan" : "Crear plan"}</Boton>
    </form>
  );
}

export function FormularioComision({ categorias }: { categorias: { slug: string; nombre: string }[] }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(guardarComisionAdmin, undefined);
  const [cat, setCat] = useState("");
  const { v, poner } = useCampos({ porcentaje: "", min_gs: "", max_gs: "" });
  return (
    <form action={accion} className="space-y-3">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <label className="block text-sm font-medium text-slate-700">Se aplica a
        <select name="categoria" value={cat} onChange={(ev) => setCat(ev.target.value)} className={sel}><option value="">Todas las categorías (global)</option>{categorias.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}</select>
      </label>
      <div className="grid gap-3 sm:grid-cols-3">
        <Campo etiqueta="Porcentaje (%)" name="porcentaje" inputMode="decimal" placeholder="10" value={v.porcentaje} onChange={poner("porcentaje")} errores={e?.campos?.porcentaje} required />
        <Campo etiqueta="Mínimo (Gs., opcional)" name="min_gs" inputMode="numeric" value={v.min_gs} onChange={poner("min_gs")} errores={e?.campos?.min_gs} />
        <Campo etiqueta="Máximo (Gs., opcional)" name="max_gs" inputMode="numeric" value={v.max_gs} onChange={poner("max_gs")} errores={e?.campos?.max_gs} />
      </div>
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Guardar nueva comisión"}</Boton>
    </form>
  );
}

type Cuenta = { metodo: string; titular: string; cuenta: string; detalle: string; activo?: boolean };
export function FormularioCuentas({ cuentas, minima, maxima, sugeridos, horas }: { cuentas: Cuenta[]; minima: number; maxima: number; sugeridos: number[]; horas: number }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(guardarCuentas, undefined);
  const [filas, setFilas] = useState<Cuenta[]>(cuentas.length ? cuentas.map((c) => ({ ...c, activo: c.activo !== false })) : [{ metodo: "", titular: "", cuenta: "", detalle: "", activo: true }]);
  const { v: n, poner: ponerN } = useCampos({ minima: String(minima), maxima: String(maxima), sugeridos: sugeridos.join(", "), horas: String(horas) });
  const cambiar = (i: number, k: "metodo" | "titular" | "cuenta" | "detalle", v: string) => setFilas((f) => f.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  return (
    <form action={accion} className="space-y-4">
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      {filas.map((f, i) => (
        <fieldset key={i} className="space-y-2 rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-sm font-semibold text-slate-800">Método {i + 1}</legend>
          <label className="flex min-h-11 items-center gap-3 rounded-lg bg-slate-50 px-3 text-sm font-medium text-slate-800">
            <input type="checkbox" name="activo" value={i} checked={f.activo !== false} onChange={(ev) => setFilas((x) => x.map((y, j) => (j === i ? { ...y, activo: ev.target.checked } : y)))} className="h-5 w-5 accent-[#6D28D9]" />
            Habilitado para recargar <span className="font-normal text-slate-500">(si lo pausás, los profesionales no lo ven)</span>
          </label>
          <Campo etiqueta="Nombre del método" name="metodo" value={f.metodo} onChange={(ev) => cambiar(i, "metodo", ev.target.value)} maxLength={60} />
          <Campo etiqueta="Titular" name="titular" value={f.titular} onChange={(ev) => cambiar(i, "titular", ev.target.value)} maxLength={120} />
          <Campo etiqueta="Número de cuenta o alias" name="cuenta" value={f.cuenta} onChange={(ev) => cambiar(i, "cuenta", ev.target.value)} maxLength={160} />
          <Campo etiqueta="Indicaciones (opcional)" name="detalle" value={f.detalle} onChange={(ev) => cambiar(i, "detalle", ev.target.value)} maxLength={300} />
          {filas.length > 1 ? <button type="button" onClick={() => setFilas((x) => x.filter((_, j) => j !== i))} className="h-10 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50">Quitar este método</button> : null}
        </fieldset>
      ))}
      {filas.length < 8 ? <button type="button" onClick={() => setFilas((f) => [...f, { metodo: "", titular: "", cuenta: "", detalle: "", activo: true }])} className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">+ Agregar un método</button> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Recarga mínima (Gs.)" name="minima" inputMode="numeric" value={n.minima} onChange={ponerN("minima")} />
        <Campo etiqueta="Recarga máxima (Gs.)" name="maxima" inputMode="numeric" value={n.maxima} onChange={ponerN("maxima")} />
        <Campo etiqueta="Montos sugeridos (separados por coma)" name="sugeridos" value={n.sugeridos} onChange={ponerN("sugeridos")} />
        <Campo etiqueta="Horas de respuesta que prometés" name="horas" inputMode="numeric" value={n.horas} onChange={ponerN("horas")} />
      </div>
      <p className="text-xs text-slate-500">Mínimo actual {formatoGs(minima)}. Los profesionales ven estos datos en la pantalla de recarga.</p>
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Guardar datos de cobro"}</Boton>
    </form>
  );
}

export function FormularioFiscal({ razonSocial, ruc, estado }: { razonSocial: string; ruc: string; estado: string }) {
  const [e, accion, pend] = useActionState<EstadoFin, FormData>(guardarDatosFiscales, undefined);
  const { v, poner } = useCampos({ razon_social: razonSocial, ruc });
  return (
    <form action={accion} className="space-y-3">
      <p className={`rounded-xl px-4 py-3 text-sm ${estado === "completo" ? "bg-emerald-50 text-emerald-900" : "bg-amber-50 text-amber-900"}`} data-testid="estado-fiscal">
        {estado === "completo" ? "Datos fiscales cargados. Las facturas se activan cuando tu contador defina el tratamiento de la comisión." : "Pendiente: todavía no tenés RUC cargado, así que no se emiten facturas. Cuando lo tengas, completalo acá."}
      </p>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <Campo etiqueta="Razón social" name="razon_social" value={v.razon_social} onChange={poner("razon_social")} maxLength={120} errores={e?.campos?.razon_social} />
      <Campo etiqueta="RUC (ej.: 80012345-6)" name="ruc" value={v.ruc} onChange={poner("ruc")} maxLength={12} errores={e?.campos?.ruc} />
      <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Guardar datos fiscales"}</Boton>
    </form>
  );
}
