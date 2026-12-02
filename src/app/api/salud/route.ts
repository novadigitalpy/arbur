import { createClientePublico } from "@/lib/supabase/publico";

export const dynamic = "force-dynamic";

/**
 * Chequeo de salud para el monitor de disponibilidad (UptimeRobot, BetterStack…). Público y sin datos sensibles:
 * responde 200 si la app y la base responden, 503 si no. No revela versiones ni detalles.
 */
export async function GET() {
  const inicio = Date.now();
  let baseOk = false;
  try {
    const { error } = await createClientePublico().from("categorias").select("id", { head: true, count: "exact" }).limit(1);
    baseOk = !error;
  } catch { baseOk = false; }
  return Response.json({ ok: baseOk, base: baseOk, ms: Date.now() - inicio }, { status: baseOk ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
