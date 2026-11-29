import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";

/** Cliente para el navegador. Solo usa la clave publicable: la seguridad real vive en RLS. */
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  );
}

/**
 * Cliente SIN tipos, solo para las pantallas del esquema anterior (/professional/*, /[id]) que se
 * rehacen en M3. No usar en código nuevo: usar `createClient()` con tipos.
 */
export function createClientLegacy() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  );
}
