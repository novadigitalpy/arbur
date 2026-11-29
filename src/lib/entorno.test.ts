import { describe, expect, it } from "vitest";
import { evaluarEntorno, REF_PRODUCCION } from "../../scripts/entorno.mjs";

const prod = `https://${REF_PRODUCCION}.supabase.co`;
const dev = "https://jybuyqhahtyqehlzwbnj.supabase.co";

describe("guarda anti-producción", () => {
  it("permite arbur-dev y URLs vacías o de ejemplo", () => {
    expect(evaluarEntorno({ url: dev }).bloquear).toBe(false);
    expect(evaluarEntorno({ url: "" }).bloquear).toBe(false);
    expect(evaluarEntorno({ url: "https://ejemplo.supabase.co" }).bloquear).toBe(false);
  });
  it("bloquea producción en una máquina de desarrollo", () => {
    const r = evaluarEntorno({ url: prod });
    expect(r.bloquear).toBe(true);
    expect(r.motivo).toMatch(/PRODUCCIÓN/);
  });
  it("no bloquea en un despliegue real (Vercel/CI)", () => {
    expect(evaluarEntorno({ url: prod, enDespliegue: true }).bloquear).toBe(false);
  });
  it("permite producción solo con la confirmación explícita ARBUR_PERMITIR_PROD=1", () => {
    expect(evaluarEntorno({ url: prod, permitirProd: "1" }).bloquear).toBe(false);
    expect(evaluarEntorno({ url: prod, permitirProd: "true" }).bloquear).toBe(true);
  });
});
