import { describe, expect, it } from "vitest";
import { telefonoPY, montoGs } from "./comunes";
import { loginSchema, registroSchema } from "./auth";

describe("telefonoPY", () => {
  it.each([
    ["0981 123 456", "+595981123456"],
    ["0981123456", "+595981123456"],
    ["+595 981 123 456", "+595981123456"],
    ["595981123456", "+595981123456"],
    ["(0971) 555-777", "+595971555777"],
  ])("normaliza %s", (entrada, esperado) => {
    expect(telefonoPY.parse(entrada)).toBe(esperado);
  });
  it.each(["", "123", "abcdefghij", "0181 123"])("rechaza %s", (v) => {
    expect(telefonoPY.safeParse(v).success).toBe(false);
  });
});

describe("montoGs", () => {
  it("acepta enteros positivos", () => expect(montoGs.parse("150000")).toBe(150000));
  it("rechaza decimales, cero, negativos y exageraciones", () => {
    for (const v of ["150.5", "0", "-1", "99999999999"]) expect(montoGs.safeParse(v).success).toBe(false);
  });
});

describe("auth", () => {
  it("login normaliza el correo", () => {
    expect(loginSchema.parse({ email: "  DAVE@Ejemplo.PY ", password: "x" }).email).toBe("dave@ejemplo.py");
  });
  it("registro exige todo y contraseña de 8+", () => {
    const base = { nombre: "Ana", apellido: "Gómez", telefono: "0981123456", email: "a@b.py", password: "12345678" };
    expect(registroSchema.safeParse(base).success).toBe(true);
    expect(registroSchema.safeParse({ ...base, password: "1234567" }).success).toBe(false);
    expect(registroSchema.safeParse({ ...base, telefono: "123" }).success).toBe(false);
    expect(registroSchema.safeParse({ ...base, nombre: "" }).success).toBe(false);
  });
  it("registro IGNORA campos de privilegio enviados por un atacante", () => {
    const r = registroSchema.parse({
      nombre: "Ana", apellido: "Gómez", telefono: "0981123456", email: "a@b.py", password: "12345678",
      es_admin: true, role: "admin",
    } as unknown);
    expect("es_admin" in r).toBe(false);
    expect("role" in r).toBe(false);
  });
});
