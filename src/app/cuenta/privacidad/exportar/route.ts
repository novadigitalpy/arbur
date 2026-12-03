import { createClient } from "@/lib/supabase/server";
import { topes } from "@/lib/limite";
import { topePorIdentificador } from "@/lib/limite-peticion";

export const dynamic = "force-dynamic";

/** Descarga de los datos de la propia persona. Sin sesión no hay nada; la función de base solo mira al usuario autenticado. */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new Response("Ingresá para descargar tus datos.", { status: 401 });
  // Por usuario autenticado: no depende de la IP.
  if (!topePorIdentificador("exportar", user.id, topes().exportar).permitido) return new Response("Hiciste muchas descargas seguidas. Probá más tarde.", { status: 429, headers: { "Retry-After": "3600" } });
  const { data, error } = await supabase.rpc("fn_exportar_mis_datos");
  if (error) { console.error("[privacidad] exportar:", error.message); return new Response("No se pudo generar el archivo.", { status: 500 }); }
  return new Response(JSON.stringify(data, null, 2), { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="mis-datos-arburt.json"', "Cache-Control": "no-store" } });
}
