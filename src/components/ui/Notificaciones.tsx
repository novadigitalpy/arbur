import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { Tarjeta } from "@/components/ui/Encabezado";
import { marcarNotificacionesLeidas } from "@/app/(profesional)/pro/acciones";

/** Últimos avisos de la persona (RLS: solo los propios). No se muestra si no hay ninguno sin leer. */
export async function Notificaciones({ supabase }: { supabase: SupabaseClient<Database> }) {
  const { data } = await supabase.from("notificaciones").select("id, titulo, cuerpo, url, creado_en").eq("leida", false).order("creado_en", { ascending: false }).limit(5);
  if (!data?.length) return null;
  return (
    <Tarjeta titulo="Avisos">
      <ul className="space-y-3">
        {data.map((n) => (
          <li key={n.id} className="text-sm">
            <p className="font-semibold text-slate-900">{n.url ? <Link href={n.url} className="hover:underline">{n.titulo}</Link> : n.titulo}</p>
            {n.cuerpo ? <p className="text-slate-600">{n.cuerpo}</p> : null}
          </li>
        ))}
      </ul>
      <form action={marcarNotificacionesLeidas} className="mt-3">
        <button type="submit" className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-50">Marcar como leídos</button>
      </form>
    </Tarjeta>
  );
}
