import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Pantallas del esquema anterior: se reescriben en el módulo M3 (cuentas y onboarding).
  // Siguen funcionando tal cual; la regla nueva de efectos se baja a advertencia solo acá.
  {
    files: ["src/app/professional/**", "src/app/[[]id]/**"],
    rules: { "react-hooks/set-state-in-effect": "warn" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "src/types/database.ts"]),
]);
