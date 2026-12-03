// Cobertura de registro, inicio de sesión, recuperación y cambio de contraseña (server actions) con Supabase SIMULADO.
// No toca ninguna base real: sirve para fijar el comportamiento de seguridad (límites, contraseña filtrada, mensajes que no filtran
// qué correos existen, metadatos de alta sin roles, cierre de sesiones) mientras no se pueden correr E2E que escriban en dev.
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = {
  signInWithPassword: vi.fn(), signUp: vi.fn(), resetPasswordForEmail: vi.fn(), updateUser: vi.fn(), signOut: vi.fn(), signInWithOAuth: vi.fn(),
};
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth }) }));
vi.mock("next/navigation", () => ({ redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); } }));
let ipPrueba = "190.1.2.3";
// El cliente controla estas cabeceras: "x-real-ip" y "cf-connecting-ip" se mandan SIEMPRE falsas y no deben influir (IP_CONFIANZA=saltos, 1 proxy).
let falsa = "";
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": `${falsa ? falsa + ", " : ""}${ipPrueba}`, "x-real-ip": falsa || "1.1.1.1", "cf-connecting-ip": falsa || "1.1.1.1", host: "arburt.test" }) }));
const filtrada = vi.fn<(p: string) => Promise<boolean | null>>();
vi.mock("@/lib/validacion/password-filtrada", () => ({ contrasenaFiltrada: (p: string) => filtrada(p), MENSAJE_PASSWORD_FILTRADA: "FILTRADA" }));

import { cambiarPassword, iniciarConGoogle, iniciarSesion, recuperarPassword, registrarse } from "./(auth)/acciones";
import { reiniciarLimites } from "@/lib/limite";

const fd = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };
const redirigio = async (p: Promise<unknown>) => { try { await p; return null; } catch (e) { const m = String((e as Error).message); return m.startsWith("REDIRECT:") ? m.slice(9) : (() => { throw e; })(); } };
const registro = (extra: Record<string, string> = {}) => fd({ tipo: "cliente", nombre: "Ana", apellido: "Gómez", telefono: "0981123456", email: "ana@ejemplo.py", password: "una-clave-larga-123", ...extra });

beforeEach(() => {
  vi.clearAllMocks(); reiniciarLimites(); ipPrueba = "190.1.2.3"; falsa = ""; filtrada.mockResolvedValue(false);
  vi.stubEnv("IP_CONFIANZA", "saltos"); vi.stubEnv("IP_SALTOS_PROXY", "1");
  vi.stubEnv("LIMITE_LOGIN", "20/600"); vi.stubEnv("LIMITE_LOGIN_EMAIL", "1000/600"); vi.stubEnv("LIMITE_REGISTRO", "5/3600");
  vi.stubEnv("LIMITE_RECUPERAR", "5/3600"); vi.stubEnv("LIMITE_RECUPERAR_EMAIL", "1000/3600");
  vi.spyOn(console, "error").mockImplementation(() => {});
  auth.signOut.mockResolvedValue({ error: null });
});

describe("inicio de sesión por correo", () => {
  it("con datos correctos redirige a /cuenta", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await redirigio(iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "x" })))).toBe("/cuenta");
  });
  it("respeta un destino interno pero NUNCA una redirección abierta", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await redirigio(iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "x", next: "/cliente/pedidos" })))).toBe("/cliente/pedidos");
    for (const malo of ["//evil.com", "https://evil.com", "/\\evil.com"]) expect(await redirigio(iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "x", next: malo })))).toBe("/cuenta");
  });
  it("credenciales malas: mensaje genérico, sin revelar si el correo existe, y conserva el correo escrito pero nunca la contraseña", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    const r = await iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "secreta" }));
    expect(r?.error).toBe("Correo o contraseña incorrectos.");
    expect(r?.valores).toEqual({ email: "ana@ejemplo.py" });
    expect(JSON.stringify(r)).not.toContain("secreta");
  });
  it("frena la fuerza bruta por IP sin llegar a consultar a Supabase", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    for (let i = 0; i < 20; i++) await iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "x" }));
    auth.signInWithPassword.mockClear();
    const r = await iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "x" }));
    expect(r?.error).toMatch(/muchos intentos/i);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    ipPrueba = "181.7.7.7";   // otra IP no queda bloqueada
    auth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await redirigio(iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "x" })))).toBe("/cuenta");
  });
  it("valida el formato antes de llamar a Supabase", async () => {
    const r = await iniciarSesion(undefined, fd({ email: "no-es-correo", password: "" }));
    expect(r?.campos?.email).toBeTruthy();
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
});

describe("registro por correo", () => {
  it("sin sesión inmediata (correo por confirmar) muestra el aviso de revisar el correo", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    const r = await registrarse(undefined, registro());
    expect(r?.exito).toMatch(/correo para confirmar/i);
  });
  it("los metadatos de alta llevan SOLO nombre, apellido y teléfono: nunca roles ni permisos", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await registrarse(undefined, registro({ role: "admin", es_admin: "true", tipo: "profesional" }));
    const arg = auth.signUp.mock.calls[0]![0];
    expect(Object.keys(arg.options.data).sort()).toEqual(["apellido", "nombre", "telefono"]);
    expect(arg.options.data.telefono).toBe("+595981123456");
    expect(JSON.stringify(arg)).not.toMatch(/admin|role/i);
  });
  it("con sesión inmediata redirige: a /pro si se registra como profesional (conservando una invitación válida) o a /cuenta si es cliente", async () => {
    auth.signUp.mockResolvedValue({ data: { session: {} }, error: null });
    expect(await redirigio(registrarse(undefined, registro()))).toBe("/cuenta");
    expect(await redirigio(registrarse(undefined, registro({ tipo: "profesional", ref: "abcdef0123" })))).toBe("/pro?ref=ABCDEF0123");
    expect(await redirigio(registrarse(undefined, registro({ tipo: "profesional", ref: "../../etc" })))).toBe("/pro");
  });
  it("el enlace de confirmación apunta al sitio y a un destino interno codificado", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await registrarse(undefined, registro({ tipo: "profesional", ref: "ABCDEF0123" }));
    const url = auth.signUp.mock.calls[0]![0].options.emailRedirectTo as string;
    expect(url).toMatch(/\/auth\/callback\?next=%2Fpro%3Fref%3DABCDEF0123$/);
  });
  it("rechaza una contraseña que apareció en filtraciones y NO crea la cuenta", async () => {
    filtrada.mockResolvedValue(true);
    const r = await registrarse(undefined, registro());
    expect(r?.campos?.password?.[0]).toBe("FILTRADA");
    expect(auth.signUp).not.toHaveBeenCalled();
  });
  it("si no se puede consultar el servicio de filtraciones, el registro sigue", async () => {
    filtrada.mockResolvedValue(null);
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    expect((await registrarse(undefined, registro()))?.exito).toBeTruthy();
  });
  it("correo ya registrado y contraseña débil dan mensajes claros; cualquier otro error, uno genérico sin detalles técnicos", async () => {
    auth.signUp.mockResolvedValueOnce({ data: {}, error: { message: "User already registered" } });
    expect((await registrarse(undefined, registro()))?.error).toMatch(/ya tiene una cuenta/i);
    auth.signUp.mockResolvedValueOnce({ data: {}, error: { message: "Password is known to be weak and easy to guess (pwned)" } });
    expect((await registrarse(undefined, registro()))?.error).toMatch(/débil o fue filtrada/i);
    auth.signUp.mockResolvedValueOnce({ data: {}, error: { message: "PostgresError 23505 relation auth.users" } });
    const r = await registrarse(undefined, registro());
    expect(r?.error).toBe("No pudimos crear tu cuenta. Probá de nuevo en unos minutos.");
    expect(JSON.stringify(r)).not.toMatch(/Postgres|auth\.users/);
  });
  it("conserva lo escrito (menos la contraseña) cuando hay un error", async () => {
    filtrada.mockResolvedValue(true);
    const r = await registrarse(undefined, registro());
    expect(r?.valores).toMatchObject({ nombre: "Ana", apellido: "Gómez", email: "ana@ejemplo.py" });
    expect(JSON.stringify(r?.valores)).not.toContain("una-clave-larga");
  });
  it("valida los campos antes de tocar Supabase (teléfono, correo, contraseña corta)", async () => {
    const r = await registrarse(undefined, registro({ telefono: "123", email: "x", password: "corta" }));
    expect(Object.keys(r?.campos ?? {}).sort()).toEqual(["email", "password", "telefono"]);
    expect(auth.signUp).not.toHaveBeenCalled();
  });
  it("limita los registros por IP (5 por hora) sin crear cuentas de más", async () => {
    auth.signUp.mockResolvedValue({ data: { session: null }, error: null });
    for (let i = 0; i < 5; i++) await registrarse(undefined, registro());
    auth.signUp.mockClear();
    expect((await registrarse(undefined, registro()))?.error).toMatch(/muchos intentos/i);
    expect(auth.signUp).not.toHaveBeenCalled();
  });
});

describe("recuperación de contraseña", () => {
  const msg = /Si ese correo tiene una cuenta/;
  it("responde LO MISMO exista o no la cuenta (no revela qué correos están registrados) y también si falla Supabase", async () => {
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: null });
    const a = await recuperarPassword(undefined, fd({ email: "existe@ejemplo.py" }));
    auth.resetPasswordForEmail.mockResolvedValueOnce({ error: { message: "User not found" } });
    const b = await recuperarPassword(undefined, fd({ email: "noexiste@ejemplo.py" }));
    expect(a).toEqual(b);
    expect(a?.exito).toMatch(msg);
  });
  it("el enlace vuelve al sitio por /auth/callback y lleva a /nueva-password", async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    await recuperarPassword(undefined, fd({ email: "ana@ejemplo.py" }));
    expect(auth.resetPasswordForEmail.mock.calls[0]![1].redirectTo).toMatch(/\/auth\/callback\?next=\/nueva-password$/);
  });
  it("rechaza correos mal escritos sin llamar a Supabase y limita los pedidos por IP", async () => {
    expect((await recuperarPassword(undefined, fd({ email: "x" })))?.campos?.email).toBeTruthy();
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    for (let i = 0; i < 5; i++) await recuperarPassword(undefined, fd({ email: "ana@ejemplo.py" }));
    auth.resetPasswordForEmail.mockClear();
    expect((await recuperarPassword(undefined, fd({ email: "ana@ejemplo.py" })))?.error).toMatch(/muchos intentos/i);
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
});

describe("nueva contraseña y sesiones", () => {
  it("cambia la contraseña, CIERRA las demás sesiones (scope others) y va a /cuenta", async () => {
    auth.updateUser.mockResolvedValue({ error: null });
    expect(await redirigio(cambiarPassword(undefined, fd({ password: "otra-clave-larga-456" })))).toBe("/cuenta");
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "otra-clave-larga-456" });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "others" });
  });
  it("una contraseña filtrada o corta no llega a Supabase", async () => {
    filtrada.mockResolvedValue(true);
    expect((await cambiarPassword(undefined, fd({ password: "otra-clave-larga-456" })))?.campos?.password?.[0]).toBe("FILTRADA");
    filtrada.mockResolvedValue(false);
    expect((await cambiarPassword(undefined, fd({ password: "corta" })))?.campos?.password).toBeTruthy();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it("si el enlace venció (updateUser falla) no cierra sesiones y da un mensaje claro", async () => {
    auth.updateUser.mockResolvedValue({ error: { message: "Auth session missing" } });
    expect((await cambiarPassword(undefined, fd({ password: "otra-clave-larga-456" })))?.error).toMatch(/enlace nuevo/i);
    expect(auth.signOut).not.toHaveBeenCalled();
  });
});

describe("ingreso con Google (solo el arranque del flujo; el resto lo prueba e2e-google-dev)", () => {
  it("si Supabase tiene Google apagado manda a /login?error=google en vez de mostrar un JSON de error", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ external: { google: false } }) })));
    expect(await redirigio(iniciarConGoogle(fd({})))).toBe("/login?error=google");
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
  it("con Google habilitado pide PKCE a Supabase con retorno a /auth/callback y un destino interno", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => ({ external: { google: true } }) })));
    auth.signInWithOAuth.mockResolvedValue({ data: { url: "https://accounts.google.com/x" }, error: null });
    expect(await redirigio(iniciarConGoogle(fd({ next: "//evil.com" })))).toBe("https://accounts.google.com/x");
    const o = auth.signInWithOAuth.mock.calls[0]![0];
    expect(o.provider).toBe("google");
    expect(o.options.redirectTo).toMatch(/\/auth\/callback\?next=%2Fcuenta$/);
    vi.unstubAllGlobals();
  });
});

describe("límites que no se pueden evadir cambiando cabeceras (S1) y por identificador (S2)", () => {
  it("cambiar x-real-ip, cf-connecting-ip o el primer valor de x-forwarded-for en cada intento NO evade el límite por IP", async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    for (let i = 0; i < 20; i++) { falsa = `9.9.9.${i + 1}`; await iniciarSesion(undefined, fd({ email: `u${i}@ejemplo.py`, password: "x" })); }
    auth.signInWithPassword.mockClear();
    falsa = "8.8.8.8";
    expect((await iniciarSesion(undefined, fd({ email: "otro@ejemplo.py", password: "x" })))?.error).toMatch(/muchos intentos/i);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it("sin IP confiable (IP_CONFIANZA por defecto) no hay límite por IP, pero el límite por correo sigue frenando la fuerza bruta contra una cuenta", async () => {
    vi.stubEnv("IP_CONFIANZA", ""); vi.stubEnv("LIMITE_LOGIN_EMAIL", "10/600");
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    for (let i = 0; i < 10; i++) { falsa = `7.7.7.${i + 1}`; await iniciarSesion(undefined, fd({ email: "victima@ejemplo.py", password: "x" })); }
    auth.signInWithPassword.mockClear();
    falsa = "6.6.6.6";
    expect((await iniciarSesion(undefined, fd({ email: "Victima@Ejemplo.py", password: "x" })))?.error).toMatch(/muchos intentos/i);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
    auth.signInWithPassword.mockResolvedValue({ error: null });   // otra cuenta no se ve afectada
    expect(await redirigio(iniciarSesion(undefined, fd({ email: "otra@ejemplo.py", password: "x" })))).toBe("/cuenta");
  });
  it("la recuperación se limita por correo (no se llena la casilla de una persona) sin importar la IP", async () => {
    vi.stubEnv("LIMITE_RECUPERAR_EMAIL", "3/3600");
    auth.resetPasswordForEmail.mockResolvedValue({ error: null });
    for (let i = 0; i < 3; i++) { ipPrueba = `190.1.2.${i + 1}`; await recuperarPassword(undefined, fd({ email: "ana@ejemplo.py" })); }
    auth.resetPasswordForEmail.mockClear();
    ipPrueba = "181.1.1.1";
    expect((await recuperarPassword(undefined, fd({ email: "ana@ejemplo.py" })))?.error).toMatch(/muchos intentos/i);
    expect(auth.resetPasswordForEmail).not.toHaveBeenCalled();
  });
  it("login por correo: los ingresos EXITOSOS no consumen el límite de fallos de la cuenta", async () => {
    vi.stubEnv("LIMITE_LOGIN_EMAIL", "3/600"); vi.stubEnv("LIMITE_LOGIN", "1000/600");
    auth.signInWithPassword.mockResolvedValue({ error: null });
    for (let i = 0; i < 20; i++) expect(await redirigio(iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "ok" })))).toBe("/cuenta");
    // sigue pudiendo equivocarse hasta el tope de fallos
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    for (let i = 0; i < 3; i++) expect((await iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "mal" })))?.error).toBe("Correo o contraseña incorrectos.");
    expect((await iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "mal" })))?.error).toMatch(/muchos intentos/i);
  });
  it("login por correo: solo los FALLOS cuentan, aunque se intercalen con ingresos correctos", async () => {
    vi.stubEnv("LIMITE_LOGIN_EMAIL", "3/600"); vi.stubEnv("LIMITE_LOGIN", "1000/600");
    const mal = { error: { message: "Invalid login credentials" } };
    for (let i = 0; i < 2; i++) {
      auth.signInWithPassword.mockResolvedValue(mal);
      await iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "mal" }));
      auth.signInWithPassword.mockResolvedValue({ error: null });
      expect(await redirigio(iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "ok" })))).toBe("/cuenta");
    }
    // 2 fallos acumulados (los 2 ingresos correctos no sumaron): todavía queda 1 fallo permitido
    auth.signInWithPassword.mockResolvedValue(mal);
    expect((await iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "mal" })))?.error).toBe("Correo o contraseña incorrectos.");
    // ahora son 3: la cuenta queda en espera y ni siquiera la contraseña correcta llega a Supabase
    auth.signInWithPassword.mockClear();
    auth.signInWithPassword.mockResolvedValue({ error: null });
    expect((await iniciarSesion(undefined, fd({ email: "ana@ejemplo.py", password: "ok" })))?.error).toMatch(/muchos intentos/i);
    expect(auth.signInWithPassword).not.toHaveBeenCalled();
  });
  it("login por correo: los fallos de una cuenta no afectan a otra, y el tope por IP sigue contando todos los intentos (también los exitosos)", async () => {
    vi.stubEnv("LIMITE_LOGIN_EMAIL", "2/600"); vi.stubEnv("LIMITE_LOGIN", "5/600");
    auth.signInWithPassword.mockResolvedValue({ error: { message: "Invalid login credentials" } });
    for (let i = 0; i < 2; i++) await iniciarSesion(undefined, fd({ email: "a@ejemplo.py", password: "mal" }));
    expect((await iniciarSesion(undefined, fd({ email: "a@ejemplo.py", password: "mal" })))?.error).toMatch(/muchos intentos/i);
    auth.signInWithPassword.mockResolvedValue({ error: null });
    expect(await redirigio(iniciarSesion(undefined, fd({ email: "b@ejemplo.py", password: "ok" })))).toBe("/cuenta");
    for (let i = 0; i < 3; i++) await redirigio(iniciarSesion(undefined, fd({ email: `c${i}@ejemplo.py`, password: "ok" })));
    // 2 + 1 (bloqueado por correo ya había contado en IP) + 1 + 3 = 7 > 5: el tope por IP cortó
    expect((await iniciarSesion(undefined, fd({ email: "d@ejemplo.py", password: "ok" })))?.error).toMatch(/muchos intentos/i);
  });
});
