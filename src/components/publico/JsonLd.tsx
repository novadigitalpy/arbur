import { serializarJsonLd } from "@/lib/publico/seo";

/** Datos estructurados (schema.org) para buscadores. Se serializa de forma segura. */
export function JsonLd({ datos }: { datos: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializarJsonLd(datos) }} />;
}
