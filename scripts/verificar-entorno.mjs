// Guarda de seguridad: dev, build y start locales NO deben correr contra producción.
// Carga los archivos de entorno EXACTAMENTE como Next.js (.env.development.local > .env.local > .env.development > .env),
// así no se puede "esquivar" la guarda con otro archivo.
// Uso: node scripts/verificar-entorno.mjs [--produccion]   (--produccion = build/start; sin flag = dev)
import nextEnv from "@next/env";
import { evaluarEntorno } from "./entorno.mjs";

const esProduccion = process.argv.includes("--produccion");
nextEnv.loadEnvConfig(process.cwd(), !esProduccion, { info() {}, error: console.error });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const resultado = evaluarEntorno({
  url,
  permitirProd: process.env.ARBUR_PERMITIR_PROD,
  enDespliegue: process.env.VERCEL === "1" || process.env.CI === "true",
});

if (resultado.bloquear) {
  console.error(
    `\n⛔ ${resultado.motivo}\n` +
      "   En desarrollo usá arbur-dev: revisá .env.local y también .env.development.local / .env (ver README).\n" +
      "   Si de verdad necesitás producción: ARBUR_PERMITIR_PROD=1 npm run dev\n"
  );
  process.exit(1);
}
console.log(`✔ Entorno: ${url || "(sin NEXT_PUBLIC_SUPABASE_URL)"}`);
