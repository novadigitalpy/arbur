import Link from "next/link";
import { CALIFICACIONES, type Filtros } from "@/lib/publico/filtros";

const ORDENES: [string, string][] = [
  ["relevancia", "Más relevantes"], ["calificacion", "Mejor calificados"], ["precio_asc", "Precio: menor a mayor"],
  ["precio_desc", "Precio: mayor a menor"], ["recientes", "Más nuevos"],
];

/** Filtros como formulario GET (funciona sin JavaScript y cada combinación tiene su URL). */
export function FiltrosListado({ base, filtros, servicios }: { base: string; filtros: Filtros; servicios: { nombre: string; slug: string }[] }) {
  const campo = "h-11 w-full rounded-xl border border-linea bg-white px-3 text-sm text-tinta";
  return (
    <form action={base} method="get" className="grid gap-3 rounded-2xl border border-linea bg-white p-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]" aria-label="Filtrar resultados">
      <label className="text-sm font-semibold text-tinta">Servicio
        <select name="servicio" defaultValue={filtros.servicio ?? ""} className={`${campo} mt-1`}>
          <option value="">Todos</option>
          {servicios.map((s) => <option key={s.slug} value={s.slug}>{s.nombre}</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold text-tinta">Calificación
        <select name="calif" defaultValue={filtros.calif ?? ""} className={`${campo} mt-1`}>
          <option value="">Cualquiera</option>
          {CALIFICACIONES.map((c) => <option key={c} value={c}>{String(c).replace(".", ",")} ★ o más</option>)}
        </select>
      </label>
      <label className="text-sm font-semibold text-tinta">Ordenar por
        <select name="orden" defaultValue={filtros.orden} className={`${campo} mt-1`}>
          {ORDENES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
        </select>
      </label>
      <div className="flex items-end gap-2">
        <button type="submit" className="h-11 flex-1 rounded-xl bg-cat-base px-5 text-sm font-bold text-cat-sobre">Aplicar</button>
        <Link href={base} className="inline-flex h-11 items-center rounded-xl border border-linea px-4 text-sm font-semibold text-tinta hover:bg-marca-tinte">Limpiar</Link>
      </div>
    </form>
  );
}
