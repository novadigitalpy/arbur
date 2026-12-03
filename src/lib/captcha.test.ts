import { afterEach, describe, expect, it, vi } from "vitest";
import { captchaActivo, captchaValido } from "./captcha";

const ok = (success: boolean) => vi.fn(async () => ({ ok: true, json: async () => ({ success }) }) as unknown as Response) as unknown as typeof fetch;
afterEach(() => { vi.unstubAllEnvs(); });
const activar = () => { vi.stubEnv("NEXT_PUBLIC_TURNSTILE_SITE_KEY", "sitio"); vi.stubEnv("TURNSTILE_SECRET_KEY", "secreto-de-prueba"); };

describe("CAPTCHA opcional", () => {
  it("sin claves no se activa y no bloquea a nadie", async () => {
    expect(captchaActivo()).toBe(false);
    expect(await captchaValido(null, null, vi.fn() as unknown as typeof fetch)).toBe(true);
  });
  it("con claves exige un token", async () => {
    activar();
    expect(captchaActivo()).toBe(true);
    expect(await captchaValido(null, "1.1.1.1", ok(true))).toBe(false);
    expect(await captchaValido("x".repeat(3000), "1.1.1.1", ok(true))).toBe(false);
  });
  it("acepta el token que Turnstile valida y rechaza el que no", async () => {
    activar();
    expect(await captchaValido("token", "1.1.1.1", ok(true))).toBe(true);
    expect(await captchaValido("token", "1.1.1.1", ok(false))).toBe(false);
  });
  it("manda el secreto solo al servidor de Turnstile, junto con la IP", async () => {
    activar();
    const f = ok(true);
    await captchaValido("tok", "9.9.9.9", f);
    const [url, init] = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    expect(String(init.body)).toContain("secret=secreto-de-prueba");
    expect(String(init.body)).toContain("remoteip=9.9.9.9");
  });
  it("si Turnstile no responde se deja pasar (para no cortar los registros) y queda en el log", async () => {
    activar();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await captchaValido("tok", null, vi.fn(async () => { throw new Error("sin red"); }) as unknown as typeof fetch)).toBe(true);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });
});
