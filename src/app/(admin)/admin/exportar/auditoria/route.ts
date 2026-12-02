import { createClient } from "@/lib/supabase/server";
import { obtenerContexto } from "@/lib/permisos";
import { celdaCsv } from "@/lib/billetera";
import { textoAccion } from "@/lib/validacion/admin";

export const dynamic = "force-dynamic";

/** CSV de la auditoría con los mismos filtros de la pantalla. Solo administrador con MFA; celdas protegidas contra fórmulas. */
export async function GET(req: Request) {
  const supabase = await createClient();
  const ctx = await obtenerContexto(supabase);
  if (!ctx || !ctx.esAdmin || ctx.aal !== "aal2") return new Response("No autorizado", { status: 403 });
  const u = new URL(req.url);
  const fecha = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const limpio = (v: string | null) => (v && /^[a-z0-9_]{1,60}$/.test(v) ? v : null);
  const desde = fecha(u.searchParams.get("desde")), hasta = fecha(u.searchParams.get("hasta"));
  const accion = limpio(u.searchParams.get("accion")), entidad = limpio(u.searchParams.get("entidad"));
  const filas: string[] = [["fecha", "persona", "accion", "detalle_accion", "entidad", "entidad_id", "motivo"].join(";")];
  for (let d = 0; d < 20000; d += 1000) {
    let q = supabase.from("auditoria").select("creado_en, actor_id, accion, entidad, entidad_id, despues").order("creado_en", { ascending: false }).range(d, d + 999);
    if (desde) q = q.gte("creado_en", `${desde}T00:00:00-03:00`);
    if (hasta) q = q.lte("creado_en", `${hasta}T23:59:59-03:00`);
    if (accion) q = q.eq("accion", accion);
    if (entidad) q = q.eq("entidad", entidad);
    const { data, error } = await q;
    if (error) return new Response("No se pudo generar el archivo.", { status: 500 });
    const ids = [...new Set((data ?? []).map((a) => a.actor_id).filter((x): x is string => !!x))];
    const { data: pers } = ids.length ? await supabase.from("perfiles").select("id, nombre, apellido").in("id", ids) : { data: [] };
    const nombre = new Map((pers ?? []).map((p) => [p.id, [p.nombre, p.apellido].filter(Boolean).join(" ")]));
    for (const a of data ?? []) {
      const motivo = (a.despues as { motivo?: string } | null)?.motivo ?? "";
      filas.push([a.creado_en, a.actor_id ? (nombre.get(a.actor_id) || a.actor_id) : "sistema", a.accion, textoAccion(a.accion), a.entidad, a.entidad_id ?? "", motivo].map(celdaCsv).join(";"));
    }
    if ((data?.length ?? 0) < 1000) break;
  }
  return new Response("﻿" + filas.join("\r\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="auditoria-${desde ?? "inicio"}_${hasta ?? "hoy"}.csv"`, "Cache-Control": "no-store" },
  });
}
