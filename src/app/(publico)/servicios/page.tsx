import type { Metadata } from "next";
import Link from "next/link";
import { obtenerCategorias } from "@/lib/publico/datos";
import { colorDe } from "@/lib/publico/paleta";
import { SITIO } from "@/lib/sitio";

export const revalidate = 300;
export const metadata: Metadata = {
  title: `Todos los servicios a domicilio en Paraguay · ${SITIO.nombre}`,
  description: "Explorá todas las categorías de servicios: hogar, electricidad, plomería, limpieza, pintura, belleza, tecnología y más.",
  alternates: { canonical: "/servicios" },
};

export default async function Servicios() {
  const categorias = await obtenerCategorias();
  return (
    <div className="mx-auto max-w-6xl px-4 py-10">
      <h1 className="text-3xl font-extrabold">Todos los servicios</h1>
      <p className="mt-2 text-gris">Elegí una categoría y encontrá profesionales verificados en tu ciudad.</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {categorias.map((c) => (
          <li key={c.id} data-cat={colorDe(c.color_clave)}>
            <Link href={`/servicios/${c.slug}`} className="block rounded-2xl border border-linea bg-white p-5 hover:shadow-md">
              <span aria-hidden className="mb-3 block h-2 w-12 rounded-full bg-cat-base" />
              <span className="text-lg font-extrabold text-cat-texto">{c.nombre}</span>
              {c.descripcion ? <span className="mt-1 block text-sm text-gris">{c.descripcion}</span> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
