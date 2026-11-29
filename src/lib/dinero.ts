/**
 * Dinero: SIEMPRE enteros en guaraníes (sin decimales ni floats). Coincide con `bigint` de la base.
 * Formato visible: 150.000 Gs.
 */
export function formatoGs(valor: number | bigint | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "0 Gs.";
  const n = typeof valor === "bigint" ? valor : BigInt(Math.trunc(Number(valor)));
  const negativo = n < BigInt(0);
  const digitos = (negativo ? -n : n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negativo ? "-" : ""}${digitos} Gs.`;
}

/** Convierte lo que escribe el usuario ("150.000", "150000 Gs", "Gs. 150.000") a entero. null si no es válido. */
export function parsearGs(texto: string): number | null {
  const limpio = texto.replace(/gs\.?/gi, "").replace(/[\s.]/g, "");
  if (!/^\d+$/.test(limpio)) return null;
  const n = Number(limpio);
  return Number.isSafeInteger(n) ? n : null;
}
