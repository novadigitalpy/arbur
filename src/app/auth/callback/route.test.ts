import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const exchangeCodeForSession = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { exchangeCodeForSession } }),
}));

import { GET } from "./route";

const BASE = "http://localhost:3000";
const llamar = (qs: string) => GET(new NextRequest(`${BASE}/auth/callback${qs}`));
const destino = (r: Response) => new URL(r.headers.get("location") ?? "", BASE);

let logs: unknown[][];
beforeEach(() => {
  exchangeCodeForSession.mockReset();
  logs = [];
  vi.spyOn(console, "error").mockImplementation((...a) => void logs.push(a));
});
afterEach(() => vi.restoreAllMocks());

describe("GET /auth/callback", () => {
  it("retorno normal: canjea el código y va al destino pedido", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null });
    const r = await llamar("?code=abc&next=%2Fpro");
    expect(exchangeCodeForSession).toHaveBeenCalledWith("abc");
    expect(destino(r).pathname).toBe("/pro");
  });

  it("sin next, va a /cuenta (que decide el panel por rol)", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null });
    expect(destino(await llamar("?code=abc")).pathname).toBe("/cuenta");
  });

  it("anti open-redirect: un next externo se ignora", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: null });
    for (const malo of ["https://malo.example", "//malo.example", "/\\malo.example"]) {
      const d = destino(await llamar(`?code=abc&next=${encodeURIComponent(malo)}`));
      expect(d.origin).toBe(BASE);
      expect(d.pathname).toBe("/cuenta");
    }
  });

  it("REGRESIÓN: Google/Supabase devuelven un error sin code -> mensaje de fallo de Google, NO 'enlace vencido'", async () => {
    const r = await llamar("?next=%2Fcuenta&error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code%3A+4%2F0ACODIGOSECRETO");
    expect(destino(r).pathname).toBe("/login");
    expect(destino(r).searchParams.get("error")).toBe("google_fallo");
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    // la causa real queda en el log del servidor...
    expect(JSON.stringify(logs)).toMatch(/Unable to exchange external code/);
    // ...pero sin el código de autorización
    expect(JSON.stringify(logs)).not.toContain("ACODIGOSECRETO");
  });

  it("cancelar en Google -> google_cancelado", async () => {
    expect(destino(await llamar("?error=access_denied")).searchParams.get("error")).toBe("google_cancelado");
  });

  it("enlace de correo vencido -> callback (texto 'venció o ya se usó')", async () => {
    expect(destino(await llamar("?error=access_denied&error_code=otp_expired")).searchParams.get("error")).toBe("callback");
  });

  it("código inválido o ya usado -> callback, y el log no contiene el código", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "invalid flow state, no valid flow state found" } });
    const r = await llamar("?code=CODIGO-OAUTH-123");
    expect(destino(r).searchParams.get("error")).toBe("callback");
    expect(JSON.stringify(logs)).not.toContain("CODIGO-OAUTH-123");
  });

  it("falta la cookie del verificador PKCE (otro navegador) -> navegador", async () => {
    exchangeCodeForSession.mockResolvedValue({ error: { message: "PKCE code verifier not found in storage." } });
    expect(destino(await llamar("?code=abc")).searchParams.get("error")).toBe("navegador");
  });

  it("sin code ni error -> callback", async () => {
    const r = await llamar("");
    expect(destino(r).searchParams.get("error")).toBe("callback");
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
  });
});
