import Link from "next/link";
import { SITIO } from "@/lib/sitio";

export function PiePublico() {
  return (
    <footer className="mt-16 border-t border-linea bg-tinta text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3">
        <div>
          <p className="text-2xl font-extrabold espectro-claro">{SITIO.nombre}</p>
          <p className="mt-2 text-sm text-white/70">{SITIO.eslogan}. Conectamos a clientes con profesionales verificados; no empleamos a los profesionales.</p>
        </div>
        <nav aria-label="Explorar" className="text-sm">
          <p className="mb-2 font-bold">Explorar</p>
          <ul className="space-y-1.5 text-white/80">
            <li><Link href="/servicios" className="hover:underline">Todos los servicios</Link></li>
            <li><Link href="/como-funciona" className="hover:underline">Cómo funciona</Link></li>
            <li><Link href="/registro?tipo=profesional" className="hover:underline">Ofrecé tus servicios</Link></li>
          </ul>
        </nav>
        <nav aria-label="Legal" className="text-sm">
          <p className="mb-2 font-bold">Legal</p>
          <ul className="space-y-1.5 text-white/80">
            <li><Link href="/terminos" className="hover:underline">Términos y condiciones</Link></li>
            <li><Link href="/privacidad" className="hover:underline">Política de privacidad</Link></li>
          </ul>
        </nav>
      </div>
      <p className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/60">© {new Date().getFullYear()} {SITIO.nombre} · Paraguay</p>
    </footer>
  );
}
