import Link from "next/link";
import { SITIO } from "@/lib/sitio";

export function EncabezadoPublico() {
  return (
    <header className="border-b border-linea bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/" className="text-2xl font-extrabold tracking-tight espectro" aria-label={`${SITIO.nombre}, ir al inicio`}>{SITIO.nombre}</Link>
        <nav aria-label="Principal" className="flex items-center gap-1 text-sm font-semibold text-tinta">
          <Link href="/servicios" className="hidden rounded-lg px-3 py-2 hover:bg-marca-tinte sm:inline-block">Servicios</Link>
          <Link href="/como-funciona" className="hidden rounded-lg px-3 py-2 hover:bg-marca-tinte md:inline-block">Cómo funciona</Link>
          <Link href="/registro?tipo=profesional" className="hidden rounded-lg px-3 py-2 hover:bg-marca-tinte md:inline-block">Ofrecé tus servicios</Link>
          <Link href="/cuenta" className="ml-1 inline-flex h-10 items-center rounded-xl bg-marca px-4 text-white hover:bg-marca-oscuro">Ingresar</Link>
        </nav>
      </div>
    </header>
  );
}
