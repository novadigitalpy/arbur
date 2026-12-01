/** Calificación con estrellas y texto accesible. Sin reseñas NO se muestran estrellas inventadas. */
export function Estrellas({ valor, total, tamano = "sm" }: { valor: number; total: number; tamano?: "sm" | "lg" }) {
  if (total <= 0) return <span className="text-sm text-gris">Nuevo en Arburt</span>;
  const llenas = Math.round(valor);
  const texto = `${valor.toFixed(1).replace(".", ",")} de 5, según ${total} reseña${total === 1 ? "" : "s"}`;
  return (
    <span className={`inline-flex items-center gap-1.5 ${tamano === "lg" ? "text-base" : "text-sm"}`} aria-label={texto} role="img">
      <span aria-hidden className="tracking-tight text-amber-500">{"★".repeat(llenas)}<span className="text-linea">{"★".repeat(5 - llenas)}</span></span>
      <span aria-hidden className="font-semibold text-tinta">{valor.toFixed(1).replace(".", ",")}</span>
      <span aria-hidden className="text-gris">({total})</span>
    </span>
  );
}
