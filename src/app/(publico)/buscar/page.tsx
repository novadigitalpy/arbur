import type { Metadata } from "next";
import Link from "next/link";
import { Buscador } from "@/components/publico/Buscador";
import { Paginacion } from "@/components/publico/Paginacion";
import { TarjetaProfesional } from "@/components/publico/TarjetaProfesional";
import { buscarProfesionales, obtenerCategorias, obtenerCiudades, obtenerServicios } from "@/lib/publico/datos";
import { parsearFiltros, totalPaginas } from "@/lib/publico/filtros";
import { colorDe } from "@/lib/publico/paleta";

export const metadata: Metadata = { title: "Buscar profesionales", robots: { index: false, follow: true } };
type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Buscar({ searchParams }: Props) {
  const sp = await searchParams;
  const filtros = parsearFiltros(sp);
  const ciudadSlug = typeof sp.ciudad === "string" && /^[a-z0-9-]{1,80}$/.test(sp.ciudad) ? sp.ciudad : undefined;
  const [categorias, ciudades, servicios] = await Promise.all([obtenerCategorias(), obtenerCiudades(), obtenerServicios()]);
  const { filas, total } = filtros.q || ciudadSlug
    ? await buscarProfesionales({ texto: filtros.q, ciudad: ciudadSlug, orden: filtros.orden, pagina: filtros.pagina })
    : { filas: [], total: 0 };
  const catPorId = new Map(categorias.map((c) => [c.id, c.slug]));
  const colorPorNombre = new Map(categorias.map((c) => [c.nombre, c.color_clave]));
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <h1 className="mb-4 text-3xl font-extrabold">Buscar profesionales</h1>
      <Buscador categorias={categorias.map((c) => ({ nombre: c.nombre, slug: c.slug }))}
        servicios={servicios.map((s) => ({ nombre: s.nombre, slug: s.slug, categoriaSlug: catPorId.get(s.categoria_id) ?? "otros" }))}
        ciudades={ciudades.map((c) => ({ nombre: c.nombre, slug: c.slug }))} />
      {filtros.q || ciudadSlug ? (
        filas.length > 0 ? (
          <>
            <p className="mt-6 text-gris">{total} resultado{total === 1 ? "" : "s"}{filtros.q ? <> para <b className="text-tinta">“{filtros.q}”</b></> : null}</p>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filas.map((p) => <li key={p.slug} className="relative"><TarjetaProfesional p={p} color={colorDe(colorPorNombre.get(p.categorias?.[0] ?? ""))} /></li>)}
            </ul>
            <Paginacion base="/buscar" pagina={filtros.pagina} total={totalPaginas(total)} params={{ q: filtros.q, ciudad: ciudadSlug }} />
          </>
        ) : (
          <p className="mt-6 rounded-2xl border border-linea bg-white p-6 text-gris">No encontramos profesionales para esa búsqueda todavía. Probá con otra palabra o <Link href="/servicios" className="font-bold text-marca underline">explorá las categorías</Link>.</p>
        )
      ) : null}
    </div>
  );
}
