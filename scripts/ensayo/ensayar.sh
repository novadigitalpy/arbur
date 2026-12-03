#!/usr/bin/env bash
# ENSAYO GENERAL de la subida: aplica TODAS las migraciones de supabase/migrations en orden, CADA UNA EN UNA TRANSACCIÓN (si falla, no queda a medias),
# midiendo tiempos; corre la migración de datos del esquema anterior dos veces (debe ser idempotente) y verifica el resultado.
# Se usa igual para el ENSAYO (proyecto temporal) y para la subida real.
#   MIGRACIONES_DIR=otra/carpeta   (solo pruebas del propio kit: ver prueba-atomicidad.sh)
#   FORZAR=1                       ejecutar aunque la base ya parezca migrada (no recomendado)
#   SIN_TRIGGER_LEGADO=1           no recrear el trigger de auth.users en el ensayo remoto
#
#   scripts/ensayo/ensayar.sh --local                       Réplica local (Postgres 54329 + esquema anterior de prueba). No toca nada externo.
#   scripts/ensayo/ensayar.sh "postgresql://…temporal…"     Contra el proyecto TEMPORAL (usar la cadena "Session pooler", puerto 5432).
#   I_HAVE_BACKUP=si scripts/ensayo/ensayar.sh --produccion "postgresql://…"   Solo en la ventana, con respaldo hecho y autorizado.
set -euo pipefail
cd "$(dirname "$0")/../.."
PROD_REF="kbpfrmggcufdtlionoar"
MODO="remoto"; URL=""
case "${1:-}" in
  --local) MODO="local"; export PGHOST="${PGHOST:-127.0.0.1}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"; URL="postgresql://$PGUSER@$PGHOST:$PGPORT/arbur_ensayo" ;;
  --produccion) MODO="produccion"; URL="${2:-}" ;;
  "") echo "Uso: ver el encabezado de este archivo"; exit 2 ;;
  *) URL="$1" ;;
esac
[ -n "$URL" ] || { echo "Falta la cadena de conexión"; exit 2; }
if [[ "$URL" == *"$PROD_REF"* && "$MODO" != "produccion" ]]; then echo "⛔ Esa conexión es PRODUCCIÓN. Para el ensayo usá el proyecto temporal. (Para producción: --produccion con I_HAVE_BACKUP=si)"; exit 1; fi
if [[ "$MODO" == "produccion" ]]; then
  [[ "$URL" == *"$PROD_REF"* ]] || { echo "⛔ --produccion exige la conexión del proyecto de producción"; exit 1; }
  [ "${I_HAVE_BACKUP:-}" = "si" ] || { echo "⛔ Falta I_HAVE_BACKUP=si (respaldo final hecho y verificado)."; exit 1; }
  read -r -p "Vas a modificar PRODUCCIÓN. Escribí SUBIR para continuar: " c; [ "$c" = "SUBIR" ] || { echo "Cancelado."; exit 1; }
fi
MIG_DIR="${MIGRACIONES_DIR:-supabase/migrations}"
P="psql $URL -v ON_ERROR_STOP=1 -qtA"
PM="$P -1"          # una migración = una transacción
if [ "$MODO" = "local" ]; then
  psql -qc "drop database if exists arbur_ensayo" -d postgres; psql -qc "create database arbur_ensayo" -d postgres
  $P -f supabase/tests/shim_supabase.sql >/dev/null; $P -f supabase/tests/legacy_fixture.sql >/dev/null
  echo "Réplica local creada con el esquema anterior de prueba."
fi
# Guarda: no aplicar migraciones sobre una base que ya tiene el esquema nuevo (los archivos no son re-aplicables).
if [ "$($P -c "select to_regclass('public.perfiles') is not null" 2>/dev/null || echo f)" = "t" ] && [ "${FORZAR:-}" != "1" ]; then
  echo "⛔ Esta base ya tiene el esquema nuevo (public.perfiles existe). El ensayo se hace sobre una copia SIN migrar. (FORZAR=1 para ignorar)"; exit 1
fi
# En el ensayo remoto, una copia restaurada de "public" no trae el trigger de auth.users: se recrea para probar que la migración lo reemplaza.
if [ "$MODO" = "remoto" ] && [ "${SIN_TRIGGER_LEGADO:-}" != "1" ]; then $P -f scripts/ensayo/recrear-trigger-legado.sql 2>&1 | grep -i "recreado" || true; fi
N_MIG=$(ls "$MIG_DIR"/*.sql | wc -l)
T0=$(date +%s)
echo "== Migraciones ($N_MIG, en orden, cada una en su transacción)"
for f in "$MIG_DIR"/*.sql; do
  t=$(date +%s); out=$($PM -f "$f" 2>&1 >/dev/null) || { echo "⛔ FALLÓ $f"; echo "$out" | tail -5; echo "La transacción se revirtió: esta migración no dejó nada a medias. Corregir y repetir el ENSAYO desde cero."; exit 1; }
  printf "  ok  %-62s %ss\n" "$(basename "$f")" "$(( $(date +%s) - t ))"
done
echo "== Migración de datos del esquema anterior (2 veces: debe ser idempotente)"
for i in 1 2; do $P -f supabase/legacy/migrar_datos_legacy.sql >/dev/null || { echo "⛔ FALLÓ la migración de datos (corrida $i)"; exit 1; }; echo "  ok  corrida $i"; done
if [ "${REGISTRAR:-}" = "1" ]; then
  echo "== Registrando versiones para que 'supabase db push' no las repita"
  $P -c "create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text primary key, statements text[], name text);" >/dev/null
  for f in "$MIG_DIR"/*.sql; do v=$(basename "$f" | cut -d_ -f1); n=$(basename "$f" .sql | cut -d_ -f2-); $P -c "insert into supabase_migrations.schema_migrations (version, name) values ('$v', '$n') on conflict do nothing" >/dev/null; done
fi
echo "== Verificación posterior"
$P -f scripts/ensayo/verificar-post.sql 2>&1 | grep -E "^(ok|FALLO)" || true
$P -f scripts/ensayo/verificar-post.sql >/dev/null && echo "VERIFICACIÓN OK" || { echo "⛔ VERIFICACIÓN CON FALLOS"; exit 1; }
echo "Tiempo total: $(( $(date +%s) - T0 )) s"
echo "ENSAYO COMPLETO SIN ERRORES ($MODO)"
