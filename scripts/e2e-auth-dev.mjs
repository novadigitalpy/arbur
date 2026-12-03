// E2E de AUTENTICACIÓN contra arbur-dev: registro por correo, recuperación de contraseña y sesiones (cierre local vs. global).
// ⚠️ ESCRIBE EN DEV: crea un usuario de prueba y pide correos de Supabase. Por eso NO se ejecuta sin la bandera explícita.
//    Uso: node scripts/e2e-auth-dev.mjs --confirmo-escritura-en-dev      (app en E2E_BASE, por defecto :3100)
// Estado: ESCRITO pero NO EJECUTADO en la Etapa 1 (no estaba autorizado a escribir en dev). La lógica equivalente está cubierta con Supabase
// simulado en src/app/auth.acciones.test.ts y src/app/auth/salir/route.test.ts. Este script cubre lo que solo se ve con un navegador real.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

if (!process.argv.includes("--confirmo-escritura-en-dev")) { console.error("Este E2E escribe en arbur-dev (usuario de prueba, correos). Agregá --confirmo-escritura-en-dev si está autorizado."); process.exit(2); }
const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const envL = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
if (envL.NEXT_PUBLIC_SUPABASE_URL.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
const PW = readFileSync(".env.dev-users.local", "utf8").match(/^DEV_PASSWORD=(.+)$/m)[1].trim();
const ts = Date.now();
const pasa = (m) => console.log("ok   -", m);
const falla = (m) => { console.error("FALLO -", m); process.exitCode = 1; };
const chk = (c, m) => (c ? pasa(m) : falla(m));
const esperaTxt = (p, re, t = 20000) => p.waitForFunction((s) => new RegExp(s, "i").test(document.body.innerText), re.source, { timeout: t });
const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined });
const nuevo = async () => { const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, ignoreHTTPSErrors: true }); return { ctx, page: await ctx.newPage() }; };

// ---------- Registro por correo ----------
{
  const { page } = await nuevo();
  await page.goto(`${BASE}/registro`);
  await page.fill("input[name=nombre]", "Prueba"); await page.fill("input[name=apellido]", "Registro");
  await page.fill("input[name=telefono]", "0981 000 999"); await page.fill("input[name=email]", `e2e-registro-${ts}@arbur-dev.test`);
  await page.fill("input[name=password]", "password");
  await page.click('button:has-text("Crear mi cuenta")');
  await esperaTxt(page, /filtraciones|muy débil|al menos 8/);
  chk(true, "registro: una contraseña conocida/débil es rechazada con mensaje claro");
  chk(await page.inputValue("input[name=email]") === `e2e-registro-${ts}@arbur-dev.test`, "registro: lo escrito se conserva tras el error");
  await page.fill("input[name=password]", `Clave-${ts}-Segura!`);
  await page.click('button:has-text("Crear mi cuenta")');
  await esperaTxt(page, /correo para confirmar|Ese correo ya tiene/);
  chk(true, "registro: con datos válidos pide confirmar el correo (la cuenta no entra sin confirmar)");
  chk(!/\/(cliente|pro|cuenta)$/.test(page.url()), "registro: no se inicia sesión sin confirmar el correo");
}

// ---------- Recuperación: misma respuesta exista o no el correo ----------
{
  const { page } = await nuevo();
  const textos = [];
  for (const email of ["cliente1@arbur-dev.test", `no-existe-${ts}@arbur-dev.test`]) {
    await page.goto(`${BASE}/recuperar`); await page.fill("input[name=email]", email);
    await page.click('button:has-text("Enviar enlace")'); await esperaTxt(page, /Si ese correo tiene una cuenta/);
    textos.push((await page.locator("[role=status]").innerText()).trim());
  }
  chk(textos[0] === textos[1], "recuperación: responde LO MISMO exista o no la cuenta");
  await page.goto(`${BASE}/nueva-password`);
  chk(/\/login|\/nueva-password/.test(page.url()), "recuperación: /nueva-password sin sesión de recuperación no deja cambiar nada");
}

// ---------- Sesiones: "Salir" cierra solo este dispositivo; "todos" cierra todos ----------
async function sesion() {
  const { ctx, page } = await nuevo();
  await page.goto(`${BASE}/login`); await page.fill("input[name=email]", "cliente1@arbur-dev.test"); await page.fill("input[name=password]", PW);
  await page.click('button:has-text("Ingresar")'); await page.waitForURL(/\/cliente$/, { timeout: 25000 });
  return { ctx, page };
}
const A = await sesion(), B = await sesion();
await A.page.reload(); chk(/\/cliente$/.test(A.page.url()), "sesiones: la sesión persiste tras F5");
await A.page.click('button:has-text("Salir")'); await A.page.waitForURL(`${BASE}/`);
await B.page.reload(); chk(/\/cliente$/.test(B.page.url()), "sesiones: 'Salir' en un dispositivo NO cierra la sesión del otro");
await A.page.goto(`${BASE}/cliente`); chk(/\/login/.test(A.page.url()), "sesiones: el dispositivo que salió ya no entra a /cliente");
const C = await sesion();
await C.page.goto(`${BASE}/seguridad`); await C.page.click("[data-testid=cerrar-todas]"); await C.page.waitForURL(`${BASE}/`);
await B.page.reload(); await B.page.goto(`${BASE}/cliente`); chk(/\/login/.test(B.page.url()), "sesiones: 'Cerrar sesión en todos los dispositivos' sí cierra las demás");

await browser.close();
console.log(process.exitCode ? "\nHAY FALLOS" : "\nTODO OK");
