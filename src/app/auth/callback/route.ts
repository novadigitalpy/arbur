import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { destinoSeguro } from "@/lib/permisos";
import {
  clasificarErrorIntercambio,
  clasificarErrorProveedor,
  redactar,
  type ClaveErrorLogin,
} from "@/lib/auth-callback";

/** Destino de los enlaces de Google, confirmación de correo y recuperación de contraseña. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const aLogin = (clave: ClaveErrorLogin) => NextResponse.redirect(`${origin}/login?error=${clave}`);

  // 1) Google/Supabase devolvieron un error en la URL (no hay código que canjear): se registra la causa real.
  const errorProveedor = clasificarErrorProveedor(searchParams);
  if (errorProveedor) {
    console.error("[auth] el proveedor devolvió un error:", errorProveedor.detalle);
    return aLogin(errorProveedor.clave);
  }

  // 2) Retorno normal: canjear el código por una sesión.
  const code = searchParams.get("code");
  if (!code) {
    console.error("[auth] /auth/callback llamado sin code ni error");
    return aLogin("callback");
  }
  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (!error) {
    const destino = destinoSeguro(searchParams.get("next")) ?? "/cuenta";
    return NextResponse.redirect(`${origin}${destino}`);
  }
  console.error("[auth] no se pudo canjear el código por una sesión:", redactar(error.message));
  return aLogin(clasificarErrorIntercambio(error));
}
