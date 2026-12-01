import type { MetadataRoute } from "next";
import { createClientePublico } from "@/lib/supabase/publico";
import { obtenerCategorias, obtenerCombinaciones, obtenerMinimoOleada } from "@/lib/publico/datos";
import { urlAbsoluta } from "@/lib/sitio";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [categorias, combos, minimo] = await Promise.all([obtenerCategorias(), obtenerCombinaciones(), obtenerMinimoOleada()]);
  const estaticas = ["/", "/servicios", "/como-funciona"].map((r) => ({ url: urlAbsoluta(r), changeFrequency: "weekly" as const, priority: r === "/" ? 1 : 0.8 }));
  const cats = categorias.map((c) => ({ url: urlAbsoluta(`/servicios/${c.slug}`), changeFrequency: "weekly" as const, priority: 0.7 }));
  // Solo combinaciones con profesionales suficientes: las demás son "delgadas" y van noindex.
  const listados = combos.filter((c) => c.profesionales >= minimo).map((c) => ({ url: urlAbsoluta(`/servicios/${c.categoria}/${c.ciudad}`), changeFrequency: "daily" as const, priority: 0.9 }));
  let pros: MetadataRoute.Sitemap = [];
  try {
    const { data } = await createClientePublico().from("profesionales").select("slug, actualizado_en").limit(5000);
    pros = (data ?? []).map((p) => ({ url: urlAbsoluta(`/profesional/${p.slug}`), lastModified: p.actualizado_en ?? undefined, changeFrequency: "weekly" as const, priority: 0.6 }));
  } catch { /* si falla, el sitemap sigue con lo demás */ }
  return [...estaticas, ...cats, ...listados, ...pros];
}
