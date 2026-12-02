// E2E de M6 contra arbur-dev (Auth y Storage reales; solo desarrollo). Usa a Paulo (pro4, sin saldo) y al admin con MFA.
// Requiere la app en E2E_BASE (:3100). Deja a Paulo con el plan Destacado y modifica (y restaura) comisión global y datos de cobro.
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-billetera";
const envL = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const URLSB = envL.NEXT_PUBLIC_SUPABASE_URL, KEY = envL.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (URLSB.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
const sec = readFileSync(".env.dev-users.local", "utf8");
const PW = sec.match(/^DEV_PASSWORD=(.+)$/m)[1].trim(), TOTP = sec.match(/^DEV_ADMIN_TOTP_SECRET=(.+)$/m)[1].trim();
const pasa = (m) => console.log("ok   -", m);
const falla = (m) => { console.error("FALLO -", m); process.exitCode = 1; };
const chk = (c, m) => (c ? pasa(m) : falla(m));
const ts = Date.now();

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
const imagen = { name: "comprobante.png", mimeType: "image/png", buffer: png() };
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
  await page.click('button:has-text("Ingresar")'); await page.waitForURL(/\/(cliente|pro)$/, { timeout: 25000 });
  return { ctx, page };
}
const txt = (p) => p.locator("body").innerText();
const esperaTxt = (p, re, t = 20000) => p.waitForFunction((s) => new RegExp(s, "i").test(document.body.innerText), re.source, { timeout: t });
const sinScrollX = async (p, n) => chk(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin scroll horizontal: ${n}`);
const gs = (n) => n.toLocaleString("es-PY");

const adm = await adminApi();
const pro4 = await api("pro4@arbur-dev.test"), pro2 = await api("pro2@arbur-dev.test");
const id4 = (await pro4.auth.getUser()).data.user.id;
const saldo = async () => (await pro4.from("billeteras").select("saldo_gs, retenido_gs").single()).data;
const base0 = await saldo();
const { data: cfgPrevia } = await adm.from("configuracion").select("valor").eq("clave", "recarga_cuentas").single();
const { data: comPrevia } = await adm.from("comisiones_config").select("porcentaje, monto_min_gs, monto_max_gs").is("categoria_id", null).order("vigente_desde", { ascending: false }).limit(1).single();

// ---------- 1) Profesional: billetera y recarga ----------
const P = await sesion("pro4@arbur-dev.test"); const PP = P.page;
await PP.goto(`${BASE}/pro/billetera`);
await esperaTxt(PP, /Mi billetera/);
if (base0.saldo_gs < 20000) chk(await PP.locator("[data-testid=alerta-saldo]").count() > 0, "billetera: con saldo bajo se muestra la alerta");
await sinScrollX(PP, "billetera");
await PP.goto(`${BASE}/pro/billetera/recargar`);
chk(/COMPLETAR/.test(await PP.locator("[data-testid=datos-cuenta]").innerText()) || (await PP.locator("[data-testid=datos-cuenta]").count()) > 0, "recarga: muestra los datos de cuenta de Arburt");
await sinScrollX(PP, "recargar");
// sin comprobante ni referencia
await PP.click("button:text-is('100.000 Gs.'), button:has-text('100.000')");
await PP.click('button:has-text("Enviar recarga para revisión")');
await esperaTxt(PP, /número de operación/);
chk(true, "recarga: sin referencia ni comprobante no se envía (mensaje claro)");
await PP.fill("input[name=referencia]", `E2E-${ts}-A`);
await PP.setInputFiles("[data-testid=subir-comprobante]", imagen);
await PP.waitForSelector("[data-testid=comprobante-ok]", { timeout: 25000 });
chk(true, "recarga: el comprobante se sube al bucket privado");
await PP.screenshot({ path: `${OUT}/recargar.png`, fullPage: true }).catch(() => {});
await PP.click('button:has-text("Enviar recarga para revisión")');
await PP.waitForURL(/recarga=ok/, { timeout: 25000 });
chk(/Recibimos tu comprobante/.test(await txt(PP)) && /En revisión/.test(await txt(PP)), "recarga: queda 'En revisión' con aviso de recibido");
// la misma referencia no se reutiliza
await PP.goto(`${BASE}/pro/billetera/recargar`);
await PP.click("button:has-text('50.000')"); await PP.fill("input[name=referencia]", `e2e-${ts}-a`);
await PP.setInputFiles("[data-testid=subir-comprobante]", imagen); await PP.waitForSelector("[data-testid=comprobante-ok]", { timeout: 25000 });
await PP.click('button:has-text("Enviar recarga para revisión")');
await esperaTxt(PP, /ya fue presentado/);
chk(true, "recarga: el mismo número de operación (aunque cambie mayúsculas) es rechazado");
// segunda recarga para rechazar
await PP.fill("input[name=referencia]", `E2E-${ts}-B`);
await PP.click('button:has-text("Enviar recarga para revisión")');
await PP.waitForURL(/recarga=ok/, { timeout: 25000 });
const { data: recs } = await pro4.from("recargas").select("id, ref_externa, estado").like("ref_externa", `E2E-${ts}-%`);
const recA = recs.find((r) => r.ref_externa.endsWith("-A")).id, recB = recs.find((r) => r.ref_externa.endsWith("-B")).id;

// ---------- 2) Administrador: revisar, rechazar, aprobar ----------
const { data: ses } = await adm.auth.getSession();
const AD = await sesion("admin", ses.session); const PA = AD.page;
await PA.goto(`${BASE}/admin/recargas`);
await PA.waitForSelector(`[data-testid=recarga-${recA}] img[alt='Comprobante de pago']`, { timeout: 25000 });
const src = await PA.getAttribute(`[data-testid=recarga-${recA}] img`, "src");
chk(/\/object\/sign\//.test(src), "admin: ve el comprobante por URL firmada de corta duración");
chk(/E2E-\d+-A/.test(await txt(PA)) && /Paulo Pulido/.test(await txt(PA)), "admin: ve el profesional, el monto y la referencia");
await sinScrollX(PA, "admin recargas");
await PA.screenshot({ path: `${OUT}/admin-recargas.png`, fullPage: true }).catch(() => {});
await PA.fill(`[data-testid=recarga-${recB}] input[aria-label='Motivo del rechazo']`, "El número de operación no figura en el extracto");
await PA.click(`[data-testid=rechazar-${recB}]`);
await PA.waitForSelector(`[data-testid=recarga-${recB}]`, { state: "detached", timeout: 20000 });
chk(true, "admin: rechaza una recarga con motivo");
await PA.click(`[data-testid=aprobar-${recA}]`);
await PA.waitForSelector(`[data-testid=recarga-${recA}]`, { state: "detached", timeout: 20000 });
chk(true, "admin: aprueba y acredita la recarga");
const s1 = await saldo();
chk(s1.saldo_gs === base0.saldo_gs + 100000, `ledger: el saldo subió exactamente 100.000 Gs. (${gs(base0.saldo_gs)} → ${gs(s1.saldo_gs)})`);

// ---------- 3) El profesional ve el resultado ----------
await PP.goto(`${BASE}/pro/billetera`);
let t = await txt(PP);
chk(/Acreditada/.test(t) && /Rechazada/.test(t) && /El número de operación no figura/.test(t), "billetera: ve la recarga acreditada y la rechazada con su motivo");
chk(/Recarga acreditada/.test(t) && /\+100\.000/.test(t), "billetera: el movimiento aparece en lenguaje claro (+100.000)");
await PP.goto(`${BASE}/notificaciones`);
t = await txt(PP);
chk(/Tu recarga fue acreditada/.test(t) && /No pudimos acreditar tu recarga/.test(t), "avisos: recibió ambos avisos (acreditada y rechazada)");
// el comprobante presentado no se puede borrar
const { data: rec } = await pro4.from("recargas").select("comprobante_path").eq("id", recA).single();
await pro4.storage.from("comprobantes").remove([rec.comprobante_path]);
const dl = await pro4.storage.from("comprobantes").download(rec.comprobante_path);
chk(!dl.error, "seguridad: el comprobante de una recarga presentada NO se puede borrar");
// privacidad
chk(((await pro2.from("recargas").select("id").eq("profesional_id", id4)).data ?? []).length === 0 && ((await pro2.from("movimientos").select("id").eq("billetera_id", id4)).data ?? []).length === 0, "seguridad: otro profesional no ve recargas ni movimientos ajenos");
chk(!!(await pro4.rpc("fn_aprobar_recarga", { p_recarga_id: recB })).error, "seguridad: un profesional no puede aprobar recargas");
chk(!!(await pro4.rpc("fn_guardar_plan", { p_id: null, p_nombre: "Hack", p_slug: "hack", p_precio_gs: 1, p_duracion_dias: 1, p_beneficios: {}, p_activo: true })).error, "seguridad: un profesional no crea planes");
const anon = createClient(URLSB, KEY, { auth: { persistSession: false } });
chk(!!(await anon.rpc("fn_solicitar_recarga", { p_monto_gs: 100000, p_metodo: "Transferencia bancaria", p_comprobante_path: "x", p_referencia: "ABCD1234" })).error, "seguridad: un anónimo no puede solicitar recargas");

// ---------- 4) Saldo bajo ----------
const actual = (await saldo()).saldo_gs;
await adm.rpc("fn_ajuste_admin", { p_profesional_id: id4, p_delta_gs: -(actual - 10000), p_motivo: "E2E: bajar saldo para probar la alerta", p_idem: `e2e-m6-baja-${ts}` });
const { data: nsb } = await pro4.from("notificaciones").select("id").eq("tipo", "saldo_bajo").gte("creado_en", new Date(ts - 5000).toISOString());
chk((nsb ?? []).length >= 1, "saldo bajo: al caer de 20.000 Gs. el profesional recibe el aviso");
await PP.goto(`${BASE}/pro/billetera`);
chk(await PP.locator("[data-testid=alerta-saldo]").count() > 0, "saldo bajo: la billetera muestra la alerta");
await adm.rpc("fn_ajuste_admin", { p_profesional_id: id4, p_delta_gs: 200000, p_motivo: "E2E: saldo para comprar un plan", p_idem: `e2e-m6-sube-${ts}` });

// ---------- 5) Planes ----------
await PP.goto(`${BASE}/pro/planes`);
await PP.click("[data-testid=plan-Destacado]"); await esperaTxt(PP, /Se descuentan/);
const antes = (await saldo()).saldo_gs;
await PP.click("[data-testid=plan-Destacado]"); await esperaTxt(PP, /Plan Destacado activado|activado por/);
chk((await saldo()).saldo_gs === antes - 99000, "plan: se descontaron 99.000 Gs. una sola vez");
await PP.reload(); chk(await PP.locator("[data-testid=plan-vigente]").count() > 0, "plan: la pantalla muestra el plan vigente y su vencimiento");
await sinScrollX(PP, "planes");
const pub = await browser.newContext({ viewport: { width: 360, height: 740 }, ignoreHTTPSErrors: true }); const pg = await pub.newPage();
const { data: sl } = await anon.from("profesionales").select("slug").eq("nombre_publico", "Paulo Pulido").single();
await pg.goto(`${BASE}/profesional/${sl.slug}`);
chk(await pg.locator("[data-testid=etiqueta-plan]").count() > 0, "plan: el perfil público muestra la etiqueta del plan");
await pg.goto(`${BASE}/servicios/automotriz/ciudad-del-este`);
const primero = await pg.locator("article h3").first().innerText();
chk(/Paulo Pulido/.test(primero), `plan: Paulo aparece primero en el listado (${primero})`);
await pg.screenshot({ path: `${OUT}/listado-destacado.png` }).catch(() => {});

// ---------- 6) Administrador: control financiero ----------
await PA.goto(`${BASE}/admin/finanzas`);
await esperaTxt(PA, /Control de integridad/);
chk(await PA.locator("[data-testid=ledger-ok]").count() > 0, "admin: el control de integridad del libro está en verde");
chk(/Comisiones cobradas/i.test(await txt(PA)) && /Saldos de profesionales/i.test(await txt(PA)), "admin: ve el resumen financiero");
await sinScrollX(PA, "admin finanzas");
await PA.screenshot({ path: `${OUT}/admin-finanzas.png`, fullPage: true }).catch(() => {});
const csv = await AD.ctx.request.get(`${BASE}/admin/exportar/movimientos?desde=2026-01-01&hasta=2026-12-31`);
const csvTxt = await csv.text();
chk(csv.status() === 200 && /text\/csv/.test(csv.headers()["content-type"]) && /^﻿fecha;profesional;tipo/.test(csvTxt) && /;recarga;/.test(csvTxt), "admin: exporta los movimientos a CSV");
chk((await fetch(`${BASE}/admin/exportar/movimientos`)).status === 403 || (await fetch(`${BASE}/admin/exportar/movimientos`, { redirect: "manual" })).status >= 300, "seguridad: sin sesión de administrador no se descarga el CSV");
chk((await P.ctx.request.get(`${BASE}/admin/exportar/movimientos`)).status() === 403, "seguridad: un profesional recibe 403 en el CSV");
// ajuste manual por pantalla
await PA.goto(`${BASE}/admin/billeteras/${id4}`);
await PA.fill("input[name=delta_gs]", "5000"); await PA.fill("input[name=motivo]", "Ajuste de prueba E2E");
await PA.click("button:has-text('Registrar ajuste')"); await esperaTxt(PA, /Ajuste registrado/);
await PA.fill("input[name=delta_gs]", "-999999999"); await PA.fill("input[name=motivo]", "Debe fallar por saldo");
await PA.click("button:has-text('Registrar ajuste')");
await esperaTxt(PA, /demasiado alto|negativo/);
chk(true, "admin: ajusta saldo con motivo y un ajuste imposible es rechazado");
chk(/Ajuste del equipo de Arburt/.test(await txt(PA)), "admin: el ajuste figura en los movimientos");
// reembolso de comisión (pro1 tiene trabajos completados de las pruebas de pedidos)
const pro1id = (await (await api("pro1@arbur-dev.test")).auth.getUser()).data.user.id;
await PA.goto(`${BASE}/admin/billeteras/${pro1id}`);
const opciones = await PA.locator("select[name=pedido_id] option").count();
if (opciones > 1) {
  await PA.selectOption("select[name=pedido_id]", { index: 1 }); await PA.fill("form:has(select[name=pedido_id]) input[name=motivo]", "Reembolso de prueba E2E");
  await PA.click("button:has-text('Reembolsar comisión')"); await esperaTxt(PA, /Comisión reembolsada/);
  chk(true, "admin: reembolsa la comisión de un trabajo completado");
} else pasa("admin: reembolso omitido (no hay trabajos con comisión pendientes de reembolso)");
// planes (admin)
await PA.goto(`${BASE}/admin/planes`);
const nuevo = PA.locator("form[aria-label='Plan nuevo']");
await nuevo.locator("input[name=nombre]").fill(`Plan E2E ${ts}`); await nuevo.locator("input[name=slug]").fill("Slug Malo");
await nuevo.locator("input[name=precio_gs]").fill("120000"); await nuevo.locator("input[name=duracion_dias]").fill("15");
await nuevo.locator("button:has-text('Crear plan')").click(); await nuevo.locator("text=minúsculas").waitFor({ timeout: 15000 });
await nuevo.locator("input[name=slug]").fill(`e2e-${ts}`); await nuevo.locator("button:has-text('Crear plan')").click(); await nuevo.locator("text=Plan creado").waitFor({ timeout: 15000 });
chk(true, "admin: crea un plan (un identificador inválido es rechazado)");
const { data: pl } = await pro4.from("planes").select("id, activo").eq("slug", `e2e-${ts}`).single();
chk(pl?.activo === true, "plan nuevo: los profesionales lo ven disponible");
await PA.reload();
const f = PA.locator(`form[aria-label='Plan Plan E2E ${ts}']`);
await f.locator("input[name=activo]").uncheck(); await f.locator("button:has-text('Guardar plan')").click(); await f.locator("text=Plan guardado").waitFor({ timeout: 15000 });
chk(((await pro4.from("planes").select("id").eq("slug", `e2e-${ts}`)).data ?? []).length === 0, "admin: apaga el plan y deja de ofrecerse");
// comisiones
await PA.goto(`${BASE}/admin/comisiones`);
await PA.fill("input[name=porcentaje]", "11"); await PA.click("button:has-text('Guardar nueva comisión')"); await esperaTxt(PA, /Comisión actualizada/);
const { data: srv } = await pro4.from("servicios").select("id").eq("slug", "detailing-y-pulido").single();
const est = await pro4.rpc("fn_estimar_comision", { p_servicio_id: srv.id, p_monto_gs: 200000 });
chk(est.data?.[0]?.comision_gs === 22000 || est.data?.[0]?.porcentaje === 11, `comisiones: el nuevo porcentaje (11 %) se aplica enseguida (${JSON.stringify(est.data?.[0])})`);
await PA.fill("input[name=porcentaje]", "99"); await PA.click("button:has-text('Guardar nueva comisión')"); await esperaTxt(PA, /entre 0 y 50|máximo es 50/);
chk(true, "comisiones: un porcentaje fuera de rango es rechazado");
await PA.reload();
chk(await PA.locator("[data-testid=historial-comisiones] li").count() >= 2 && /Vigente/.test(await PA.locator("[data-testid=historial-comisiones]").innerText()), "comisiones: el historial se conserva y marca la vigente");
// restaurar la comisión original (nueva versión)
await adm.rpc("fn_guardar_comision", { p_categoria: null, p_porcentaje: comPrevia.porcentaje, p_min_gs: comPrevia.monto_min_gs, p_max_gs: comPrevia.monto_max_gs });
// datos de cobro
await PA.goto(`${BASE}/admin/cuentas`);
await PA.locator("input[name=titular]").first().fill(`Arburt de prueba ${ts}`);
await PA.click("button:has-text('Guardar datos de cobro')"); await esperaTxt(PA, /Datos de cobro guardados/);
await PP.goto(`${BASE}/pro/billetera/recargar`);
chk(new RegExp(`Arburt de prueba ${ts}`).test(await PP.locator("[data-testid=datos-cuenta]").innerText()), "admin: cambia los datos de cobro y el profesional los ve enseguida");
// Pausar un método: deja de ofrecerse a los profesionales (sin borrarlo)
await PA.goto(`${BASE}/admin/cuentas`);
const habilitados = await PA.locator("input[name=activo]").count();
await PA.locator("input[name=activo]").nth(habilitados - 1).uncheck();
await PA.click("button:has-text('Guardar datos de cobro')"); await esperaTxt(PA, /Datos de cobro guardados/);
await PP.goto(`${BASE}/pro/billetera/recargar`);
chk((await PP.locator("select[name=metodo] option").count()) === habilitados - 1, "admin: pausa un método y el profesional deja de verlo");
await PA.goto(`${BASE}/admin/cuentas`);
await PA.locator("input[name=activo]").nth(habilitados - 1).check();
await PA.click("button:has-text('Guardar datos de cobro')"); await esperaTxt(PA, /Datos de cobro guardados/);
await PP.goto(`${BASE}/pro/billetera/recargar`);
chk((await PP.locator("select[name=metodo] option").count()) === habilitados, "admin: vuelve a habilitarlo y reaparece");
await adm.rpc("fn_guardar_configuracion", { p_clave: "recarga_cuentas", p_valor: cfgPrevia.valor });     // restaura los datos originales

// Datos fiscales (RUC): pendiente, pero editables
await PA.goto(`${BASE}/admin/cuentas`);
chk(/Pendiente/.test(await PA.locator("[data-testid=estado-fiscal]").innerText()), "fiscal: los datos fiscales figuran como pendientes");
await PA.fill("input[name=ruc]", "123"); await PA.click("button:has-text('Guardar datos fiscales')"); await esperaTxt(PA, /formato 80012345-6/);
chk(true, "fiscal: un RUC con formato inválido es rechazado");
await PA.fill("input[name=razon_social]", "Arburt de prueba"); await PA.fill("input[name=ruc]", "80012345-6"); await PA.click("button:has-text('Guardar datos fiscales')"); await esperaTxt(PA, /Datos fiscales guardados/);
await PA.reload(); chk(/cargados/.test(await PA.locator("[data-testid=estado-fiscal]").innerText()), "fiscal: queda guardado como completo");
await adm.rpc("fn_guardar_configuracion", { p_clave: "datos_fiscales", p_valor: { razon_social: "", ruc: "", estado: "pendiente" } });   // vuelve a pendiente
await PP.goto(`${BASE}/pro/billetera`);
chk(await PP.locator("[data-testid=facturas-proximamente]").count() > 0, "fiscal: el profesional ve 'Facturas: próximamente'");

// Deja a Paulo sin saldo (el E2E de pedidos lo usa como "profesional sin saldo").
const resto = (await saldo()).saldo_gs;
if (resto > 0) await adm.rpc("fn_ajuste_admin", { p_profesional_id: id4, p_delta_gs: -resto, p_motivo: "E2E: limpieza de saldo de prueba", p_idem: `e2e-m6-limpia-${ts}` });

// ---------- 7) Integridad final ----------
const { data: malos } = await adm.rpc("fn_verificar_ledger");
chk((malos ?? []).length === 0, "ledger: tras todas las operaciones los movimientos suman exactamente los saldos");

for (const c of [P.ctx, AD.ctx, pub]) await c.close();
await browser.close();
console.log(process.exitCode ? "HUBO FALLOS" : "TODO OK");
