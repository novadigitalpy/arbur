#!/usr/bin/env bash
# Regresión completa contra arbur-dev (NUNCA producción): pruebas SQL locales, unitarias, lint, build y todos los E2E con usuarios reales.
# Uso: [E2E_MFA_EMAIL=proX@arbur-dev.test] scripts/regresion-dev.sh        (necesita Postgres local, .env.local de dev y el archivo de secretos de push)
set -uo pipefail
cd "$(dirname "$0")/.."
fallos=0
paso() { echo; echo "=== $1"; }
corre() { if ! "$@"; then echo "FALLÓ: $*"; fallos=$((fallos + 1)); fi; }

paso "Pruebas de base de datos (Postgres local)";  corre bash supabase/tests/run.sh >/tmp/regresion-sql.log 2>&1 && tail -1 /tmp/regresion-sql.log
paso "Kit de ensayo local (migraciones atómicas + verificación)";  corre bash scripts/ensayo/ensayar.sh --local >/tmp/regresion-ensayo.log 2>&1 && tail -1 /tmp/regresion-ensayo.log; corre bash scripts/ensayo/prueba-atomicidad.sh >/tmp/regresion-atom.log 2>&1 && tail -1 /tmp/regresion-atom.log
paso "Tipos, lint y pruebas unitarias";            corre npm run -s typecheck; corre npm run -s lint; corre npm test --silent
paso "Build de producción";                        corre npm run -s build
echo "Levantá el servidor (npm run start -- -p 3100, con las variables de push) y presioná Enter para correr los E2E…"; read -r _
for e in e2e-dev e2e-publico-dev e2e-pedidos-dev e2e-chat-dev e2e-billetera-dev e2e-resenas-dev e2e-operacion-dev e2e-panel-dev; do
  paso "$e"; NODE_USE_ENV_PROXY=1 node "scripts/$e.mjs" 2>&1 | grep -E "^FALLO|TODO OK|HAY FALLOS|Error" ; [ "${PIPESTATUS[0]}" -eq 0 ] || fallos=$((fallos + 1))
done
echo; [ "$fallos" -eq 0 ] && echo "REGRESIÓN OK" || { echo "REGRESIÓN CON $fallos FALLO(S)"; exit 1; }
