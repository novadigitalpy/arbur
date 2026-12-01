import type { Metadata } from "next";
import Link from "next/link";
import { SITIO } from "@/lib/sitio";

export const metadata: Metadata = {
  title: `Cómo funciona · ${SITIO.nombre}`,
  description: `Así contratás un profesional en ${SITIO.nombre}: buscás, comparás perfiles verificados y contratás con confianza.`,
  alternates: { canonical: "/como-funciona" },
};

export default function ComoFunciona() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="text-3xl font-extrabold">Cómo funciona {SITIO.nombre}</h1>
      <h2 className="mt-8 text-xl font-extrabold">Si necesitás un servicio</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-6 text-gris">
        <li><b className="text-tinta">Buscá</b> el servicio y tu ciudad.</li>
        <li><b className="text-tinta">Compará</b> perfiles, precios, trabajos y opiniones de clientes reales.</li>
        <li><b className="text-tinta">Contratá</b> con un profesional con identidad verificada.</li>
        <li><b className="text-tinta">Calificá</b> el trabajo: solo opinan quienes contrataron de verdad.</li>
      </ol>
      <h2 className="mt-8 text-xl font-extrabold">Si sos profesional</h2>
      <ol className="mt-3 list-decimal space-y-2 pl-6 text-gris">
        <li>Creá tu perfil gratis y verificá tu identidad.</li>
        <li>Mostrá tus servicios, precios y trabajos.</li>
        <li>Recibí pedidos de clientes en tu zona.</li>
      </ol>
      <p className="mt-8 rounded-2xl bg-marca-tinte p-4 text-gris">{SITIO.nombre} conecta clientes con profesionales independientes; no los emplea. <Link href="/registro" className="font-bold text-marca underline">Creá tu cuenta</Link> para empezar.</p>
    </div>
  );
}
