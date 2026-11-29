#!/usr/bin/env bash
# Prueba TODAS las migraciones + tests SQL contra un Postgres local vacío.
# Uso: PGHOST=/tmp PGPORT=54329 PGUSER=postgres supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${ARBUR_TEST_DB:-arbur_test}"
export PGHOST="${PGHOST:-localhost}" PGPORT="${PGPORT:-5432}" PGUSER="${PGUSER:-postgres}"
psql -v ON_ERROR_STOP=1 -qc "drop database if exists $DB" -d postgres
psql -v ON_ERROR_STOP=1 -qc "create database $DB" -d postgres
P="psql -v ON_ERROR_STOP=1 -qtA -d $DB"
$P -f tests/shim_supabase.sql
for f in migrations/*.sql; do echo ">> $f"; $P -f "$f" >/dev/null; done
for f in tests/[0-9]*.sql; do echo "== $f"; $P -f "$f" >/dev/null; done
for f in tests/0[0-4]_*.sh; do echo "== $f"; ARBUR_TEST_DB=$DB bash "$f"; done
echo "== tests/05_legacy.sh"; bash tests/05_legacy.sh
echo "TODO OK"
