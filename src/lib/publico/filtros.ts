/** Filtros de los listados públicos. Todo lo que llega por la URL se sanea: nunca se confía en searchParams. */
export const ORDENES = ["relevancia", "calificacion", "precio_asc", "precio_desc", "recientes"] as const;
export type Orden = (typeof ORDENES)[number];
export const CALIFICACIONES = [3, 4, 4.5] as const;
export const POR_PAGINA = 12;

export type Filtros = { servicio?: string; calif?: number; orden: Orden; pagina: number; q?: string };
type ParamsUrl = Record<string, string | string[] | undefined>;

const SLUG = /^[a-z0-9-]{1,80}$/;
const primero = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export function parsearFiltros(sp: ParamsUrl): Filtros {
  const servicio = primero(sp.servicio);
  const calif = Number(primero(sp.calif));
  const orden = primero(sp.orden);
  const pagina = Math.trunc(Number(primero(sp.pagina)));
  const q = primero(sp.q)?.replace(/\s+/g, " ").trim().slice(0, 80);
  return {
    servicio: servicio && SLUG.test(servicio) ? servicio : undefined,
    calif: (CALIFICACIONES as readonly number[]).includes(calif) ? calif : undefined,
    orden: (ORDENES as readonly string[]).includes(orden ?? "") ? (orden as Orden) : "relevancia",
    pagina: Number.isFinite(pagina) && pagina >= 1 ? Math.min(pagina, 500) : 1,
    q: q ? q : undefined,
  };
}

/** ¿La URL trae filtros que cambian el contenido? (esas variantes no se indexan: evita contenido duplicado) */
export function hayFiltros(f: Filtros): boolean {
  return Boolean(f.servicio || f.calif || f.q) || f.orden !== "relevancia";
}

export function totalPaginas(total: number, porPagina = POR_PAGINA): number {
  return Math.max(1, Math.ceil(total / porPagina));
}

/** Arma "?a=1&b=2" omitiendo vacíos. */
export function construirQuery(params: Record<string, string | number | undefined | null>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") u.set(k, String(v));
  const s = u.toString();
  return s ? `?${s}` : "";
}
