import { timingSafeEqual } from "node:crypto";
import { despachar } from "@/lib/notificaciones/despacho";
import { configIp, ipDe, limitar, topes } from "@/lib/limite";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Despacha los avisos pendientes (push y correo). Lo llama una tarea programada cada minuto.
 * Autenticación: `Authorization: Bearer <DESPACHADOR_SECRETO>`. Sin el secreto correcto no revela nada.
 */
async function manejar(req: Request) {
  const esperado = process.env.DESPACHADOR_SECRETO ?? "";
  const recibido = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(recibido), b = Buffer.from(esperado);
  if (esperado.length < 32 || a.length !== b.length || !timingSafeEqual(a, b)) {
    // Solo se cuentan intentos con secreto inválido (los válidos nunca se frenan). Sin IP confiable, un contador global.
    const ip = ipDe(req.headers, configIp());
    if (!limitar(`despachador:${ip ?? "global"}`, topes().despachador).permitido) return new Response(null, { status: 429, headers: { "Retry-After": "60" } });
    return new Response(null, { status: 401 });
  }
  try {
    return Response.json(await despachar(esperado));
  } catch (e) {
    console.error("[despachar]", e instanceof Error ? e.message : e);
    return Response.json({ error: "No se pudo despachar." }, { status: 500 });
  }
}

// POST para cualquier programador externo; GET porque las tareas programadas de Vercel llaman con GET (CRON_SECRET debe valer lo mismo que DESPACHADOR_SECRETO).
export { manejar as POST, manejar as GET };
