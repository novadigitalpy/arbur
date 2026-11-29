import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { destinoSeguro } from "@/lib/permisos";

/** Destino de los enlaces de Google, confirmación de correo y recuperación de contraseña. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const destino = destinoSeguro(searchParams.get("next")) ?? "/cuenta";

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${destino}`);
    console.error("[auth] callback falló:", error.message);
  }
  return NextResponse.redirect(`${origin}/login?error=callback`);
}
