// Verifica el flujo de Google HASTA el límite donde interviene la persona (login + consentimiento en Google).
// Solo arbur-dev. No imprime secretos: omite `state`, `code_challenge` y claves.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const BASE = process.env.E2E_BASE ?? "http://localhost:3000";
const env = Object.fromEntries(readFileSync(".env.local", "utf8").split("\n").filter(Boolean).map((l) => l.split(/=(.*)/s).slice(0, 2)));
const SB = env.NEXT_PUBLIC_SUPABASE_URL;
if (SB.includes("kbpfrmggcufdtlionoar")) throw new Error("Esto NO corre contra producción");
let fallos = 0;
const ok = (m) => console.log("ok   -", m);
const ko = (m) => { fallos++; console.error("FALLO -", m); };
const chk = (c, m) => (c ? ok(m) : ko(m));

// 0) Ajustes públicos de Auth del proyecto (sin secretos)
const ajustes = await (await fetch(`${SB}/auth/v1/settings`, { headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY } })).json();
chk(ajustes.external?.google === true, "Supabase arbur-dev: proveedor Google HABILITADO");
console.log("     signup deshabilitado:", ajustes.disable_signup, "| autoconfirmar email:", ajustes.mailer_autoconfirm);

// 1) Clic real en el botón; se registran las navegaciones y se frena todo lo que salga de localhost
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 360, height: 740 } })).newPage();
const externas = [];
await page.route("**/*", (route) => {
  const u = route.request().url();
  if (u.startsWith(BASE)) return route.continue();
  if (route.request().isNavigationRequest()) externas.push(u);
  return route.abort();
});
await page.goto(`${BASE}/login`);
await page.click('button:has-text("Continuar con Google")');
await page.waitForTimeout(4000);
const authorize = externas.find((u) => u.startsWith(`${SB}/auth/v1/authorize`));
chk(!!authorize, "el botón redirige a Supabase arbur-dev (/auth/v1/authorize)");
chk(!page.url().includes("error=google"), "sin error de proveedor: no cae en /login?error=google");
await browser.close();

const a = new URL(authorize);
chk(a.searchParams.get("provider") === "google", "provider=google");
chk(a.searchParams.get("redirect_to") === `${BASE}/auth/callback?next=%2Fcuenta`, `redirect_to = ${a.searchParams.get("redirect_to")}`);
chk(a.searchParams.get("code_challenge_method") === "s256" && !!a.searchParams.get("code_challenge"), "PKCE activo (code_challenge S256)");

// 2) Lo que responde Supabase: debe redirigir (302) a Google con el callback correcto
const r = await fetch(authorize, { redirect: "manual" });
chk(r.status === 302 || r.status === 303 || r.status === 307, `Supabase responde con redirección (HTTP ${r.status}), no con error`);
const loc = new URL(r.headers.get("location"));
chk(loc.hostname === "accounts.google.com", `destino: ${loc.hostname}${loc.pathname}`);
chk(loc.searchParams.get("redirect_uri") === `${SB}/auth/v1/callback`, `redirect_uri enviado a Google = ${loc.searchParams.get("redirect_uri")}`);
const cid = loc.searchParams.get("client_id") ?? "";
chk(cid.endsWith(".apps.googleusercontent.com"), `client_id de Google configurado (${cid.slice(0, 8)}…${cid.slice(-30)})`);
console.log("     scopes:", loc.searchParams.get("scope"), "| response_type:", loc.searchParams.get("response_type"), "| tiene state:", !!loc.searchParams.get("state"));

// 3) Retorno a la app: el callback debe distinguir las causas, no redirigir a sitios externos y no filtrar nada
for (const [ruta, esperado, etiqueta] of [
  ["/auth/callback", "callback", "callback sin código ni error"],
  ["/auth/callback?code=invalido&next=/pro", "navegador", "código inválido y sin cookie del verificador PKCE (otro navegador)"],
  ["/auth/callback?code=invalido&next=https://malo.example", "navegador", "next externo (open redirect)"],
  ["/auth/callback?code=invalido&next=//malo.example", "navegador", "next //externo"],
  ["/auth/callback?error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code", "google_fallo", "Google/Supabase fallan (p. ej. client secret inválido)"],
  ["/auth/callback?error=access_denied&error_description=Access+denied", "google_cancelado", "la persona cancela en Google"],
  ["/auth/callback?error=access_denied&error_code=otp_expired", "callback", "enlace de correo vencido"],
]) {
  const res = await fetch(`${BASE}${ruta}`, { redirect: "manual" });
  const destino = new URL(res.headers.get("location") ?? "", BASE);
  chk(res.status >= 300 && res.status < 400 && destino.origin === BASE && destino.pathname === "/login" && destino.searchParams.get("error") === esperado,
      `${etiqueta} → /login?error=${destino.searchParams.get("error")} (esperado ${esperado})`);
}
const login = await (await fetch(`${BASE}/login?error=callback`)).text();
chk(/El enlace venció o ya se usó/.test(login), "el mensaje de error del callback se muestra en español");
const loginFallo = await (await fetch(`${BASE}/login?error=google_fallo`)).text();
chk(/No pudimos completar el ingreso con Google/.test(loginFallo) && !/venció o ya se usó/.test(loginFallo), "el fallo de Google ya NO se muestra como enlace vencido");
console.log(`\n${fallos ? "HUBO FALLOS" : "TODO OK"} hasta el límite de Google`);
process.exit(fallos ? 1 : 0);
