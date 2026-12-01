"use client";

import { useActionState } from "react";
import { registrarInteres, type EstadoInteres } from "@/app/(publico)/acciones";

export function FormularioInteres({ ciudad, categoria, origen = "listado" }: { ciudad: string; categoria?: string; origen?: "listado" | "inicio" | "profesional" }) {
  const [estado, accion, pendiente] = useActionState<EstadoInteres, FormData>(registrarInteres, undefined);
  if (estado?.exito) return <p role="status" className="rounded-xl bg-emerald-50 p-4 font-semibold text-emerald-900">{estado.exito}</p>;
  const errContacto = estado?.campos?.contacto?.[0];
  const errConsent = estado?.campos?.consentimiento?.[0];
  return (
    <form action={accion} className="space-y-3" noValidate>
      <input type="hidden" name="ciudad" value={ciudad} />
      {categoria ? <input type="hidden" name="categoria" value={categoria} /> : null}
      <input type="hidden" name="origen" value={origen} />
      <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
        <label>No completar<input name="sitio_web" tabIndex={-1} autoComplete="off" /></label>
      </div>
      <label className="block text-sm font-semibold text-tinta">Tu correo o teléfono
        <input name="contacto" type="text" inputMode="email" autoComplete="email" maxLength={254} required aria-invalid={!!errContacto} aria-describedby={errContacto ? "err-contacto" : undefined}
          placeholder="ej.: 0981 123 456 o nombre@correo.com" className="mt-1 h-12 w-full rounded-xl border border-linea bg-white px-3 text-base font-normal" />
        {errContacto ? <span id="err-contacto" className="mt-1 block text-sm font-medium text-red-700">{errContacto}</span> : null}
      </label>
      <label className="flex items-start gap-2 text-sm text-gris">
        <input type="checkbox" name="consentimiento" className="mt-1 h-5 w-5 shrink-0" />
        <span>Acepto que {`Arburt`} use este dato solo para avisarme cuando haya profesionales en mi zona.</span>
      </label>
      {errConsent ? <p className="text-sm font-medium text-red-700">{errConsent}</p> : null}
      {estado?.error ? <p role="alert" className="text-sm font-medium text-red-700">{estado.error}</p> : null}
      <button type="submit" disabled={pendiente} className="h-12 w-full rounded-xl bg-cat-base px-6 font-bold text-cat-sobre disabled:opacity-60 sm:w-auto">
        {pendiente ? "Guardando…" : "Avisame"}
      </button>
    </form>
  );
}
