import { SITIO, urlAbsoluta, urlArchivoPublico } from "@/lib/sitio";
import type { PerfilPublico, ProfesionalResumen } from "./datos";

export const tituloListado = (categoria: string, ciudad: string) => `${categoria} en ${ciudad}: profesionales verificados · ${SITIO.nombre}`;

export function descripcionListado(categoria: string, ciudad: string, total: number): string {
  const cuantos = total > 0 ? `${total} profesional${total === 1 ? "" : "es"} verificado${total === 1 ? "" : "s"}` : "Profesionales verificados";
  return `${cuantos} de ${categoria.toLowerCase()} en ${ciudad}. Compará perfiles, precios y calificaciones, en ${SITIO.nombre}.`;
}

export type Miga = { nombre: string; ruta: string };

export function jsonLdMigas(migas: Miga[]) {
  return {
    "@context": "https://schema.org", "@type": "BreadcrumbList",
    itemListElement: migas.map((m, i) => ({ "@type": "ListItem", position: i + 1, name: m.nombre, item: urlAbsoluta(m.ruta) })),
  };
}

export function jsonLdLista(nombre: string, profesionales: Pick<ProfesionalResumen, "slug" | "nombre_publico">[]) {
  return {
    "@context": "https://schema.org", "@type": "ItemList", name: nombre, numberOfItems: profesionales.length,
    itemListElement: profesionales.map((p, i) => ({ "@type": "ListItem", position: i + 1, name: p.nombre_publico, url: urlAbsoluta(`/profesional/${p.slug}`) })),
  };
}

/** Datos estructurados del perfil. La valoración SOLO se publica si hay reseñas reales (Google penaliza las inventadas). */
export function jsonLdProfesional(p: PerfilPublico) {
  const imagen = urlArchivoPublico("avatares", p.fotoPath);
  const base: Record<string, unknown> = {
    "@context": "https://schema.org", "@type": "ProfessionalService",
    name: p.nombre, url: urlAbsoluta(`/profesional/${p.slug}`), description: p.descripcion ?? undefined,
    areaServed: p.zonas.map((z) => ({ "@type": "City", name: z.ciudad, containedInPlace: { "@type": "AdministrativeArea", name: z.departamento } })),
    makesOffer: p.servicios.map((s) => ({
      "@type": "Offer", itemOffered: { "@type": "Service", name: s.titulo, description: s.descripcion ?? undefined },
      ...(s.precio ? { priceSpecification: { "@type": "PriceSpecification", price: s.precio, priceCurrency: "PYG", minPrice: s.precio } } : {}),
    })),
  };
  if (imagen) base.image = imagen;
  if (p.resenasTotal > 0 && p.calificacion > 0) {
    base.aggregateRating = { "@type": "AggregateRating", ratingValue: p.calificacion.toFixed(1), reviewCount: p.resenasTotal, bestRating: 5, worstRating: 1 };
  }
  return base;
}

export function jsonLdSitio() {
  return [
    { "@context": "https://schema.org", "@type": "Organization", name: SITIO.nombre, url: SITIO.url, areaServed: { "@type": "Country", name: "Paraguay" } },
    {
      "@context": "https://schema.org", "@type": "WebSite", name: SITIO.nombre, url: SITIO.url, inLanguage: "es-PY",
      potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${SITIO.url}/buscar?q={termino}` }, "query-input": "required name=termino" },
    },
  ];
}

/** Serializa JSON-LD de forma segura para incrustar en <script>: evita cerrar la etiqueta con "</script>". */
export const serializarJsonLd = (datos: unknown) => JSON.stringify(datos).replace(/</g, "\\u003c");
