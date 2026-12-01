import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/**
 * Cliente SIN sesión para las páginas públicas (rol `anon`): no lee cookies, así las páginas se pueden cachear
 * y servir rápido. RLS decide qué ve un visitante anónimo (solo profesionales aprobados y visibles).
 */
export function createClientePublico() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
