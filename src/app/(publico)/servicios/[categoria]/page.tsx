import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd } from "@/components/publico/JsonLd";
import { SelectorCiudad } from "@/components/publico/SelectorCiudad";
import { obtenerCategorias, obtenerCiudades, obtenerCombinaciones, obtenerMinimoOleada, obtenerServicios } from "@/lib/publico/datos";
import { colorDe } from "@/lib/publico/paleta";
import { jsonLdMigas } from "@/lib/publico/seo";
import { SITIO } from "@/lib/sitio";

export const revalidate = 300;
type Props = { params: Promise<{ categoria: string }> };

async function cargar(slug: string) {
  const categorias = await obtenerCategorias();
  return categorias.find((c) => c.slug === slug);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cat = await cargar((await params).categoria);
  if (!cat) return { title: "No encontrado", robots: { index: false } };
  return {
    title: `${cat.nombre} a domicilio en Paraguay · ${SITIO.nombre}`,
    description: `Encontrá profesionales verificados de ${cat.nombre.toLowerCase()} en tu ciudad. Compará perfiles, precios y calificaciones en ${SITIO.nombre}.`,
    alternates: { canonical: `/servicios/${cat.slug}` },
  };
}

export default async function CategoriaPage({ params }: Props) {
  const cat = await cargar((await params).categoria);
  if (!cat) notFound();
  const [ciudades, servicios, combos, minimo] = await Promise.all([obtenerCiudades(), obtenerServicios(), obtenerCombinaciones(), obtenerMinimoOleada()]);
  const conPros = new Map(combos.filter((c) => c.categoria === cat.slug).map((c) => [c.ciudad, c.profesionales]));
  const activas = ciudades.filter((c) => (conPros.get(c.slug) ?? 0) >= minimo);
  return (
    <div data-cat={colorDe(cat.color_clave)}>
      <JsonLd datos={jsonLdMigas([{ nombre: "Inicio", ruta: "/" }, { nombre: "Servicios", ruta: "/servicios" }, { nombre: cat.nombre, ruta: `/servicios/${cat.slug}` }])} />
      <section className="bg-cat-base text-cat-sobre">
        <div className="mx-auto max-w-6xl px-4 py-10">
          <nav aria-label="Ruta" className="text-sm opacity-90"><Link href="/servicios" className="underline">Servicios</Link> / {cat.nombre}</nav>
          <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{cat.nombre} a domicilio en Paraguay</h1>
          {cat.descripcion ? <p className="mt-2 max-w-2xl opacity-95">{cat.descripcion}</p> : null}
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 py-10">
        <SelectorCiudad categoria={cat.slug} ciudades={ciudades.map((c) => ({ nombre: c.nombre, slug: c.slug }))} />
        {activas.length > 0 ? (
          <section className="mt-8">
            <h2 className="text-xl font-extrabold">Ciudades con profesionales</h2>
            <ul className="mt-3 flex flex-wrap gap-2">
              {activas.map((c) => (
                <li key={c.slug}><Link href={`/servicios/${cat.slug}/${c.slug}`} className="inline-flex h-11 items-center rounded-full bg-cat-tinte px-4 text-sm font-bold text-cat-texto hover:underline">{c.nombre} · {conPros.get(c.slug)}</Link></li>
              ))}
            </ul>
          </section>
        ) : (
          <p className="mt-8 rounded-2xl bg-cat-tinte p-4 text-cat-texto">Estamos sumando profesionales de {cat.nombre.toLowerCase()}. Elegí tu ciudad y dejanos tu contacto para avisarte.</p>
        )}
        {(() => {
          const lista = servicios.filter((s) => s.categoria_id === cat.id);
          return lista.length ? (
            <section className="mt-8">
              <h2 className="text-xl font-extrabold">Servicios de {cat.nombre.toLowerCase()}</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{lista.map((s) => <li key={s.id} className="rounded-xl border border-linea bg-white px-4 py-3 text-tinta">{s.nombre}</li>)}</ul>
            </section>
          ) : null;
        })()}
      </div>
    </div>
  );
}
