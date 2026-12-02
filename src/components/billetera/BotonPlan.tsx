"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { comprarPlan } from "@/app/(profesional)/pro/billetera-acciones";
import { formatoGs } from "@/lib/dinero";

/** Compra en dos pasos (confirmar), con clave de idempotencia: un doble toque no cobra dos veces. */
export function BotonPlan({ planId, nombre, precio, dias, saldo }: { planId: string; nombre: string; precio: number; dias: number; saldo: number }) {
  const [paso, setPaso] = useState<"inicio" | "confirmar" | "listo">("inicio");
  const [pend, ir] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [idem] = useState(() => crypto.randomUUID());
  const alcanza = saldo >= precio;
  if (paso === "listo") return <p role="status" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">¡Plan {nombre} activado por {dias} días!</p>;
  if (!alcanza) return <p className="text-sm text-amber-800">Te faltan {formatoGs(precio - saldo)} para comprarlo. <Link href="/pro/billetera/recargar" className="font-semibold underline">Recargar saldo</Link></p>;
  return (
    <div className="space-y-2">
      {paso === "confirmar" ? (
        <p className="text-sm text-slate-700">Se descuentan <b>{formatoGs(precio)}</b> de tu saldo y el plan dura {dias} días.</p>
      ) : null}
      {msg ? <p role="alert" className="text-sm text-red-600">{msg}</p> : null}
      <button type="button" disabled={pend} data-testid={`plan-${nombre}`}
        onClick={() => { if (paso === "inicio") { setPaso("confirmar"); return; } ir(async () => { const r = await comprarPlan(planId, idem); if (r.error) setMsg(r.error); else setPaso("listo"); }); }}
        className="h-12 w-full rounded-xl bg-marca font-semibold text-white hover:bg-marca-oscuro disabled:opacity-60">
        {pend ? "Procesando…" : paso === "inicio" ? `Elegir ${nombre}` : "Confirmar compra"}
      </button>
    </div>
  );
}
