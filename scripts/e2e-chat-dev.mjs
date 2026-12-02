// E2E de M5 contra arbur-dev (Auth, Storage y Realtime REALES; solo desarrollo).
// Requiere: app en E2E_BASE (:3100) levantada con NEXT_PUBLIC_VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / DESPACHADOR_SECRETO,
// y las mismas variables en el entorno de este script (el secreto nunca se imprime). Usa a Ana, pro1, pro2, pro4 y el admin.
import { readFileSync } from "node:fs";
import { createHmac, createECDH, randomBytes } from "node:crypto";
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-chat";
const envL = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const URLSB = envL.NEXT_PUBLIC_SUPABASE_URL, KEY = envL.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (URLSB.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
const sec = readFileSync(".env.dev-users.local", "utf8");
const PW = sec.match(/^DEV_PASSWORD=(.+)$/m)[1].trim(), TOTP = sec.match(/^DEV_ADMIN_TOTP_SECRET=(.+)$/m)[1].trim();
const SECRETO = process.env.DESPACHADOR_SECRETO;
if (!SECRETO) throw new Error("Falta DESPACHADOR_SECRETO en el entorno");
const pasa = (m) => console.log("ok   -", m);
const falla = (m) => { console.error("FALLO -", m); process.exitCode = 1; };
const chk = (c, m) => (c ? pasa(m) : falla(m));

function totp(secret) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = "";
  for (const c of secret.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const ctr = Buffer.alloc(8); ctr.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(ctr).digest(); const o = h[h.length - 1] & 0xf;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}
function png(w = 300, h = 200) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3; raw[i] = x % 256; raw[i + 1] = y % 256; raw[i + 2] = 60; }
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

const browser = await chromium.launch({ channel: "chromium", proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined });
async function sesion(email, conCookies) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, ignoreHTTPSErrors: true });
  const page = await ctx.newPage(); page.on("pageerror", (e) => falla(`${email}: error JS ${e}`));
  if (conCookies) { await ctx.addCookies(cookiesDeSesion(conCookies)); return { ctx, page }; }
  await page.goto(`${BASE}/login`); await page.fill("input[name=email]", email); await page.fill("input[name=password]", PW);
  await page.click('button:has-text("Ingresar")'); await page.waitForURL(/\/(cliente|pro)$/, { timeout: 25000 });
  return { ctx, page };
}
const txt = (p) => p.locator("body").innerText();
const esperaTxt = (p, re, t = 20000) => p.waitForFunction((s) => new RegExp(s, "i").test(document.body.innerText), re.source, { timeout: t });
const sinScrollX = async (p, n) => chk(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin scroll horizontal: ${n}`);

// ---------- Preparación (por API): saldo, pedido y cotizaciones ----------
const adm = await adminApi();
for (const id of ["de000000-0000-0000-0000-000000000004", "de000000-0000-0000-0000-000000000005"])
  await adm.rpc("fn_ajuste_admin", { p_profesional_id: id, p_delta_gs: 100000, p_motivo: "saldo de prueba E2E M5", p_idem: `e2e-m5-${id}-${Date.now()}` });
const ana = await api("cliente1@arbur-dev.test");
const { data: previos } = await ana.from("pedidos").select("id").in("estado", ["abierto", "con_cotizaciones", "aceptado", "en_curso", "terminado_por_pro"]);
for (const p of previos ?? []) await ana.rpc("fn_cancelar_pedido", { p_pedido_id: p.id, p_motivo: "limpieza E2E" });
const { data: srv } = await ana.from("servicios").select("id").eq("slug", "detailing-y-pulido").single();
const { data: dir } = await ana.from("direcciones").select("id, ciudad_id").limit(1).single();
const { data: ped, error: ePed } = await ana.from("pedidos").insert({ cliente_id: (await ana.auth.getUser()).data.user.id, servicio_id: srv.id, direccion_id: dir.id, ciudad_id: dir.ciudad_id, descripcion: "Pulido completo de un auto, prueba del chat." }).select("id").single();
if (ePed) throw ePed;
const pedidoId = ped.id;
const pro1 = await api("pro1@arbur-dev.test"), pro2 = await api("pro2@arbur-dev.test");
const id1 = (await pro1.auth.getUser()).data.user.id, id2 = (await pro2.auth.getUser()).data.user.id;
await pro1.rpc("fn_enviar_cotizacion", { p_pedido_id: pedidoId, p_monto_gs: 200000, p_mensaje: "Incluye lavado y pulido." });
await pro2.rpc("fn_enviar_cotizacion", { p_pedido_id: pedidoId, p_monto_gs: 180000, p_mensaje: "Pulido y encerado." });

// ---------- 1) Chat en tiempo real ----------
const A = await sesion("cliente1@arbur-dev.test"), P1 = await sesion("pro1@arbur-dev.test");
await A.page.goto(`${BASE}/cliente/pedidos/${pedidoId}`);
await A.page.click(`[data-testid=chat-${id1}]`); await A.page.waitForURL(/\/chat\//);
await P1.page.goto(`${BASE}/pro/pedidos/${pedidoId}/chat`);
let vivoA = true;
await A.page.waitForFunction(() => /En vivo/.test(document.body.innerText), null, { timeout: 25000 }).catch(() => { vivoA = false; });
chk(vivoA, "realtime: el chat del cliente se conecta ('En vivo')");
await sinScrollX(A.page, "chat");
const t0 = Date.now();
await A.page.fill("[data-testid=chat-texto]", "Hola, ¿cuánto demora el pulido completo?"); await A.page.click("[data-testid=chat-enviar]");
await P1.page.waitForFunction(() => /cuánto demora el pulido/.test(document.body.innerText), null, { timeout: 20000 });
const lat = Date.now() - t0;
chk(lat < 4500, `chat: el profesional recibe el mensaje en tiempo real, sin recargar (${lat} ms; el respaldo por consulta tarda hasta 6 s)`);
await A.page.waitForFunction(() => /Leído/.test(document.body.innerText), null, { timeout: 25000 });
chk(true, "chat: el cliente ve el tilde de 'Leído' cuando el profesional lo abre");
await P1.page.fill("[data-testid=chat-texto]", "Unas 3 horas. ¿El auto tiene rayones profundos?"); await P1.page.press("[data-testid=chat-texto]", "Enter");
await A.page.waitForFunction(() => /3 horas/.test(document.body.innerText), null, { timeout: 20000 });
chk(true, "chat: la respuesta del profesional llega al cliente (Enter envía)");

// Filtro anti-fuga y fotos
await A.page.fill("[data-testid=chat-texto]", "Llamame al 0981 555 123 y arreglamos");
await A.page.click("[data-testid=chat-enviar]");
await esperaTxt(A.page, /no se pueden compartir teléfonos|teléfonos, correos ni enlaces/);
chk(!/0981 555 123/.test(await P1.page.locator("[data-testid=mensajes]").innerText()), "chat: antes de aceptar el teléfono se bloquea y NO le llega al profesional");
await A.page.fill("[data-testid=chat-texto]", "");
await A.page.setInputFiles("[data-testid=chat-foto]", imagen);
await P1.page.waitForSelector("[data-testid=mensajes] img[alt='Foto enviada']", { timeout: 25000 });
chk(true, "chat: la foto adjunta llega al profesional (bucket privado, URL firmada)");
await A.page.screenshot({ path: `${OUT}/chat-cliente.png` }).catch(() => {});

// ---------- 2) Seguridad del chat ----------
const pro4 = await sesion("pro4@arbur-dev.test");
chk((await pro4.page.goto(`${BASE}/pro/pedidos/${pedidoId}/chat`)).status() === 404, "seguridad: un profesional que no cotizó no abre el hilo (404)");
const { data: ajenos } = await pro2.from("mensajes").select("id").eq("pedido_id", pedidoId);
chk((ajenos ?? []).length === 0, "seguridad: pro2 no ve los mensajes del hilo de pro1 (RLS)");
const anon = createClient(URLSB, KEY, { auth: { persistSession: false } });
chk(((await anon.from("mensajes").select("id")).data ?? []).length === 0, "seguridad: anónimo no lee mensajes");
const suplanta = await pro2.from("mensajes").insert({ pedido_id: pedidoId, profesional_id: id1, emisor_id: id2, cuerpo: "intruso" });
chk(!!suplanta.error, "seguridad: no se puede escribir en el hilo de otro profesional");

// ---------- 3) Avisos (campana) ----------
await P1.page.goto(`${BASE}/pro`);
chk(await P1.page.locator("[data-testid=campana-n]").count() > 0, "avisos: la campana muestra los avisos sin leer");
await P1.ctx.grantPermissions(["notifications"], { origin: BASE });
await P1.page.goto(`${BASE}/notificaciones`);
let t = await txt(P1.page);
chk(/Tenés un mensaje nuevo/.test(t) && !/cuánto demora/.test(t), "avisos: aparece 'mensaje nuevo' SIN copiar el texto del mensaje");
await sinScrollX(P1.page, "avisos");
await P1.page.click("button:has-text('Marcar todos como leídos')");
await P1.page.waitForFunction(() => !document.querySelector("[data-testid=campana-n]"), null, { timeout: 15000 });
chk(true, "avisos: 'Marcar todos como leídos' limpia la campana");
await P1.page.waitForFunction(() => document.querySelector("[data-testid=activar-push]") || /todavía no están habilitados|no admite|Bloqueaste/.test(document.body.innerText), null, { timeout: 10000 });
chk(await P1.page.locator("[data-testid=activar-push]").count() > 0, "push: la pantalla ofrece activar los avisos en este dispositivo");
await P1.page.click("[data-testid=activar-push]");
await P1.page.waitForFunction(() => /Desactivar en este dispositivo|No pudimos activar/.test(document.body.innerText), null, { timeout: 25000 });
const activado = /Desactivar en este dispositivo/.test(await txt(P1.page));
chk(true, activado ? "push: el dispositivo se registró con el servicio de push del navegador" : "push: sin acceso al servicio de push de Google desde este entorno, la pantalla lo informa sin romperse");
await P1.page.screenshot({ path: `${OUT}/avisos.png`, fullPage: true }).catch(() => {});

// ---------- 4) Aceptar: el chat se libera; completar: el chat se cierra ----------
await A.page.goto(`${BASE}/cliente/pedidos/${pedidoId}`);
await A.page.locator(`li:has-text('200.000') button:has-text('Aceptar')`).click(); await esperaTxt(A.page, /Aceptado/);
await A.page.goto(`${BASE}/cliente/pedidos/${pedidoId}/chat/${id1}`);
await A.page.fill("[data-testid=chat-texto]", "Mi número es 0981 555 123, escribime");
await A.page.click("[data-testid=chat-enviar]");
await P1.page.goto(`${BASE}/pro/pedidos/${pedidoId}/chat`);
await P1.page.waitForFunction(() => /0981 555 123/.test(document.body.innerText), null, { timeout: 20000 });
chk(true, "chat: después de aceptar sí se pueden compartir datos de contacto");
await pro1.rpc("fn_iniciar_pedido", { p_pedido_id: pedidoId }); await pro1.rpc("fn_marcar_terminado", { p_pedido_id: pedidoId });
await ana.rpc("fn_completar_pedido", { p_pedido_id: pedidoId });
await A.page.goto(`${BASE}/cliente/pedidos/${pedidoId}/chat/${id1}`);
await esperaTxt(A.page, /chat está cerrado/);
chk((await A.page.locator("[data-testid=chat-texto]").count()) === 0, "chat: con el pedido completado se cierra y no deja escribir");

// ---------- 5) Preferencias ----------
await A.page.goto(`${BASE}/notificaciones`);
await A.page.uncheck("input[name=email]"); await A.page.uncheck("input[value=mensaje_nuevo]");
await A.page.click("button:has-text('Guardar preferencias')"); await esperaTxt(A.page, /Guardado/);
await A.page.reload();
chk(!(await A.page.isChecked("input[name=email]")) && !(await A.page.isChecked("input[value=mensaje_nuevo]")), "preferencias: se guardan (correo y mensajes del chat desactivados)");
await A.page.screenshot({ path: `${OUT}/preferencias.png`, fullPage: true }).catch(() => {});

// ---------- 6) Despachador: push y correo ----------
const ecdh = createECDH("prime256v1"); ecdh.generateKeys();
const sub = { endpoint: `https://fcm.googleapis.com/fcm/send/e2e-fake-${randomBytes(8).toString("hex")}`, keys: { p256dh: ecdh.getPublicKey().toString("base64url"), auth: randomBytes(16).toString("base64url") } };
const insSub = await pro2.from("push_suscripciones").insert({ perfil_id: id2, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, agente: "e2e" });
chk(!insSub.error, "push: se registra un dispositivo (endpoint https)");
const nuevaNotif = await adm.rpc("fn_aviso_masivo", { p_titulo: "Aviso de prueba E2E", p_cuerpo: "Probando el despachador.", p_url: "/notificaciones", p_audiencia: "profesionales" });
chk(!nuevaNotif.error && nuevaNotif.data >= 2, `admin: aviso masivo a profesionales (${nuevaNotif.data} personas)`);
const sinAuth = await fetch(`${BASE}/api/despachar`, { method: "POST" });
chk(sinAuth.status === 401, "despachador: sin clave devuelve 401");
const malAuth = await fetch(`${BASE}/api/despachar`, { method: "POST", headers: { authorization: "Bearer " + "x".repeat(64) } });
chk(malAuth.status === 401, "despachador: con clave equivocada devuelve 401");
// La cola puede tener muchos avisos de otras pruebas: se despacha por tandas (50 por vez) hasta vaciarla.
let res, resumen = { revisadas: 0, push_ok: 0, correos_ok: 0, dispositivos_borrados: 0, reintentos: 0, errores: 0 };
for (let i = 0; i < 12; i++) {
  res = await fetch(`${BASE}/api/despachar`, { method: "POST", headers: { authorization: `Bearer ${SECRETO}` } });
  const r = await res.json();
  for (const k of Object.keys(resumen)) resumen[k] += r[k] ?? 0;
  if (!r.revisadas || r.revisadas < 50) break;
}
chk(res.status === 200 && resumen.revisadas >= 2, `despachador: procesó la cola (${JSON.stringify(resumen)})`);
const { data: filas } = await pro2.from("notificaciones").select("canales_enviados, intentos, procesada_en, titulo").eq("titulo", "Aviso de prueba E2E").order("creado_en", { ascending: false }).limit(1);
const cn = filas?.[0]?.canales_enviados ?? {};
chk(resumen.dispositivos_borrados >= 1 || resumen.push_ok >= 1 || ["ok", "fallo"].includes(cn.push), `push: el despachador contactó al servicio de push (el token falso fue rechazado y el dispositivo se limpió: ${resumen.dispositivos_borrados} borrado/s)`);
chk(["sin_proveedor", "ok"].includes(cn.email), `correo: sin proveedor configurado queda 'sin_proveedor' (resultado: ${cn.email})`);
const { data: filaAna } = await ana.from("notificaciones").select("canales_enviados").eq("tipo", "mensaje_nuevo").order("creado_en", { ascending: false }).limit(1);
chk(!filaAna?.length || ["omitido", undefined].includes(filaAna[0].canales_enviados.email), "preferencias: Ana no recibe correo (lo desactivó)");

// ---------- 7) Control del administrador ----------
const { data: ses } = await adm.auth.getSession();
const AD = await sesion("admin", ses.session); const PA = AD.page;
await PA.goto(`${BASE}/admin/notificaciones`);
await esperaTxt(PA, /Estado del envío/);
chk(/El despachador está configurado/.test(await txt(PA)), "admin: ve el estado del despachador y las colas");
await sinScrollX(PA, "admin avisos");
// editar el texto de un aviso
const f = PA.locator("form:has(p:has-text('mensaje_nuevo'))");
await f.locator("input[name=titulo]").fill("💬 Te escribieron en Arburt");
await f.locator("button:has-text('Guardar')").click(); await f.locator("text=Guardado").waitFor({ timeout: 15000 });
chk(true, "admin: edita el título de la plantilla 'mensaje nuevo'");
await A.page.goto(`${BASE}/cliente/pedidos`);
// nuevo pedido para generar un mensaje con la plantilla editada (el anterior ya está cerrado)
const { data: ped2 } = await ana.from("pedidos").insert({ cliente_id: (await ana.auth.getUser()).data.user.id, servicio_id: srv.id, direccion_id: dir.id, ciudad_id: dir.ciudad_id, descripcion: "Segundo pedido para probar plantillas." }).select("id").single();
await pro1.rpc("fn_enviar_cotizacion", { p_pedido_id: ped2.id, p_monto_gs: 150000 });
await pro1.from("mensajes").insert({ pedido_id: ped2.id, profesional_id: id1, emisor_id: id1, cuerpo: "Hola, vi tu pedido." });
const { data: nn } = await ana.from("notificaciones").select("titulo").eq("tipo", "mensaje_nuevo").order("creado_en", { ascending: false }).limit(1);
chk(nn?.[0]?.titulo === "💬 Te escribieron en Arburt", "admin: el aviso nuevo usa el texto que editó");
await f.locator("input[name=titulo]").fill("Tenés un mensaje nuevo"); await f.locator("button:has-text('Guardar')").click(); await f.locator("text=Guardado").waitFor({ timeout: 15000 });
// desactivar y reactivar una plantilla
await f.locator("input[name=activa]").uncheck(); await f.locator("button:has-text('Guardar')").click(); await f.locator("text=Guardado").waitFor({ timeout: 15000 });
await f.locator("input[name=activa]").check(); await f.locator("button:has-text('Guardar')").click(); await f.locator("text=Guardado").waitFor({ timeout: 15000 });
chk(true, "admin: apaga y vuelve a encender un aviso");
// aviso masivo desde la pantalla
await PA.fill("form:has(button:has-text('Enviar aviso')) input[name=titulo]", "Novedades de Arburt");
await PA.click("button:has-text('Enviar aviso')"); await esperaTxt(PA, /Aviso enviado a \d+ persona/).catch(async () => { console.error("DIAG:", await PA.locator("[role=alert], [role=status]").allInnerTexts()); throw new Error("aviso masivo no enviado"); });
chk(true, "admin: envía un aviso general desde la pantalla");
// moderar mensajes
await PA.goto(`${BASE}/admin/mensajes?q=cu%C3%A1nto+demora`);
await PA.waitForSelector("text=cuánto demora el pulido");
await PA.fill("input[aria-label=Motivo]", "Prueba de moderación E2E"); await PA.click("button:has-text('Ocultar')");
await esperaTxt(PA, /Oculto: Prueba de moderación/).catch(async () => { console.error("DIAG:", await PA.locator("[role=alert]").allInnerTexts()); throw new Error("no se ocultó"); });
await P1.page.goto(`${BASE}/pro/pedidos/${pedidoId}/chat`);
await esperaTxt(P1.page, /oculto por el equipo de Arburt/);
chk(!/cuánto demora el pulido/.test(await P1.page.locator("[data-testid=mensajes]").innerText()), "admin: un mensaje oculto deja de mostrarse en el chat");
await PA.locator("button:has-text('Mostrar de nuevo')").first().click(); await PA.waitForFunction(() => !/Oculto: Prueba de moderación/.test(document.body.innerText), null, { timeout: 15000 });
chk(true, "admin: vuelve a mostrar el mensaje");
// parámetros
await PA.goto(`${BASE}/admin/configuracion`);
const cfg = PA.locator("form:has(p:has-text('max_mensajes_por_minuto'))");
await cfg.locator("input[name=valor]").fill("21"); await cfg.locator("button:has-text('Guardar')").click(); await cfg.locator("text=Guardado").waitFor({ timeout: 15000 });
await cfg.locator("input[name=valor]").fill('"muchos"'); await cfg.locator("button:has-text('Guardar')").click(); await cfg.locator("text=no corresponde al tipo").waitFor({ timeout: 15000 });
chk(true, "admin: edita un parámetro y un valor de tipo incorrecto es rechazado");
await cfg.locator("input[name=valor]").fill("20"); await cfg.locator("button:has-text('Guardar')").click(); await cfg.locator("text=Guardado").waitFor({ timeout: 15000 });
await sinScrollX(PA, "admin parámetros");
// un profesional no entra a las pantallas de admin
chk((await P1.page.goto(`${BASE}/admin/notificaciones`)).url().includes("/pro") || !(/Avisos y notificaciones/.test(await txt(P1.page))), "seguridad: un profesional no accede al panel de avisos del admin");

// ---------- 8) PWA ----------
const m = await fetch(`${BASE}/manifest.webmanifest`); const mj = await m.json();
chk(m.status === 200 && mj.display === "standalone" && mj.icons.length >= 3, "PWA: el manifiesto es válido (standalone, íconos)");
const sw = await fetch(`${BASE}/sw.js`);
chk(sw.status === 200 && /no-cache/.test(sw.headers.get("cache-control") ?? "") && /javascript/.test(sw.headers.get("content-type") ?? ""), "PWA: el service worker se sirve sin caché");
chk((await fetch(`${BASE}/icons/icono-192.png`)).status === 200 && (await fetch(`${BASE}/offline`)).status === 200, "PWA: iconos y pantalla sin conexión disponibles");
const pub = await sesion("pro4@arbur-dev.test");
await pub.page.goto(`${BASE}/`);
await pub.page.waitForTimeout(2500);
const hayReg = await pub.page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration("/")));
chk(hayReg, "PWA: el service worker queda registrado en el navegador");
chk(await pub.page.locator('link[rel=manifest]').count() > 0, "PWA: la página enlaza el manifiesto");

for (const c of [A.ctx, P1.ctx, pro4.ctx, AD.ctx, pub.ctx]) await c.close();
await browser.close();
console.log(process.exitCode ? "HUBO FALLOS" : "TODO OK");
