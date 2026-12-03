// Prueba de humo contra un proyecto (el TEMPORAL del ensayo, o producción ya migrada): solo lecturas anónimas y una verificación de permisos.
// Uso: SUPABASE_URL=https://xxxx.supabase.co SUPABASE_PUBLISHABLE_KEY=sb_publishable_... node scripts/ensayo/humo.mjs
// No escribe nada y no necesita contraseñas de nadie.
import { createClient } from "@supabase/supabase-js";
const URL = process.env.SUPABASE_URL, KEY = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!URL || !KEY) { console.error("Faltan SUPABASE_URL y SUPABASE_PUBLISHABLE_KEY"); process.exit(2); }
const c = createClient(URL, KEY, { auth: { persistSession: false } });
let fallos = 0;
const chk = (ok, m) => { console.log(ok ? "ok   -" : "FALLO -", m); if (!ok) fallos++; };

const cat = await c.from("categorias").select("id, nombre").eq("activo", true);
chk(!cat.error && (cat.data?.length ?? 0) >= 5, `categorías públicas disponibles (${cat.data?.length ?? 0})`);
const ciu = await c.from("ciudades").select("id").eq("activo", true).limit(1);
chk(!ciu.error && (ciu.data?.length ?? 0) === 1, "ciudades públicas disponibles");
const bus = await c.rpc("fn_buscar_profesionales", { p_categoria: null, p_ciudad: null, p_texto: null, p_calif_min: null, p_limite: 5, p_offset: 0 });
chk(!bus.error, "la búsqueda pública responde" + (bus.error ? ` (${bus.error.message})` : ""));
const cfg = await c.from("configuracion").select("clave");
chk(!cfg.error && (cfg.data ?? []).every((x) => x.clave === "min_profesionales_oleada"), "anónimo solo ve el parámetro público de oleadas");
for (const t of ["perfiles", "pedidos", "billeteras", "movimientos", "mensajes", "resenas", "auditoria", "admin_codigos_respaldo"]) {
  const r = await c.from(t).select("*").limit(1);
  chk(!!r.error || (r.data ?? []).length === 0, `anónimo no lee ${t}`);
}
for (const f of ["fn_dashboard", "fn_buscar_usuarios", "fn_verificar_ledger", "fn_ajuste_admin", "fn_aprobar_recarga"]) {
  const r = await c.rpc(f, f === "fn_ajuste_admin" ? { p_profesional_id: "00000000-0000-0000-0000-000000000000", p_delta_gs: 1, p_motivo: "humo", p_idem: "humo" } : f === "fn_aprobar_recarga" ? { p_recarga_id: "00000000-0000-0000-0000-000000000000" } : {});
  chk(!!r.error, `anónimo no ejecuta ${f}`);
}
const ins = await c.from("pedidos").insert({ descripcion: "intento anónimo de humo" });
chk(!!ins.error, "anónimo no crea pedidos");
// Configuración de Auth (pública, sin claves): lo que debe estar activo antes de abrir
const aj = await fetch(`${URL}/auth/v1/settings`, { headers: { apikey: KEY } }).then((r) => r.json()).catch(() => ({}));
if (process.env.EXPECT_GOOGLE !== "0") chk(aj.external?.google === true, "Auth: Google habilitado (EXPECT_GOOGLE=0 si todavía no se configura)");
chk(aj.external?.email === true, "Auth: ingreso por correo habilitado");
chk(aj.disable_signup === false, "Auth: el registro de usuarios está permitido");
chk(aj.mailer_autoconfirm === false, "Auth: el correo debe confirmarse (autoconfirm apagado)");
// Storage: los buckets públicos existen y los privados NO se sirven por URL pública
for (const b of ["avatares", "trabajos"]) {
  const r = await fetch(`${URL}/storage/v1/object/public/${b}/__no_existe__.png`); const t = await r.text();
  chk(r.status !== 200 && !/Bucket not found/i.test(t), `Storage: el bucket público "${b}" existe`);
}
for (const b of ["verificaciones", "comprobantes", "pedidos-adjuntos", "reclamos"]) {
  const r = await fetch(`${URL}/storage/v1/object/public/${b}/__no_existe__.png`);
  chk(r.status !== 200, `Storage: el bucket privado "${b}" no se sirve por URL pública`);
}
console.log(fallos ? `\nHUMO CON ${fallos} FALLO(S)` : "\nHUMO OK");
process.exit(fallos ? 1 : 0);
