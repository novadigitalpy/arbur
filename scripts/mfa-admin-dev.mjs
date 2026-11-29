// Verifica con tokens REALES que es_admin() exige aal2 (MFA). Solo arbur-dev. Inscribe un TOTP al admin de prueba.
import { readFileSync, appendFileSync } from "node:fs";
import { createHmac } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
if (env.NEXT_PUBLIC_SUPABASE_URL.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
const PW = readFileSync(".env.dev-users.local", "utf8").match(/^DEV_PASSWORD=(.+)$/m)[1].trim();

function totp(secretBase32) {
  const alfabeto = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of secretBase32.replace(/=+$/, "").toUpperCase()) bits += alfabeto.indexOf(c).toString(2).padStart(5, "0");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const contador = Buffer.alloc(8); contador.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const h = createHmac("sha1", key).update(contador).digest();
  const o = h[h.length - 1] & 0xf;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1_000_000)).padStart(6, "0");
}
let ok = 0;
const chk = (c, m) => { if (!c) { console.error("FALLO -", m); process.exitCode = 1; } else { ok++; console.log("ok   -", m); } };

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth: { persistSession: false } });
const { error: eLogin } = await sb.auth.signInWithPassword({ email: "admin@arbur-dev.test", password: PW });
chk(!eLogin, "admin inicia sesión (aal1)");

const claims = (t) => JSON.parse(Buffer.from(t.split(".")[1], "base64url").toString());
let { data: s1 } = await sb.auth.getSession();
chk(claims(s1.session.access_token).aal === "aal1", "el token real trae aal1");

const r1 = await sb.from("perfiles").select("id");
chk(r1.data?.length === 1, `con aal1 el admin ve SOLO su perfil (ve ${r1.data?.length})`);
const a1 = await sb.from("auditoria").select("id");
chk((a1.data ?? []).length === 0, "con aal1 no lee la auditoría");
const aj = await sb.rpc("fn_ajuste_admin", { p_profesional_id: "de000000-0000-0000-0000-000000000004", p_delta_gs: 1000, p_motivo: "prueba sin mfa", p_idem: "prueba-sin-mfa-1" });
chk(aj.error && /NO_AUTORIZADO/.test(aj.error.message), "con aal1 fn_ajuste_admin es rechazada (NO_AUTORIZADO)");

// Inscribir TOTP (o reutilizar) y subir a aal2
const { data: fs } = await sb.auth.mfa.listFactors();
for (const f of fs?.all ?? []) if (f.status === "unverified") await sb.auth.mfa.unenroll({ factorId: f.id });
let factor = (fs?.totp ?? [])[0];
if (!factor) {
  const { data: en, error: eEn } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "dev-admin" });
  chk(!eEn, "se inscribe un factor TOTP real"); if (eEn) { console.error(eEn.message); process.exit(1); }
  appendFileSync(".env.dev-users.local", `\n# MFA del admin de prueba (agregar a una app autenticadora; el panel /admin exige este segundo paso)\nDEV_ADMIN_TOTP_SECRET=${en.totp.secret}\n`);
  factor = { id: en.id, secret: en.totp.secret };
  const { data: ch } = await sb.auth.mfa.challenge({ factorId: en.id });
  const { error: eV } = await sb.auth.mfa.verify({ factorId: en.id, challengeId: ch.id, code: totp(en.totp.secret) });
  chk(!eV, "el código TOTP se verifica");
} else {
  const secret = readFileSync(".env.dev-users.local", "utf8").match(/^DEV_ADMIN_TOTP_SECRET=(.+)$/m)?.[1];
  const { data: ch } = await sb.auth.mfa.challenge({ factorId: factor.id });
  const { error: eV } = await sb.auth.mfa.verify({ factorId: factor.id, challengeId: ch.id, code: totp(secret) });
  chk(!eV, "el código TOTP se verifica (factor existente)");
}
const { data: s2 } = await sb.auth.getSession();
chk(claims(s2.session.access_token).aal === "aal2", "el token real ahora trae aal2");

const r2 = await sb.from("perfiles").select("id");
chk((r2.data?.length ?? 0) >= 6, `con aal2 el admin ve todos los perfiles (ve ${r2.data?.length})`);
const pend = await sb.from("profesionales").select("perfil_id").eq("estado_verificacion", "pendiente");
chk((pend.data?.length ?? 0) >= 2, "con aal2 ve a los profesionales pendientes para revisarlos");
console.log(`\n${process.exitCode ? "HUBO FALLOS" : "TODO OK"} (${ok} verificaciones)`);
