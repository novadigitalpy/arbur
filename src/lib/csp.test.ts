import { afterEach, describe, expect, it, vi } from "vitest";

async function cabeceras(env: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  const cfg = (await import("../../next.config.mjs")).default as { headers: () => Promise<{ headers: { key: string; value: string }[] }[]> };
  const h = (await cfg.headers())[0]!.headers;
  return Object.fromEntries(h.map((x) => [x.key, x.value]));
}
afterEach(() => { vi.unstubAllEnvs(); });

describe("cabeceras de seguridad (next.config.mjs)", () => {
  it("siempre: no se puede incrustar el sitio, HSTS, nosniff, sin referrer de otros orígenes", async () => {
    const h = await cabeceras({ NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co" });
    expect(h["Content-Security-Policy"]).toContain("frame-ancestors 'none'");
    expect(h["Content-Security-Policy"]).toContain("object-src 'none'");
    expect(h["Content-Security-Policy"]).toContain("base-uri 'self'");
    expect(h["X-Frame-Options"]).toBe("DENY");
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Strict-Transport-Security"]).toContain("max-age=63072000");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["Permissions-Policy"]).toContain("camera=()");
  });
  it("sin CAPTCHA configurado no se abre ningún dominio extra ni se permiten iframes", async () => {
    const csp = (await cabeceras({ NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co" }))["Content-Security-Policy"]!;
    expect(csp).not.toContain("cloudflare");
    expect(csp).toContain("frame-src 'none'");
  });
  it("con Turnstile configurado se permite SOLO challenges.cloudflare.com (script, iframe y verificación)", async () => {
    const csp = (await cabeceras({ NEXT_PUBLIC_SUPABASE_URL: "https://ref.supabase.co", NEXT_PUBLIC_TURNSTILE_SITE_KEY: "sitio" }))["Content-Security-Policy"]!;
    expect(csp).toMatch(/script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(csp).toMatch(/connect-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(csp).toContain("frame-src https://challenges.cloudflare.com");
    expect(csp).not.toMatch(/\*\.cloudflare/);
  });
});
