import Image from "next/image";
import Link from "next/link";
import { formatoGs } from "@/lib/dinero";
import type { ProfesionalResumen } from "@/lib/publico/datos";
import { urlArchivoPublico } from "@/lib/sitio";
import { Estrellas } from "./Estrellas";

export const iniciales = (nombre: string) =>
  nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");

/** Tarjeta de un profesional en listados. `color` = clave de la paleta de su categoría principal. */
export function TarjetaProfesional({ p, color }: { p: ProfesionalResumen; color: string }) {
  const foto = urlArchivoPublico("avatares", p.foto_path);
  return (
    <article data-cat={color} className="overflow-hidden rounded-2xl border border-linea bg-white shadow-sm transition hover:shadow-md">
      <div className="h-2 bg-cat-base" />
      <div className="p-4">
        <div className="flex items-start gap-3">
          {foto ? (
            <Image src={foto} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-2xl object-cover" />
          ) : (
            <div aria-hidden className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-cat-tinte text-lg font-extrabold text-cat-texto">{iniciales(p.nombre_publico)}</div>
          )}
          <div className="min-w-0">
            <h3 className="truncate text-lg font-extrabold leading-tight text-tinta">
              <Link href={`/profesional/${p.slug}`} className="after:absolute after:inset-0 hover:underline focus-visible:outline-none">{p.nombre_publico}</Link>
            </h3>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-bold text-emerald-800">✔ Verificado</span>
              {p.destacado ? <span className="rounded-full bg-cat-tinte px-2 py-0.5 text-xs font-bold text-cat-texto">Destacado</span> : null}
            </div>
          </div>
        </div>
        <div className="mt-3"><Estrellas valor={Number(p.calificacion_prom)} total={p.resenas_total} /></div>
        {p.servicios?.length ? <p className="mt-2 line-clamp-2 text-sm text-gris">{p.servicios.join(" · ")}</p> : null}
        {p.ciudades?.length ? <p className="mt-1 text-sm text-gris">📍 {p.ciudades.slice(0, 3).join(", ")}{p.ciudades.length > 3 ? "…" : ""}</p> : null}
        <div className="mt-3 flex items-end justify-between gap-3">
          <p className="text-sm text-gris">{p.precio_desde_gs ? <>Desde <b className="text-lg text-tinta">{formatoGs(p.precio_desde_gs)}</b></> : "Consultá el precio"}</p>
          <span className="relative z-10 inline-flex h-10 items-center rounded-xl bg-cat-base px-4 text-sm font-bold text-cat-sobre">Ver perfil</span>
        </div>
      </div>
    </article>
  );
}
