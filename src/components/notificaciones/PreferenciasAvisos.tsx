"use client";

import { useActionState, useEffect, useState } from "react";
import { Aviso, Boton } from "@/components/ui/campos";
import { borrarSuscripcionPush, guardarPreferencias, guardarSuscripcionPush, type EstadoPref } from "@/app/notificaciones/acciones";
import { TIPOS_USUARIO } from "@/lib/notificaciones/tipos";

const CLAVE_VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const aBytes = (b64: string) => { const p = "=".repeat((4 - (b64.length % 4)) % 4); const r = atob((b64 + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))); };

/** Activar o desactivar los avisos en ESTE dispositivo (Web Push). */
function DispositivoPush() {
  const [estado, setEstado] = useState<"cargando" | "no_soportado" | "sin_clave" | "bloqueado" | "inactivo" | "activo">("cargando");
  const [msg, setMsg] = useState<string | null>(null);
  const [trabajando, setTrabajando] = useState(false);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return setEstado("no_soportado");
      if (!CLAVE_VAPID) return setEstado("sin_clave");
      if (Notification.permission === "denied") return setEstado("bloqueado");
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      setEstado(sub ? "activo" : "inactivo");
    })().catch(() => setEstado("no_soportado"));
  }, []);

  async function activar() {
    setMsg(null); setTrabajando(true);
    try {
      const permiso = await Notification.requestPermission();
      if (permiso !== "granted") { setEstado(permiso === "denied" ? "bloqueado" : "inactivo"); return; }
      const reg = (await navigator.serviceWorker.getRegistration("/")) ?? (await navigator.serviceWorker.register("/sw.js", { scope: "/" }));
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(CLAVE_VAPID) }));
      const r = await guardarSuscripcionPush(sub.toJSON(), navigator.userAgent);
      if (r.error) { setMsg(r.error); return; }
      setEstado("activo");
    } catch { setMsg("No pudimos activar los avisos en este dispositivo."); }
    finally { setTrabajando(false); }
  }
  async function desactivar() {
    setTrabajando(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) { await borrarSuscripcionPush(sub.endpoint); await sub.unsubscribe(); }
      setEstado("inactivo");
    } finally { setTrabajando(false); }
  }

  const caja = "rounded-xl border border-slate-200 p-4";
  if (estado === "cargando") return <div className={caja}>…</div>;
  if (estado === "no_soportado") return <p className={`${caja} text-sm text-slate-600`}>Este navegador no admite avisos en el celular. En iPhone, primero instalá Arburt: tocá <b>Compartir</b> y luego <b>Agregar a pantalla de inicio</b>.</p>;
  if (estado === "sin_clave") return <p className={`${caja} text-sm text-slate-600`}>Los avisos en el celular todavía no están habilitados en este entorno.</p>;
  if (estado === "bloqueado") return <p className={`${caja} text-sm text-amber-900`}>Bloqueaste los avisos para este sitio. Habilitalos desde los ajustes del navegador y volvé acá.</p>;
  return (
    <div className={caja}>
      <p className="font-semibold text-slate-900">Avisos en este dispositivo</p>
      <p className="mb-3 text-sm text-slate-600">{estado === "activo" ? "Activados: te avisamos al instante de pedidos, cotizaciones y mensajes." : "Recibí un aviso en el celular apenas llegue un pedido o un mensaje."}</p>
      {msg ? <p role="alert" className="mb-2 text-sm text-red-600">{msg}</p> : null}
      {estado === "activo"
        ? <button type="button" onClick={desactivar} disabled={trabajando} className="h-12 w-full rounded-xl border border-slate-300 font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60">Desactivar en este dispositivo</button>
        : <button type="button" onClick={activar} disabled={trabajando} data-testid="activar-push" className="h-12 w-full rounded-xl bg-marca font-semibold text-white hover:bg-marca-oscuro disabled:opacity-60">{trabajando ? "Activando…" : "Activar avisos en este dispositivo"}</button>}
    </div>
  );
}

export function PreferenciasAvisos({ email, push, silenciados }: { email: boolean; push: boolean; silenciados: string[] }) {
  const [e, accion, pend] = useActionState<EstadoPref, FormData>(guardarPreferencias, undefined);
  return (
    <div className="space-y-4">
      <DispositivoPush />
      <form action={accion} className="space-y-4">
        {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
        {e?.exito ? <Aviso tipo="exito">{e.exito}</Aviso> : null}
        <fieldset className="space-y-1">
          <legend className="mb-1 text-sm font-semibold text-slate-900">Por dónde querés recibirlos</legend>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="push" defaultChecked={push} className="h-5 w-5 accent-[#6D28D9]" />Avisos en el celular</label>
          <label className="flex min-h-11 items-center gap-3"><input type="checkbox" name="email" defaultChecked={email} className="h-5 w-5 accent-[#6D28D9]" />Correo electrónico</label>
        </fieldset>
        <fieldset className="space-y-1">
          <legend className="mb-1 text-sm font-semibold text-slate-900">Qué avisos querés recibir</legend>
          {Object.entries(TIPOS_USUARIO).map(([tipo, texto]) => (
            <label key={tipo} className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="recibir" value={tipo} defaultChecked={!silenciados.includes(tipo)} className="h-5 w-5 accent-[#6D28D9]" />{texto}</label>
          ))}
        </fieldset>
        <Boton type="submit" disabled={pend}>{pend ? "Guardando…" : "Guardar preferencias"}</Boton>
      </form>
    </div>
  );
}
