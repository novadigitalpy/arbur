"use client";

import { useRouter } from "next/navigation";

/** Lista de ciudades para ir a /servicios/<categoría>/<ciudad>. */
export function SelectorCiudad({ categoria, ciudades, etiqueta = "Elegí tu ciudad" }: { categoria: string; ciudades: { nombre: string; slug: string }[]; etiqueta?: string }) {
  const router = useRouter();
  return (
    <label className="block max-w-sm">
      <span className="mb-1 block text-sm font-semibold text-tinta">{etiqueta}</span>
      <select defaultValue="" onChange={(e) => e.target.value && router.push(`/servicios/${categoria}/${e.target.value}`)}
        className="h-12 w-full rounded-xl border border-linea bg-white px-3 text-base text-tinta">
        <option value="" disabled>Seleccioná una ciudad…</option>
        {ciudades.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}
      </select>
    </label>
  );
}
