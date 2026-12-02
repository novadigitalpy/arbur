import { describe, expect, it } from "vitest";
import { construirQuery, hayFiltros, parsearFiltros, totalPaginas } from "./filtros";
import { COLORES_CATEGORIA, colorDe } from "./paleta";
import { jsonLdProfesional, serializarJsonLd } from "./seo";
import { interesSchema } from "../validacion/interes";
import type { PerfilPublico } from "./datos";

describe("parsearFiltros", () => {
  it("sanea valores peligrosos o inválidos", () => {
    const f = parsearFiltros({ servicio: "../etc", calif: "9", orden: "drop table", pagina: "-3", q: "  hola   mundo " });
    expect(f).toEqual({ servicio: undefined, calif: undefined, orden: "relevancia", pagina: 1, q: "hola mundo" });
  });
  it("acepta valores válidos y limita la página", () => {
    const f = parsearFiltros({ servicio: "detailing-y-pulido", calif: "4.5", orden: "precio_asc", pagina: "99999" });
    expect(f).toMatchObject({ servicio: "detailing-y-pulido", calif: 4.5, orden: "precio_asc", pagina: 500 });
    expect(hayFiltros(f)).toBe(true);
    expect(hayFiltros(parsearFiltros({}))).toBe(false);
  });
  it("totalPaginas y construirQuery", () => {
    expect(totalPaginas(0)).toBe(1);
    expect(totalPaginas(25)).toBe(3);
    expect(construirQuery({ a: 1, b: undefined, c: "x y" })).toBe("?a=1&c=x+y");
    expect(construirQuery({})).toBe("");
  });
});

describe("paleta", () => {
  it("14 colores y fallback seguro", () => {
    expect(Object.keys(COLORES_CATEGORIA)).toHaveLength(14);
    expect(colorDe("plomeria")).toBe("plomeria");
    expect(colorDe("inventado")).toBe("otros");
    expect(colorDe(null)).toBe("otros");
  });
});

describe("JSON-LD", () => {
  const base: PerfilPublico = {
    slug: "x", perfilId: "p", nombre: "Pedro", fotoPath: null, descripcion: null, anios: null, fundador: false, antecedentes: false, plan: null, calificacion: 0, resenasTotal: 0,
    trabajos: 0, destacado: false, creadoEn: "2026-01-01", servicios: [], zonas: [], fotos: [], resenas: [], distribucion: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  };
  it("sin reseñas reales no publica aggregateRating", () => {
    expect(jsonLdProfesional(base)).not.toHaveProperty("aggregateRating");
    expect(jsonLdProfesional({ ...base, calificacion: 4.5, resenasTotal: 3 })).toHaveProperty("aggregateRating");
  });
  it("escapa < para no cerrar el script", () => {
    expect(serializarJsonLd({ a: "</script><b>" })).not.toContain("</script>");
  });
});

describe("interesSchema", () => {
  const ok = { ciudad: "asuncion", consentimiento: true };
  it("normaliza teléfono y correo", () => {
    const t = interesSchema.parse({ ...ok, contacto: "0981 123 456" });
    expect(t.telefono).toBe("+595981123456");
    expect(t.email).toBeNull();
    const e = interesSchema.parse({ ...ok, contacto: "  Ana@Correo.COM " });
    expect(e.email).toBe("ana@correo.com");
  });
  it("exige consentimiento y contacto válido", () => {
    expect(interesSchema.safeParse({ ...ok, consentimiento: false, contacto: "ana@correo.com" }).success).toBe(false);
    expect(interesSchema.safeParse({ ...ok, contacto: "no-es-nada" }).success).toBe(false);
    expect(interesSchema.safeParse({ ...ok, contacto: "a@b" }).success).toBe(false);
    expect(interesSchema.safeParse({ ciudad: "Mal Slug!", consentimiento: true, contacto: "ana@correo.com" }).success).toBe(false);
  });
});
