import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

/** Encabezado de los paneles: marca, campana de avisos (con contador) y salir. */
export async function Encabezado({ nombre, etiqueta }: { nombre: string | null; etiqueta: string }) {
  const supabase = await createClient();
  const { count } = await supabase.from("notificaciones").select("id", { count: "exact", head: true }).eq("leida", false);
  const n = count ?? 0;
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/cuenta" className="text-xl font-bold tracking-tight text-marca">Arburt</Link>
        <div className="flex items-center gap-2 text-sm">
          <span className="hidden text-slate-600 sm:inline">{nombre ?? "Mi cuenta"} · {etiqueta}</span>
          <Link href="/notificaciones" data-testid="campana" aria-label={n ? `Avisos: ${n} sin leer` : "Avisos"}
            className="relative grid h-10 w-10 place-items-center rounded-lg border border-slate-300 text-lg hover:bg-slate-50">
            <span aria-hidden>🔔</span>
            {n ? <span data-testid="campana-n" className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">{n > 9 ? "9+" : n}</span> : null}
          </Link>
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
