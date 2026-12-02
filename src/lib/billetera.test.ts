import { describe, expect, it } from "vitest";
import { celdaCsv, describirMovimiento } from "./billetera";
import { ajusteSchema, comisionSchema, cuentasSchema, datosFiscalesSchema, planSchema, recargaSchema } from "./validacion/billetera";

const U = "11111111-1111-4111-8111-111111111111";

describe("celdaCsv", () => {
  it("neutraliza fórmulas y escapa separadores", () => {
    expect(celdaCsv("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(celdaCsv("+5")).toBe("'+5");
    expect(celdaCsv("a;b")).toBe("\"a;b\"");
    expect(celdaCsv(null)).toBe("");
    expect(celdaCsv(20000)).toBe("20000");
  });
});

describe("describirMovimiento", () => {
  it("muestra el signo y el texto en guaraníes", () => {
    expect(describirMovimiento({ tipo: "recarga", delta_saldo_gs: 100000, delta_retenido_gs: 0, motivo: null }).texto).toMatch(/^\+100\.000/);
    expect(describirMovimiento({ tipo: "retencion", delta_saldo_gs: -20000, delta_retenido_gs: 20000, motivo: null }).texto).toMatch(/^−20\.000/);
    expect(describirMovimiento({ tipo: "comision", delta_saldo_gs: 0, delta_retenido_gs: -20000, motivo: null }).texto).toBe("Sin cambio en tu saldo");
    expect(describirMovimiento({ tipo: "suscripcion", delta_saldo_gs: -99000, delta_retenido_gs: 0, motivo: "Destacado" }).titulo).toBe("Plan Destacado");
  });
});

describe("recargaSchema", () => {
  const ok = { monto_gs: "100.000", metodo: "Transferencia bancaria", referencia: "OP 123456", comprobante: `${U}/recarga-${U}.jpg`, idem: "12345678-aaaa" };
  it("acepta una recarga válida", () => expect(recargaSchema.parse(ok).monto_gs).toBe(100000));
  it("rechaza referencia corta, sin comprobante y monto con decimales", () => {
    expect(recargaSchema.safeParse({ ...ok, referencia: "1" }).success).toBe(false);
    expect(recargaSchema.safeParse({ ...ok, referencia: "<script>" }).success).toBe(false);
    expect(recargaSchema.safeParse({ ...ok, comprobante: "" }).success).toBe(false);
    expect(recargaSchema.safeParse({ ...ok, monto_gs: "1500,5" }).success).toBe(false);
  });
});

describe("ajusteSchema", () => {
  it("acepta negativos, rechaza cero y motivos vacíos", () => {
    expect(ajusteSchema.parse({ profesional_id: U, delta_gs: "-20.000", motivo: "Corrección de saldo", idem: "12345678" }).delta_gs).toBe(-20000);
    expect(ajusteSchema.safeParse({ profesional_id: U, delta_gs: "0", motivo: "Corrección de saldo", idem: "12345678" }).success).toBe(false);
    expect(ajusteSchema.safeParse({ profesional_id: U, delta_gs: "5000", motivo: "ok", idem: "12345678" }).success).toBe(false);
  });
});

describe("planSchema / comisionSchema / cuentasSchema", () => {
  it("valida planes", () => {
    const base = { id: "", nombre: "Premium", slug: "premium", precio_gs: "250.000", duracion_dias: "30", destacado: true, insignia: false, prioridad_avisos: false, etiqueta: "Premium", fotos_extra: 0, activo: true };
    expect(planSchema.parse(base).precio_gs).toBe(250000);
    expect(planSchema.safeParse({ ...base, slug: "Mal Slug" }).success).toBe(false);
    expect(planSchema.safeParse({ ...base, duracion_dias: "0" }).success).toBe(false);
  });
  it("valida comisiones", () => {
    expect(comisionSchema.parse({ categoria: "", porcentaje: "12,5".replace(",", "."), min_gs: "", max_gs: "" }).categoria).toBeNull();
    expect(comisionSchema.safeParse({ categoria: "", porcentaje: "80", min_gs: "", max_gs: "" }).success).toBe(false);
  });
  it("valida cuentas de cobro", () => {
    expect(cuentasSchema.safeParse([{ metodo: "Transferencia", titular: "Arburt S.A.", cuenta: "Banco 123", detalle: "" }]).success).toBe(true);
    expect(cuentasSchema.safeParse([]).success).toBe(false);
    expect(cuentasSchema.safeParse([{ metodo: "", titular: "x", cuenta: "y", detalle: "" }]).success).toBe(false);
  });
  it("un método se puede pausar, pero tiene que quedar al menos uno habilitado", () => {
    const a = { metodo: "Cuenta bancaria", titular: "Arburt", cuenta: "Banco 1", detalle: "", activo: true };
    const b = { metodo: "Billetera de Arburt", titular: "Arburt", cuenta: "0981 000 000", detalle: "", activo: false };
    expect(cuentasSchema.safeParse([a, b]).success).toBe(true);
    expect(cuentasSchema.parse([{ ...a, activo: undefined }])[0]!.activo).toBe(true);
    expect(cuentasSchema.safeParse([{ ...a, activo: false }, b]).success).toBe(false);
  });
  it("valida el RUC paraguayo (o lo deja pendiente si está vacío)", () => {
    expect(datosFiscalesSchema.safeParse({ razon_social: "Arburt S.A.", ruc: "80012345-6" }).success).toBe(true);
    expect(datosFiscalesSchema.safeParse({ razon_social: "", ruc: "" }).success).toBe(true);
    expect(datosFiscalesSchema.safeParse({ razon_social: "x", ruc: "12345" }).success).toBe(false);
    expect(datosFiscalesSchema.safeParse({ razon_social: "x", ruc: "80012345-66" }).success).toBe(false);
  });
});
