// E2E de M9 contra arbur-dev (solo desarrollo): salud, cabeceras, chequeos del panel, exportar mis datos, pedido de baja, archivado de auditoría.
// Requiere la app en E2E_BASE (:3100). Usa a Ana (cliente1) y al admin con MFA.
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-operacion";
const envL = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const URLSB = envL.NEXT_PUBLIC_SUPABASE_URL, KEY = envL.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (URLSB.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
const sec = readFileSync(".env.dev-users.local", "utf8");
const PW = sec.match(/^DEV_PASSWORD=(.+)$/m)[1].trim(), TOTP = sec.match(/^DEV_ADMIN_TOTP_SECRET=(.+)$/m)[1].trim();
const pasa = (m) => console.log("ok   -", m);
const falla = (m) => { console.error("FALLO -", m); process.exitCode = 1; };
const chk = (c, m) => (c ? pasa(m) : falla(m));
const ts = Date.now();
// Cuenta de prueba para MFA real. Cada corrida deja 2 intentos fallidos de recuperación en la auditoría (inmutable, tope 5 por hora): si hace falta repetir, usar otra cuenta.
const MFA_EMAIL = process.env.E2E_MFA_EMAIL ?? "pro5@arbur-dev.test";
const tok = [...String(ts).slice(-8)].map((d) => "abcdefghij"[d]).join("");   // marca única sin dígitos (los números largos se bloquean como teléfonos)

function totp(secret) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(ctr).digest(); const o = h[h.length - 1] & 0xf;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}
function png(w = 320, h = 220) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3; raw[i] = 240; raw[i + 1] = (x * 2) % 256; raw[i + 2] = (y * 2) % 256; }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const imagen = { name: "foto.png", mimeType: "image/png", buffer: png() };
const api = async (email) => { const c = createClient(URLSB, KEY, { auth: { persistSession: false } }); const { error } = await c.auth.signInWithPassword({ email, password: PW }); if (error) throw error; return c; };
const adminApi = async () => { const c = await api("admin@arbur-dev.test"); const { data: fs } = await c.auth.mfa.listFactors(); const { data: ch } = await c.auth.mfa.challenge({ factorId: fs.totp[0].id }); const { error } = await c.auth.mfa.verify({ factorId: fs.totp[0].id, challengeId: ch.id, code: totp(TOTP) }); if (error) throw error; return c; };
function cookiesDeSesion(session) {
  const ref = new URL(URLSB).hostname.split(".")[0];
  const valor = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  const partes = valor.match(/.{1,3180}/g);
  return partes.map((v, i) => ({ name: partes.length === 1 ? `sb-${ref}-auth-token` : `sb-${ref}-auth-token.${i}`, value: v, url: BASE }));
}
const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined });
async function sesion(email, conSesion) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage(); page.on("pageerror", (e) => falla(`${email}: error JS ${e}`));
  if (conSesion) { await ctx.addCookies(cookiesDeSesion(conSesion)); return { ctx, page }; }
  await page.goto(`${BASE}/login`); await page.fill("input[name=email]", email); await page.fill("input[name=password]", PW);
  await page.click('button:has-text("Ingresar")'); await page.waitForURL(/\/(cliente|pro|seguridad)$/, { timeout: 25000 });
  return { ctx, page };
}
const txt = (p) => p.locator("body").innerText();
const esperaTxt = (p, re, t = 20000) => p.waitForFunction((s) => new RegExp(s, "i").test(document.body.innerText), re.source, { timeout: t });
const sinScrollX = async (p, n) => chk(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin scroll horizontal: ${n}`);
const gs = (n) => n.toLocaleString("es-PY");





const adm = await adminApi();
const ana = await api("cliente1@arbur-dev.test"), anon = createClient(URLSB, KEY, { auth: { persistSession: false } });
const { data: ses } = await adm.auth.getSession();
const AD = await sesion("admin", ses.session); const PM = AD.page;
const A = await sesion("cliente1@arbur-dev.test"); const PA = A.page;
const rpcErr = async (c, fn, args) => !!(await c.rpc(fn, args)).error;

// ---------- 1) Salud y cabeceras ----------
const h = await fetch(`${BASE}/api/salud`);
const hj = await h.json();
chk(h.status === 200 && hj.ok === true && hj.base === true, "salud: /api/salud responde 200 con la base viva");
chk(!JSON.stringify(hj).match(/version|supabase|secret|key/i), "salud: no revela versiones ni detalles internos");
const home = await fetch(`${BASE}/`);
const hd = home.headers;
chk(/default-src 'self'/.test(hd.get("content-security-policy") ?? "") && /frame-ancestors 'none'/.test(hd.get("content-security-policy") ?? ""), "cabeceras: CSP con frame-ancestors 'none'");
chk(/max-age=63072000/.test(hd.get("strict-transport-security") ?? "") && hd.get("x-content-type-options") === "nosniff" && hd.get("x-frame-options") === "DENY", "cabeceras: HSTS, nosniff y X-Frame-Options");
chk(!hd.get("x-powered-by"), "cabeceras: no anuncia el framework");
chk((await fetch(`${BASE}/api/despachar`, { method: "POST" })).status === 401 && (await fetch(`${BASE}/api/despachar`)).status === 401, "seguridad: el despachador rechaza llamadas sin secreto (POST y GET)");

// ---------- 2) Panel: salud del sistema ----------
await PM.goto(`${BASE}/admin`);
await PM.waitForSelector("[data-testid=salud-sistema]", { timeout: 25000 });
await PM.click("[data-testid=chequear-ahora]");
await esperaTxt(PM, /Todo en orden|chequeo/);
chk(true, "panel: 'Chequear ahora' ejecuta los chequeos y informa el resultado");
await PM.reload();
await PM.waitForSelector("[data-testid=salud-sistema] li", { timeout: 20000 });
chk(await PM.locator("[data-testid=salud-sistema] li").count() === 4 && /Libro de movimientos/.test(await txt(PM)), "panel: se ven los 4 chequeos (libro, avisos, recargas, reclamos)");
await sinScrollX(PM, "dashboard con salud");
await PM.screenshot({ path: `${OUT}/salud.png`, fullPage: true }).catch(() => {});

// ---------- 3) Mis datos ----------
await PA.goto(`${BASE}/cuenta/privacidad`);
chk(await PA.locator("[data-testid=exportar-datos]").count() === 1, "privacidad: la persona ve cómo descargar sus datos");
await sinScrollX(PA, "mis datos y privacidad");
await PA.screenshot({ path: `${OUT}/privacidad.png`, fullPage: true }).catch(() => {});
const exp = await A.ctx.request.get(`${BASE}/cuenta/privacidad/exportar`);
const expj = await exp.json();
const anaId = (await ana.auth.getUser()).data.user.id;
chk(exp.status() === 200 && /attachment/.test(exp.headers()["content-disposition"] ?? "") && expj.perfil.id === anaId, "privacidad: descarga SUS datos como archivo");
chk(!("es_admin" in expj.perfil) && Array.isArray(expj.pedidos) && Array.isArray(expj.avisos), "privacidad: incluye pedidos y avisos, sin marcas internas");
chk(!JSON.stringify(expj).includes((await adm.auth.getUser()).data.user.email), "privacidad: no incluye datos de otras personas");
const sinSesion = await fetch(`${BASE}/cuenta/privacidad/exportar`, { redirect: "manual" });
chk(sinSesion.status === 401 || (sinSesion.status >= 300 && sinSesion.status < 400), "seguridad: sin sesión no se descarga nada");

// ---------- 4) Pedido de baja ----------
const previa = (await ana.from("solicitudes_privacidad").select("id").eq("estado", "pendiente")).data ?? [];
chk(previa.length === 0, "baja: Ana parte sin solicitudes pendientes");
await PA.fill("[data-testid=motivo-baja]", "Prueba E2E del pedido de baja");
await PA.click("[data-testid=pedir-baja]");
await PA.waitForSelector("[data-testid=baja-pendiente]", { timeout: 25000 });
chk(true, "baja: el pedido queda en revisión y no se puede duplicar");
const solId = (await ana.from("solicitudes_privacidad").select("id").eq("estado", "pendiente").single()).data.id;
chk(await rpcErr(ana, "fn_solicitar_baja", { p_motivo: "otra" }), "baja: el segundo pedido se rechaza");
await PM.goto(`${BASE}/admin/privacidad`);
await PM.waitForSelector(`[data-testid=solicitud-${solId}]`, { timeout: 20000 });
chk(true, "baja: el administrador ve el pedido");
await sinScrollX(PM, "admin privacidad");
await PM.fill(`[data-testid=nota-${solId}]`, "corta");
await PM.click(`[data-testid=atender-${solId}]`);
await esperaTxt(PM, /mínimo 10 caracteres/);
chk(true, "baja: atender exige explicar qué se hizo y qué se conserva");
await PM.fill(`[data-testid=nota-${solId}]`, "Se informó que los movimientos de dinero se conservan por obligación contable.");
await PM.click(`[data-testid=atender-${solId}]`);
await PM.waitForSelector(`[data-testid=solicitud-${solId}]`, { state: "detached", timeout: 20000 });
await PA.reload();
chk(/Atendido el/.test(await txt(PA)) && /obligación contable/.test(await txt(PA)), "baja: la persona ve la respuesta del equipo");
chk(((await ana.from("notificaciones").select("tipo").eq("tipo", "solicitud_atendida")).data ?? []).length >= 1, "baja: y recibió el aviso");

// ---------- 5) Auditoría y permisos ----------
await PM.goto(`${BASE}/admin/auditoria`);
await PM.click("[data-testid=archivar-auditoria]");
await esperaTxt(PM, /No hay registros con más de 2 años|Se archivaron/);
chk(true, "auditoría: el archivado se ejecuta y informa (solo >2 años)");
chk(await rpcErr(ana, "fn_archivar_auditoria", { p_hasta: new Date(2020, 1, 1).toISOString() }), "seguridad: un cliente no archiva auditoría");
chk(await rpcErr(adm, "fn_archivar_auditoria", { p_hasta: new Date().toISOString() }), "seguridad: ni el admin archiva auditoría reciente (<2 años)");
chk(await rpcErr(ana, "fn_chequear_ahora"), "seguridad: un cliente no ejecuta chequeos");
chk(await rpcErr(anon, "fn_exportar_mis_datos"), "seguridad: un anónimo no exporta datos");
chk(((await ana.from("chequeos_sistema").select("id").limit(1)).data ?? []).length === 0, "seguridad: un cliente no lee los chequeos del sistema");
chk(((await ana.from("auditoria_archivo").select("id").limit(1)).data ?? []).length === 0, "seguridad: ni el archivo de auditoría");
chk(((await adm.rpc("fn_verificar_ledger")).data ?? []).length === 0, "ledger: el control de integridad sigue sin diferencias");
await browser.close();
console.log(process.exitCode ? "\nHAY FALLOS" : "\nTODO OK");
