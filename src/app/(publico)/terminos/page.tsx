import type { Metadata } from "next";
import { SITIO } from "@/lib/sitio";

export const metadata: Metadata = { title: `Términos y condiciones · ${SITIO.nombre}`, robots: { index: false, follow: true } };

export default function Pagina() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <p className="mb-4 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900">Borrador: este texto está pendiente de revisión legal antes del lanzamiento.</p>
      <h1 className="text-3xl font-extrabold">Términos y condiciones</h1>
      <p className="mt-4 text-gris">Este documento se publicará antes de abrir la plataforma al público. Mientras tanto, no se procesan pagos ni se recolectan datos personales más allá de lo necesario para crear tu cuenta o avisarte cuando haya profesionales en tu zona.</p>
    </div>
  );
}
