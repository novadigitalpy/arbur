import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Cierra la sesión de ESTE dispositivo (scope "local"). Antes se cerraban todas las sesiones de la persona en todos sus dispositivos
 * (el valor por defecto de supabase-js es "global"). Para cerrarlas todas hay que pedirlo: formulario con todos=1 (ver /seguridad).
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const form = await request.formData().catch(() => null);
  const todas = form?.get("todos") === "1";
  const { error } = await supabase.auth.signOut({ scope: todas ? "global" : "local" });
  if (error) console.error("[auth] signOut falló:", error.message);
  return NextResponse.redirect(new URL("/", request.url), { status: 303 });
}
