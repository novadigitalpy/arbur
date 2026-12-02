import { describe, expect, it } from "vitest";
import { datosProSchema, direccionSchema, rutaValida, servicioProSchema } from "./perfiles";

const UID = "de000000-0000-0000-0000-000000000006";
const SRV = "11111111-1111-4111-8111-111111111111";

describe("datosProSchema", () => {
  const ok = { nombre_publico: "Pilar Pintora", descripcion: "Pinto casas y comercios hace diez años.", anios_experiencia: "10", telefono: "0981 123 456" };
  it("acepta y normaliza", () => {
    const r = datosProSchema.parse(ok);
    expect(r.anios_experiencia).toBe(10);
    expect(r.telefono).toBe("+595981123456");
    expect(datosProSchema.parse({ ...ok, anios_experiencia: "" }).anios_experiencia).toBeNull();
  });
  it("rechaza descripción corta, años absurdos y teléfono inválido", () => {
    expect(datosProSchema.safeParse({ ...ok, descripcion: "corta" }).success).toBe(false);
    expect(datosProSchema.safeParse({ ...ok, anios_experiencia: "99" }).success).toBe(false);
    expect(datosProSchema.safeParse({ ...ok, telefono: "123" }).success).toBe(false);
  });
});

describe("servicioProSchema", () => {
  it("precio con puntos de miles y sin decimales", () => {
    expect(servicioProSchema.parse({ servicio_id: SRV, titulo: "Pintura", precio_desde_gs: "150.000", unidad: "por hora" }).precio_desde_gs).toBe(150000);
    expect(servicioProSchema.parse({ servicio_id: SRV, titulo: "Pintura", precio_desde_gs: "" }).precio_desde_gs).toBeNull();
    expect(servicioProSchema.safeParse({ servicio_id: SRV, titulo: "Pintura", precio_desde_gs: "12,5" }).success).toBe(false);
    expect(servicioProSchema.safeParse({ servicio_id: SRV, titulo: "Pintura", precio_desde_gs: "-5" }).success).toBe(false);
    expect(servicioProSchema.safeParse({ servicio_id: "x", titulo: "Pintura" }).success).toBe(false);
    expect(servicioProSchema.safeParse({ servicio_id: SRV, titulo: "Pintura", unidad: "gratis" }).success).toBe(false);
  });
});

describe("direccionSchema", () => {
  it("exige calle y ciudad válida", () => {
    expect(direccionSchema.safeParse({ alias: "Casa", ciudad_id: SRV, calle: "Av. Mcal. López 123" }).success).toBe(true);
    expect(direccionSchema.safeParse({ alias: "Casa", ciudad_id: "no", calle: "Av. Mcal. López 123" }).success).toBe(false);
    expect(direccionSchema.safeParse({ alias: "Casa", ciudad_id: SRV, calle: "ab" }).success).toBe(false);
  });
});

describe("rutaValida", () => {
  const u = "123e4567-e89b-42d3-a456-426614174000";
  it("solo acepta la carpeta propia y el formato esperado", () => {
    expect(rutaValida(UID, "avatar", `${UID}/avatar-${u}.jpg`)).toBe(true);
    expect(rutaValida(UID, "avatar", `otro/avatar-${u}.jpg`)).toBe(false);
    expect(rutaValida(UID, "avatar", `${UID}/../x/avatar-${u}.jpg`)).toBe(false);
    expect(rutaValida(UID, "selfie", `${UID}/avatar-${u}.jpg`)).toBe(false);
    expect(rutaValida(UID, "avatar", `${UID}/avatar-${u}.exe`)).toBe(false);
  });
});
