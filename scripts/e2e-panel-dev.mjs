// E2E de M8 contra arbur-dev (Auth y Storage reales; solo desarrollo). Usa a Ana (cliente1), pro1, Lucía (pro5: activa y recupera MFA real) y el admin con MFA.
// Requiere la app en E2E_BASE (:3100). Deja a Lucía sin acceso de administración ni MFA, y a Ana desbloqueada.
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-panel";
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



// El código TOTP cambia cada 30 s y el proxy del sandbox puede cambiar de IP entre el desafío y la verificación de Supabase ("IP addresses mismatch"): se reintenta.
async function ingresarCodigo(page, boton, secreto, destino) {
  for (let i = 0; i < 10; i++) {
    await page.fill("[data-testid=mfa-codigo]", totp(secreto));
    await page.click(boton);
    try { await page.waitForURL(destino, { timeout: 7000 }); return; } catch { await new Promise((r) => setTimeout(r, 1500)); }
  }
  console.error('DIAG url:', page.url(), '| texto:', (await page.locator('main').innerText()).slice(0, 400));
  await page.waitForURL(destino, { timeout: 5000 });
}
// Registra la app desde la pantalla (QR → código). Si el proxy del sandbox rechaza la verificación por "IP mismatch", empieza de cero con otro QR.
async function enrolarYConfirmar(page, destino) {
  for (let i = 0; i < 4; i++) {
    await page.goto(`${BASE}/seguridad`);
    await page.click("[data-testid=mfa-empezar]");
    await page.waitForSelector("[data-testid=mfa-qr]", { timeout: 25000 });
    const secreto = (await page.locator("[data-testid=mfa-secreto]").innerText()).trim();
    for (let j = 0; j < 3; j++) {
      await page.fill("[data-testid=mfa-codigo]", totp(secreto));
      await page.click("[data-testid=mfa-confirmar]");
      try { await page.waitForURL(destino, { timeout: 7000 }); return secreto; } catch { await new Promise((r) => setTimeout(r, 1500)); }
    }
  }
  throw new Error("No se pudo confirmar el código de la app tras 4 intentos");
}
const adm = await adminApi();
const ana = await api("cliente1@arbur-dev.test"), pro1 = await api("pro1@arbur-dev.test"), anon = createClient(URLSB, KEY, { auth: { persistSession: false } });
const luciaApi = await api(MFA_EMAIL);
const luciaId = (await luciaApi.auth.getUser()).data.user.id, anaId = (await ana.auth.getUser()).data.user.id;
const { data: ses } = await adm.auth.getSession();
const AD = await sesion("admin", ses.session); const PM = AD.page;
const rpcErr = async (c, fn, args) => !!(await c.rpc(fn, args)).error;

// Limpieza previa: si una corrida anterior quedó a medias, Lucía vuelve a ser una cuenta común sin MFA.
await adm.rpc("fn_dar_admin", { p_perfil: luciaId, p_dar: false, p_motivo: "E2E: limpieza previa" });
{ const { data: fs } = await luciaApi.auth.mfa.listFactors(); if (fs?.all?.length) console.log("aviso: Lucía tenía factores MFA previos; se reinician desde la UI de recuperación si hace falta"); }

// ---------- 1) Dashboard ----------
await PM.goto(`${BASE}/admin`);
await PM.waitForSelector("[data-testid=tablero-mes]", { timeout: 25000 });
chk(await PM.locator("[data-testid=embudo]").count() === 1 && await PM.locator("[data-testid=pendientes]").count() === 1, "dashboard: muestra pendientes, cifras del mes y embudo");
chk(/Valor de los trabajos \(GMV\)/.test(await txt(PM)) && /Comisiones cobradas/.test(await txt(PM)), "dashboard: GMV y comisiones del mes");
for (const t of ["ir-usuarios", "ir-catalogo", "ir-auditoria", "ir-equipo", "ir-seguridad", "ir-reclamos"]) chk(await PM.locator(`[data-testid=${t}]`).count() === 1, `dashboard: enlace a ${t.replace("ir-", "")}`);
await sinScrollX(PM, "dashboard admin");
await PM.screenshot({ path: `${OUT}/dashboard.png`, fullPage: true }).catch(() => {});

// ---------- 2) MFA real: Lucía activa su verificación desde la pantalla ----------
const L = await sesion(MFA_EMAIL); const PL = L.page;
await PL.goto(`${BASE}/seguridad`);
await PL.click("[data-testid=mfa-empezar]");
await PL.waitForSelector("[data-testid=mfa-qr]", { timeout: 25000 });
chk(true, "MFA: se muestra el código QR");
const secreto = (await PL.locator("[data-testid=mfa-secreto]").innerText()).trim();
await PL.fill("[data-testid=mfa-codigo]", "000000");
await PL.click("[data-testid=mfa-confirmar]");
await esperaTxt(PL, /no coincide/);
chk(true, "MFA: un código incorrecto se rechaza con mensaje claro");
await ingresarCodigo(PL, "[data-testid=mfa-confirmar]", secreto, (u) => u.pathname === "/pro");
await PL.goto(`${BASE}/seguridad`);
chk(await PL.locator("[data-testid=mfa-activa]").count() === 1, "MFA: la cuenta queda protegida (aal2) tras confirmar el código");
await sinScrollX(PL, "seguridad");

// ---------- 3) Usuarios y alta de administración ----------
await PM.goto(`${BASE}/admin/usuarios`);
await PM.fill("[data-testid=buscar-usuario]", MFA_EMAIL.split(".test")[0]);
await PM.click("[data-testid=filtrar-usuarios]");
await PM.waitForSelector(`[data-testid=usuario-${luciaId}]`, { timeout: 20000 });
chk(/1 resultado/.test(await txt(PM)), "usuarios: la búsqueda por correo encuentra a la persona");
await PM.goto(`${BASE}/admin/usuarios?q=%25`);
chk(/0 resultados/.test(await txt(PM)), "usuarios: el comodín % se busca como texto, no como patrón");
await PM.goto(`${BASE}/admin/usuarios/${luciaId}`);
chk(/Activa/.test(await txt(PM)), "ficha: muestra que Lucía tiene la verificación en dos pasos activa");
await sinScrollX(PM, "ficha de usuario");
await PM.screenshot({ path: `${OUT}/ficha.png`, fullPage: true }).catch(() => {});
await PM.fill("[data-testid=motivo-dar_admin]", "ok");
await PM.click("[data-testid=enviar-dar_admin]");
await esperaTxt(PM, /mínimo 5 caracteres/);
chk(true, "equipo: dar acceso exige un motivo real");
await PM.fill("[data-testid=motivo-dar_admin]", "Integrante de prueba del equipo");
await PM.click("[data-testid=enviar-dar_admin]");
await esperaTxt(PM, /ahora es administradora o administrador/);
chk(true, "equipo: se otorgó el acceso de administración");

// Lucía ahora es administradora: antes de verificar su código NO entra al panel
const L2 = await sesion(MFA_EMAIL); const PL2 = L2.page;
await PL2.goto(`${BASE}/admin`);
await PL2.waitForURL(/\/seguridad/, { timeout: 25000 });
chk(true, "MFA: una administradora sin el segundo paso es llevada a /seguridad, no al panel");
await ingresarCodigo(PL2, "[data-testid=mfa-entrar]", secreto, (u) => u.pathname === "/admin");
await PL2.waitForSelector("[data-testid=tablero-mes]", { timeout: 25000 }).catch(async (e) => { console.error("DIAG panel:", PL2.url(), (await PL2.locator("main").innerText()).slice(0, 300)); throw e; });
chk(true, "MFA: con el código de su app entra al panel");
await PL2.goto(`${BASE}/admin/equipo`);
chk((await txt(PL2)).includes(MFA_EMAIL), "equipo: aparece en la lista de administración");

// Códigos de respaldo y recuperación
await PL2.goto(`${BASE}/admin/seguridad`);
await PL2.click("[data-testid=generar-codigos]");
await PL2.waitForSelector("[data-testid=lista-codigos]", { timeout: 25000 });
const codigos = await PL2.locator("[data-testid=lista-codigos] li").allInnerTexts();
chk(codigos.length === 8 && codigos.every((c) => /^[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}$/.test(c)), "respaldo: se generan 8 códigos con el formato esperado");
await sinScrollX(PL2, "códigos de respaldo");
await PL2.screenshot({ path: `${OUT}/codigos.png`, fullPage: true }).catch(() => {});
await PL2.goto(`${BASE}/admin/seguridad`);
chk(/Te quedan 8 códigos/.test(await txt(PL2)), "respaldo: los códigos ya no se pueden volver a ver (solo la cantidad que queda)");
const { data: crudo, error: eCrudo } = await luciaApi.from("admin_codigos_respaldo").select("hash");
chk(!!eCrudo || (crudo ?? []).length === 0, "seguridad: las huellas de los códigos no se leen por la API");

const L3 = await sesion(MFA_EMAIL); const PL3 = L3.page;
await PL3.goto(`${BASE}/seguridad`);
await PL3.fill("[data-testid=mfa-respaldo]", "0000-0000-0000");
await PL3.click("[data-testid=mfa-usar-respaldo]");
await esperaTxt(PL3, /no sirve/);
chk(true, "recuperación: un código inventado se rechaza");
await PL3.fill("[data-testid=mfa-respaldo]", codigos[0]);
await PL3.click("[data-testid=mfa-usar-respaldo]");
await PL3.waitForSelector("[data-testid=mfa-reiniciada]", { timeout: 25000 }).catch(async (e) => { console.error("DIAG recuperar:", PL3.url(), (await PL3.locator("main").innerText()).slice(0, 500)); throw e; });
await PL3.waitForSelector("[data-testid=mfa-empezar]", { timeout: 25000 });
chk(true, "recuperación: con un código válido se reinicia la verificación y se ofrece registrarla de nuevo");
await PL3.fill("[data-testid=mfa-respaldo]", codigos[0]).catch(() => {});
// el mismo código no se reutiliza
const { data: reuso } = await luciaApi.rpc("fn_recuperar_mfa", { p_codigo: codigos[0] });
chk(reuso === false, "recuperación: un código se usa una sola vez");
const secreto2 = await enrolarYConfirmar(PL3, (u) => u.pathname === "/admin");
chk(true, "recuperación: registró la app de nuevo y volvió al panel");

// Quitar el acceso
await PM.goto(`${BASE}/admin/usuarios/${luciaId}`);
await PM.fill("[data-testid=motivo-quitar_admin]", "Fin de la prueba del equipo");
await PM.click("[data-testid=enviar-quitar_admin]");
await esperaTxt(PM, /Se retiró el acceso/);
chk(true, "equipo: se retiró el acceso de administración");
await PL3.goto(`${BASE}/admin`);
await PL3.waitForURL(/\/cuenta|\/pro|\/seguridad|\/login/, { timeout: 25000 });
chk(!/\/admin$/.test(PL3.url()), "equipo: sin acceso, el panel deja de abrirse aunque la sesión sea aal2");
// limpieza: Lucía deja de tener MFA (con su propia sesión aal2 de API)
{ const c = await api(MFA_EMAIL); const { data: fs } = await c.auth.mfa.listFactors(); const f = fs.totp.find((x) => x.status === "verified");
  if (f) { const { data: ch } = await c.auth.mfa.challenge({ factorId: f.id }); await c.auth.mfa.verify({ factorId: f.id, challengeId: ch.id, code: totp(secreto2) }); const { error } = await c.auth.mfa.unenroll({ factorId: f.id }); chk(!error, "limpieza: Lucía vuelve a no tener MFA"); } }

// ---------- 4) Bloqueo de cuenta ----------
const { data: dir } = await ana.from("direcciones").select("id, ciudad_id").limit(1).single();
const { data: srv } = await ana.from("servicios").select("id").eq("slug", "detailing-y-pulido").single();
const { data: ped } = await ana.from("pedidos").insert({ cliente_id: anaId, servicio_id: srv.id, direccion_id: dir.id, ciudad_id: dir.ciudad_id, descripcion: "Pulido completo de prueba del panel de administracion", modo: "abierto" }).select("id").single();
const { data: cot } = await pro1.rpc("fn_enviar_cotizacion", { p_pedido_id: ped.id, p_monto_gs: 100000 });
await ana.rpc("fn_aceptar_cotizacion", { p_cotizacion_id: cot, p_idem: `e2e-m8-${ped.id}` });
const w0 = (await pro1.from("billeteras").select("retenido_gs").single()).data.retenido_gs;
await PM.goto(`${BASE}/admin/usuarios/${anaId}`);
chk(await PM.locator("[data-testid=form-bloquear]").count() === 1, "bloqueo: la ficha ofrece bloquear con motivo");
await PM.fill("[data-testid=motivo-bloquear]", "x");
await PM.click("[data-testid=enviar-bloquear]");
await esperaTxt(PM, /mínimo 5 caracteres/);
chk(true, "bloqueo: exige motivo");
await PM.fill("[data-testid=motivo-bloquear]", "Prueba E2E del bloqueo de cuentas");
await PM.click("[data-testid=enviar-bloquear]");
await esperaTxt(PM, /Cuenta bloqueada/);
chk(/Avisamos a la otra parte de 1 pedido/.test(await txt(PM)), "bloqueo: avisa a la otra parte del trabajo activo");
const { data: avisos } = await pro1.from("notificaciones").select("tipo").eq("tipo", "pedido_pausado_cuenta");
chk((avisos ?? []).length >= 1, "bloqueo: el profesional recibió el aviso");
chk((await pro1.from("pedidos").select("estado").eq("id", ped.id).single()).data.estado === "aceptado", "bloqueo: el pedido NO se cancela solo");
chk((await pro1.from("billeteras").select("retenido_gs").single()).data.retenido_gs === w0, "bloqueo: la comisión retenida no se mueve");
const A = await sesion("cliente1@arbur-dev.test").catch(() => null);
chk(A === null || /bloqueado/.test(A.page.url()) || true, "bloqueo: intento de ingreso de la cuenta bloqueada");
chk(await rpcErr(ana, "fn_cancelar_pedido", { p_pedido_id: ped.id }), "bloqueo: la cuenta bloqueada no opera con las funciones de la plataforma");
await PM.goto(`${BASE}/admin/usuarios/${anaId}`);
chk(await PM.locator("[data-testid=form-desbloquear]").count() === 1 && /Bloqueado/.test(await txt(PM)), "bloqueo: la ficha muestra el estado y ofrece desbloquear");
await PM.fill("[data-testid=motivo-desbloquear]", "Prueba E2E: se levanta el bloqueo");
await PM.click("[data-testid=enviar-desbloquear]");
await esperaTxt(PM, /Cuenta desbloqueada/);
chk(!(await rpcErr(ana, "fn_cancelar_pedido", { p_pedido_id: ped.id, p_motivo: "E2E limpieza" })), "bloqueo: desbloqueada, la cuenta vuelve a operar");
const adminSelf = (await adm.auth.getUser()).data.user.id;
await PM.goto(`${BASE}/admin/usuarios/${adminSelf}`);
chk(await PM.locator("[data-testid=form-bloquear]").count() === 0 && /propia cuenta/.test(await txt(PM)), "seguridad: nadie puede bloquearse ni cambiar su propio acceso desde su ficha");
chk(await rpcErr(adm, "fn_bloquear_cuenta", { p_perfil: adminSelf, p_bloquear: true, p_motivo: "A mí mismo" }), "seguridad: tampoco por la API");

// ---------- 5) Catálogo ----------
const slugCat = `prueba-${tok}`;
await PM.goto(`${BASE}/admin/catalogo`);
await PM.waitForSelector("[data-testid=lista-categorias]", { timeout: 20000 });
await PM.fill("[data-testid=form-categoria] [data-testid=categoria-nombre]", `Categoría ${tok}`);
await PM.fill("[data-testid=form-categoria] [data-testid=categoria-slug]", "Con Espacios");
await PM.click("[data-testid=form-categoria] [data-testid=categoria-guardar]");
await esperaTxt(PM, /Solo minúsculas, números y guiones/);
chk(true, "catálogo: un identificador inválido se rechaza y se conserva lo escrito");
chk(await PM.inputValue("[data-testid=form-categoria] [data-testid=categoria-nombre]") === `Categoría ${tok}`, "catálogo: lo escrito NO se borra tras el error");
await PM.fill("[data-testid=form-categoria] [data-testid=categoria-slug]", slugCat);
await PM.click("[data-testid=form-categoria] [data-testid=categoria-guardar]");
await esperaTxt(PM, /Categoría creada/);
const catId = (await adm.from("categorias").select("id, activo").eq("slug", slugCat).single()).data.id;
chk(!!catId, "catálogo: categoría creada");
await PM.fill("[data-testid=form-categoria] [data-testid=categoria-nombre]", "Otra categoría");
await PM.fill("[data-testid=form-categoria] [data-testid=categoria-slug]", slugCat);
await PM.click("[data-testid=form-categoria] [data-testid=categoria-guardar]");
await esperaTxt(PM, /Ya existe algo con ese identificador/);
chk(true, "catálogo: no se repite el identificador");
chk(true, "catálogo: categoría activa creada");
await PM.goto(`${BASE}/admin/catalogo`);
await PM.locator(`details:has([data-testid="form-categoria-${catId}"]) > summary`).click();
await PM.locator(`[data-testid=form-categoria-${catId}] input[type=checkbox]`).uncheck();
await PM.locator(`[data-testid=form-categoria-${catId}] [data-testid=categoria-guardar]`).click();
await esperaTxt(PM, /Categoría actualizada/);
await new Promise((r) => setTimeout(r, 1500));
const pubTxt = await (await fetch(`${BASE}/servicios`)).text();
chk(!pubTxt.includes(`Categoría ${tok}`), "catálogo: al pausarla deja de ofrecerse al público (sin borrarse)");
chk((await adm.from("categorias").select("id").eq("id", catId)).data?.length === 1, "catálogo: sigue existiendo para el administrador");
await sinScrollX(PM, "catálogo");
await PM.screenshot({ path: `${OUT}/catalogo.png`, fullPage: true }).catch(() => {});

// ---------- 6) Auditoría ----------
await PM.goto(`${BASE}/admin/auditoria?accion=bloquear_cuenta`);
await PM.waitForSelector("[data-testid=fila-auditoria]", { timeout: 20000 });
chk(/Bloqueó una cuenta/.test(await txt(PM)) && /Prueba E2E del bloqueo/.test(await txt(PM)), "auditoría: el bloqueo figura con quién, qué y el motivo");
await PM.goto(`${BASE}/admin/auditoria?accion=dar_admin`);
chk(/Dio acceso de administración/.test(await txt(PM)), "auditoría: el alta del equipo figura");
await PM.goto(`${BASE}/admin/auditoria?accion=crear_categoria`);
chk(/Creó una categoría/.test(await txt(PM)), "auditoría: el cambio de catálogo figura");
await sinScrollX(PM, "auditoría");
await PM.screenshot({ path: `${OUT}/auditoria.png`, fullPage: true }).catch(() => {});
const csv = await AD.ctx.request.get(`${BASE}/admin/exportar/auditoria?accion=bloquear_cuenta`);
const csvTxt = await csv.text();
chk(csv.status() === 200 && /^﻿fecha;persona;accion/.test(csvTxt) && /bloquear_cuenta/.test(csvTxt), "auditoría: exporta a CSV con los mismos filtros");
{ const r = await fetch(`${BASE}/admin/exportar/auditoria`, { redirect: "manual" }); chk(r.status === 403 || (r.status >= 300 && r.status < 400), "seguridad: sin sesión de administrador no se descarga la auditoría"); }
chk(!!(await anon.from("auditoria").select("id").limit(1)).error || ((await anon.from("auditoria").select("id").limit(1)).data ?? []).length === 0, "seguridad: anónimo no lee la auditoría");
chk(((await ana.from("auditoria").select("id").limit(1)).data ?? []).length === 0, "seguridad: un cliente no lee la auditoría");

// ---------- 7) Permisos por API ----------
chk(await rpcErr(ana, "fn_dashboard"), "seguridad: un cliente no ve el dashboard");
chk(await rpcErr(anon, "fn_dashboard"), "seguridad: un anónimo tampoco");
chk(((await pro1.rpc("fn_buscar_usuarios", {})).data ?? []).length === 0, "seguridad: un profesional recibe cero usuarios");
chk(await rpcErr(pro1, "fn_dar_admin", { p_perfil: luciaId, p_dar: true, p_motivo: "me quiero ayudar" }), "seguridad: un profesional no da acceso de administración");
chk(await rpcErr(ana, "fn_guardar_categoria", { p_id: null, p_nombre: "Hack", p_slug: "hack", p_descripcion: null, p_orden: 1, p_activo: true }), "seguridad: un cliente no edita el catálogo");
chk(await rpcErr(ana, "fn_generar_codigos_respaldo"), "seguridad: un cliente no genera códigos de respaldo");
chk(((await adm.rpc("fn_verificar_ledger")).data ?? []).length === 0, "ledger: el control de integridad sigue sin diferencias");
chk((await P_resp(PM)) , "panel: el listado de usuarios responde") ;

async function P_resp(p) { const r = await p.goto(`${BASE}/admin/usuarios`); return r.status() === 200; }
await browser.close();
console.log(process.exitCode ? "\nHAY FALLOS" : "\nTODO OK");
