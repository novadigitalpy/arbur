// E2E de M7 contra arbur-dev (Auth y Storage reales; solo desarrollo). Usa a Ana (cliente1), pro1, pro2 y el admin con MFA.
// Requiere la app en E2E_BASE (:3100) y max_reclamos_por_mes alto en dev (cada corrida abre 3 reclamos de Ana).
import { readFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { deflateSync } from "node:zlib";
import { createRequire } from "node:module";
import { createClient } from "@supabase/supabase-js";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3100";
const OUT = process.env.E2E_SHOTS ?? "/tmp/e2e-resenas";
const envL = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const URLSB = envL.NEXT_PUBLIC_SUPABASE_URL, KEY = envL.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (URLSB.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
const sec = readFileSync(".env.dev-users.local", "utf8");
const PW = sec.match(/^DEV_PASSWORD=(.+)$/m)[1].trim(), TOTP = sec.match(/^DEV_ADMIN_TOTP_SECRET=(.+)$/m)[1].trim();
const pasa = (m) => console.log("ok   -", m);
const falla = (m) => { console.error("FALLO -", m); process.exitCode = 1; };
const chk = (c, m) => (c ? pasa(m) : falla(m));
const ts = Date.now();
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
  await page.click('button:has-text("Ingresar")'); await page.waitForURL(/\/(cliente|pro)$/, { timeout: 25000 });
  return { ctx, page };
}
const txt = (p) => p.locator("body").innerText();
const esperaTxt = (p, re, t = 20000) => p.waitForFunction((s) => new RegExp(s, "i").test(document.body.innerText), re.source, { timeout: t });
const sinScrollX = async (p, n) => chk(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), `sin scroll horizontal: ${n}`);
const gs = (n) => n.toLocaleString("es-PY");


const adm = await adminApi();
const ana = await api("cliente1@arbur-dev.test"), pro1 = await api("pro1@arbur-dev.test"), pro2 = await api("pro2@arbur-dev.test"), anon = createClient(URLSB, KEY, { auth: { persistSession: false } });
const pro1id = (await pro1.auth.getUser()).data.user.id, anaId = (await ana.auth.getUser()).data.user.id;
const { data: sl } = await pro1.from("profesionales").select("slug, calificacion_prom, resenas_total").eq("perfil_id", pro1id).single();
const slug = sl.slug;
const saldo = async () => (await pro1.from("billeteras").select("saldo_gs, retenido_gs").single()).data;
const stats = async () => (await pro1.from("profesionales").select("calificacion_prom, resenas_total").eq("perfil_id", pro1id).single()).data;
// Saldo suficiente para varios pedidos (comisión 10 %).
if ((await saldo()).saldo_gs < 100000) await adm.rpc("fn_ajuste_admin", { p_profesional_id: pro1id, p_delta_gs: 200000, p_motivo: "E2E M7: saldo para pedidos de prueba", p_idem: `e2e-m7-saldo-${ts}` });

const { data: dir } = await ana.from("direcciones").select("id, ciudad_id").limit(1).single();
const { data: srv } = await ana.from("servicios").select("id").eq("slug", "detailing-y-pulido").single();
async function pedido(hasta, monto = 100000) {
  const { data: p, error } = await ana.from("pedidos").insert({ cliente_id: anaId, servicio_id: srv.id, direccion_id: dir.id, ciudad_id: dir.ciudad_id, descripcion: "Pulido completo de prueba automatica del auto familiar", modo: "abierto" }).select("id").single();
  if (error) throw new Error("pedido: " + error.message);
  const { data: c, error: e2 } = await pro1.rpc("fn_enviar_cotizacion", { p_pedido_id: p.id, p_monto_gs: monto }); if (e2) throw new Error("cotizar: " + e2.message);
  const { error: e3 } = await ana.rpc("fn_aceptar_cotizacion", { p_cotizacion_id: c, p_idem: `e2e-m7-${p.id}` }); if (e3) throw new Error("aceptar: " + e3.message);
  if (hasta === "completado") {
    await pro1.rpc("fn_iniciar_pedido", { p_pedido_id: p.id }); await pro1.rpc("fn_marcar_terminado", { p_pedido_id: p.id });
    const { error: e4 } = await ana.rpc("fn_completar_pedido", { p_pedido_id: p.id }); if (e4) throw new Error("completar: " + e4.message);
  }
  return p.id;
}
const { data: ses } = await adm.auth.getSession();
const A = await sesion("cliente1@arbur-dev.test"); const PA = A.page;
const P1 = await sesion("pro1@arbur-dev.test"); const PP = P1.page;
const AD = await sesion("admin", ses.session); const PM = AD.page;
const antes = await stats();

// ---------- 1) Reseña del cliente ----------
const idA = await pedido("completado");
await PA.goto(`${BASE}/cliente/pedidos/${idA}`);
await esperaTxt(PA, /¿Cómo te fue\?/);
chk(true, "cliente: el pedido completado ofrece dejar la reseña");
await PA.click("label:has([data-testid=estrella-4])");
await PA.fill("textarea[name=comentario]", "Muy bueno, llamame al 0981 555 123");
await PA.click("[data-testid=enviar-resena]");
await esperaTxt(PA, /no se pueden compartir teléfonos/);
chk(true, "cliente: una reseña con teléfono es rechazada con mensaje claro");
const vTxt = await PA.inputValue("textarea[name=comentario]"), vStar = (await PA.inputValue("input[name=calificacion]")) === "4";
if (!(vTxt === "Muy bueno, llamame al 0981 555 123" && vStar)) console.error("DIAG texto:", JSON.stringify(vTxt), "estrella4:", vStar);
chk(vTxt === "Muy bueno, llamame al 0981 555 123" && vStar, "cliente: lo escrito NO se borra tras el error");
await PA.fill("textarea[name=comentario]", `Muy bueno, prolijo y puntual ${tok}`);
await sinScrollX(PA, "formulario de reseña");
await PA.screenshot({ path: `${OUT}/resena-form.png`, fullPage: true }).catch(() => {});
await PA.click("[data-testid=enviar-resena]");
await PA.waitForSelector("[data-testid=mi-resena]", { timeout: 25000 });
chk(/Se publica como “Cliente verificado”/.test(await txt(PA)), "cliente: la reseña nace ANÓNIMA por defecto");
let e = await stats();
chk(e.resenas_total === antes.resenas_total + 1, "reputación: el total de reseñas del profesional subió solo");
await PM.goto(`${BASE}/profesional/${slug}`); // cualquier visitante
await PM.waitForLoadState("networkidle");
let t = await txt(PM);
chk(t.includes(`prolijo y puntual ${tok}`) && /Cliente verificado/.test(t), "público: la reseña aparece como 'Cliente verificado' (sin nombre)");
chk(await PM.locator("[data-testid=distribucion-resenas]").count() === 1, "público: se ve la distribución por estrellas");
const { data: rawAnon, error: rawErr } = await anon.from("resenas").select("cliente_id").limit(1);
chk(rawErr !== null || (rawAnon ?? []).length === 0, "seguridad: anónimo no puede leer quién escribió las reseñas");

// editar una sola vez
await PA.click("summary:has-text('Editar mi reseña')");
await PA.click("details label:has([data-testid=estrella-5])");
await PA.check("details [data-testid=mostrar-nombre]");
await PA.click("details [data-testid=enviar-resena]");
await esperaTxt(PA, /Reseña actualizada|Se muestra tu nombre de pila/);
await PA.reload();
t = await txt(PA);
chk(/Se muestra tu nombre de pila/.test(t) && !/Editar mi reseña/.test(t), "cliente: editó una vez (5 estrellas, con nombre) y ya no puede editar de nuevo");
await PM.goto(`${BASE}/profesional/${slug}`);
chk(/Ana ·/.test(await txt(PM)), "público: ahora muestra el nombre de pila porque ella lo eligió");

// ---------- 2) Respuesta del profesional ----------
await PP.goto(`${BASE}/pro/resenas`);
const resId = (await ana.from("resenas").select("id").eq("pedido_id", idA).single()).data.id;
chk(/prolijo y puntual/.test(await txt(PP)), "profesional: ve la reseña en 'Mis reseñas'");
await PP.fill(`[data-testid=respuesta-${resId}]`, "Escribime al 0981 555 123");
await PP.click(`[data-testid=responder-${resId}]`);
await esperaTxt(PP, /no se pueden compartir teléfonos/);
chk(true, "profesional: la respuesta con teléfono es rechazada");
await PP.fill(`[data-testid=respuesta-${resId}]`, "Gracias por tu confianza, un gusto trabajar con vos.");
await PP.click(`[data-testid=responder-${resId}]`);
await esperaTxt(PP, /Respuesta publicada/);
chk(true, "profesional: publicó su respuesta");
await PA.goto(`${BASE}/cliente/pedidos/${idA}`);
chk(/Respuesta del profesional/.test(await txt(PA)), "cliente: ve la respuesta del profesional");
await PM.goto(`${BASE}/profesional/${slug}`);
chk(/Respuesta de/.test(await txt(PM)), "público: la respuesta es visible");
const pro2res = await pro2.rpc("fn_responder_resena", { p_resena: resId, p_texto: "Intruso" });
chk(!!pro2res.error, "seguridad: otro profesional no puede responder una reseña ajena");
const dir1 = await ana.from("resenas").update({ calificacion: 1 }).eq("id", resId);
chk(!!dir1.error, "seguridad: nadie edita una reseña por la API directa");

// ---------- 3) Denuncia y moderación ----------
await PP.reload();
await PP.click(`[data-testid=abrir-denuncia-${resId}]`);
await PP.selectOption(`[data-testid=motivo-denuncia-${resId}]`, "no_corresponde");
await PP.click(`[data-testid=enviar-denuncia-${resId}]`);
await esperaTxt(PP, /Denuncia \(.*en revisión/);
chk(true, "profesional: denunció la reseña con un motivo");
await PM.goto(`${BASE}/admin/resenas`);
await PM.waitForSelector("[data-testid^=denuncia-]", { timeout: 20000 });
chk(/no corresponde/i.test(await txt(PM)), "admin: ve la denuncia con su motivo");
await sinScrollX(PM, "admin reseñas");
await PM.screenshot({ path: `${OUT}/admin-resenas.png`, fullPage: true }).catch(() => {});
const denId = (await adm.from("resenas_reportes").select("id").eq("resena_id", resId).eq("estado", "abierto").single()).data.id;
await PM.click(`[data-testid=ocultar-denuncia-${denId}]`);
await esperaTxt(PM, /Explicá el motivo/);
chk(true, "admin: no puede decidir sin explicar el motivo");
await PM.fill(`[data-testid=motivo-denuncia-${denId}]`, "El trabajo no corresponde al de esta reseña");
await PM.click(`[data-testid=ocultar-denuncia-${denId}]`);
await PM.waitForSelector(`[data-testid=denuncia-${denId}]`, { state: "detached", timeout: 20000 });
e = await stats();
chk(e.resenas_total === antes.resenas_total && Number(e.calificacion_prom) === Number(antes.calificacion_prom), "reputación: al ocultar la reseña, el promedio y el total vuelven a donde estaban");
await PM.goto(`${BASE}/profesional/${slug}`);
chk(!(await txt(PM)).includes(`prolijo y puntual ${tok}`), "público: la reseña oculta desapareció del perfil");
await PP.goto(`${BASE}/pro/resenas`);
chk(/OCULTA/.test(await txt(PP)) && /no corresponde al de esta reseña|corresponde al trabajo/i.test(await txt(PP)), "profesional: ve que fue ocultada y la resolución de su denuncia");
await PM.goto(`${BASE}/admin/resenas`);
await PM.click(`[data-testid=mostrar-${resId}]`);
await PM.waitForSelector(`[data-testid=mostrar-${resId}]`, { state: "detached", timeout: 20000 });
chk((await stats()).resenas_total === antes.resenas_total + 1, "admin: puede volver a mostrar la reseña y el promedio la vuelve a contar");

// ---------- 4) Reclamo y cancelación (pedido aceptado) ----------
const w0 = await saldo();
const idB = await pedido("aceptado");
const wB = await saldo();
chk(wB.retenido_gs === w0.retenido_gs + 10000, "ledger: el pedido aceptado retuvo 10.000 Gs de comisión");
await PA.goto(`${BASE}/cliente/pedidos/${idB}`);
await PA.click("[data-testid=tuve-un-problema]");
await PA.waitForURL(/\/reclamo$/);
await PA.click("[data-testid=enviar-reclamo]");
await esperaTxt(PA, /Elegí un motivo|mínimo 10 caracteres/);
chk(true, "cliente: el reclamo vacío es rechazado con mensajes claros");
await PA.selectOption("[data-testid=motivo-reclamo]", "no_se_presento");
await PA.fill("[data-testid=descripcion-reclamo]", "El profesional no se presentó en el horario acordado.");
await PA.setInputFiles("[data-testid=fotos-reclamo]", imagen);
await PA.waitForSelector("[data-testid=fotos-subidas]", { timeout: 25000 });
chk(true, "cliente: adjuntó una foto al reclamo (bucket privado)");
await sinScrollX(PA, "formulario de reclamo");
await PA.screenshot({ path: `${OUT}/reclamo-form.png`, fullPage: true }).catch(() => {});
await PA.click("[data-testid=enviar-reclamo]");
await PA.waitForSelector("[data-testid=estado-reclamo]", { timeout: 25000 });
chk(/Abierto/.test(await txt(PA)), "cliente: el reclamo quedó abierto");
await PA.goto(`${BASE}/cliente/pedidos/${idB}`);
chk(/reclamo en revisión/i.test(await txt(PA)) && /En reclamo/.test(await txt(PA)), "cliente: el pedido figura 'En reclamo'");
chk((await saldo()).retenido_gs === wB.retenido_gs, "ledger: la comisión sigue retenida durante la disputa");

await PP.goto(`${BASE}/pro/pedidos/${idB}`);
chk(/reclamo en revisión/i.test(await txt(PP)), "profesional: ve el aviso de reclamo");
await PP.goto(`${BASE}/pro/pedidos/${idB}/reclamo`);
chk(/no se presentó/.test(await txt(PP)), "profesional: ve el reclamo del cliente");
await PP.fill("[data-testid=mensaje-reclamo]", "Avisé que no podía ir ese día y el cliente no respondió.");
await PP.click("[data-testid=enviar-mensaje-reclamo]");
await esperaTxt(PP, /Mensaje enviado/);
chk(true, "profesional: dio su versión");
const recB = (await adm.from("reclamos").select("id, fotos").eq("pedido_id", idB).single()).data;
chk((await pro2.from("reclamos").select("id").eq("id", recB.id)).data?.length === 0, "seguridad: otro profesional no ve el reclamo");
chk(!!(await pro2.storage.from("reclamos").createSignedUrl(recB.fotos[0], 60)).error, "seguridad: otro profesional no puede firmar la foto del reclamo");
chk(!(await ana.storage.from("reclamos").createSignedUrl(recB.fotos[0], 60)).error, "la persona que reclama sí ve su foto");
chk(!(await pro1.storage.from("reclamos").createSignedUrl(recB.fotos[0], 60)).error, "la otra parte del reclamo también ve la foto");

await PM.goto(`${BASE}/admin/reclamos`);
await PM.waitForSelector(`[data-testid=reclamo-${recB.id}]`, { timeout: 20000 });
chk(true, "admin: el reclamo aparece en la bandeja");
await sinScrollX(PM, "admin reclamos");
await PM.click(`[data-testid=reclamo-${recB.id}]`);
await PM.waitForSelector("[data-testid=tomar-reclamo]");
chk(/Avisé que no podía ir/.test(await txt(PM)), "admin: ve ambas versiones");
await PM.screenshot({ path: `${OUT}/admin-reclamo.png`, fullPage: true }).catch(() => {});
await PM.click("[data-testid=tomar-reclamo]");
await esperaTxt(PM, /En revisión/);
chk(true, "admin: tomó el reclamo");
await PM.fill("[data-testid=mensaje-admin]", "Estamos revisando las dos versiones.");
await PM.click("[data-testid=enviar-mensaje-admin]");
await esperaTxt(PM, /Mensaje enviado a las dos partes/);
chk(true, "admin: escribió a las dos partes");
chk(await PM.locator("[data-testid=resultado-reembolsar_comision]").count() === 0 && await PM.locator("[data-testid=resultado-sin_cambios]").count() === 0, "admin: en un pedido en disputa solo ofrece cancelar o completar");
await PM.click("[data-testid=resolver-reclamo]");
await esperaTxt(PM, /Elegí cómo se resuelve|Explicá la resolución/);
chk(true, "admin: no puede resolver sin elegir ni explicar");
await PM.click("[data-testid=resultado-cancelar_pedido]");
await PM.fill("[data-testid=texto-resolucion]", "El profesional no se presentó: se cancela el pedido y no se cobra comisión.");
await PM.click("[data-testid=resolver-reclamo]");
await esperaTxt(PM, /Resolución ·/);
const wC = await saldo();
chk(wC.retenido_gs === w0.retenido_gs && wC.saldo_gs === w0.saldo_gs, "ledger: cancelar liberó la comisión retenida (saldo y retenido como al inicio)");
await PA.goto(`${BASE}/cliente/pedidos/${idB}/reclamo`);
chk(/Resuelto/.test(await txt(PA)) && /no se presentó: se cancela/.test(await txt(PA)), "cliente: ve la resolución explicada");
await PA.screenshot({ path: `${OUT}/reclamo-resuelto.png`, fullPage: true }).catch(() => {});
await PA.goto(`${BASE}/cliente/pedidos/${idB}`);
chk(/Cancelado/.test(await txt(PA)), "cliente: el pedido quedó cancelado");

// ---------- 5) Reclamo sobre un trabajo completado: reembolso de comisión ----------
const w1 = await saldo();
const idC = await pedido("completado");
const wD = await saldo();
chk(wD.saldo_gs === w1.saldo_gs - 10000, "ledger: el trabajo completado cobró 10.000 Gs de comisión");
await PA.goto(`${BASE}/cliente/pedidos/${idC}/reclamo`);
await PA.selectOption("[data-testid=motivo-reclamo]", "trabajo_mal_hecho");
await PA.fill("[data-testid=descripcion-reclamo]", "El pulido quedó con marcas y hubo que repetirlo.");
await PA.click("[data-testid=enviar-reclamo]");
await PA.waitForSelector("[data-testid=estado-reclamo]", { timeout: 25000 });
chk(true, "cliente: reclamó un trabajo ya completado (dentro del plazo)");
await PA.goto(`${BASE}/cliente/pedidos/${idC}`);
chk(/Completado/.test(await txt(PA)), "el trabajo completado sigue completado durante el reclamo");
const recC = (await adm.from("reclamos").select("id").eq("pedido_id", idC).single()).data;
await PM.goto(`${BASE}/admin/reclamos/${recC.id}`);
await PM.waitForSelector("[data-testid=form-resolver-reclamo]");
chk(await PM.locator("[data-testid=resultado-cancelar_pedido]").count() === 0 && await PM.locator("[data-testid=resultado-reembolsar_comision]").count() === 1, "admin: en un trabajo completado ofrece reembolsar o rechazar (no cancelar)");
await PM.click("[data-testid=resultado-reembolsar_comision]");
await PM.fill("[data-testid=texto-resolucion]", "Se reembolsa la comisión por el trabajo mal terminado.");
await PM.click("[data-testid=resolver-reclamo]");
await esperaTxt(PM, /Resolución ·/);
chk((await saldo()).saldo_gs === wD.saldo_gs + 10000, "ledger: el reembolso devolvió 10.000 Gs a la billetera del profesional");

// ---------- 6) Resolver a favor del profesional: se completa y cobra ----------
const idD = await pedido("aceptado");
const wE = await saldo();
const { data: recDid, error: eD } = await pro1.rpc("fn_abrir_reclamo", { p_pedido: idD, p_motivo: "cobro_distinto", p_descripcion: "El cliente quiere pagar menos de lo acordado.", p_fotos: [] });
chk(!eD, "profesional: también puede abrir un reclamo");
await PM.goto(`${BASE}/admin/reclamos/${recDid}`);
await PM.waitForSelector("[data-testid=form-resolver-reclamo]");
await PM.click("[data-testid=resultado-completar_pedido]");
await PM.fill("[data-testid=texto-resolucion]", "El trabajo se hizo según lo acordado: se completa y se cobra.");
await PM.click("[data-testid=resolver-reclamo]");
await esperaTxt(PM, /Resolución ·/);
const wF = await saldo();
chk(wF.retenido_gs === wE.retenido_gs - 10000 && wF.saldo_gs === wE.saldo_gs, "ledger: completar cobró la comisión retenida (el retenido bajó, el saldo no cambia)");
chk((await ana.from("pedidos").select("estado").eq("id", idD).single()).data.estado === "completado", "el pedido quedó completado");

// ---------- 7) Seguridad y panel ----------
chk(!!(await ana.rpc("fn_resolver_reclamo", { p_reclamo: recC.id, p_resultado: "sin_cambios", p_resolucion: "Intento de resolverlo yo mismo" })).error, "seguridad: un cliente no resuelve reclamos");
chk(!!(await pro1.rpc("fn_moderar_resena", { p_resena: resId, p_ocultar: true, p_motivo: "me molesta" })).error, "seguridad: un profesional no oculta reseñas por su cuenta");
chk(!!(await anon.rpc("fn_abrir_reclamo", { p_pedido: idD, p_motivo: "otro", p_descripcion: "Intento anónimo sin sesión", p_fotos: [] })).error, "seguridad: un anónimo no abre reclamos");
chk((await anon.rpc("fn_resenas_publicas", { p_slug: slug })).error === null, "público: la lectura de reseñas funciona sin sesión (solo datos públicos)");
chk(((await adm.rpc("fn_verificar_ledger")).data ?? []).length === 0, "ledger: el control de integridad sigue sin diferencias");
for (const [pg, nombre, pagina] of [[PP, "mis reseñas", "/pro/resenas"], [PM, "perfil público con reseñas", `/profesional/${slug}`]]) {
  await pg.goto(`${BASE}${pagina}`); await sinScrollX(pg, nombre);
}
await PM.goto(`${BASE}/admin`); chk(await PM.locator("[data-testid=ir-reclamos]").count() === 1 && await PM.locator("[data-testid=ir-resenas-admin]").count() === 1, "admin: el panel enlaza a Reclamos y Reseñas");
const r404 = await PA.goto(`${BASE}/cliente/pedidos/${idD}/reclamo`); chk(r404.status() === 200 || r404.status() === 404, "página de reclamo responde");
chk((await P1.ctx.newPage().then(async (p) => (await p.goto(`${BASE}/admin/reclamos`)).status() === 404 || /\/(pro|login|cuenta)/.test(p.url()))), "seguridad: un profesional no entra a /admin/reclamos");

await browser.close();
console.log(process.exitCode ? "\nHAY FALLOS" : "\nTODO OK");
