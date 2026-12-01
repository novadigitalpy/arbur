/** Datos globales del sitio. El dominio sale de NEXT_PUBLIC_SITE_URL (cambiarlo no requiere tocar código). */
export const SITIO = {
  nombre: "Arburt",
  eslogan: "Servicios a domicilio en todo Paraguay",
  descripcion:
    "Encontrá profesionales verificados para tu casa o negocio en todo Paraguay: electricistas, plomeros, limpieza, pintura, belleza y más. Pedí cotizaciones y contratá con confianza.",
  url: (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, ""),
} as const;

export function urlAbsoluta(ruta: string): string {
  return `${SITIO.url}${ruta.startsWith("/") ? ruta : `/${ruta}`}`;
}

/** URL pública de un archivo en un bucket público de Supabase Storage (avatares, trabajos). null si no hay archivo. */
export function urlArchivoPublico(bucket: "avatares" | "trabajos", ruta: string | null | undefined): string | null {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base || !ruta) return null;
  return `${base.replace(/\/$/, "")}/storage/v1/object/public/${bucket}/${ruta.replace(/^\/+/, "")}`;
}
