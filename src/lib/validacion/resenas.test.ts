import { describe, expect, it } from "vitest";
import { denunciaSchema, horasDesde, reclamoSchema, resenaSchema, resolverReclamoSchema, resultadosPosibles } from "./resenas";

const id = "11111111-1111-4111-8111-111111111111";

describe("reseñas y reclamos: validación", () => {
  it("la reseña pide de 1 a 5 estrellas", () => {
    expect(resenaSchema.safeParse({ pedido_id: id, calificacion: "5", comentario: "Muy bien", mostrar_nombre: "on" }).success).toBe(true);
    expect(resenaSchema.safeParse({ pedido_id: id, calificacion: "0", mostrar_nombre: "" }).success).toBe(false);
    expect(resenaSchema.safeParse({ pedido_id: id, calificacion: "6", mostrar_nombre: "" }).success).toBe(false);
  });
  it("por defecto la reseña es anónima y el comentario vacío queda en null", () => {
    const r = resenaSchema.parse({ pedido_id: id, calificacion: 4, comentario: "  ", mostrar_nombre: undefined });
    expect(r.mostrar_nombre).toBe(false);
    expect(r.comentario).toBeNull();
  });
  it("la denuncia solo acepta motivos de la lista", () => {
    expect(denunciaSchema.safeParse({ resena_id: id, motivo: "spam" }).success).toBe(true);
    expect(denunciaSchema.safeParse({ resena_id: id, motivo: "porque sí" }).success).toBe(false);
  });
  it("el reclamo exige motivo válido, descripción y máximo 3 fotos", () => {
    expect(reclamoSchema.safeParse({ motivo: "no_se_presento", descripcion: "No vino al horario acordado" }).success).toBe(true);
    expect(reclamoSchema.safeParse({ motivo: "otro", descripcion: "corto" }).success).toBe(false);
    expect(reclamoSchema.safeParse({ motivo: "enojado", descripcion: "Descripción suficientemente larga" }).success).toBe(false);
    expect(reclamoSchema.safeParse({ motivo: "otro", descripcion: "Descripción suficientemente larga", fotos: ["a", "b", "c", "d"] }).success).toBe(false);
  });
  it("la resolución se explica", () => {
    expect(resolverReclamoSchema.safeParse({ resultado: "cancelar_pedido", resolucion: "corto" }).success).toBe(false);
    expect(resolverReclamoSchema.safeParse({ resultado: "regalar", resolucion: "Resolución con explicación" }).success).toBe(false);
  });
  it("los resultados posibles dependen del estado del pedido", () => {
    expect(resultadosPosibles("en_disputa", 10000)).toEqual(["cancelar_pedido", "completar_pedido"]);
    expect(resultadosPosibles("completado", 10000)).toEqual(["reembolsar_comision", "sin_cambios"]);
    expect(resultadosPosibles("completado", 0)).toEqual(["sin_cambios"]);
  });
  it("cuenta las horas de antigüedad", () => {
    const ahora = new Date("2026-12-10T12:00:00Z").getTime();
    expect(horasDesde("2026-12-07T11:00:00Z", ahora)).toBe(73);
  });
});
