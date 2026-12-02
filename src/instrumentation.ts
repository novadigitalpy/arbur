/**
 * Registro de errores del servidor. Cada error no capturado se escribe como UNA línea JSON (sin datos personales: ni cuerpos,
 * ni cookies, ni parámetros) y, si existe ERROR_WEBHOOK_URL (Slack, Discord, n8n…), se avisa ahí con un tope de 1 aviso por minuto
 * por tipo de error. Para sumar Sentry después: instalar @sentry/nextjs y llamar a Sentry.captureRequestError en este mismo hook.
 */
const ultimos = new Map<string, number>();

export async function onRequestError(err: unknown, request: { path: string; method: string }, context: { routerKind: string; routePath: string; routeType: string }) {
  const e = err instanceof Error ? err : new Error(String(err));
  const huella = `${context.routePath}:${e.name}:${e.message.slice(0, 80)}`;
  const linea = { nivel: "error", ruta: context.routePath, tipo: context.routeType, metodo: request.method, nombre: e.name, mensaje: e.message.slice(0, 300), pila: (e.stack ?? "").split("\n").slice(0, 4).join(" | ") };
  console.error(JSON.stringify(linea));
  const url = process.env.ERROR_WEBHOOK_URL;
  const ahora = new Date().getTime();
  if (!url || (ultimos.get(huella) ?? 0) > ahora - 60_000) return;
  ultimos.set(huella, ahora);
  if (ultimos.size > 200) ultimos.clear();
  try {
    await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: `⚠️ Arburt: error en ${context.routePath} — ${e.name}: ${e.message.slice(0, 200)}` }), signal: AbortSignal.timeout(3000) });
  } catch { /* el aviso es de mejor esfuerzo: nunca rompe la respuesta */ }
}
