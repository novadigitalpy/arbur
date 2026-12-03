import { describe, expect, it, vi } from "vitest";
import { contrasenaFiltrada } from "./password-filtrada";

// SHA-1("password") = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8  → prefijo 5BAA6, sufijo 1E4C9B93F3F0682250B6CF8331B7EE68FD8
const SUFIJO = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";
const respuesta = (texto: string, ok = true) => vi.fn(async () => ({ ok, text: async () => texto }) as unknown as Response) as unknown as typeof fetch;

describe("contraseñas filtradas (k-anonymity)", () => {
  it("detecta una contraseña conocida", async () => {
    expect(await contrasenaFiltrada("password", respuesta(`0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${SUFIJO}:9545824\r\n011053FD0102E94D6AE2F8B83D76FAF94F6:1`))).toBe(true);
  });
  it("no la marca si el sufijo no está", async () => { expect(await contrasenaFiltrada("password", respuesta("0018A45C4D1DEF81644B54AB7F969B88D65:3\r\nFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF:2"))).toBe(false); });
  it("ignora las filas de relleno (contador 0)", async () => { expect(await contrasenaFiltrada("password", respuesta(`${SUFIJO}:0`))).toBe(false); });
  it("solo envía los primeros 5 caracteres del hash y pide relleno: la contraseña nunca sale", async () => {
    const f = respuesta("");
    await contrasenaFiltrada("password", f);
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.pwnedpasswords.com/range/5BAA6");
    const enviado = url.split("/range/")[1]!;
    expect(enviado).toBe("5BAA6");                       // solo 5 caracteres
    expect(enviado.toLowerCase()).not.toContain("passw");
    expect(url).not.toContain(SUFIJO.slice(0, 6));
    expect((init.headers as Record<string, string>)["Add-Padding"]).toBe("true");
  });
  it("si el servicio falla devuelve null (no bloquea a la persona)", async () => {
    expect(await contrasenaFiltrada("password", respuesta("", false))).toBeNull();
    expect(await contrasenaFiltrada("password", vi.fn(async () => { throw new Error("red caída"); }) as unknown as typeof fetch)).toBeNull();
  });
});
