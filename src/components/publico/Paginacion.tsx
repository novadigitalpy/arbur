import Link from "next/link";
import { construirQuery } from "@/lib/publico/filtros";

/** Paginación con enlaces reales (rastreables por buscadores). `base` = ruta; `params` = filtros activos. */
export function Paginacion({ base, pagina, total, params }: { base: string; pagina: number; total: number; params: Record<string, string | number | undefined> }) {
  if (total <= 1) return null;
  const enlace = (n: number) => `${base}${construirQuery({ ...params, pagina: n > 1 ? n : undefined })}`;
  const cls = "inline-flex h-11 min-w-11 items-center justify-center rounded-xl border border-linea bg-white px-4 text-sm font-semibold text-tinta hover:bg-marca-tinte";
  return (
    <nav aria-label="Páginas de resultados" className="mt-8 flex items-center justify-center gap-2">
      {pagina > 1 ? <Link href={enlace(pagina - 1)} rel="prev" className={cls}>← Anterior</Link> : null}
      <span className="px-3 text-sm text-gris">Página {pagina} de {total}</span>
      {pagina < total ? <Link href={enlace(pagina + 1)} rel="next" className={cls}>Siguiente →</Link> : null}
    </nav>
  );
}
