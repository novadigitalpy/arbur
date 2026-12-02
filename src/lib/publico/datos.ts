import { unstable_cache } from "next/cache";
import { createClientePublico } from "@/lib/supabase/publico";
import type { Database } from "@/types/database";
import { POR_PAGINA, type Orden } from "./filtros";

export type ProfesionalResumen = Database["public"]["Functions"]["fn_buscar_profesionales"]["Returns"][number];
export type Categoria = { id: string; nombre: string; slug: string; descripcion: string | null; color_clave: string; orden: number };
export type Ciudad = { id: string; nombre: string; slug: string; departamento: string };
export type Servicio = { id: string; nombre: string; slug: string; categoria_id: string };
export type Combinacion = { categoria: string; ciudad: string; profesionales: number };

/** Ejecuta una consulta cacheada; si falla (red caída, build sin base) devuelve el valor de reserva y NO cachea el fallo. */
async function conCache<T>(clave: string[], segundos: number, fn: () => Promise<T>, reserva: T): Promise<T> {
  try {
    return await unstable_cache(fn, clave, { revalidate: segundos, tags: ["publico"] })();
  } catch (e) {
    console.error(`[publico] ${clave.join("/")} falló:`, e instanceof Error ? e.message : e);
    return reserva;
  }
}

export const obtenerCategorias = () =>
  conCache(["categorias"], 3600, async () => {
    const { data, error } = await createClientePublico()
      .from("categorias").select("id, nombre, slug, descripcion, color_clave, orden").eq("activo", true).order("orden");
    if (error) throw error;
    return data as Categoria[];
  }, [] as Categoria[]);

export const obtenerCiudades = () =>
  conCache(["ciudades"], 3600, async () => {
    const { data, error } = await createClientePublico()
      .from("ciudades").select("id, nombre, slug, departamentos(nombre)").eq("activo", true).order("nombre");
    if (error) throw error;
    return (data ?? []).map((c) => ({ id: c.id, nombre: c.nombre, slug: c.slug, departamento: c.departamentos?.nombre ?? "" })) as Ciudad[];
  }, [] as Ciudad[]);

export const obtenerServicios = () =>
  conCache(["servicios"], 3600, async () => {
    const { data, error } = await createClientePublico()
      .from("servicios").select("id, nombre, slug, categoria_id").eq("activo", true).order("nombre");
    if (error) throw error;
    return data as Servicio[];
  }, [] as Servicio[]);

/** Mínimo de profesionales verificados para "abrir" una ciudad/categoría (parámetro público de configuración). */
export const obtenerMinimoOleada = () =>
  conCache(["minimo-oleada"], 600, async () => {
    const { data, error } = await createClientePublico().from("configuracion").select("valor").eq("clave", "min_profesionales_oleada").maybeSingle();
    if (error) throw error;
    const n = Number(data?.valor);
    return Number.isFinite(n) && n > 0 ? n : 3;
  }, 3);

export const obtenerCombinaciones = () =>
  conCache(["combinaciones"], 600, async () => {
    const { data, error } = await createClientePublico().rpc("fn_combinaciones_activas");
    if (error) throw error;
    return (data ?? []).map((r) => ({ categoria: r.categoria, ciudad: r.ciudad, profesionales: Number(r.profesionales) })) as Combinacion[];
  }, [] as Combinacion[]);

export type ArgsBusqueda = { categoria?: string; ciudad?: string; servicio?: string; texto?: string; calif?: number; orden?: Orden; pagina?: number; porPagina?: number };

export async function buscarProfesionales(a: ArgsBusqueda): Promise<{ filas: ProfesionalResumen[]; total: number }> {
  const porPagina = a.porPagina ?? POR_PAGINA;
  const pagina = a.pagina ?? 1;
  const clave = ["buscar", JSON.stringify([a.categoria, a.ciudad, a.servicio, a.texto, a.calif, a.orden, pagina, porPagina])];
  return conCache(clave, 120, async () => {
    const { data, error } = await createClientePublico().rpc("fn_buscar_profesionales", {
      p_categoria: a.categoria, p_ciudad: a.ciudad, p_servicio: a.servicio, p_texto: a.texto,
      p_calif_min: a.calif, p_orden: a.orden ?? "relevancia", p_limite: porPagina, p_offset: (pagina - 1) * porPagina,
    });
    if (error) throw error;
    const filas = data ?? [];
    return { filas, total: filas.length ? Number(filas[0]!.total) : 0 };
  }, { filas: [] as ProfesionalResumen[], total: 0 });
}

export type PerfilPublico = {
  slug: string; perfilId: string; nombre: string; fotoPath: string | null; descripcion: string | null;
  anios: number | null; fundador: boolean; antecedentes: boolean; plan: string | null; calificacion: number; resenasTotal: number; trabajos: number; destacado: boolean; creadoEn: string;
  servicios: { titulo: string; descripcion: string | null; precio: number | null; unidad: string | null; servicio: string; categoria: { nombre: string; slug: string; color: string } }[];
  zonas: { ciudad: string; slug: string; departamento: string }[];
  fotos: { path: string; descripcion: string | null }[];
  resenas: { id: string; calificacion: number; comentario: string | null; respuesta: string | null; creadoEn: string; servicio: string; nombreCliente: string | null }[];
  distribucion: { 1: number; 2: number; 3: number; 4: number; 5: number };
};

export async function obtenerPerfil(slug: string): Promise<PerfilPublico | null> {
  return conCache(["perfil", slug], 300, async () => {
    const db = createClientePublico();
    const { data: p, error } = await db.from("profesionales")
      .select("perfil_id, slug, nombre_publico, foto_path, descripcion, anios_experiencia, calificacion_prom, resenas_total, trabajos_completados, destacado_hasta, creado_en, fundador, insignia_antecedentes")
      .eq("slug", slug).maybeSingle();
    if (error) throw error;
    if (!p) return null;
    const [srv, cob, fot, res, plan] = await Promise.all([
      db.from("profesional_servicios")
        .select("titulo, descripcion, precio_desde_gs, unidad, servicios(nombre, categorias(nombre, slug, color_clave))")
        .eq("profesional_id", p.perfil_id).eq("activo", true).order("creado_en"),
      db.from("profesional_cobertura").select("ciudades(nombre, slug, departamentos(nombre))").eq("profesional_id", p.perfil_id),
      db.from("fotos_trabajos").select("path, descripcion").eq("profesional_id", p.perfil_id).order("orden").limit(12),
      db.rpc("fn_resenas_publicas", { p_slug: slug, p_limite: 10, p_offset: 0 }),
      db.from("profesional_plan_publico").select("etiqueta").eq("profesional_id", p.perfil_id).gt("hasta", new Date().toISOString()).maybeSingle(),
    ]);
    const resumen = await db.rpc("fn_resumen_resenas", { p_slug: slug });
    for (const r of [srv, cob, fot, res, plan, resumen]) if (r.error) throw r.error;
    const d = (resumen.data ?? {}) as Record<string, number>;
    return {
      slug: p.slug, perfilId: p.perfil_id, nombre: p.nombre_publico, fotoPath: p.foto_path, descripcion: p.descripcion,
      anios: p.anios_experiencia, fundador: p.fundador, antecedentes: p.insignia_antecedentes, plan: plan.data?.etiqueta ?? null, calificacion: Number(p.calificacion_prom), resenasTotal: p.resenas_total, trabajos: p.trabajos_completados,
      destacado: !!p.destacado_hasta && new Date(p.destacado_hasta) > new Date(), creadoEn: p.creado_en,
      servicios: (srv.data ?? []).map((s) => ({
        titulo: s.titulo, descripcion: s.descripcion, precio: s.precio_desde_gs, unidad: s.unidad,
        servicio: s.servicios?.nombre ?? "", categoria: { nombre: s.servicios?.categorias?.nombre ?? "", slug: s.servicios?.categorias?.slug ?? "otros", color: s.servicios?.categorias?.color_clave ?? "otros" },
      })),
      zonas: (cob.data ?? []).filter((c) => c.ciudades).map((c) => ({ ciudad: c.ciudades!.nombre, slug: c.ciudades!.slug, departamento: c.ciudades!.departamentos?.nombre ?? "" })),
      fotos: fot.data ?? [],
      resenas: (res.data ?? []).map((r) => ({ id: r.id, calificacion: r.calificacion, comentario: r.comentario, respuesta: r.respuesta_pro, creadoEn: r.creado_en, servicio: r.servicio, nombreCliente: r.nombre_cliente })),
      distribucion: { 1: d.d1 ?? 0, 2: d.d2 ?? 0, 3: d.d3 ?? 0, 4: d.d4 ?? 0, 5: d.d5 ?? 0 },
    } satisfies PerfilPublico;
  }, null);
}
