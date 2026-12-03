import { createClientePublico } from "@/lib/supabase/publico";
import { configIp, ipDe, limitar, topes } from "@/lib/limite";

export const dynamic = "force-dynamic";

let ultimo: { en: number; ok: boolean; ms: number } | null = null;

/**
 * Chequeo de salud para el monitor de disponibilidad (UptimeRobot, BetterStack…). Público y sin datos sensibles:
 * responde 200 si la app y la base responden, 503 si no. No revela versiones ni detalles.
 * El resultado se reutiliza 10 segundos y hay tope por IP: así no se puede usar para golpear la base.
 */
export async function GET(req: Request) {
  const ahora = new Date().getTime();
  const ip = ipDe(req.headers, configIp());
  if (ip && !limitar(`salud:${ip}`, topes().salud, ahora).permitido) return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
  if (!ultimo || ahora - ultimo.en > 10_000) {
    let ok = false;
    try {
      const { error } = await createClientePublico().from("categorias").select("id", { head: true, count: "exact" }).limit(1);
      ok = !error;
    } catch { ok = false; }
    ultimo = { en: ahora, ok, ms: new Date().getTime() - ahora };
  }
  return Response.json({ ok: ultimo.ok, base: ultimo.ok, ms: ultimo.ms }, { status: ultimo.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
