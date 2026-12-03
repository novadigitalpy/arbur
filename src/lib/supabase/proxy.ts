import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";

export const RUTAS_PRIVADAS = ["/cliente", "/pro", "/admin", "/cuenta", "/seguridad", "/notificaciones"];

/** ¿La ruta exige sesión? (coincidencia exacta o por prefijo con "/", para que "/profesional" no cuente como "/pro"). */
export function esRutaPrivada(pathname: string): boolean {
  return RUTAS_PRIVADAS.some((r) => pathname === r || pathname.startsWith(r + "/"));
}

/**
 * Refresca la sesión en cada request y redirige a /login si falta.
 * IMPORTANTE: esto es solo experiencia de usuario. La seguridad real está en RLS y en las funciones fn_*.
 */
export async function actualizarSesion(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) => {
          items.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // getUser() valida el token con Supabase Auth (getSession() no lo hace).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const esPrivada = esRutaPrivada(pathname);
  if (!user && esPrivada) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }
  return response;
}
