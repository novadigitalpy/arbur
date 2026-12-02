// E2E de M3 contra arbur-dev con Auth y Storage REALES. Solo desarrollo.
// Requiere: app en E2E_BASE (:3100), seed aplicado, DEV_PASSWORD y DEV_ADMIN_TOTP_SECRET en .env.dev-users.local.
// Usa a "Pilar Pendiente" (pro3) y la deja APROBADA al final; para repetir: supabase/reset_pro3_dev.sql.
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-onboarding";
const envL = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const URLSB = envL.NEXT_PUBLIC_SUPABASE_URL, KEY = envL.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (URLSB.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
const sec = readFileSync(".env.dev-users.local", "utf8");
const PW = sec.match(/^DEV_PASSWORD=(.+)$/m)[1].trim();
const TOTP = sec.match(/^DEV_ADMIN_TOTP_SECRET=(.+)$/m)[1].trim();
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
// PNG de 300x200 con degradado, generado a mano (sin dependencias).
function png(w = 300, h = 200) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; for (let x = 0; x < w; x++) { const i = y * (w * 3 + 1) + 1 + x * 3; raw[i] = x % 256; raw[i + 1] = y % 256; raw[i + 2] = 120; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
const imagen = { name: "foto.png", mimeType: "image/png", buffer: png() };

// Cookie de sesión como la escribe @supabase/ssr (para entrar como admin con MFA sin pasar por una pantalla de MFA, que llega en M8).
function cookiesDeSesion(session) {
  const ref = new URL(URLSB).hostname.split(".")[0];
  const valor = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  const partes = valor.match(/.{1,3180}/g);
  return partes.map((v, i) => ({ name: partes.length === 1 ? `sb-${ref}-auth-token` : `sb-${ref}-auth-token.${i}`, value: v, url: BASE }));
}

const browser = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: "localhost,127.0.0.1" } : undefined });
const nuevo = async () => { const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, ignoreHTTPSErrors: true }); const page = await ctx.newPage(); page.on("pageerror", (e) => falla(`error JS ${e}`)); return { ctx, page }; };
const txt = (p) => p.locator("body").innerText();
const esperaTxt = (p, re, t = 20000) => p.waitForFunction((s) => new RegExp(s, "i").test(document.body.innerText), re.source, { timeout: t });

// ---------- Profesional ----------
const pro = await nuevo(); const P = pro.page;
await P.goto(`${BASE}/login`);
await P.fill("input[name=email]", "pro3@arbur-dev.test"); await P.fill("input[name=password]", PW);
await P.click('button:has-text("Ingresar")'); await P.waitForURL("**/pro", { timeout: 25000 });
chk(/Perfil incompleto/.test(await txt(P)), "pro: panel muestra el perfil incompleto y los pasos");
chk((await P.locator("ol a").count()) >= 5, "pro: checklist con los 5 pasos");

// Paso 1
await P.goto(`${BASE}/pro/perfil`);
await P.setInputFiles('[data-testid=subir-avatar]', imagen);
await esperaTxt(P, /Cambiar foto/);
chk(true, "pro: foto de perfil subida (achicada en el navegador y registrada)");
await P.fill("textarea[name=descripcion]", "Pintora con diez años de experiencia en casas, comercios y vehículos.");
await P.fill("input[name=anios_experiencia]", "10"); await P.fill("input[name=telefono]", "0981 000 006");
await P.click('button:has-text("Guardar")'); await esperaTxt(P, /Guardado/);
chk(true, "pro: datos y teléfono guardados");
await P.fill("input[name=anios_experiencia]", "999"); await P.click('button:has-text("Guardar")');
await esperaTxt(P, /Revisá el número|No puede/);
chk(true, "pro: años absurdos rechazados con mensaje claro");

// Paso 2
await P.goto(`${BASE}/pro/servicios`);
await P.selectOption("select[name=servicio_id]", { index: 1 });
await P.fill("input[name=titulo]", "Pintura de interiores"); await P.fill("input[name=precio_desde_gs]", "150.000");
await P.click('button:has-text("Agregar servicio")'); await esperaTxt(P, /Servicio agregado/);
chk(/150\.000 Gs/.test(await txt(P)), "pro: servicio agregado con precio en Gs.");
await P.fill("input[name=precio_desde_gs]", "12,5"); await P.click('button:has-text("Agregar servicio")');
await esperaTxt(P, /Sin decimales|monto válido/); chk(true, "pro: precio con decimales rechazado");

// Paso 3
await P.goto(`${BASE}/pro/zonas`);
const asu = P.locator("label:has-text('Asunción') input").first();
if (!(await asu.isChecked())) await asu.check();
await P.click('button:has-text("Guardar zonas")'); await esperaTxt(P, /Zonas guardadas/);
chk(true, "pro: zonas guardadas");

// Paso 4
await P.goto(`${BASE}/pro/fotos`);
await P.setInputFiles('[data-testid=subir-trabajo]', imagen);
await P.waitForSelector("img[alt='Foto de un trabajo tuyo']", { timeout: 20000 });
chk(true, "pro: foto de trabajo subida y visible");

// Paso 5: enviar sin documentos falla con mensaje claro
await P.goto(`${BASE}/pro/verificacion`);
await P.click('button:has-text("Enviar para revisión")'); await esperaTxt(P, /Te falta completar/);
chk(/cédula/i.test(await txt(P)), "pro: no deja enviar sin cédula (dice qué falta)");
for (const t of ["cedula_frente", "cedula_dorso", "selfie"]) { await P.setInputFiles(`[data-testid=subir-${t}]`, imagen); await P.waitForFunction((x) => !document.querySelector(`[data-testid=subir-${x}]`), t, { timeout: 25000 }); }
chk((await P.locator("text=Subido").count()) === 3, "pro: 3 documentos subidos al bucket privado");
await P.click('button:has-text("Enviar para revisión")'); await P.waitForURL("**/pro", { timeout: 20000 });
chk(/En revisión/.test(await txt(P)), "pro: queda EN REVISIÓN");
await P.goto(`${BASE}/pro/verificacion`);
chk((await P.locator('[data-testid^=subir-]').count()) === 0, "pro: en revisión ya no puede subir ni borrar documentos");
await P.screenshot({ path: `${OUT}/pro-en-revision.png`, fullPage: true }).catch(() => {});

// Seguridad de Storage con tokens reales: otro usuario NO puede leer la cédula de pro3
const pro3 = createClient(URLSB, KEY, { auth: { persistSession: false } });
await pro3.auth.signInWithPassword({ email: "pro3@arbur-dev.test", password: PW });
const { data: mias } = await pro3.from("verificaciones").select("path");
const otro = createClient(URLSB, KEY, { auth: { persistSession: false } });
await otro.auth.signInWithPassword({ email: "pro2@arbur-dev.test", password: PW });
const lectura = await otro.storage.from("verificaciones").download(mias[0].path);
chk(!!lectura.error, "seguridad: otro profesional NO puede descargar la cédula ajena");
const anon = createClient(URLSB, KEY, { auth: { persistSession: false } });
chk(!!(await anon.storage.from("verificaciones").download(mias[0].path)).error, "seguridad: anónimo NO puede descargar la cédula");
const hackSubida = await otro.storage.from("verificaciones").upload(`${(await pro3.auth.getUser()).data.user.id}/hack-${crypto.randomUUID()}.jpg`, png(), { contentType: "image/jpeg" });
chk(!!hackSubida.error, "seguridad: no se puede subir a la carpeta de otra persona");
const autoAprobar = await pro3.from("profesionales").update({ estado_verificacion: "aprobado" }).eq("perfil_id", (await pro3.auth.getUser()).data.user.id);
chk(!!autoAprobar.error, "seguridad: el profesional no puede aprobarse solo");

// ---------- Admin (MFA real) ----------
const adm = createClient(URLSB, KEY, { auth: { persistSession: false } });
await adm.auth.signInWithPassword({ email: "admin@arbur-dev.test", password: PW });
const { data: fs } = await adm.auth.mfa.listFactors();
const { data: ch } = await adm.auth.mfa.challenge({ factorId: fs.totp[0].id });
const { error: eV } = await adm.auth.mfa.verify({ factorId: fs.totp[0].id, challengeId: ch.id, code: totp(TOTP) });
chk(!eV, "admin: MFA verificado (aal2)");
const { data: ses } = await adm.auth.getSession();
const A = await nuevo();
await A.ctx.addCookies(cookiesDeSesion(ses.session));
await A.page.goto(`${BASE}/admin/verificaciones`);
await esperaTxt(A.page, /En revisión \(\d+\)/);
chk(/Pilar Pendiente/.test(await txt(A.page)), "admin: ve a Pilar en la cola de revisión");
await A.page.click("a:has-text('Pilar Pendiente')");
await A.page.waitForSelector("img[alt='Cédula: frente']", { timeout: 20000 });
const src = await A.page.getAttribute("img[alt='Cédula: frente']", "src");
chk(/\/object\/sign\//.test(src) && /token=/.test(src), "admin: ve la cédula con URL firmada de corta duración");
await A.page.screenshot({ path: `${OUT}/admin-revision.png`, fullPage: true }).catch(() => {});
// Rechazar sin motivo
await A.page.click("button:has-text('Rechazar')"); await esperaTxt(A.page, /Indicá el motivo/);
chk(true, "admin: rechazar exige motivo");
await A.page.fill("textarea[name=motivo]", "La foto del dorso de la cédula está borrosa.");
await A.page.click("button:has-text('Rechazar')"); await A.page.waitForURL("**/admin/verificaciones", { timeout: 20000 });
pasa("admin: rechazó con motivo");

// El profesional ve el motivo y reenvía
await P.goto(`${BASE}/pro`);
chk(/borrosa/.test(await txt(P)) && /correcciones/i.test(await txt(P)), "pro: ve el motivo del rechazo y el estado 'necesita correcciones'");
await P.goto(`${BASE}/pro/verificacion`);
for (const t of ["cedula_frente", "cedula_dorso", "selfie"]) { // docs rechazados ya no cuentan: hay que subir de nuevo
  await P.waitForSelector(`[data-testid=subir-${t}]`, { timeout: 15000 });
  await P.setInputFiles(`[data-testid=subir-${t}]`, imagen);
  await P.waitForFunction((x) => !document.querySelector(`[data-testid=subir-${x}]`), t, { timeout: 25000 });
}
await P.click('button:has-text("Enviar para revisión")'); await P.waitForURL("**/pro", { timeout: 20000 });
chk(/En revisión/.test(await txt(P)), "pro: reenvió y vuelve a EN REVISIÓN");

// Admin aprueba
await A.page.goto(`${BASE}/admin/verificaciones`);
await A.page.click("a:has-text('Pilar Pendiente')");
await A.page.waitForSelector("button:has-text('Aprobar')");
await A.page.click("button:has-text('Aprobar')"); await A.page.waitForURL("**/admin/verificaciones", { timeout: 20000 });
pasa("admin: aprobó");
await P.goto(`${BASE}/pro`);
chk(/Verificado/.test(await txt(P)) && /Tu perfil fue verificado/.test(await txt(P)), "pro: ve 'Verificado' y el aviso de aprobación");

// Visible en el sitio público
const slug = (await P.locator("a:has-text('Ver mi perfil público')").getAttribute("href"));
const pub = await nuevo();
await pub.page.goto(`${BASE}${slug}`);
chk(/Pilar Pendiente/.test(await txt(pub.page)) && /Identidad verificada/.test(await txt(pub.page)), "público: el perfil aprobado aparece con su insignia");
chk(!/0981|\+595/.test(await pub.page.content()), "público: sin teléfono");
await pub.page.screenshot({ path: `${OUT}/perfil-aprobado.png`, fullPage: true }).catch(() => {});

// Suspender y reactivar desde el panel
await A.page.goto(`${BASE}/admin/verificaciones`);
await A.page.click("a:has-text('Pilar Pendiente')");
await A.page.fill("textarea[name=motivo]", "Prueba de suspensión E2E");
await A.page.click("button:has-text('Suspender perfil')"); await esperaTxt(A.page, /suspendido/i);
const r404 = await pub.page.goto(`${BASE}${slug}`, { waitUntil: "load" });
chk(r404.status() === 404 || /No encontr/i.test(await txt(pub.page)), "público: un suspendido deja de verse");
await A.page.click("button:has-text('Reactivar perfil')"); await esperaTxt(A.page, /reactivado/i);
pasa("admin: reactivó");

// Invitaciones de fundadores
await A.page.goto(`${BASE}/admin/invitaciones`);
await A.page.selectOption("select[name=ciudad]", { index: 1 });
await A.page.fill("input[name=nota]", "E2E M3");
await A.page.click("button:has-text('Crear invitación')"); await esperaTxt(A.page, /Invitación creada/);
const codigo = (await txt(A.page)).match(/Código:\s*([A-F0-9]{10})/)[1];
const regPub = await nuevo();
await regPub.page.goto(`${BASE}/registro?tipo=profesional&ref=${codigo}`);
chk(/profesional fundador/.test(await txt(regPub.page)), "invitación: la página de registro muestra la invitación");
await regPub.page.goto(`${BASE}/registro?tipo=profesional&ref=ZZZZZZZZZZ`);
chk(!/profesional fundador/.test(await txt(regPub.page)), "invitación: un código falso no muestra nada");
const p2 = createClient(URLSB, KEY, { auth: { persistSession: false } });
await p2.auth.signInWithPassword({ email: "pro2@arbur-dev.test", password: PW });
const canje = await p2.rpc("fn_canjear_invitacion", { p_codigo: codigo });
chk(!canje.error, "invitación: un profesional la canjea");
const { data: f } = await p2.from("profesionales").select("fundador").eq("perfil_id", (await p2.auth.getUser()).data.user.id).single();
chk(f.fundador === true, "invitación: queda con la insignia de fundador");
await adm.from("invitaciones").update({ activa: false }).eq("codigo", codigo);

// Cliente: perfil y direcciones
const cl = await nuevo(); const C = cl.page;
await C.goto(`${BASE}/login`); await C.fill("input[name=email]", "cliente1@arbur-dev.test"); await C.fill("input[name=password]", PW);
await C.click('button:has-text("Ingresar")'); await C.waitForURL("**/cliente", { timeout: 25000 });
await C.goto(`${BASE}/cliente/direcciones`);
await C.selectOption("select[name=ciudad_id]", { index: 2 }); await C.fill("input[name=calle]", "Av. Mariscal López 1234");
await C.click('button:has-text("Guardar dirección")'); await esperaTxt(C, /Dirección guardada/);
chk(/Mariscal López 1234/.test(await txt(C)), "cliente: guardó una dirección");
await C.screenshot({ path: `${OUT}/cliente-direcciones.png`, fullPage: true }).catch(() => {});
await C.locator("form:has(button:has-text('Borrar')) button:has-text('Borrar')").last().click();
await C.waitForFunction(() => !/Mariscal López 1234/.test(document.body.innerText), null, { timeout: 15000 });
chk(true, "cliente: borró su dirección");
for (const ctx of [pro.ctx, A.ctx, pub.ctx, cl.ctx, regPub.ctx]) await ctx.close();
await browser.close();
console.log(process.exitCode ? "HUBO FALLOS" : "TODO OK");
