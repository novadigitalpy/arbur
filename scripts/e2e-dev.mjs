// E2E contra arbur-dev con Auth REAL. Requiere: app corriendo en E2E_BASE (por defecto :3100), el seed de
// desarrollo aplicado (supabase/seed_dev.sql) y DEV_PASSWORD (de .env.dev-users.local). Solo desarrollo.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
// Playwright no es dependencia del proyecto todavía (llega en M9): se toma de la instalación global.
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const PW = process.env.DEV_PASSWORD ?? readFileSync(".env.dev-users.local", "utf8").match(/^DEV_PASSWORD=(.+)$/m)[1].trim();
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-shots";
let ok = 0;
const pasa = (m) => { ok++; console.log("ok   -", m); };
const falla = (m) => { console.error("FALLO -", m); process.exitCode = 1; };
const espera = async (cond, m) => (await cond().catch(() => false)) ? pasa(m) : falla(m);

const browser = await chromium.launch();
async function sesion(nombre) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => falla(`${nombre}: error JS ${e}`));
  return { ctx, page };
}
async function entrar(page, email, destinoEsperado) {
  await page.goto(`${BASE}/login`);
  await page.fill("input[name=email]", email);
  await page.fill("input[name=password]", PW);
  await page.click('button:has-text("Ingresar")');
  await page.waitForURL(destinoEsperado, { timeout: 20000 });
}
const texto = (page) => page.locator("body").innerText();

// 1) Cliente
{
  const { ctx, page } = await sesion("cliente");
  await entrar(page, "cliente1@arbur-dev.test", /\/cliente$/);
  pasa("cliente1 inicia sesión con Auth real y cae en /cliente");
  const t = await texto(page);
  await espera(async () => /Hola, Ana/.test(t), "el panel saluda por su nombre (perfil creado por el trigger)");
  // Desde M4 Ana tiene pedidos de prueba: solo se verifica que la cuenta sea un número (y que RLS no cuente los ajenos: ver e2e-pedidos).
  await espera(async () => /Pedidos\s*\n?\s*\d+/i.test(t), "RLS: el panel cuenta SUS pedidos");
  await espera(async () => /ofrecés un servicio/i.test(t), "cliente ve la invitación a ofrecer servicios");
  await page.screenshot({ path: `${OUT}/cliente.png` });
  await page.goto(`${BASE}/pro`);
  await espera(async () => /Ofrecé tus servicios en Arburt/.test(await texto(page)), "un cliente que entra a /pro ve el alta de profesional (no datos ajenos)");
  await ctx.close();
}
// 2) Profesionales
{
  const { ctx, page } = await sesion("pro1");
  await entrar(page, "pro1@arbur-dev.test", /\/pro$/);
  const t = await texto(page);
  await espera(async () => /Pedro Detailing/.test(t) && /Verificado/.test(t), "pro1: panel con nombre público y estado Verificado");
  // El saldo cambia con los E2E de pedidos (retiene y cobra comisión): se verifica que muestre un monto en Gs.
  await espera(async () => /Disponible\s*\n?\s*[\d.]+ Gs\./i.test(t), "pro1: billetera real muestra su saldo disponible en Gs.");
  await espera(async () => /Tu perfil público/.test(t) && (await page.locator('a[href^="/professional/"]').count()) === 0,
               "pro1: panel de verificado con su perfil público y sin enlaces a pantallas viejas (/professional/*)");
  await page.screenshot({ path: `${OUT}/pro1.png`, fullPage: true });
  await ctx.close();
}
{
  const { ctx, page } = await sesion("pro3");
  await entrar(page, "pro3@arbur-dev.test", /\/pro$/);
  const t = await texto(page);
  await espera(async () => /Perfil incompleto|En revisión|Necesita correcciones|Verificado/.test(t), "pro3: se ve el estado de su perfil");
  await espera(async () => /0 Gs\./.test(t) && !/200\.000/.test(t), "pro3: no ve el saldo de otro profesional");
  await ctx.close();
}
// 3) Admin sin MFA
{
  const { ctx, page } = await sesion("admin");
  await entrar(page, "admin@arbur-dev.test", /\/(cliente|pro|admin|seguridad)$/);
  await page.goto(`${BASE}/admin`);
  await espera(async () => /\/seguridad/.test(page.url()) && /verificación en dos pasos/i.test(await texto(page)), "admin SIN MFA: /admin lo lleva a /seguridad (verificación en dos pasos) y no muestra datos");
  await page.screenshot({ path: `${OUT}/admin-sin-mfa.png` });
  await ctx.close();
}
// 4) Credenciales malas y botón de Google (se adapta a si el proveedor está habilitado o no)
{
  const { ctx, page } = await sesion("malas");
  await page.goto(`${BASE}/login`);
  await page.fill("input[name=email]", "cliente1@arbur-dev.test");
  await page.fill("input[name=password]", "incorrecta123");
  await page.click('button:has-text("Ingresar")');
  await page.waitForSelector("text=Correo o contraseña incorrectos.", { timeout: 15000 });
  pasa("contraseña incorrecta: mensaje claro, sin detalles técnicos");

  const SB = process.env.NEXT_PUBLIC_SUPABASE_URL ?? readFileSync(".env.local", "utf8").match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m)[1].trim();
  const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? readFileSync(".env.local", "utf8").match(/^NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=(.+)$/m)[1].trim();
  const ajustes = await (await fetch(`${SB}/auth/v1/settings`, { headers: { apikey: KEY } })).json();
  const externas = [];
  await page.route("**/*", (route) => {
    const u = route.request().url();
    if (u.startsWith(BASE)) return route.continue();
    if (route.request().isNavigationRequest()) externas.push(u);
    return route.abort(); // el E2E nunca sale a Google ni a Supabase desde el navegador
  });
  await page.goto(`${BASE}/login`);
  await page.click('button:has-text("Continuar con Google")');
  if (ajustes.external?.google === true) {
    await page.waitForTimeout(4000);
    await espera(async () => externas.some((u) => u.startsWith(`${SB}/auth/v1/authorize`)), "Google HABILITADO: el botón redirige a Supabase /authorize");
  } else {
    await page.waitForURL(/error=google/, { timeout: 15000 });
    await espera(async () => /Todavía no se puede ingresar con Google/.test(await texto(page)), "Google sin habilitar: mensaje amable en vez de error");
  }
  await ctx.close();
}
// 5) Un cliente se vuelve profesional (RLS + trigger + billetera reales)
{
  const { ctx, page } = await sesion("alta-pro");
  await entrar(page, "cliente2@arbur-dev.test", /\/(cliente|pro)$/);
  await page.goto(`${BASE}/pro`);
  if (await page.locator("input[name=nombre_publico]").count()) {
    await page.fill("input[name=nombre_publico]", "Beto Servicios");
    await page.click('button:has-text("Crear mi perfil profesional")');
    await page.waitForURL("**/pro/perfil", { timeout: 20000 });
    pasa("cliente2 crea su perfil profesional y pasa al asistente de onboarding");
    await page.goto(`${BASE}/pro`);
    await espera(async () => /Perfil incompleto/.test(await texto(page)) && /0 Gs\./.test(await texto(page)), "nace sin verificar (no se auto-verifica) y su billetera se creó sola con 0 Gs.");
  } else {
    console.log("omitido - cliente2 ya es profesional (ejecutá supabase/reset_dev.sql en arbur-dev para repetir este paso)");
  }
  await ctx.close();
}
// 6) URLs inexistentes: 404 REAL (no un perfil con error de base de datos)
for (const ruta of ["/nope", "/login."]) {
  const r = await fetch(`${BASE}${ruta}`);
  await espera(async () => r.status === 404, `${ruta} responde 404 real (HTTP ${r.status})`);
}
await browser.close();
console.log(`\n${process.exitCode ? "HUBO FALLOS" : "TODO OK"} (${ok} verificaciones)`);
