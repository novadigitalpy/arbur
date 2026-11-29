import type { InputHTMLAttributes, ButtonHTMLAttributes } from "react";

type CampoProps = InputHTMLAttributes<HTMLInputElement> & { etiqueta: string; errores?: string[] };

export function Campo({ etiqueta, errores, id, ...props }: CampoProps) {
  const campoId = id ?? props.name;
  return (
    <div className="space-y-1.5">
      <label htmlFor={campoId} className="block text-sm font-medium text-slate-700">
        {etiqueta}
      </label>
      <input
        id={campoId}
        aria-invalid={errores?.length ? true : undefined}
        aria-describedby={errores?.length ? `${campoId}-error` : undefined}
        className="block h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 outline-none transition focus:border-green-600 focus:ring-2 focus:ring-green-600/20"
        {...props}
      />
      {errores?.length ? (
        <p id={`${campoId}-error`} className="text-sm text-red-600">
          {errores[0]}
        </p>
      ) : null}
    </div>
  );
}

export function Boton({
  variante = "primario",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primario" | "secundario" }) {
  const base =
    "inline-flex h-12 w-full items-center justify-center rounded-xl px-5 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-60";
  const estilos =
    variante === "primario"
      ? "bg-green-600 text-white hover:bg-green-700"
      : "border border-slate-300 bg-white text-slate-800 hover:bg-slate-50";
  return <button className={`${base} ${estilos} ${className}`} {...props} />;
}

export function Aviso({ tipo, children }: { tipo: "error" | "exito"; children: React.ReactNode }) {
  const estilos =
    tipo === "error" ? "border-red-200 bg-red-50 text-red-800" : "border-green-200 bg-green-50 text-green-800";
  return (
    <p role={tipo === "error" ? "alert" : "status"} className={`rounded-xl border px-4 py-3 text-sm ${estilos}`}>
      {children}
    </p>
  );
}
