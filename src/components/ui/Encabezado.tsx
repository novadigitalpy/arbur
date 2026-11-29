import Link from "next/link";

export function Encabezado({ nombre, etiqueta }: { nombre: string | null; etiqueta: string }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/cuenta" className="text-xl font-bold tracking-tight text-green-700">Arburt</Link>
        <div className="flex items-center gap-3 text-sm">
          <span className="hidden text-slate-600 sm:inline">{nombre ?? "Mi cuenta"} · {etiqueta}</span>
          <form action="/auth/salir" method="post">
            <button type="submit" className="h-10 rounded-lg border border-slate-300 px-3 font-medium text-slate-700 hover:bg-slate-50">Salir</button>
          </form>
        </div>
      </div>
    </header>
  );
}

export function Tarjeta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-3 text-base font-semibold text-slate-900">{titulo}</h2>
      {children}
    </section>
  );
}

export function Dato({ etiqueta, valor }: { etiqueta: string; valor: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-slate-50 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-slate-500">{etiqueta}</p>
      <p className="mt-0.5 text-lg font-semibold text-slate-900">{valor}</p>
    </div>
  );
}
