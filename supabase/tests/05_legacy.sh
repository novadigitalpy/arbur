#!/usr/bin/env bash
# Prueba la migración de datos sobre una réplica del esquema anterior (base aparte).
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${ARBUR_TEST_DB:-arbur_test}_legacy"
export PGHOST PGPORT PGUSER
Q="psql -v ON_ERROR_STOP=1 -qtA -d $DB"
psql -qc "drop database if exists $DB" -d postgres 2>/dev/null; psql -qc "create database $DB" -d postgres
$Q -f tests/shim_supabase.sql >/dev/null
$Q -f tests/legacy_fixture.sql >/dev/null
for f in migrations/*.sql; do $Q -f "$f" >/dev/null 2>&1; done
$Q -f legacy/migrar_datos_legacy.sql >/dev/null 2>&1
$Q -f legacy/migrar_datos_legacy.sql >/dev/null 2>&1      # segunda corrida: idempotente
chk() { [ "$1" = "$2" ] || { echo "FALLO legacy: $3 (esperado $2, obtenido $1)"; exit 1; }; echo "ok   - $3"; }
chk "$($Q -c "select count(*) from public.perfiles")" 4 "los 4 usuarios existentes tienen perfil"
chk "$($Q -c "select count(*) from public.perfiles where es_admin")" 0 "nadie queda como admin por la migración"
chk "$($Q -c "select telefono from public.perfiles where id='11111111-aaaa-aaaa-aaaa-000000000001'")" 0981000001 "se conserva el teléfono"
chk "$($Q -c "select count(*) from public.profesionales")" 1 "1 profesional migrado (sin duplicar al repetir)"
chk "$($Q -c "select estado_verificacion from public.profesionales")" pendiente "profesional migrado queda pendiente de verificación"
chk "$($Q -c "select nombre_publico from public.profesionales")" Detailing "nombre público"
chk "$($Q -c "select count(*) from public.billeteras")" 1 "billetera creada para el profesional"
chk "$($Q -c "select d.nombre from public.profesional_cobertura c join public.ciudades ci on ci.id=c.ciudad_id join public.departamentos d on d.id=ci.departamento_id")" "Alto Paraná" "Ciudad del Este queda en Alto Paraná (error de carga corregido)"
chk "$($Q -c "select count(*) from public.profesional_servicios")" 2 "2 servicios migrados (sin duplicar)"
chk "$($Q -c "select string_agg(titulo||':'||precio_desde_gs, ',' order by titulo) from public.profesional_servicios")" "Detailing:449997,PULIDO:500000" "precios en Gs. enteros"
chk "$($Q -c "select count(*) from public.profesional_servicios ps join public.servicios s on s.id=ps.servicio_id where s.slug='detailing-y-pulido'")" 2 "servicios asignados a Detailing y pulido"
chk "$($Q -c "select count(*) from public.categories")" 1 "tablas viejas intactas"
chk "$($Q -c "select has_function_privilege('authenticated','public.handle_new_user()','EXECUTE')")" f "handle_new_user ya no es ejecutable por RPC"
$Q -c "insert into auth.users (id,email,raw_user_meta_data) values ('11111111-aaaa-aaaa-aaaa-000000000009','nuevo@ejemplo.py','{\"nombre\":\"Nuevo\"}')" >/dev/null
chk "$($Q -c "select nombre from public.perfiles where id='11111111-aaaa-aaaa-aaaa-000000000009'")" Nuevo "un registro nuevo crea su perfil con el trigger nuevo"
chk "$($Q -c "select count(*) from public.profiles where id='11111111-aaaa-aaaa-aaaa-000000000009'")" 0 "el trigger viejo ya no corre"
