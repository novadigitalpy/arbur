import { describe, expect, it, vi } from "vitest";
import { armarCorreo, cargaPush } from "./despacho";

describe("cargaPush", () => {
  it("solo lleva título, texto corto y enlace interno", () => {
    const c = JSON.parse(cargaPush({ id: "1", titulo: "Hola", cuerpo: null, url: "/pro/pedidos/x" }));
    expect(Object.keys(c).sort()).toEqual(["cuerpo", "tag", "titulo", "url"]);
    expect(c.url).toBe("/pro/pedidos/x");
  });
  it("un enlace externo se reemplaza por /notificaciones", () => {
    expect(JSON.parse(cargaPush({ id: "1", titulo: "x", cuerpo: "", url: "https://malo.test" })).url).toBe("/notificaciones");
  });
});

describe("armarCorreo", () => {
  it("escapa HTML del título y del cuerpo", () => {
    const c = armarCorreo({ titulo: "<script>alert(1)</script>", cuerpo: "a & b", url: "/cliente" });
    expect(c.html).not.toContain("<script>");
    expect(c.html).toContain("&lt;script&gt;");
    expect(c.html).toContain("a &amp; b");
  });
  it("trae un enlace absoluto y las preferencias", () => {
    const c = armarCorreo({ titulo: "t", cuerpo: null, url: "/pro/pedidos/1" });
    expect(c.texto).toMatch(/https?:\/\/.+\/pro\/pedidos\/1/);
    expect(c.texto).toContain("/notificaciones");
  });
});

vi.mock("@/lib/supabase/publico", () => {
  const llamadas: { fn: string; args: Record<string, unknown> }[] = [];
  const cola = [{ id: "n1", perfil_id: "p", tipo: "t", titulo: "T", cuerpo: "c", url: "/x", email: "a@b.co", quiere_push: true, quiere_email: true,
    suscripciones: [{ endpoint: "https://e/1", p256dh: "k", auth: "a" }, { endpoint: "https://e/2", p256dh: "k", auth: "a" }] }];
  return {
    __llamadas: llamadas,
    createClientePublico: () => ({ rpc: async (fn: string, args: Record<string, unknown>) => { llamadas.push({ fn, args }); return fn === "fn_cola_notificaciones" ? { data: cola, error: null } : { data: null, error: null }; } }),
  };
});

describe("despachar", () => {
  it("borra dispositivos muertos (410), envía a los vivos y cierra la notificación", async () => {
    const { despachar } = await import("./despacho");
    const mod = (await import("@/lib/supabase/publico")) as unknown as { __llamadas: { fn: string; args: Record<string, unknown> }[] };
    mod.__llamadas.length = 0;
    const r = await despachar("s".repeat(40), {
      enviarPush: async (s) => { if (s.endpoint.endsWith("/1")) throw Object.assign(new Error("gone"), { statusCode: 410 }); },
      enviarCorreo: async () => true,
    });
    expect(r).toMatchObject({ revisadas: 1, push_ok: 1, correos_ok: 1, dispositivos_borrados: 1, reintentos: 0 });
    expect(mod.__llamadas.some((l) => l.fn === "fn_borrar_suscripcion" && l.args.p_endpoint === "https://e/1")).toBe(true);
    const cierre = mod.__llamadas.find((l) => l.fn === "fn_cerrar_notificacion")!;
    expect(cierre.args).toMatchObject({ p_id: "n1", p_reintentar: false, p_resultado: { push: "ok", email: "ok" } });
  });
  it("un error transitorio pide reintento", async () => {
    const { despachar } = await import("./despacho");
    const mod = (await import("@/lib/supabase/publico")) as unknown as { __llamadas: { fn: string; args: Record<string, unknown> }[] };
    mod.__llamadas.length = 0;
    const r = await despachar("s".repeat(40), {
      enviarPush: async () => { throw Object.assign(new Error("5xx"), { statusCode: 503 }); },
      enviarCorreo: async () => false,
    });
    expect(r.reintentos).toBe(1);
    expect(mod.__llamadas.find((l) => l.fn === "fn_cerrar_notificacion")!.args).toMatchObject({ p_reintentar: true, p_resultado: { email: "sin_proveedor" } });
  });
});
