import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FiltrosListado } from "@/components/publico/FiltrosListado";
import { FormularioInteres } from "@/components/publico/FormularioInteres";
import { JsonLd } from "@/components/publico/JsonLd";
import { Paginacion } from "@/components/publico/Paginacion";
import { TarjetaProfesional } from "@/components/publico/TarjetaProfesional";
import { buscarProfesionales, obtenerCategorias, obtenerCiudades, obtenerMinimoOleada, obtenerServicios } from "@/lib/publico/datos";
import { hayFiltros, parsearFiltros, totalPaginas } from "@/lib/publico/filtros";
import { colorDe } from "@/lib/publico/paleta";
import { descripcionListado, jsonLdLista, jsonLdMigas, tituloListado } from "@/lib/publico/seo";

export const revalidate = 120;
type Props = { params: Promise<{ categoria: string; ciudad: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function contexto(categoriaSlug: string, ciudadSlug: string) {
  const [categorias, ciudades] = await Promise.all([obtenerCategorias(), obtenerCiudades()]);
  const categoria = categorias.find((c) => c.slug === categoriaSlug);
  const ciudad = ciudades.find((c) => c.slug === ciudadSlug);
  return categoria && ciudad ? { categoria, ciudad } : null;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { categoria: cs, ciudad: ws } = await params;
  const ctx = await contexto(cs, ws);
  if (!ctx) return { title: "No encontrado", robots: { index: false } };
  const filtros = parsearFiltros(await searchParams);
  const [res, minimo] = await Promise.all([buscarProfesionales({ categoria: cs, ciudad: ws, pagina: 1, porPagina: 1 }), obtenerMinimoOleada()]);
  const delgada = res.total < minimo;
  const base = `/servicios/${cs}/${ws}`;
  return {
    title: tituloListado(ctx.categoria.nombre, ctx.ciudad.nombre),
    description: descripcionListado(ctx.categoria.nombre, ctx.ciudad.nombre, res.total),
    alternates: { canonical: filtros.pagina > 1 && !hayFiltros(filtros) ? `${base}?pagina=${filtros.pagina}` : base },
    // Páginas sin suficientes profesionales o con filtros: no se indexan (evita contenido pobre/duplicado).
    robots: delgada || hayFiltros(filtros) ? { index: false, follow: true } : undefined,
  };
}

export default async function ListadoPage({ params, searchParams }: Props) {
  const { categoria: cs, ciudad: ws } = await params;
  const ctx = await contexto(cs, ws);
  if (!ctx) notFound();
  const { categoria, ciudad } = ctx;
  const filtros = parsearFiltros(await searchParams);
  const [{ filas, total }, minimo, servicios] = await Promise.all([
    buscarProfesionales({ categoria: cs, ciudad: ws, servicio: filtros.servicio, calif: filtros.calif, orden: filtros.orden, pagina: filtros.pagina }),
    obtenerMinimoOleada(), obtenerServicios(),
  ]);
  const base = `/servicios/${cs}/${ws}`;
  const color = colorDe(categoria.color_clave);
  const serviciosCat = servicios.filter((s) => s.categoria_id === categoria.id).map((s) => ({ nombre: s.nombre, slug: s.slug }));
  // Sin filtros y con menos profesionales que el mínimo: mostramos "estamos sumando" + captación de interesados.
  const enOleada = !hayFiltros(filtros) && total < minimo;

  return (
    <div data-cat={color}>
      <JsonLd datos={jsonLdMigas([{ nombre: "Inicio", ruta: "/" }, { nombre: categoria.nombre, ruta: `/servicios/${cs}` }, { nombre: ciudad.nombre, ruta: base }])} />
      {!enOleada && filas.length > 0 ? <JsonLd datos={jsonLdLista(`${categoria.nombre} en ${ciudad.nombre}`, filas)} /> : null}
      <section className="bg-cat-base text-cat-sobre">
        <div className="mx-auto max-w-6xl px-4 py-8">
          <nav aria-label="Ruta" className="text-sm opacity-90"><Link href="/servicios" className="underline">Servicios</Link> / <Link href={`/servicios/${cs}`} className="underline">{categoria.nombre}</Link> / {ciudad.nombre}</nav>
          <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{categoria.nombre} en {ciudad.nombre}</h1>
          <p className="mt-1 opacity-95">{total > 0 ? `${total} profesional${total === 1 ? "" : "es"} verificado${total === 1 ? "" : "s"}` : "Profesionales verificados"} · {ciudad.departamento}</p>
        </div>
      </section>
      <div className="mx-auto max-w-6xl px-4 py-8">
        {enOleada ? (
          <section className="rounded-3xl bg-cat-tinte p-6" aria-labelledby="h-suma">
            <h2 id="h-suma" className="text-2xl font-extrabold text-cat-texto">Estamos sumando profesionales en tu zona</h2>
            <p className="mt-2 max-w-xl text-gris">Todavía no tenemos suficientes profesionales verificados de {categoria.nombre.toLowerCase()} en {ciudad.nombre} para que compares con tranquilidad. Dejanos tu contacto y te avisamos apenas estén.</p>
            <div className="mt-4 max-w-md"><FormularioInteres ciudad={ws} categoria={cs} /></div>
          </section>
        ) : null}
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-linea bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gris"><b className="text-tinta">¿Preferís que te cotizen?</b> Contá qué necesitás y los profesionales de {ciudad.nombre} te mandan su precio.</p>
          <Link href={`/cliente/pedidos/nuevo?categoria=${cs}`} className="inline-flex h-12 shrink-0 items-center justify-center rounded-xl bg-cat-base px-5 font-bold text-cat-sobre">Pedir cotizaciones</Link>
        </div>
        {(!enOleada || filas.length > 0) ? (
          <>
            {!enOleada ? <FiltrosListado base={base} filtros={filtros} servicios={serviciosCat} /> : null}
            {filas.length > 0 ? (
              <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filas.map((p) => <li key={p.slug} className="relative"><TarjetaProfesional p={p} color={color} /></li>)}
              </ul>
            ) : (
              <p className="mt-6 rounded-2xl border border-linea bg-white p-6 text-gris">No hay resultados con esos filtros. <Link href={base} className="font-bold text-cat-texto underline">Quitar filtros</Link></p>
            )}
            <Paginacion base={base} pagina={filtros.pagina} total={totalPaginas(total)} params={{ servicio: filtros.servicio, calif: filtros.calif, orden: filtros.orden === "relevancia" ? undefined : filtros.orden }} />
          </>
        ) : null}
      </div>
    </div>
  );
}
