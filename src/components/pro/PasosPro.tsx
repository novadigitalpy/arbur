import Link from "next/link";
import type { ResumenPro } from "@/lib/pro/estado";

/** Indicador de pasos del asistente. `actual` = clave del paso que se está viendo. */
export function PasosPro({ resumen, actual }: { resumen: ResumenPro; actual: string }) {
  const hechos = resumen.pasos.filter((p) => p.hecho).length;
  return (
    <nav aria-label="Pasos para completar tu perfil" className="rounded-2xl border border-slate-200 bg-white p-3">
      <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Tu perfil · {hechos} de {resumen.pasos.length} pasos</p>
      <ol className="flex gap-1.5 overflow-x-auto pb-1">
        {resumen.pasos.map((p, i) => (
          <li key={p.clave} className="shrink-0">
            <Link href={p.ruta} aria-current={p.clave === actual ? "step" : undefined}
              className={`flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold ${p.clave === actual ? "bg-marca text-white" : p.hecho ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-700"}`}>
              <span aria-hidden>{p.hecho ? "✔" : i + 1}</span>
              <span>{p.titulo}</span>
              {p.hecho ? <span className="sr-only">(completo)</span> : null}
            </Link>
          </li>
        ))}
      </ol>
    </nav>
  );
}
