// Guarda de seguridad: `npm run dev` y los tests locales NO deben correr contra producción.
// Producción de Arburt: proyecto Supabase "arbur" (ref kbpfrmggcufdtlionoar).
import { readFileSync, existsSync } from "node:fs";

const REF_PRODUCCION = "kbpfrmggcufdtlionoar";
let url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!url && existsSync(".env.local")) {
  const m = readFileSync(".env.local", "utf8").match(/^NEXT_PUBLIC_SUPABASE_URL=(.+)$/m);
  url = m?.[1]?.trim() ?? "";
}
if (url.includes(REF_PRODUCCION) && process.env.ARBUR_PERMITIR_PROD !== "1") {
  console.error(
    "\n⛔ .env.local apunta al Supabase de PRODUCCIÓN.\n" +
      "   En desarrollo usá arbur-dev (ver README). Si de verdad necesitás producción: ARBUR_PERMITIR_PROD=1 npm run dev\n"
  );
  process.exit(1);
}
console.log(`✔ Entorno: ${url || "(sin NEXT_PUBLIC_SUPABASE_URL)"}`);
