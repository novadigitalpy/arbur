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
$Q -f tests/legacy_fixture_vulnerable.sql >/dev/null
# ANTES de migrar: el esquema anterior está abierto (C1–C5). Esto prueba que la fixture reproduce el problema y que el cierre no es un falso positivo.
chk0() { [ "$1" = "$2" ] || { echo "FALLO legacy: $3 (esperado $2, obtenido $1)"; exit 1; }; echo "ok   - $3"; }
chk0 "$($Q -c "select has_table_privilege('authenticated','public.profiles','UPDATE')")" t "ANTES: authenticated puede actualizar profiles (C1 reproducido)"
chk0 "$($Q -c "select has_table_privilege('anon','public.professional_profiles_public','SELECT')")" t "ANTES: anónimo lee la vista pública con teléfonos (C3 reproducido)"
chk0 "$($Q -c "select has_table_privilege('authenticated','public.services','INSERT')")" t "ANTES: authenticated inserta en services (C5 reproducido)"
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
# C1–C5 / H2 cerrados por la migración M10 sin borrar datos
for t in profiles professionals professional_profiles professional_services services categories service_requests reviews professional_photos professional_profiles_public; do
  chk "$($Q -c "select bool_or(has_table_privilege(r, 'public.$t', p)) from unnest(array['anon','authenticated']) r, unnest(array['SELECT','INSERT','UPDATE','DELETE']) p")" f "DESPUÉS: anon y authenticated sin ningún permiso sobre $t"
done
# Permisos POR COLUMNA: has_table_privilege no los detecta. has_any_column_privilege es verdadero con permiso de tabla O de cualquier columna.
DETECTOR_COLUMNAS="select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace cross join unnest(array['anon','authenticated']) r where n.nspname='public' and c.relkind in ('r','v') and c.relname in ('profiles','professionals','professional_profiles','professional_services','services','categories','service_requests','reviews','professional_photos','professional_profiles_public') and has_any_column_privilege(r, c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')"
chk "$($Q -c "$DETECTOR_COLUMNAS")" 0 "DESPUÉS: ningún permiso de COLUMNA para anon/authenticated en las 10 relaciones del esquema anterior"
# CONTROL NEGATIVO: si alguien otorga un permiso de columna, el detector DEBE saltar (si no, la prueba anterior no probaría nada).
$Q -c "grant select (phone) on public.professional_profiles to anon; grant update (role) on public.profiles to authenticated; grant select (id) on public.professional_profiles_public to anon" >/dev/null
chk "$($Q -c "select has_table_privilege('anon','public.professional_profiles','SELECT')")" f "control negativo: el permiso de tabla sigue en falso (has_table_privilege NO ve el hueco por columna)"
chk "$($Q -c "$DETECTOR_COLUMNAS")" 3 "control negativo: el detector de columnas SÍ detecta los 3 permisos otorgados indebidamente"
# Se vuelve a ejecutar EL BLOQUE DE CIERRE REAL de M10 (se extrae del archivo, no se copia; la migración entera no es repetible porque crea objetos): su revoke all
# sobre la tabla también limpia los permisos de columna. Solo en esta base de prueba descartable.
awk '/^-- ---------- 1\) Cierre del esquema anterior/{f=1;next} /^-- ---------- 2\)/{f=0} f' migrations/20261210100000_m10_cierre_legacy_y_limites.sql > "$DB.cierre.sql"
grep -q "revoke all on table" "$DB.cierre.sql" || { echo "FALLO legacy: no se pudo extraer el bloque de cierre de M10"; exit 1; }
$Q -f "$DB.cierre.sql" >/dev/null; rm -f "$DB.cierre.sql"
chk "$($Q -c "$DETECTOR_COLUMNAS")" 0 "el bloque de cierre de M10 limpia también los permisos de columna indebidos"
chk "$($Q -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity and c.relname in ('profiles','professionals','professional_profiles','professional_services','services','categories','service_requests','reviews','professional_photos')")" 0 "las 9 tablas del esquema anterior tienen RLS activo"
chk "$($Q -c "select (select count(*) from public.professionals)||'/'||(select count(*) from public.profiles)||'/'||(select count(*) from public.categories)||'/'||(select count(*) from pg_policies where schemaname='public' and tablename='profiles')")" "1/4/1/1" "los datos y las políticas del esquema anterior NO se borraron"
chk "$($Q -c "set role authenticated; update public.profiles set role='admin' where id='11111111-aaaa-aaaa-aaaa-000000000001'" 2>&1 | grep -c 'permission denied')" 1 "authenticated NO puede volverse admin por el esquema anterior (C1)"
chk "$($Q -c "set role anon; select count(*) from public.professional_profiles_public" 2>&1 | grep -c 'permission denied')" 1 "anónimo NO lee teléfonos por la vista anterior (C3)"
chk "$($Q -c "do \$\$ declare t text; begin foreach t in array array['profiles','services'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on table public.%I from public, anon, authenticated', t); end loop; end \$\$; select 'idem'")" idem "el bloque de cierre se puede repetir sin error"
chk "$($Q -c "select has_function_privilege('authenticated','public.handle_new_user()','EXECUTE')")" f "handle_new_user ya no es ejecutable por RPC"
$Q -c "insert into auth.users (id,email,raw_user_meta_data) values ('11111111-aaaa-aaaa-aaaa-000000000009','nuevo@ejemplo.py','{\"nombre\":\"Nuevo\"}')" >/dev/null
chk "$($Q -c "select nombre from public.perfiles where id='11111111-aaaa-aaaa-aaaa-000000000009'")" Nuevo "un registro nuevo crea su perfil con el trigger nuevo"
chk "$($Q -c "select count(*) from public.profiles where id='11111111-aaaa-aaaa-aaaa-000000000009'")" 0 "el trigger viejo ya no corre"
