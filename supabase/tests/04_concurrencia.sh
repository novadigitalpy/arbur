#!/usr/bin/env bash
# Concurrencia real: dos sesiones simultáneas no pueden gastar el mismo saldo ni retener dos veces.
set -euo pipefail
DB="${ARBUR_TEST_DB:-arbur_test}"
Q="psql -v ON_ERROR_STOP=1 -qtA -d $DB"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
C1=c1111111-1111-1111-1111-111111111111
P1=b1111111-1111-1111-1111-111111111111

pedido()   { $Q -c "select test.login('$C1'); select test.nuevo_pedido('$C1')" | tail -1; }
cotizar()  { $Q -c "select test.login('$P1'); select public.fn_enviar_cotizacion('$1', 400000)" | tail -1; }
aceptar()  { $Q -c "select test.login('$C1'); select public.fn_aceptar_cotizacion('$1')" >/dev/null 2>"$2" || true; }
semilla()  { $Q -c "select private.mover('$P1','recarga',$1,0,null,null,'semilla','$2',null)" >/dev/null; }

# 1) Dos aceptaciones simultáneas con saldo para UNA sola (50.000 Gs.; cada comisión = 40.000).
semilla 50000 conc-seed-1
PED_A=$(pedido); PED_B=$(pedido); COT_A=$(cotizar "$PED_A"); COT_B=$(cotizar "$PED_B")
aceptar "$COT_A" "$TMP/a" & aceptar "$COT_B" "$TMP/b" & wait
OK=$($Q -c "select count(*) from public.pedidos where id in ('$PED_A','$PED_B') and estado='aceptado'")
SALDO=$($Q -c "select saldo_gs||'/'||retenido_gs from public.billeteras where profesional_id='$P1'")
[ "$OK" = "1" ]              || { echo "FALLO concurrencia: se aceptaron $OK pedidos (esperado 1)"; exit 1; }
[ "$SALDO" = "10000/40000" ] || { echo "FALLO concurrencia: saldo $SALDO (esperado 10000/40000)"; exit 1; }
cat "$TMP/a" "$TMP/b" | grep -q SALDO_INSUFICIENTE || { echo "FALLO: nadie recibió SALDO_INSUFICIENTE"; exit 1; }
echo "ok   - dos aceptaciones simultáneas con saldo para una: se acepta exactamente 1"

# 2) La MISMA cotización aceptada dos veces a la vez retiene una sola vez.
semilla 100000 conc-seed-2
PED_C=$(pedido); COT_C=$(cotizar "$PED_C")
aceptar "$COT_C" "$TMP/c1" & aceptar "$COT_C" "$TMP/c2" & wait
RET=$($Q -c "select count(*) from public.movimientos where idempotency_key='retencion:$PED_C'")
[ "$RET" = "1" ] || { echo "FALLO concurrencia: $RET retenciones para el mismo pedido"; exit 1; }
echo "ok   - doble aceptación simultánea de la misma cotización: una sola retención"

# 3) Invariante final del libro mayor.
BAD=$($Q -c "select count(*) from public.billeteras b where b.saldo_gs <> coalesce((select sum(delta_saldo_gs) from public.movimientos m where m.billetera_id=b.profesional_id),0) or b.retenido_gs <> coalesce((select sum(delta_retenido_gs) from public.movimientos m where m.billetera_id=b.profesional_id),0)")
[ "$BAD" = "0" ] || { echo "FALLO: el libro no cuadra tras la concurrencia"; exit 1; }
echo "ok   - el libro mayor cuadra tras la concurrencia"
