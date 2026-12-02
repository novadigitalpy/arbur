// Genera los iconos de la app (PWA) a partir de un SVG. Uso: NODE_PATH=$(npm root -g) node scripts/generar-iconos.mjs
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
const { chromium } = createRequire(import.meta.url)("playwright");
const svg = (relleno, margen) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6D28D9"/><stop offset="1" stop-color="#BE185D"/></linearGradient></defs><rect width="512" height="512" ${relleno ? 'fill="url(#g)"' : 'rx="112" fill="url(#g)"'}/><text x="256" y="${256 + margen}" font-family="Arial,Helvetica,sans-serif" font-weight="800" font-size="${relleno ? 250 : 300}" fill="#fff" text-anchor="middle" dominant-baseline="central">A</text></svg>`;
const b = await chromium.launch();
for (const [archivo, lado, relleno] of [["icono-192", 192, false], ["icono-512", 512, false], ["icono-maskable-512", 512, true]]) {
  const p = await b.newPage({ viewport: { width: lado, height: lado } });
  await p.setContent(`<body style="margin:0">${svg(relleno, 8).replace("<svg ", `<svg width="${lado}" height="${lado}" `)}</body>`);
  writeFileSync(`public/icons/${archivo}.png`, await p.screenshot({ omitBackground: true }));
  await p.close();
}
await b.close();
console.log("iconos generados");
