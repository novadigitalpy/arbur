import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Estrellas } from "@/components/publico/Estrellas";
import { JsonLd } from "@/components/publico/JsonLd";
import { iniciales } from "@/components/publico/TarjetaProfesional";
import { formatoGs } from "@/lib/dinero";
import { obtenerPerfil } from "@/lib/publico/datos";
import { colorDe } from "@/lib/publico/paleta";
import { jsonLdMigas, jsonLdProfesional } from "@/lib/publico/seo";
import { SITIO, urlArchivoPublico } from "@/lib/sitio";

export const revalidate = 300;
type Props = { params: Promise<{ slug: string }> };
const SLUG = /^[a-z0-9-]{1,120}$/;
const fecha = (iso: string) => new Intl.DateTimeFormat("es-PY", { month: "long", year: "numeric" }).format(new Date(iso));

async function cargar(slug: string) { return SLUG.test(slug) ? obtenerPerfil(slug) : null; }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await cargar((await params).slug);
  if (!p) return { title: "No encontrado", robots: { index: false } };
  const cat = p.servicios[0]?.categoria.nombre;
  const ciudad = p.zonas[0]?.ciudad;
  return {
    title: `${p.nombre}${cat ? ` · ${cat}` : ""}${ciudad ? ` en ${ciudad}` : ""} · ${SITIO.nombre}`,
    description: (p.descripcion ?? `Perfil verificado de ${p.nombre} en ${SITIO.nombre}: servicios, precios, trabajos y calificaciones.`).slice(0, 155),
    alternates: { canonical: `/profesional/${p.slug}` },
    openGraph: { type: "profile", title: p.nombre, url: `/profesional/${p.slug}` },
  };
}

export default async function PerfilPage({ params }: Props) {
  const p = await cargar((await params).slug);
  if (!p) notFound();
  const foto = urlArchivoPublico("avatares", p.fotoPath);
  const principal = p.servicios[0]?.categoria;
  const color = colorDe(principal?.color);
  const migas = [{ nombre: "Inicio", ruta: "/" }, ...(principal ? [{ nombre: principal.nombre, ruta: `/servicios/${principal.slug}` }] : []), { nombre: p.nombre, ruta: `/profesional/${p.slug}` }];
  return (
    <div data-cat={color}>
      <JsonLd datos={jsonLdProfesional(p)} />
      <JsonLd datos={jsonLdMigas(migas)} />
      <section className="bg-cat-base text-cat-sobre">
        <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 sm:flex-row sm:items-center">
          {foto ? <Image src={foto} alt={`Foto de ${p.nombre}`} width={96} height={96} priority className="h-24 w-24 rounded-3xl object-cover ring-4 ring-white/30" />
            : <div aria-hidden className="grid h-24 w-24 place-items-center rounded-3xl bg-white/20 text-3xl font-extrabold">{iniciales(p.nombre)}</div>}
          <div>
            <h1 className="text-3xl font-extrabold">{p.nombre}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-emerald-800">✔ Identidad verificada</span>
              {p.antecedentes ? <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-emerald-800">✔ Antecedentes verificados</span> : null}
              {p.plan ? <span data-testid="etiqueta-plan" className="rounded-full bg-white px-2.5 py-0.5 font-bold text-amber-800">★ {p.plan}</span> : null}
              {p.fundador ? <span className="rounded-full bg-white px-2.5 py-0.5 font-bold text-violet-800">⭐ Profesional fundador</span> : null}
              {principal ? <span>{principal.nombre}</span> : null}
              {p.anios ? <span>· {p.anios} año{p.anios === 1 ? "" : "s"} de experiencia</span> : null}
            </p>
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 lg:grid-cols-[1fr_320px]">
        <div className="space-y-10">
          <section aria-labelledby="h-sobre">
            <h2 id="h-sobre" className="text-xl font-extrabold">Sobre {p.nombre}</h2>
            <p className="mt-2 whitespace-pre-line text-gris">{p.descripcion ?? "Este profesional todavía no agregó una descripción."}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gris">
              <Estrellas valor={p.calificacion} total={p.resenasTotal} />
              <span>{p.trabajos} trabajo{p.trabajos === 1 ? "" : "s"} completado{p.trabajos === 1 ? "" : "s"}</span>
              <span>En {SITIO.nombre} desde {fecha(p.creadoEn)}</span>
            </div>
          </section>

          <section aria-labelledby="h-srv">
            <h2 id="h-srv" className="text-xl font-extrabold">Servicios</h2>
            {p.servicios.length ? (
              <ul className="mt-3 space-y-3">
                {p.servicios.map((s, i) => (
                  <li key={i} className="rounded-2xl border border-linea bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div><h3 className="font-extrabold">{s.titulo}</h3><p className="text-xs font-semibold text-cat-texto">{s.categoria.nombre}</p></div>
                      <p className="shrink-0 text-right text-sm text-gris">{s.precio ? <>Desde <b className="block text-lg text-tinta">{formatoGs(s.precio)}</b>{s.unidad ? <span>{s.unidad}</span> : null}</> : "Consultá"}</p>
                    </div>
                    {s.descripcion ? <p className="mt-2 text-sm text-gris">{s.descripcion}</p> : null}
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-gris">Sin servicios publicados todavía.</p>}
          </section>

          {p.fotos.length ? (
            <section aria-labelledby="h-fotos">
              <h2 id="h-fotos" className="text-xl font-extrabold">Trabajos realizados</h2>
              <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {p.fotos.map((f) => {
                  const u = urlArchivoPublico("trabajos", f.path);
                  return u ? <li key={f.path}><Image src={u} alt={f.descripcion ?? `Trabajo de ${p.nombre}`} width={400} height={300} loading="lazy" className="aspect-[4/3] w-full rounded-2xl object-cover" /></li> : null;
                })}
              </ul>
            </section>
          ) : null}

          <section aria-labelledby="h-res">
            <h2 id="h-res" className="text-xl font-extrabold">Opiniones de clientes</h2>
            {p.resenas.length ? (
              <>
                <div className="mt-3 rounded-2xl border border-linea bg-white p-4" data-testid="distribucion-resenas">
                  <Estrellas valor={p.calificacion} total={p.resenasTotal} tamano="lg" />
                  <ul className="mt-3 space-y-1.5">
                    {([5, 4, 3, 2, 1] as const).map((n) => {
                      const cant = p.distribucion[n];
                      const pct = p.resenasTotal ? Math.round((cant / p.resenasTotal) * 100) : 0;
                      return (
                        <li key={n} className="flex items-center gap-2 text-sm text-gris">
                          <span className="w-12 shrink-0">{n} ★</span>
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-linea"><span className="block h-full rounded-full bg-amber-500" style={{ width: `${pct}%` }} /></span>
                          <span className="w-8 shrink-0 text-right">{cant}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <ul className="mt-3 space-y-3">
                  {p.resenas.map((r) => (
                    <li key={r.id} className="rounded-2xl border border-linea bg-white p-4">
                      <div className="flex items-center justify-between"><Estrellas valor={r.calificacion} total={1} /><time dateTime={r.creadoEn} className="text-xs text-gris">{fecha(r.creadoEn)}</time></div>
                      <p className="mt-1 text-xs text-gris">{r.nombreCliente ?? "Cliente verificado"} · {r.servicio}</p>
                      {r.comentario ? <p className="mt-2 text-gris">{r.comentario}</p> : null}
                      {r.respuesta ? <p className="mt-2 rounded-xl bg-cat-tinte p-3 text-sm text-tinta"><b>Respuesta de {p.nombre}:</b> {r.respuesta}</p> : null}
                    </li>
                  ))}
                </ul>
              </>
            ) : <p className="mt-2 text-gris">Todavía no tiene opiniones. Las reseñas solo las dejan clientes que contrataron un trabajo real.</p>}
          </section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-2xl border border-linea bg-white p-5">
            <h2 className="text-lg font-extrabold">Pedile una cotización</h2>
            <p className="mt-1 text-sm text-gris">Contale qué necesitás y {p.nombre} te responde con un precio. Tu teléfono y tu dirección solo se comparten si aceptás su cotización.</p>
            <Link href={`/cliente/pedidos/nuevo?profesional=${p.slug}`} className="mt-3 inline-flex h-12 w-full items-center justify-center rounded-xl bg-cat-base font-bold text-cat-sobre" data-testid="pedir-cotizacion">Pedir cotización</Link>
            <p className="mt-2 text-center text-xs text-gris">Necesitás una cuenta gratis. <Link href="/login" className="font-semibold underline">Ya tengo cuenta</Link></p>
          </div>
          {p.zonas.length ? (
            <div className="rounded-2xl border border-linea bg-white p-5">
              <h2 className="text-lg font-extrabold">Zonas de trabajo</h2>
              <ul className="mt-2 flex flex-wrap gap-2">{p.zonas.map((z) => <li key={z.slug} className="rounded-full bg-cat-tinte px-3 py-1 text-sm font-semibold text-cat-texto">{z.ciudad}</li>)}</ul>
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
