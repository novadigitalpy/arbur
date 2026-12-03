import { beforeEach, describe, expect, it, vi } from "vitest";
import { clavesEnMemoria, claveIdentificador, configIp, excedido, ipDe, leerTope, limitar, MAX_CLAVES, normalizarIp, registrarFallo, reiniciarLimites, topes, TOPES_POR_DEFECTO } from "./limite";

const h = (o: Record<string, string>) => ({ get: (n: string) => o[n.toLowerCase()] ?? null });

describe("límite de velocidad por IP", () => {
  beforeEach(() => reiniciarLimites());
  it("deja pasar hasta el tope y bloquea el siguiente", () => {
    const tope = { max: 3, ventanaMs: 60_000 };
    for (let i = 0; i < 3; i++) expect(limitar("a", tope, 1000 + i).permitido).toBe(true);
    const r = limitar("a", tope, 1010);
    expect(r.permitido).toBe(false);
    expect(r.reintentarEnSeg).toBeGreaterThan(0);
    expect(r.reintentarEnSeg).toBeLessThanOrEqual(60);
  });
  it("la ventana se desliza: pasado el tiempo vuelve a permitir", () => {
    const tope = { max: 2, ventanaMs: 10_000 };
    limitar("b", tope, 0); limitar("b", tope, 1);
    expect(limitar("b", tope, 5000).permitido).toBe(false);
    expect(limitar("b", tope, 10_002).permitido).toBe(true);
  });
  it("cada clave es independiente (una IP no afecta a otra ni a otra acción)", () => {
    const tope = { max: 1, ventanaMs: 60_000 };
    expect(limitar("login:1.1.1.1", tope, 0).permitido).toBe(true);
    expect(limitar("login:1.1.1.1", tope, 1).permitido).toBe(false);
    expect(limitar("login:2.2.2.2", tope, 1).permitido).toBe(true);
    expect(limitar("registro:1.1.1.1", tope, 1).permitido).toBe(true);
  });
  it("un intento bloqueado NO extiende el castigo (no se cuenta)", () => {
    const tope = { max: 1, ventanaMs: 1000 };
    limitar("c", tope, 0);
    for (let t = 1; t < 900; t += 100) expect(limitar("c", tope, t).permitido).toBe(false);
    expect(limitar("c", tope, 1001).permitido).toBe(true);
  });
  it("los topes por defecto no castigan redes compartidas (CGNAT): por IP holgados, por correo estrictos", () => {
    expect(TOPES_POR_DEFECTO.login.max).toBeGreaterThanOrEqual(30);
    expect(TOPES_POR_DEFECTO.login_email.max).toBeLessThanOrEqual(10);
    expect(TOPES_POR_DEFECTO.recuperar_email.max).toBeLessThanOrEqual(5);
  });
});

describe("topes configurables (LIMITE_*)", () => {
  const por = { max: 5, ventanaMs: 60_000 };
  it("lee max/segundos", () => { expect(leerTope("100/300", por)).toEqual({ max: 100, ventanaMs: 300_000 }); });
  it("valores inválidos o vacíos usan el por defecto (nunca 0 ni negativos ni texto)", () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const malo of ["", "abc", "0/10", "10/0", "-1/5", "10", "10/99999999", "1e3/5"]) expect(leerTope(malo, por, "X" + malo)).toEqual(por);
    expect(leerTope(undefined, por)).toEqual(por);
  });
  it("topes(env) aplica las variables y deja el resto por defecto", () => {
    const t = topes({ LIMITE_LOGIN: "7/60" });
    expect(t.login).toEqual({ max: 7, ventanaMs: 60_000 });
    expect(t.registro).toEqual(TOPES_POR_DEFECTO.registro);
  });
});

describe("identificador (correo) sin guardarlo en claro", () => {
  it("normaliza mayúsculas y espacios y no contiene el correo", () => {
    expect(claveIdentificador(" Ana@Ejemplo.py ")).toBe(claveIdentificador("ana@ejemplo.py"));
    expect(claveIdentificador("ana@ejemplo.py")).not.toContain("ana");
  });
});

describe("IP de quien llama: no se confía en cabeceras que el cliente controla", () => {
  const todas = { "x-forwarded-for": "6.6.6.6, 190.1.2.3", "x-real-ip": "9.9.9.9", "cf-connecting-ip": "200.5.5.5", "x-vercel-forwarded-for": "7.7.7.7" };
  beforeEach(() => vi.spyOn(console, "warn").mockImplementation(() => {}));
  it("modo ninguno (por defecto): ignora TODAS las cabeceras", () => {
    expect(ipDe(h(todas), { modo: "ninguno" })).toBeNull();
    expect(configIp({})).toEqual({ modo: "ninguno" });
  });
  it("saltos: cuenta desde la derecha; lo que escribió el cliente a la izquierda no cuenta", () => {
    expect(ipDe(h(todas), { modo: "saltos", saltos: 1 })).toBe("190.1.2.3");
    expect(ipDe(h({ "x-forwarded-for": "1.2.3.4, 5.6.7.8, 190.1.2.3, 10.0.0.1" }), { modo: "saltos", saltos: 2 })).toBe("190.1.2.3");
  });
  it("saltos: el cliente no puede cambiar su IP efectiva agregando valores falsos a la izquierda", () => {
    const efectivas = new Set(Array.from({ length: 50 }, (_, i) => ipDe(h({ "x-forwarded-for": `10.9.${i}.1, 190.1.2.3` }), { modo: "saltos", saltos: 1 })));
    expect([...efectivas]).toEqual(["190.1.2.3"]);
  });
  it("saltos: con menos entradas que proxies declarados no adivina (null)", () => {
    expect(ipDe(h({ "x-forwarded-for": "190.1.2.3" }), { modo: "saltos", saltos: 2 })).toBeNull();
    expect(ipDe(h({}), { modo: "saltos", saltos: 1 })).toBeNull();
  });
  it("cabecera: usa solo la declarada y nunca otras", () => {
    expect(ipDe(h(todas), { modo: "cabecera", cabecera: "x-vercel-forwarded-for" })).toBe("7.7.7.7");
    expect(ipDe(h({ "x-real-ip": "9.9.9.9" }), { modo: "cabecera", cabecera: "x-vercel-forwarded-for" })).toBeNull();
  });
  it("cabecera con UN solo valor: lo usa", () => {
    expect(ipDe(h({ "x-ip-real": "190.1.2.3" }), { modo: "cabecera", cabecera: "x-ip-real" })).toBe("190.1.2.3");
  });
  it("cabecera con VARIOS valores: usa el ÚLTIMO (el que agregó el proxy), nunca el primero (puede ser del cliente)", () => {
    const cfg = { modo: "cabecera", cabecera: "x-ip-real" } as const;
    expect(ipDe(h({ "x-ip-real": "6.6.6.6, 190.1.2.3" }), cfg)).toBe("190.1.2.3");
    expect(ipDe(h({ "x-ip-real": "6.6.6.6,7.7.7.7 ,  190.1.2.3" }), cfg)).toBe("190.1.2.3");
    const efectivas = new Set(Array.from({ length: 30 }, (_, i) => ipDe(h({ "x-ip-real": `10.0.${i}.1, 190.1.2.3` }), cfg)));
    expect([...efectivas]).toEqual(["190.1.2.3"]);
  });
  it("cabecera: si el último valor no es una IP válida no cae al primero (null)", () => {
    expect(ipDe(h({ "x-ip-real": "190.1.2.3, basura" }), { modo: "cabecera", cabecera: "x-ip-real" })).toBeNull();
    expect(ipDe(h({ "x-ip-real": "190.1.2.3," }), { modo: "cabecera", cabecera: "x-ip-real" })).toBeNull();
  });
  it("cloudflare: cf-connecting-ip solo vale con el secreto compartido correcto", () => {
    const cfg = { modo: "cloudflare", secreto: "s".repeat(32) } as const;
    expect(ipDe(h({ "cf-connecting-ip": "200.5.5.5" }), cfg)).toBeNull();
    expect(ipDe(h({ "cf-connecting-ip": "200.5.5.5", "x-arbur-origen": "x".repeat(32) }), cfg)).toBeNull();
    expect(ipDe(h({ "cf-connecting-ip": "200.5.5.5", "x-arbur-origen": "s" }), cfg)).toBeNull();
    expect(ipDe(h({ "cf-connecting-ip": "200.5.5.5", "x-arbur-origen": "s".repeat(32) }), cfg)).toBe("200.5.5.5");
  });
  it("configIp valida: modos desconocidos o incompletos se degradan a ninguno (seguro), nunca a confiar", () => {
    expect(configIp({ IP_CONFIANZA: "saltos" })).toEqual({ modo: "saltos", saltos: 1 });
    expect(configIp({ IP_CONFIANZA: "saltos", IP_SALTOS_PROXY: "0" })).toEqual({ modo: "ninguno" });
    expect(configIp({ IP_CONFIANZA: "saltos", IP_SALTOS_PROXY: "x" })).toEqual({ modo: "ninguno" });
    expect(configIp({ IP_CONFIANZA: "cabecera" })).toEqual({ modo: "ninguno" });
    expect(configIp({ IP_CONFIANZA: "cabecera", IP_CABECERA_CONFIABLE: "x-forwarded-for" })).toEqual({ modo: "ninguno" });
    expect(configIp({ IP_CONFIANZA: "cabecera", IP_CABECERA_CONFIABLE: "X-Vercel-Forwarded-For" })).toEqual({ modo: "cabecera", cabecera: "x-vercel-forwarded-for" });
    expect(configIp({ IP_CONFIANZA: "cloudflare", CLOUDFLARE_SECRETO: "corto" })).toEqual({ modo: "ninguno" });
    expect(configIp({ IP_CONFIANZA: "inventado" })).toEqual({ modo: "ninguno" });
  });
  it("normaliza: IPv6 se agrupa por /64, IPv4-mapeada pasa a IPv4, basura se rechaza", () => {
    expect(normalizarIp("2001:db8:1:2:aaaa:bbbb:cccc:dddd")).toBe(normalizarIp("2001:0db8:0001:0002::1"));
    expect(normalizarIp("2001:db8:1:3::1")).not.toBe(normalizarIp("2001:db8:1:2::1"));
    expect(normalizarIp("::ffff:190.1.2.3")).toBe("190.1.2.3");
    expect(normalizarIp("190.1.2.3")).toBe("190.1.2.3");
    for (const malo of ["", "<script>", "a".repeat(100), "999.1.1.1", "1.2.3", "1:2:3", "::1::2", "gggg::1"]) expect(normalizarIp(malo)).toBeNull();
  });
  it("un cliente IPv6 que rota direcciones dentro de su /64 comparte un mismo contador", () => {
    const tope = { max: 3, ventanaMs: 60_000 };
    reiniciarLimites();
    const cfg = { modo: "saltos", saltos: 1 } as const;
    const r = Array.from({ length: 4 }, (_, i) => limitar(`login:${ipDe(h({ "x-forwarded-for": `2001:db8:1:2::${i + 1}` }), cfg)}`, tope, i).permitido);
    expect(r).toEqual([true, true, true, false]);
  });
});

describe("memoria acotada del limitador", () => {
  beforeEach(() => reiniciarLimites());
  const tope = { max: 5, ventanaMs: 60_000 };
  it("nunca pasa de MAX_CLAVES aunque se inunde con claves nuevas", () => {
    for (let i = 0; i < MAX_CLAVES * 3; i++) limitar(`login_email:atacante${i}`, tope, i);
    expect(clavesEnMemoria()).toBe(MAX_CLAVES);
  });
  it("expulsa las claves MENOS usadas recientemente y conserva las activas", () => {
    limitar("viva", tope, 0);
    for (let i = 0; i < MAX_CLAVES + 50; i++) { limitar(`x${i}`, tope, i + 1); if (i % 1000 === 0) limitar("viva", tope, i + 1); }
    expect(clavesEnMemoria()).toBeLessThanOrEqual(MAX_CLAVES);
    // "viva" se usó seguido: sigue contando (llegó a 1 + varios usos) y no fue expulsada
    for (let k = 0; k < 20; k++) limitar("viva", tope, MAX_CLAVES + 100);
    expect(limitar("viva", tope, MAX_CLAVES + 101).permitido).toBe(false);
    // las más viejas sí se expulsaron: x0 vuelve a empezar de cero
    for (let k = 0; k < 5; k++) expect(limitar("x1", tope, MAX_CLAVES + 200).permitido).toBe(true);
  });
  it("los intentos bloqueados también cuentan como uso reciente (no se expulsa a quien está castigado mientras insiste)", () => {
    for (let k = 0; k < 5; k++) limitar("castigada", tope, k);
    expect(limitar("castigada", tope, 10).permitido).toBe(false);
    for (let i = 0; i < MAX_CLAVES - 1; i++) limitar(`y${i}`, tope, 20 + i);
    limitar("castigada", tope, 30_000);                         // insiste: pasa al final
    for (let i = 0; i < 100; i++) limitar(`z${i}`, tope, 40_000 + i);
    expect(limitar("castigada", tope, 50_000).permitido).toBe(false);
  });
  it("bajo carga: cientos de miles de peticiones con claves aleatorias terminan rápido y con memoria acotada (sin recorrer el mapa)", () => {
    const t0 = performance.now();
    for (let i = 0; i < 300_000; i++) limitar(`login_email:${(i * 2654435761) % 1_000_003}`, tope, i);
    const ms = performance.now() - t0;
    expect(clavesEnMemoria()).toBeLessThanOrEqual(MAX_CLAVES);
    expect(ms).toBeLessThan(5000);       // holgado; recorrer el mapa completo por petición (>10.000 claves) tardaría órdenes de magnitud más
  });
  it("los límites normales siguen funcionando igual con el mapa lleno", () => {
    for (let i = 0; i < MAX_CLAVES + 10; i++) limitar(`relleno${i}`, tope, 0);
    const t = { max: 3, ventanaMs: 10_000 };
    expect([1, 2, 3].map((n) => limitar("nueva", t, n).permitido)).toEqual([true, true, true]);
    expect(limitar("nueva", t, 5).permitido).toBe(false);
    expect(limitar("nueva", t, 10_002).permitido).toBe(true);
  });
});

describe("límite que solo cuenta fallos (excedido + registrarFallo)", () => {
  beforeEach(() => reiniciarLimites());
  const tope = { max: 3, ventanaMs: 10_000 };
  it("consultar no cuenta: se puede consultar mil veces sin gastar el límite", () => {
    for (let i = 0; i < 1000; i++) expect(excedido("k", tope, i).permitido).toBe(true);
  });
  it("se agota solo con fallos registrados y se libera al pasar la ventana", () => {
    for (let i = 0; i < 3; i++) { expect(excedido("k", tope, i).permitido).toBe(true); registrarFallo("k", tope, i); }
    const r = excedido("k", tope, 5);
    expect(r.permitido).toBe(false);
    expect(r.reintentarEnSeg).toBeGreaterThan(0);
    expect(excedido("k", tope, 10_001).permitido).toBe(true);
  });
  it("el arreglo de fallos no crece más allá del tope aunque se registren muchos", () => {
    for (let i = 0; i < 50; i++) registrarFallo("k", tope, i);
    expect(excedido("k", tope, 60).permitido).toBe(false);
    expect(excedido("k", tope, 10_046).permitido).toBe(false);  // quedan los últimos 3 (instantes 47..49): todavía dentro de la ventana
    expect(excedido("k", tope, 10_050).permitido).toBe(true);
  });
});
