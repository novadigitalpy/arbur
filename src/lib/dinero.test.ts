import { describe, expect, it } from "vitest";
import { formatoGs, parsearGs } from "./dinero";

describe("formatoGs", () => {
  it("usa punto como separador de miles y 'Gs.'", () => {
    expect(formatoGs(150000)).toBe("150.000 Gs.");
    expect(formatoGs(1500000)).toBe("1.500.000 Gs.");
    expect(formatoGs(999)).toBe("999 Gs.");
    expect(formatoGs(0)).toBe("0 Gs.");
  });
  it("acepta bigint y texto (como llegan de la base)", () => {
    expect(formatoGs(BigInt("9007199254740993"))).toBe("9.007.199.254.740.993 Gs.");
    expect(formatoGs("449997")).toBe("449.997 Gs.");
  });
  it("tolera nulos y negativos", () => {
    expect(formatoGs(null)).toBe("0 Gs.");
    expect(formatoGs(undefined)).toBe("0 Gs.");
    expect(formatoGs(-55000)).toBe("-55.000 Gs.");
  });
  it("nunca muestra decimales", () => {
    expect(formatoGs(1234.9)).toBe("1.234 Gs.");
  });
});

describe("parsearGs", () => {
  it("entiende lo que escribe la gente", () => {
    expect(parsearGs("150.000")).toBe(150000);
    expect(parsearGs("150000 Gs")).toBe(150000);
    expect(parsearGs("Gs. 1.500.000")).toBe(1500000);
  });
  it("rechaza decimales, letras y vacío", () => {
    expect(parsearGs("150,50")).toBeNull();
    expect(parsearGs("abc")).toBeNull();
    expect(parsearGs("")).toBeNull();
  });
});
