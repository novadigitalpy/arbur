import { createClient } from "@/lib/supabase/server";
import { obtenerContexto } from "@/lib/permisos";
import { celdaCsv } from "@/lib/billetera";

export const dynamic = "force-dynamic";

/** CSV de movimientos para el contador. Solo administrador con MFA; las celdas se protegen contra fórmulas. */
export async function GET(req: Request) {
  const supabase = await createClient();
  const ctx = await obtenerContexto(supabase);
  if (!ctx || !ctx.esAdmin || ctx.aal !== "aal2") return new Response("No autorizado", { status: 403 });
  const u = new URL(req.url);
  const fecha = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const desde = fecha(u.searchParams.get("desde")), hasta = fecha(u.searchParams.get("hasta"));
  const filas: string[] = [["fecha", "profesional", "tipo", "monto_gs", "delta_saldo_gs", "delta_retenido_gs", "saldo_post_gs", "retenido_post_gs", "pedido", "motivo", "clave"].join(";")];
  for (let desdeFila = 0; desdeFila < 50000; desdeFila += 1000) {
    let q = supabase.from("movimientos")
      .select("creado_en, tipo, monto_gs, delta_saldo_gs, delta_retenido_gs, saldo_post_gs, retenido_post_gs, pedido_id, motivo, idempotency_key, billetera_id, billeteras(profesionales(nombre_publico))")
      .order("creado_en", { ascending: true }).range(desdeFila, desdeFila + 999);
    if (desde) q = q.gte("creado_en", `${desde}T00:00:00-03:00`);
    if (hasta) q = q.lte("creado_en", `${hasta}T23:59:59-03:00`);
    const { data, error } = await q;
    if (error) return new Response("No se pudo generar el archivo.", { status: 500 });
    for (const m of data ?? []) {
      const pro = (m as unknown as { billeteras: { profesionales: { nombre_publico: string } | null } | null }).billeteras?.profesionales?.nombre_publico ?? m.billetera_id;
      filas.push([m.creado_en, pro, m.tipo, m.monto_gs, m.delta_saldo_gs, m.delta_retenido_gs, m.saldo_post_gs, m.retenido_post_gs, m.pedido_id ?? "", m.motivo ?? "", m.idempotency_key].map(celdaCsv).join(";"));
    }
    if ((data?.length ?? 0) < 1000) break;
  }
  return new Response("﻿" + filas.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="movimientos-${desde ?? "inicio"}_${hasta ?? "hoy"}.csv"`, "Cache-Control": "no-store" },
  });
}
