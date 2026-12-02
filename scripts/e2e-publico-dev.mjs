// E2E del sitio público (M2) contra arbur-dev. Requiere app en E2E_BASE (por defecto :3100) y el seed aplicado.
// No necesita contraseñas: todo es anónimo. Solo desarrollo.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-publico";
const pasa = (m) => console.log("ok   -", m);
const falla = (m) => { console.error("FALLO -", m); process.exitCode = 1; };
const chequea = (c, m) => (c ? pasa(m) : falla(m));

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on("pageerror", (e) => falla(`error JS ${e}`));
const malas = [];
page.on("response", (r) => { // El optimizador de imágenes de Next no sale por el proxy de este contenedor de pruebas (en un hosting normal sí): se excluye.
  if (r.status() >= 500 && !r.url().includes("/_next/image")) malas.push(`${r.status()} ${r.url()}`); });
const txt = () => page.locator("body").innerText();
const sinScrollX = async (n) => chequea(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin scroll horizontal: ${n}`);

// Inicio
await page.goto(BASE + "/");
chequea((await page.title()).includes("Arburt"), "inicio: título");
chequea((await page.locator("a[href^='/servicios/']").count()) >= 10, "inicio: categorías enlazadas");
await sinScrollX("inicio");
await page.screenshot({ path: `${OUT}/inicio.png`, fullPage: true }).catch(() => {});

// Buscador: categoría + ciudad -> listado
await page.fill("input[name=q]", "Automotriz");
await page.selectOption("select[name=ciudad]", "ciudad-del-este");
await page.click("button:has-text('Buscar')");
await page.waitForURL("**/servicios/automotriz/ciudad-del-este", { timeout: 15000 });
let t = await txt();
chequea(/Automotriz en Ciudad del Este/.test(t), "listado activo: título");
chequea(!/Estamos sumando/.test(t), "listado activo: sin estado de oleada");
chequea((await page.locator("article").count()) >= 3, "listado activo: 3+ tarjetas");
chequea(!/\+595|0981|wa\.me|whatsapp/i.test(await page.content()), "listado: sin teléfono ni WhatsApp");
await sinScrollX("listado");
await page.screenshot({ path: `${OUT}/listado.png`, fullPage: true }).catch(() => {});
chequea(!(await page.locator("meta[name=robots][content*=noindex]").count()), "listado activo: indexable");

// Perfil
await page.locator("article a").first().click();
await page.waitForURL("**/profesional/**", { timeout: 15000 });
t = await txt();
chequea(/Identidad verificada/.test(t) && /Desde/.test(t), "perfil: verificado y precio");
chequea(!/\+595|0981|wa\.me/i.test(await page.content()), "perfil: sin datos de contacto");
chequea(!(await page.content()).includes("de000000-"), "perfil: no expone UUID");
chequea((await page.locator("script[type='application/ld+json']").count()) >= 2, "perfil: JSON-LD");
chequea(!(await page.content()).includes("aggregateRating"), "perfil sin reseñas: sin aggregateRating");
await sinScrollX("perfil");
await page.screenshot({ path: `${OUT}/perfil.png`, fullPage: true }).catch(() => {});

// Estado "sumando" + interesados
await page.goto(`${BASE}/servicios/limpieza/asuncion`);
t = await txt();
chequea(/Estamos sumando profesionales/.test(t), "oleada: mensaje");
chequea(await page.locator("meta[name=robots][content*=noindex]").count() > 0, "oleada: noindex");
await page.click("button:has-text('Avisame')");
await page.waitForSelector("text=Necesitamos tu permiso", { timeout: 10000 }).catch(() => {});
chequea(/permiso/i.test(await txt()), "interés: valida vacío/consentimiento");
const correo = `e2e-${Date.now()}@arbur-dev.test`;
await page.fill("input[name=contacto]", correo);
await page.check("input[name=consentimiento]");
await page.click("button:has-text('Avisame')");
await page.waitForSelector("[role=status], form [role=alert]", { timeout: 15000 });
chequea(/Listo/.test(await txt()), `interés: guardado (${(await txt()).match(/No pudimos[^.]*|Hay mucha[^.]*/)?.[0] ?? "ok"})`);
await sinScrollX("oleada");
await page.screenshot({ path: `${OUT}/oleada.png`, fullPage: true }).catch(() => {});

// Filtros, 404, redirecciones, SEO técnico
await page.goto(`${BASE}/servicios/automotriz/ciudad-del-este?calif=4&orden=precio_asc`);
chequea(await page.locator("meta[name=robots][content*=noindex]").count() > 0, "filtros: noindex");
const r404 = await page.goto(`${BASE}/servicios/no-existe/asuncion`);
chequea(r404.status() === 404, "categoría inexistente: 404");
chequea((await page.goto(`${BASE}/profesional/no-existe`)).status() === 404, "perfil inexistente: 404");
chequea((await page.goto(`${BASE}/login.`)).status() === 404, "/login. : 404");
const robots = await (await ctx.request.get(BASE + "/robots.txt")).text();
chequea(/Disallow: \/pro/.test(robots) && /Sitemap:/.test(robots), "robots.txt");
const sm = await (await ctx.request.get(BASE + "/sitemap.xml")).text();
chequea(sm.includes("/servicios/automotriz/ciudad-del-este") && !sm.includes("/servicios/limpieza/asuncion"), "sitemap: solo listados con profesionales suficientes");
chequea(/\/profesional\//.test(sm), "sitemap: perfiles");
const og = await ctx.request.get(BASE + "/opengraph-image");
chequea(og.ok() && og.headers()["content-type"]?.includes("image/png"), "imagen Open Graph");

// Navegación con teclado: enlace de salto
await page.goto(BASE + "/");
await page.keyboard.press("Tab");
chequea(/Saltar al contenido/.test(await page.evaluate(() => document.activeElement?.textContent ?? "")), "a11y: enlace saltar al contenido");

chequea(malas.length === 0, `sin respuestas 5xx ${malas.join(" | ")}`);
await browser.close();
