import { describe, expect, it } from "vitest";
import { mensajeDeError } from "./errores";
import { destinoSeguro } from "./permisos";

describe("mensajeDeError", () => {
  it("traduce códigos de negocio", () => {
    expect(mensajeDeError({ message: "SALDO_INSUFICIENTE" })).toMatch(/Recargá/);
    expect(mensajeDeError({ message: "CONTACTO_BLOQUEADO" })).toMatch(/seguridad/);
  });
  it("traduce errores de permisos sin exponer detalles", () => {
    expect(mensajeDeError({ message: 'new row violates row-level security policy for table "pedidos"' })).toBe("No tenés permiso para hacer esto.");
  });
  it("nunca devuelve el error técnico", () => {
    const m = mensajeDeError({ message: "PostgrestError: 23505 duplicate key value violates unique constraint" });
    expect(m).not.toMatch(/23505|Postgrest|duplicate/);
  });
});

describe("destinoSeguro (anti open-redirect)", () => {
  it("acepta rutas internas", () => expect(destinoSeguro("/pro")).toBe("/pro"));
  it.each(["https://malo.com", "//malo.com", "/\\malo.com", "javascript:alert(1)", "", null, undefined])(
    "rechaza %s",
    (v) => expect(destinoSeguro(v as string | null | undefined)).toBeNull()
  );
});
