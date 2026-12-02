import { describe, expect, it } from "vitest";
import { categoriaSchema, ciudadSchema, codigoRespaldoSchema, codigoTotpSchema, motivoAdminSchema, paginaDe, servicioSchema, textoAccion } from "./admin";

const id = "11111111-1111-4111-8111-111111111111";

describe("panel de administración: validación", () => {
  it("el motivo exige al menos 5 caracteres", () => {
    expect(motivoAdminSchema.safeParse("ok").success).toBe(false);
    expect(motivoAdminSchema.safeParse("Denuncias reiteradas").success).toBe(true);
  });
  it("la categoría valida nombre, identificador y orden", () => {
    expect(categoriaSchema.safeParse({ id: "", nombre: "Mascotas", slug: "mascotas", descripcion: "", orden: "120", activo: "on" }).success).toBe(true);
    expect(categoriaSchema.safeParse({ id: "", nombre: "M", slug: "mascotas", orden: 1, activo: "" }).success).toBe(false);
    expect(categoriaSchema.safeParse({ id: "", nombre: "Mascotas", slug: "Con Espacios", orden: 1, activo: "" }).success).toBe(false);
    expect(categoriaSchema.safeParse({ id: "", nombre: "Mascotas", slug: "mascotas", orden: 10000, activo: "" }).success).toBe(false);
  });
  it("una casilla sin marcar significa pausado", () => {
    const r = servicioSchema.parse({ id: "", categoria_id: id, nombre: "Paseo", slug: "paseo", activo: undefined });
    expect(r.activo).toBe(false);
    expect(r.id).toBeNull();
  });
  it("la ciudad pide un departamento válido", () => {
    expect(ciudadSchema.safeParse({ id: "", departamento_id: "x", nombre: "Luque", slug: "luque", activo: "on" }).success).toBe(false);
    expect(ciudadSchema.safeParse({ id: id, departamento_id: id, nombre: "Luque", slug: "luque", activo: "on" }).success).toBe(true);
  });
  it("acepta el código de respaldo con o sin guiones y el TOTP de 6 dígitos", () => {
    expect(codigoRespaldoSchema.safeParse("1a2b-3c4d-5e6f").success).toBe(true);
    expect(codigoRespaldoSchema.safeParse("1a2b3c4d5e6f").success).toBe(true);
    expect(codigoRespaldoSchema.safeParse("hola").success).toBe(false);
    expect(codigoTotpSchema.safeParse("123456").success).toBe(true);
    expect(codigoTotpSchema.safeParse("12345").success).toBe(false);
  });
  it("la página es un entero positivo y razonable", () => {
    expect(paginaDe("3")).toBe(3); expect(paginaDe("0")).toBe(1); expect(paginaDe("-2")).toBe(1); expect(paginaDe("abc")).toBe(1); expect(paginaDe(undefined)).toBe(1);
  });
  it("traduce las acciones de auditoría", () => {
    expect(textoAccion("bloquear_cuenta")).toBe("Bloqueó una cuenta");
    expect(textoAccion("accion_rara_nueva")).toBe("accion rara nueva");
  });
});
