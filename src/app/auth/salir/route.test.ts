import { beforeEach, describe, expect, it, vi } from "vitest";

const signOut = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { signOut } }) }));
import { POST } from "./route";

const pedir = (cuerpo?: Record<string, string>) => {
  const f = new FormData(); for (const [k, v] of Object.entries(cuerpo ?? {})) f.set(k, v);
  return POST(new Request("https://arburt.test/auth/salir", { method: "POST", body: f }) as never);
};
beforeEach(() => { signOut.mockReset(); signOut.mockResolvedValue({ error: null }); vi.spyOn(console, "error").mockImplementation(() => {}); });

describe("cierre de sesión", () => {
  it("por defecto cierra SOLO este dispositivo (scope local) y vuelve al inicio", async () => {
    const r = await pedir();
    expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(r.status).toBe(303);
    expect(new URL(r.headers.get("location")!).pathname).toBe("/");
  });
  it("solo cierra en todos los dispositivos si se pide explícitamente (todos=1)", async () => {
    await pedir({ todos: "1" });
    expect(signOut).toHaveBeenCalledWith({ scope: "global" });
  });
  it("cualquier otro valor se trata como local (no se escala por accidente)", async () => {
    await pedir({ todos: "true" }); await pedir({ todos: "global" });
    expect(signOut.mock.calls.every((c) => c[0].scope === "local")).toBe(true);
  });
  it("aunque Supabase falle, la persona termina en el inicio (y el error queda en el log)", async () => {
    signOut.mockResolvedValue({ error: { message: "boom" } });
    expect((await pedir()).status).toBe(303);
  });
});
