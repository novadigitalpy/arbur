import { describe, expect, it } from "vitest";
import { esRutaPrivada, RUTAS_PRIVADAS } from "./proxy";

describe("protección de rutas (primera barrera; la real es RLS y las funciones fn_*)", () => {
  it("exige sesión en los paneles y las pantallas de cuenta", () => {
    for (const r of ["/cliente", "/cliente/pedidos/123", "/pro", "/pro/billetera/recargar", "/admin", "/admin/usuarios/abc", "/cuenta", "/cuenta/privacidad", "/seguridad", "/notificaciones"]) expect(esRutaPrivada(r), r).toBe(true);
  });
  it("las páginas públicas siguen abiertas", () => {
    for (const r of ["/", "/login", "/registro", "/recuperar", "/servicios", "/servicios/plomeria/asuncion", "/profesional/pedro-detailing", "/terminos", "/privacidad", "/api/salud"]) expect(esRutaPrivada(r), r).toBe(false);
  });
  it("no confunde prefijos parecidos (/profesional no es /pro, /administracion no es /admin)", () => {
    expect(esRutaPrivada("/profesional/x")).toBe(false);
    expect(esRutaPrivada("/administracion")).toBe(false);
    expect(esRutaPrivada("/cuentas")).toBe(false);
  });
  it("la lista no tiene duplicados ni barras finales", () => {
    expect(new Set(RUTAS_PRIVADAS).size).toBe(RUTAS_PRIVADAS.length);
    for (const r of RUTAS_PRIVADAS) expect(r.endsWith("/")).toBe(false);
  });
});
