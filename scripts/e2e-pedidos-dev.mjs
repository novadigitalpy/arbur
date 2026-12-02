// E2E de M4 contra arbur-dev con Auth y Storage REALES (solo desarrollo). Requiere la app en E2E_BASE (:3100),
// el seed aplicado y DEV_PASSWORD. Usa a Ana (cliente1) y a los profesionales de prueba pro1, pro2, pro4 (sin saldo) y pro5 (otra ciudad).
// Límite diario de pedidos por cliente = 10: cada corrida crea 2 (con max_pedidos_por_dia puedes repetir varias veces).
import { readFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-pedidos";
const envL = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const URLSB = envL.NEXT_PUBLIC_SUPABASE_URL, KEY = envL.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (URLSB.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
const PW = readFileSync(".env.dev-users.local", "utf8").match(/^DEV_PASSWORD=(.+)$/m)[1].trim();
const pasa = (m) => console.log("ok   -", m);
const falla = (m) => { console.error("FALLO -", m); process.exitCode = 1; };
const chk = (c, m) => (c ? pasa(m) : falla(m));

function png(w = 300, h = 200) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3; raw[i] = x % 256; raw[i + 1] = y % 256; raw[i + 2] = 90; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const imagen = { name: "foto.png", mimeType: "image/png", buffer: png() };

const api = async (email) => { const c = createClient(URLSB, KEY, { auth: { persistSession: false } }); const { error } = await c.auth.signInWithPassword({ email, password: PW }); if (error) throw error; return c; };
const billetera = async (c) => (await c.from("billeteras").select("saldo_gs, retenido_gs").single()).data;

const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined });
async function sesion(email) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage(); page.on("pageerror", (e) => falla(`${email}: error JS ${e}`));
  await page.goto(`${BASE}/login`); await page.fill("input[name=email]", email); await page.fill("input[name=password]", PW);
  await page.click('button:has-text("Ingresar")'); await page.waitForURL(/\/(cliente|pro)$/, { timeout: 25000 });
  return { ctx, page };
}
const txt = (p) => p.locator("body").innerText();
const esperaTxt = (p, re, t = 20000) => p.waitForFunction((s) => new RegExp(s, "i").test(document.body.innerText), re.source, { timeout: t });
const sinScrollX = async (p, n) => chk(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin scroll horizontal: ${n}`);

// Limpieza previa: Ana cancela sus pedidos abiertos de corridas anteriores (no toca nada ajeno).
const ana = await api("cliente1@arbur-dev.test");
const { data: previos } = await ana.from("pedidos").select("id").in("estado", ["abierto", "con_cotizaciones", "aceptado", "en_curso"]);
for (const p of previos ?? []) await ana.rpc("fn_cancelar_pedido", { p_pedido_id: p.id, p_motivo: "limpieza E2E" });

const pro1api = await api("pro1@arbur-dev.test"), pro2api = await api("pro2@arbur-dev.test");
const w1 = await billetera(pro1api), w2 = await billetera(pro2api);

// ---------- 1) Ana crea un pedido abierto ----------
const A = await sesion("cliente1@arbur-dev.test"); const PA = A.page;
await PA.goto(`${BASE}/cliente/pedidos/nuevo`);
await PA.selectOption("select[name=servicio_id]", { label: "Detailing y pulido" });
await PA.fill("textarea[name=descripcion]", "Llamame al 0981 555 123 para el pulido de mi auto");
await PA.click('button:has-text("Pedir cotizaciones")');
await esperaTxt(PA, /no se pueden incluir teléfonos/);
chk(true, "cliente: el pedido con teléfono es rechazado con mensaje claro");
await PA.fill("textarea[name=descripcion]", "Pulido completo de un auto negro, tiene rayones finos en el capot.");
await PA.setInputFiles("[data-testid=subir-pedido]", imagen);
await PA.waitForSelector("img[alt='Foto del pedido']", { timeout: 25000 });
chk(true, "cliente: foto del pedido subida (privada) y con vista previa");
await sinScrollX(PA, "formulario de pedido");
await PA.screenshot({ path: `${OUT}/pedido-nuevo.png`, fullPage: true }).catch(() => {});
await PA.click('button:has-text("Pedir cotizaciones")');
await PA.waitForURL(/\/cliente\/pedidos\/[0-9a-f-]{36}$/, { timeout: 25000 }).catch(async () => { console.error("DIAG:", await PA.locator("[role=alert], .text-red-600").allInnerTexts()); throw new Error("no navegó tras crear el pedido"); });
const pedidoUrl = PA.url(); const pedidoId = pedidoUrl.split("/").pop();
chk(/Esperando cotizaciones/.test(await txt(PA)), "cliente: pedido creado, esperando cotizaciones");

// ---------- 2) Profesionales: bandeja, privacidad, cotizar ----------
const P1 = await sesion("pro1@arbur-dev.test");
await P1.page.goto(`${BASE}/pro/pedidos`);
chk(/Pulido completo de un auto negro/.test(await txt(P1.page)), "pro1: ve el pedido nuevo de su zona en 'Para cotizar'");
await P1.page.click("a:has-text('Pulido completo de un auto negro')");
await P1.page.waitForURL(/\/pro\/pedidos\//);
let t = await txt(P1.page);
chk(!/0981000002|Av\. Secreta/.test(t) && /se muestran cuando acepta/.test(t), "pro1: NO ve teléfono ni dirección exacta antes de aceptar");
await P1.page.waitForSelector("img[alt='Foto del pedido']", { timeout: 15000 });
chk(true, "pro1: ve la foto del pedido (URL firmada)");
await P1.page.fill("input[name=monto_gs]", "200.000");
await esperaTxt(P1.page, /comisión de 20\.000 Gs/);
chk(true, "pro1: ve la comisión estimada ANTES de cotizar (20.000 Gs, 10 %)");
await P1.page.fill("textarea[name=mensaje]", "Escribime por whatsapp y arreglamos");
await P1.page.click('button:has-text("Enviar cotización")');
await esperaTxt(P1.page, /no se pueden incluir teléfonos/);
chk(true, "pro1: la cotización con contacto es rechazada");
await P1.page.fill("textarea[name=mensaje]", "Incluye lavado, descontaminado y pulido en dos pasos.");
await P1.page.click('button:has-text("Enviar cotización")');
await esperaTxt(P1.page, /Enviaste/).catch(async () => { console.error("DIAG:", await P1.page.locator("[role=alert], .text-red-600, .text-red-700").allInnerTexts(), await P1.page.inputValue("input[name=monto_gs]")); throw new Error("cotización no enviada"); });
chk(true, "pro1: cotización enviada");

const P2 = await sesion("pro2@arbur-dev.test");
await P2.page.goto(`${BASE}/pro/pedidos/${pedidoId}`);
await P2.page.fill("input[name=monto_gs]", "180000"); await P2.page.fill("textarea[name=mensaje]", "Pulido y encerado.");
await P2.page.click('button:has-text("Enviar cotización")'); await esperaTxt(P2.page, /Enviaste/);
chk(true, "pro2: cotización enviada");

const P4 = await sesion("pro4@arbur-dev.test");   // Paulo: verificado, sin saldo
await P4.page.goto(`${BASE}/pro/pedidos/${pedidoId}`);
await P4.page.fill("input[name=monto_gs]", "150000");
await esperaTxt(P4.page, /No te alcanza/);
chk(await P4.page.locator('button:has-text("Enviar cotización")').isDisabled(), "pro4 (sin saldo): ve 'No te alcanza' y no puede enviar");

const P5 = await sesion("pro5@arbur-dev.test");   // Lucía: otra ciudad y otro servicio
await P5.page.goto(`${BASE}/pro/pedidos`);
chk(!/Pulido completo de un auto negro/.test(await txt(P5.page)), "pro5 (otra zona): NO ve el pedido en su bandeja");
chk((await P5.page.goto(`${BASE}/pro/pedidos/${pedidoId}`)).status() === 404, "pro5: la URL directa del pedido da 404");

// ---------- 3) Ana compara y acepta ----------
await PA.goto(pedidoUrl);
await esperaTxt(PA, /Cotizaciones \(2\)/);
const montos = await PA.locator("[data-testid=monto]").allInnerTexts();
chk(montos.length === 2 && /180\.000/.test(montos[0]) && /200\.000/.test(montos[1]), "cliente: ve las 2 cotizaciones ordenadas por precio");
chk(!/0981000004|0981000005/.test(await txt(PA)), "cliente: antes de aceptar NO ve teléfonos de los profesionales");
await sinScrollX(PA, "comparar cotizaciones");
await PA.screenshot({ path: `${OUT}/cotizaciones.png`, fullPage: true }).catch(() => {});
await PA.locator("li:has-text('200.000') button:has-text('Aceptar')").click();
await esperaTxt(PA, /Aceptado/);
chk(/0981000004/.test(await txt(PA)) && !/0981000005/.test(await txt(PA)), "cliente: tras aceptar ve el teléfono del profesional ELEGIDO (y no el del otro)");
chk((await PA.locator("a:has-text('WhatsApp')").getAttribute("href")).startsWith("https://wa.me/5959"), "cliente: botón de WhatsApp con número normalizado");
await PA.screenshot({ path: `${OUT}/aceptado.png`, fullPage: true }).catch(() => {});
const w1b = await billetera(pro1api);
chk(w1b.retenido_gs === w1.retenido_gs + 20000 && w1b.saldo_gs === w1.saldo_gs - 20000, "ledger: se retuvieron 20.000 Gs del profesional elegido");
chk((await billetera(pro2api)).saldo_gs === w2.saldo_gs, "ledger: el profesional NO elegido no pierde nada");

// ---------- 4) Ejecución ----------
await P1.page.goto(`${BASE}/pro/pedidos/${pedidoId}`);
t = await txt(P1.page);
chk(/0981000002/.test(t) && /Av\. Secreta 123/.test(t), "pro1: ahora ve el teléfono y la dirección exacta del cliente");
await P1.page.click("[data-testid=iniciar]"); await esperaTxt(P1.page, /En curso/);
await P1.page.click("[data-testid=terminar]"); await esperaTxt(P1.page, /Esperando la confirmación/);
chk(true, "pro1: inició y marcó terminado");
await P2.page.goto(`${BASE}/pro`); await esperaTxt(P2.page, /eligió a otro profesional/);
chk(true, "pro2: recibió el aviso de que el cliente eligió a otro");
chk((await P2.page.goto(`${BASE}/pro/pedidos/${pedidoId}`)).status() === 404, "pro2: ya no ve el pedido ajeno");
await PA.goto(pedidoUrl); await esperaTxt(PA, /falta tu confirmación/);
await PA.click("[data-testid=confirmar]"); await esperaTxt(PA, /Completado/);
chk(true, "cliente: confirmó y el pedido queda completado");
const w1c = await billetera(pro1api);
chk(w1c.retenido_gs === w1.retenido_gs && w1c.saldo_gs === w1.saldo_gs - 20000, "ledger: la retención se convirtió en comisión cobrada");
const { data: otrosPedidos } = await (await api("pro4@arbur-dev.test")).from("pedidos").select("id").eq("id", pedidoId);
chk((otrosPedidos ?? []).length === 0, "seguridad: un tercero no lee el pedido por la API");
const anon = createClient(URLSB, KEY, { auth: { persistSession: false } });
chk(((await anon.from("pedidos").select("id")).data ?? []).length === 0, "seguridad: anónimo no lee pedidos");

// ---------- 5) Pedido directo desde el perfil público + cancelar libera la retención ----------
const { data: sl } = await anon.from("profesionales").select("slug").eq("nombre_publico", "Pablo Auto").single();
await PA.goto(`${BASE}/profesional/${sl.slug}`);
await PA.click("[data-testid=pedir-cotizacion]"); await PA.waitForURL(/pedidos\/nuevo\?profesional=/);
chk(/Pedir cotización a Pablo Auto/.test(await txt(PA)), "público→cliente: 'Pedir cotización' en el perfil abre el pedido directo");
await PA.fill("textarea[name=descripcion]", "Necesito un detailing completo para mi camioneta el sábado.");
await PA.click('button:has-text("Pedir cotización")'); await PA.waitForURL(/\/cliente\/pedidos\/[0-9a-f-]{36}$/, { timeout: 25000 });
const url2 = PA.url(); const id2 = url2.split("/").pop();
await P1.page.goto(`${BASE}/pro/pedidos`);
chk(!/camioneta/.test(await txt(P1.page)), "directo: otro profesional NO ve el pedido dirigido a Pablo");
await P2.page.goto(`${BASE}/pro/pedidos`); chk(/camioneta/.test(await txt(P2.page)) && /Para vos/.test(await txt(P2.page)), "directo: Pablo lo ve marcado 'Para vos'");
await P2.page.goto(`${BASE}/pro/pedidos/${id2}`);
await P2.page.fill("input[name=monto_gs]", "300000"); await P2.page.click('button:has-text("Enviar cotización")'); await esperaTxt(P2.page, /Enviaste/);
await PA.goto(url2); await PA.locator("button:has-text('Aceptar')").click(); await esperaTxt(PA, /Aceptado/);
chk((await billetera(pro2api)).retenido_gs === w2.retenido_gs + 30000, "ledger: retuvo 30.000 Gs (10 % de 300.000)");
await PA.fill("input[name=motivo]", "Cambié de planes"); await PA.click('button:has-text("Cancelar pedido")'); await esperaTxt(PA, /Cancelado/);
const w2c = await billetera(pro2api);
chk(w2c.retenido_gs === w2.retenido_gs && w2c.saldo_gs === w2.saldo_gs, "ledger: cancelar LIBERA la retención (saldo intacto)");
await P2.page.goto(`${BASE}/pro`); await esperaTxt(P2.page, /Se canceló un trabajo/);
chk(true, "pro2: recibió el aviso de cancelación");

for (const c of [A.ctx, P1.ctx, P2.ctx, P4.ctx, P5.ctx]) await c.close();
await browser.close();
console.log(process.exitCode ? "HUBO FALLOS" : "TODO OK");
