import type { Metadata } from "next";
import Link from "next/link";
import { Buscador } from "@/components/publico/Buscador";
import { JsonLd } from "@/components/publico/JsonLd";
import { obtenerCategorias, obtenerCiudades, obtenerServicios } from "@/lib/publico/datos";
import { colorDe } from "@/lib/publico/paleta";
import { jsonLdSitio } from "@/lib/publico/seo";
import { SITIO } from "@/lib/sitio";

export const revalidate = 300;
export const metadata: Metadata = {
  title: { absolute: `${SITIO.nombre} · ${SITIO.eslogan}` },
  description: SITIO.descripcion,
  alternates: { canonical: "/" },
};

const PASOS = [
  ["1", "Buscá", "Elegí el servicio y tu ciudad."],
  ["2", "Compará", "Mirá perfiles, precios, trabajos y calificaciones reales."],
  ["3", "Contratá con confianza", "Profesionales verificados, y pago protegido por la plataforma."],
] as const;

export default async function Inicio() {
  const [categorias, ciudades, servicios] = await Promise.all([obtenerCategorias(), obtenerCiudades(), obtenerServicios()]);
  const catPorId = new Map(categorias.map((c) => [c.id, c.slug]));
  return (
    <>
      <JsonLd datos={jsonLdSitio()} />
      <section className="bg-tinta text-white">
        <div className="mx-auto max-w-6xl px-4 pb-14 pt-12 sm:pt-16">
          <p className="mb-3 text-sm font-bold uppercase tracking-widest text-white/70">{SITIO.eslogan}</p>
          <h1 className="max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
            El profesional que necesitás, <span className="espectro-claro">verificado y a un toque</span>.
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-white/80">Electricistas, plomeros, limpieza, pintura, belleza y más. Compará perfiles reales y elegí con tranquilidad.</p>
          <div className="mt-8">
            <Buscador categorias={categorias.map((c) => ({ nombre: c.nombre, slug: c.slug }))}
              servicios={servicios.map((s) => ({ nombre: s.nombre, slug: s.slug, categoriaSlug: catPorId.get(s.categoria_id) ?? "otros" }))}
              ciudades={ciudades.map((c) => ({ nombre: c.nombre, slug: c.slug }))} />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12" aria-labelledby="h-cats">
        <h2 id="h-cats" className="text-2xl font-extrabold">¿Qué servicio necesitás?</h2>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {categorias.map((c) => (
            <li key={c.id} data-cat={colorDe(c.color_clave)}>
              <Link href={`/servicios/${c.slug}`} className="flex h-full min-h-24 flex-col justify-between rounded-2xl bg-cat-tinte p-4 ring-1 ring-inset ring-cat-claro/40 transition hover:-translate-y-0.5 hover:shadow-md">
                <span aria-hidden className="h-2 w-10 rounded-full bg-cat-base" />
                <span className="mt-4 text-base font-extrabold text-cat-texto">{c.nombre}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-white" aria-labelledby="h-como">
        <div className="mx-auto max-w-6xl px-4 py-12">
          <h2 id="h-como" className="text-2xl font-extrabold">Así de simple</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-3">
            {PASOS.map(([n, t, d]) => (
              <li key={n} className="rounded-2xl border border-linea p-5">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-marca text-base font-extrabold text-white">{n}</span>
                <h3 className="mt-3 text-lg font-extrabold">{t}</h3>
                <p className="mt-1 text-gris">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12">
        <div className="rounded-3xl bg-marca-tinte p-6 sm:p-10">
          <h2 className="text-2xl font-extrabold">¿Sos profesional? Conseguí clientes en tu zona.</h2>
          <p className="mt-2 max-w-2xl text-gris">Creá tu perfil gratis, mostrá tus trabajos y recibí pedidos. Solo pagás una comisión cuando conseguís un trabajo.</p>
          <Link href="/registro?tipo=profesional" className="mt-5 inline-flex h-12 items-center rounded-xl bg-marca px-6 font-bold text-white hover:bg-marca-oscuro">Ofrecé tus servicios</Link>
        </div>
      </section>
    </>
  );
}
