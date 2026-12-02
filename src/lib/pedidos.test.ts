import { describe, expect, it } from "vitest";
import { CONTACTO_LIBERADO, numeroWhatsApp } from "./pedidos";
import { cotizacionSchema, pedidoSchema } from "./validacion/pedidos";

const U = "11111111-1111-4111-8111-111111111111";

describe("numeroWhatsApp", () => {
  it("normaliza teléfonos paraguayos a wa.me", () => {
    expect(numeroWhatsApp("0981 123 456")).toBe("595981123456");
    expect(numeroWhatsApp("+595981123456")).toBe("595981123456");
    expect(numeroWhatsApp("595981123456")).toBe("595981123456");
    expect(numeroWhatsApp(null)).toBeNull();
    expect(numeroWhatsApp("123")).toBeNull();
  });
});

describe("estados con contacto liberado", () => {
  it("solo desde aceptado en adelante", () => {
    expect(CONTACTO_LIBERADO).toContain("aceptado");
    expect(CONTACTO_LIBERADO).not.toContain("abierto");
    expect(CONTACTO_LIBERADO).not.toContain("con_cotizaciones");
    expect(CONTACTO_LIBERADO).not.toContain("cancelado");
  });
});

describe("pedidoSchema", () => {
  const ok = { servicio_id: U, direccion_id: U, descripcion: "Pulido completo de mi auto negro", fecha_preferida: "", franja: "tarde", modo: "abierto" };
  it("acepta un pedido válido", () => {
    const r = pedidoSchema.parse(ok);
    expect(r.fecha_preferida).toBeNull();
    expect(r.franja).toBe("tarde");
  });
  it("rechaza descripción corta, franja y modo inválidos", () => {
    expect(pedidoSchema.safeParse({ ...ok, descripcion: "corto" }).success).toBe(false);
    expect(pedidoSchema.safeParse({ ...ok, franja: "madrugada" }).success).toBe(false);
    expect(pedidoSchema.safeParse({ ...ok, modo: "gratis" }).success).toBe(false);
    expect(pedidoSchema.safeParse({ ...ok, fecha_preferida: "mañana" }).success).toBe(false);
    expect(pedidoSchema.safeParse({ ...ok, profesional_slug: "../x" }).success).toBe(false);
  });
});

describe("cotizacionSchema", () => {
  it("monto en guaraníes enteros con puntos de miles", () => {
    expect(cotizacionSchema.parse({ monto_gs: "200.000" }).monto_gs).toBe(200000);
    expect(cotizacionSchema.safeParse({ monto_gs: "0" }).success).toBe(false);
    expect(cotizacionSchema.safeParse({ monto_gs: "99999999999" }).success).toBe(false);
    expect(cotizacionSchema.safeParse({ monto_gs: "1500,5" }).success).toBe(false);
    expect(cotizacionSchema.parse({ monto_gs: "5000", mensaje: "  " }).mensaje).toBeNull();
  });
});
