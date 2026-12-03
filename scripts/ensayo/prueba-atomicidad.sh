#!/usr/bin/env bash
# Prueba LOCAL (Postgres 54329) de que una migración que falla NO deja nada a medias y de que el ensayo se detiene en ese punto.
# Copia las migraciones a una carpeta temporal, le agrega una sentencia que falla AL FINAL de la migración M4 (después de crear objetos) y verifica:
#   1) ensayar.sh termina con error y menciona esa migración;  2) los objetos que M4 creó antes de fallar NO existen (se revirtió la transacción);
#   3) las migraciones anteriores sí quedaron aplicadas;  4) un segundo intento sobre la base ya migrada es rechazado por la guarda.
set -uo pipefail
cd "$(dirname "$0")/../.."
export PGHOST="${PGHOST:-127.0.0.1}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp supabase/migrations/*.sql "$TMP"/
M4=$(ls "$TMP"/*m4_pedidos_cotizaciones.sql); printf '\nselect 1/0;  -- falla a propósito (prueba de atomicidad)\n' >> "$M4"
ok=0; fallo() { echo "FALLO - $1"; ok=1; }
SALIDA=$(MIGRACIONES_DIR="$TMP" scripts/ensayo/ensayar.sh --local 2>&1); RC=$?
[ "$RC" -ne 0 ] && echo "ok   - el ensayo termina con error cuando una migración falla" || fallo "el ensayo debía fallar"
echo "$SALIDA" | grep -q "FALLÓ.*m4_pedidos_cotizaciones" && echo "ok   - informa exactamente cuál migración falló" || fallo "no nombra la migración fallida"
echo "$SALIDA" | grep -q "transacción se revirtió" && echo "ok   - avisa que se revirtió y no quedó nada a medias" || fallo "no avisa del rollback"
echo "$SALIDA" | grep -q "ENSAYO COMPLETO" && fallo "no debía llegar al final"
Q="psql -qtA -d arbur_ensayo"
[ "$($Q -c "select to_regprocedure('private.avisar(uuid,text,text,text,text)') is null and to_regprocedure('private.trg_avisos_pedido_nuevo()') is null")" = "t" ] && echo "ok   - lo que M4 creó antes de fallar (private.avisar y sus triggers) NO existe: rollback completo" || fallo "M4 dejó objetos a medias"
[ "$($Q -c "select to_regclass('public.pedidos') is not null")" = "t" ] && echo "ok   - las migraciones anteriores a M4 sí quedaron aplicadas" || fallo "faltan migraciones previas"
[ "$($Q -c "select count(*) from public.pedidos")" = "0" ] || true
# Segundo intento sobre una base ya migrada: la guarda lo frena (se usa el mismo destino sin recrearlo).
psql -qc "drop database if exists arbur_ensayo2" -d postgres; psql -qc "create database arbur_ensayo2" -d postgres
U2="postgresql://$PGUSER@$PGHOST:$PGPORT/arbur_ensayo2"
psql -q "$U2" -v ON_ERROR_STOP=1 -f supabase/tests/shim_supabase.sql >/dev/null 2>&1; for f in supabase/migrations/*.sql; do psql -q "$U2" -v ON_ERROR_STOP=1 -1 -f "$f" >/dev/null 2>&1 || { fallo "no se pudo preparar la base migrada"; break; }; done
OUT2=$(scripts/ensayo/ensayar.sh "$U2" 2>&1); RC2=$?
[ "$RC2" -ne 0 ] && echo "$OUT2" | grep -q "ya tiene el esquema nuevo" && echo "ok   - una base ya migrada es rechazada (no se re-aplica)" || fallo "la guarda de base ya migrada no funcionó"
psql -qc "drop database if exists arbur_ensayo2" -d postgres
[ "$ok" -eq 0 ] && echo "ATOMICIDAD OK" || { echo "ATOMICIDAD CON FALLOS"; exit 1; }
