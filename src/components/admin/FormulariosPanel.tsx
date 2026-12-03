"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { bloquearCuenta, darAdmin, generarCodigosRespaldo, guardarCategoria, guardarCiudad, guardarServicio } from "@/app/(admin)/admin/panel-acciones";
import type { EstadoFin } from "@/app/(admin)/admin/finanzas-acciones";
import { createClient } from "@/lib/supabase/client";
import { useRouter } from "next/navigation";

const entrada = "block h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base";

/** Un formulario de acción con motivo. El resultado se informa al contenedor, que lo muestra aunque este formulario desaparezca al cambiar el estado. */
function AccionConMotivo({ id, tipo, etiqueta, peligro, alTerminar }: { id: string; tipo: "bloquear" | "desbloquear" | "dar_admin" | "quitar_admin"; etiqueta: string; peligro?: boolean; alTerminar: (r: EstadoFin) => void }) {
  const base = tipo === "bloquear" ? bloquearCuenta.bind(null, id, true) : tipo === "desbloquear" ? bloquearCuenta.bind(null, id, false)
    : tipo === "dar_admin" ? darAdmin.bind(null, id, true) : darAdmin.bind(null, id, false);
  const accion = async (prev: EstadoFin, fd: FormData) => { const r = await base(prev, fd); alTerminar(r); return r; };
  const [e, enviar, pend] = useActionState<EstadoFin, FormData>(accion, undefined);
  const [motivo, setMotivo] = useState("");
  return (
    <form action={enviar} className="space-y-2" data-testid={`form-${tipo}`}>
      <label className="block text-sm font-medium text-slate-700" htmlFor={`motivo-${tipo}`}>{etiqueta}</label>
      <input id={`motivo-${tipo}`} name="motivo" value={motivo} onChange={(ev) => setMotivo(ev.target.value)} maxLength={300} placeholder="Motivo (queda en la auditoría)" data-testid={`motivo-${tipo}`} className={entrada} />
      {e?.campos?.motivo ? <p className="text-sm text-red-600">{e.campos.motivo[0]}</p> : null}
      <button type="submit" disabled={pend} data-testid={`enviar-${tipo}`}
        className={`h-11 w-full rounded-lg border px-4 text-sm font-semibold disabled:opacity-60 ${peligro ? "border-red-200 text-red-700 hover:bg-red-50" : "border-slate-300 text-slate-800 hover:bg-slate-50"}`}>{pend ? "Guardando…" : etiqueta}</button>
    </form>
  );
}

/** Acciones de la ficha de una persona: según su estado se ofrece bloquear/desbloquear y dar/quitar acceso de administración. */
export function AccionesUsuario({ id, estado, esAdmin, mfa }: { id: string; estado: "activo" | "bloqueado"; esAdmin: boolean; mfa: boolean }) {
  const [res, setRes] = useState<EstadoFin>(undefined);
  return (
    <div className="space-y-5">
      {res?.error ? <Aviso tipo="error">{res.error}</Aviso> : null}
      {res?.exito ? <div data-testid="resultado-accion"><Aviso tipo="exito">{res.exito}</Aviso></div> : null}
      {esAdmin ? <AccionConMotivo id={id} tipo="quitar_admin" etiqueta="Quitar acceso de administración" peligro alTerminar={setRes} /> : (
        <>
          {estado === "bloqueado" ? <AccionConMotivo id={id} tipo="desbloquear" etiqueta="Desbloquear cuenta" alTerminar={setRes} /> : <AccionConMotivo id={id} tipo="bloquear" etiqueta="Bloquear cuenta" peligro alTerminar={setRes} />}
          {estado === "activo" ? (
            mfa ? <AccionConMotivo id={id} tipo="dar_admin" etiqueta="Dar acceso de administración" alTerminar={setRes} />
              : <p className="text-sm text-slate-600">Para darle acceso de administración, primero tiene que activar la verificación en dos pasos desde su cuenta (/seguridad).</p>
          ) : null}
        </>
      )}
    </div>
  );
}

type Opcion = { id: string; nombre: string };
type Valores = { id?: string; categoria_id?: string; departamento_id?: string; nombre?: string; slug?: string; descripcion?: string | null; orden?: number; activo?: boolean };

/** Formulario de catálogo (categoría, servicio o ciudad): crea o edita; "pausado" en vez de borrar. */
export function FormularioCatalogo({ tipo, opciones, valores, etiquetaBoton }: { tipo: "categoria" | "servicio" | "ciudad"; opciones?: Opcion[]; valores?: Valores; etiquetaBoton: string }) {
  const base = tipo === "categoria" ? guardarCategoria : tipo === "servicio" ? guardarServicio : guardarCiudad;
  const nuevo = !valores?.id;
  const [v, setV] = useState({ nombre: valores?.nombre ?? "", slug: valores?.slug ?? "", descripcion: valores?.descripcion ?? "", orden: String(valores?.orden ?? 100), activo: valores?.activo ?? true, padre: valores?.categoria_id ?? valores?.departamento_id ?? opciones?.[0]?.id ?? "" });
  // Al crear con éxito se limpian los campos para cargar el siguiente; si hay error, lo escrito se conserva.
  const accion = async (prev: EstadoFin, fd: FormData) => { const r = await base(prev, fd); if (r?.exito && nuevo) setV((x) => ({ ...x, nombre: "", slug: "", descripcion: "" })); return r; };
  const [e, enviar, pend] = useActionState<EstadoFin, FormData>(accion, undefined);
  const err = (k: string) => (e?.campos?.[k]?.[0] ? <p className="text-sm text-red-600">{e.campos[k]![0]}</p> : null);
  return (
    <form action={enviar} className="space-y-2" data-testid={`form-${tipo}${valores?.id ? "-" + valores.id : ""}`}>
      <input type="hidden" name="id" value={valores?.id ?? ""} />
      {tipo !== "categoria" ? (
        <select name={tipo === "servicio" ? "categoria_id" : "departamento_id"} value={v.padre} onChange={(ev) => setV({ ...v, padre: ev.target.value })} aria-label={tipo === "servicio" ? "Categoría" : "Departamento"} className={entrada}>
          {(opciones ?? []).map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
        </select>
      ) : null}
      <input name="nombre" value={v.nombre} onChange={(ev) => setV({ ...v, nombre: ev.target.value })} placeholder="Nombre" aria-label="Nombre" maxLength={80} data-testid={`${tipo}-nombre`} className={entrada} />{err("nombre")}
      <input name="slug" value={v.slug} onChange={(ev) => setV({ ...v, slug: ev.target.value })} placeholder="identificador-en-minusculas" aria-label="Identificador" maxLength={60} data-testid={`${tipo}-slug`} className={entrada} />{err("slug")}
      {tipo !== "ciudad" ? <input name="descripcion" value={v.descripcion} onChange={(ev) => setV({ ...v, descripcion: ev.target.value })} placeholder="Descripción (opcional)" aria-label="Descripción" maxLength={300} className={entrada} /> : null}
      {tipo === "categoria" ? <input name="orden" inputMode="numeric" value={v.orden} onChange={(ev) => setV({ ...v, orden: ev.target.value })} placeholder="Orden" aria-label="Orden" className={entrada} /> : null}
      {err("orden")}{err("categoria_id")}{err("departamento_id")}
      <label className="flex min-h-11 items-center gap-3 text-sm text-slate-700"><input type="checkbox" name="activo" checked={v.activo} onChange={(ev) => setV({ ...v, activo: ev.target.checked })} className="h-5 w-5" /> Activo (si lo destildás, queda pausado y no se ofrece)</label>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
      <Boton type="submit" disabled={pend} data-testid={`${tipo}-guardar`}>{pend ? "Guardando…" : etiquetaBoton}</Boton>
    </form>
  );
}

/** Códigos de respaldo: se muestran una sola vez, con copiar e imprimir. */
export function CodigosRespaldo({ restantes }: { restantes: number }) {
  const [pend, ir] = useTransition();
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="space-y-3">
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {!codigos ? (
        <>
          <p className="text-sm text-slate-700">Te quedan <b data-testid="codigos-restantes">{restantes}</b> códigos de respaldo sin usar. Generar nuevos descarta los anteriores.</p>
          <Boton type="button" disabled={pend} data-testid="generar-codigos" onClick={() => ir(async () => { const r = await generarCodigosRespaldo(); if (r.error) setError(r.error); else setCodigos(r.codigos ?? []); })}>{pend ? "Generando…" : restantes ? "Generar códigos nuevos" : "Generar códigos de respaldo"}</Boton>
        </>
      ) : (
        <>
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Guardalos ahora en un lugar seguro (papel o gestor de contraseñas). <b>No los vas a poder ver de nuevo.</b> Cada código sirve una sola vez.</p>
          <ul className="grid grid-cols-2 gap-2 font-mono text-base" data-testid="lista-codigos">{codigos.map((c) => <li key={c} className="rounded-lg bg-slate-100 px-3 py-2 text-center">{c}</li>)}</ul>
          <div className="flex gap-2">
            <button type="button" className="h-11 flex-1 rounded-lg border border-slate-300 text-sm font-semibold" onClick={async () => { await navigator.clipboard.writeText(codigos.join("\n")).catch(() => {}); setCopiado(true); }}>{copiado ? "Copiados ✓" : "Copiar"}</button>
            <button type="button" className="h-11 flex-1 rounded-lg border border-slate-300 text-sm font-semibold" onClick={() => window.print()}>Imprimir</button>
          </div>
        </>
      )}
    </div>
  );
}

export function CerrarOtrasSesiones() {
  const [pend, ir] = useTransition();
  const [ok, setOk] = useState(false);
  return (
    <div className="space-y-2">
      <button type="button" disabled={pend} data-testid="cerrar-otras" className="h-12 w-full rounded-xl border border-slate-300 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        onClick={() => ir(async () => { await createClient().auth.signOut({ scope: "others" }); setOk(true); })}>{pend ? "Cerrando…" : "Cerrar sesión en los demás dispositivos"}</button>
      {ok ? <Aviso tipo="exito">Listo: solo este dispositivo quedó con la sesión abierta.</Aviso> : null}
    </div>
  );
}

/** Cierra la sesión del panel tras N minutos sin actividad (teclado, mouse, toque o scroll). */
export function CierrePorInactividad({ minutos }: { minutos: number }) {
  const router = useRouter();
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const reiniciar = () => { clearTimeout(t); t = setTimeout(async () => { await createClient().auth.signOut({ scope: "local" }); router.replace("/login?error=inactividad"); router.refresh(); }, minutos * 60_000); };
    const eventos = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    eventos.forEach((ev) => window.addEventListener(ev, reiniciar, { passive: true }));
    reiniciar();
    return () => { clearTimeout(t); eventos.forEach((ev) => window.removeEventListener(ev, reiniciar)); };
  }, [minutos, router]);
  return null;
}
