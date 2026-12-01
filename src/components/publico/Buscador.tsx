"use client";

import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";

type Cat = { nombre: string; slug: string };
type Srv = { nombre: string; slug: string; categoriaSlug: string };
type Ciu = { nombre: string; slug: string };

const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/**
 * Buscador "¿Qué necesitás? / ¿Dónde?". Sin JavaScript funciona como formulario hacia /buscar; con JavaScript,
 * si lo escrito coincide con una categoría o servicio, lleva directo a su página (mejor para el usuario y para SEO).
 */
export function Buscador({ categorias, servicios, ciudades }: { categorias: Cat[]; servicios: Srv[]; ciudades: Ciu[] }) {
  const router = useRouter();
  const id = useId();
  const [q, setQ] = useState("");
  const [ciudad, setCiudad] = useState("");

  function enviar(e: FormEvent) {
    e.preventDefault();
    const n = norm(q);
    const cat = categorias.find((c) => norm(c.nombre) === n);
    const srv = servicios.find((s) => norm(s.nombre) === n);
    if (cat || srv) {
      const slugCat = cat ? cat.slug : srv!.categoriaSlug;
      const filtro = !cat && srv ? `?servicio=${srv.slug}` : "";
      router.push(ciudad ? `/servicios/${slugCat}/${ciudad}${filtro}` : `/servicios/${slugCat}`);
      return;
    }
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (ciudad) params.set("ciudad", ciudad);
    router.push(`/buscar?${params.toString()}`);
  }

  return (
    <form action="/buscar" method="get" onSubmit={enviar} role="search" aria-label="Buscar profesionales"
      className="grid max-w-3xl gap-2 rounded-2xl bg-white p-2 shadow-lg sm:grid-cols-[1fr_1fr_auto]">
      <label className="block rounded-xl bg-papel px-4 py-2.5">
        <span className="block text-[11px] font-bold uppercase tracking-wider text-gris">¿Qué necesitás?</span>
        <input name="q" value={q} onChange={(e) => setQ(e.target.value)} list={`${id}-sugerencias`} maxLength={80} autoComplete="off"
          placeholder="Electricista, pulido de auto…" className="w-full bg-transparent text-base text-tinta outline-none placeholder:text-gris/70" />
        <datalist id={`${id}-sugerencias`}>
          {categorias.map((c) => <option key={c.slug} value={c.nombre} />)}
          {servicios.map((s) => <option key={s.slug} value={s.nombre} />)}
        </datalist>
      </label>
      <label className="block rounded-xl bg-papel px-4 py-2.5">
        <span className="block text-[11px] font-bold uppercase tracking-wider text-gris">¿Dónde?</span>
        <select name="ciudad" value={ciudad} onChange={(e) => setCiudad(e.target.value)} className="w-full bg-transparent text-base text-tinta outline-none">
          <option value="">Todo Paraguay</option>
          {ciudades.map((c) => <option key={c.slug} value={c.slug}>{c.nombre}</option>)}
        </select>
      </label>
      <button type="submit" className="h-14 rounded-xl bg-marca px-8 text-base font-bold text-white hover:bg-marca-oscuro sm:h-auto">Buscar</button>
    </form>
  );
}
