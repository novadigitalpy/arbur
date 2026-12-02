// Prueba de carga sin dependencias: N usuarios simultáneos recorren las páginas públicas durante T segundos.
// Uso: node scripts/carga/carga.mjs [--base http://localhost:3100] [--usuarios 100] [--segundos 30]
// Solo GET de páginas públicas (nunca escribe datos). Imprime p50/p95/p99, errores y requests por segundo, y falla si no cumple los objetivos.
const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg("base", "http://localhost:3100"), USUARIOS = Number(arg("usuarios", 100)), SEGUNDOS = Number(arg("segundos", 30));
const OBJETIVO_P95_MS = Number(arg("p95", 800)), OBJETIVO_ERRORES = 0;

async function rutas() {
  const r = ["/", "/servicios", "/como-funciona", "/api/salud"];
  try {
    const xml = await (await fetch(`${BASE}/sitemap.xml`)).text();
    const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
    const perfil = urls.filter((u) => u.startsWith("/profesional/")).slice(0, 5), cat = urls.filter((u) => u.startsWith("/servicios/")).slice(0, 8);
    r.push(...perfil, ...cat);
  } catch { /* sin sitemap: solo las rutas base */ }
  return r;
}
const lista = await rutas();
console.log(`Base ${BASE} · ${USUARIOS} usuarios · ${SEGUNDOS} s · ${lista.length} rutas`);
const t0 = Date.now(), fin = t0 + SEGUNDOS * 1000;
const tiempos = [], porRuta = new Map(); let errores = 0, total = 0;
async function usuario(id) {
  let i = id;
  while (Date.now() < fin) {
    const ruta = lista[i++ % lista.length], t = performance.now();
    try { const res = await fetch(BASE + ruta); await res.arrayBuffer(); const ms = performance.now() - t; tiempos.push(ms); (porRuta.get(ruta) ?? porRuta.set(ruta, []).get(ruta)).push(ms); if (res.status >= 500 || res.status === 0) errores++; }
    catch { errores++; }
    total++;
    await new Promise((r) => setTimeout(r, 200 + Math.random() * 400));   // pausa humana entre páginas
  }
}
await Promise.all(Array.from({ length: USUARIOS }, (_, i) => usuario(i)));
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
const seg = (Date.now() - t0) / 1000;
console.log(`\nRequests: ${total} (${(total / seg).toFixed(1)}/s) · errores 5xx/red: ${errores}`);
console.log(`Global  p50 ${pct(tiempos, .5).toFixed(0)} ms · p95 ${pct(tiempos, .95).toFixed(0)} ms · p99 ${pct(tiempos, .99).toFixed(0)} ms`);
for (const [ruta, a] of [...porRuta].sort((x, y) => pct(y[1], .95) - pct(x[1], .95))) console.log(`  ${ruta.padEnd(48)} n=${String(a.length).padStart(4)}  p95 ${pct(a, .95).toFixed(0)} ms`);
const p95 = pct(tiempos, .95), ok = p95 <= OBJETIVO_P95_MS && errores <= OBJETIVO_ERRORES;
console.log(ok ? `\nOBJETIVO CUMPLIDO (p95 ≤ ${OBJETIVO_P95_MS} ms, 0 errores)` : `\nOBJETIVO NO CUMPLIDO (p95 ${p95.toFixed(0)} ms, errores ${errores})`);
process.exit(ok ? 0 : 1);
