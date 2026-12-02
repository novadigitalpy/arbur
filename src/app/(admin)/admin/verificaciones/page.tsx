import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { purgarDocumentos } from "../acciones";

export const metadata = { title: "Verificaciones · Admin · Arburt" };

const fecha = (iso: string) => new Intl.DateTimeFormat("es-PY", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export default async function Verificaciones() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/verificaciones");
  const [{ data: cola }, { data: otros }, { data: vencidos }] = await Promise.all([
    supabase.from("profesionales").select("perfil_id, nombre_publico, actualizado_en, fundador").eq("estado_verificacion", "en_revision").order("actualizado_en"),
    supabase.from("profesionales").select("perfil_id, nombre_publico, estado_verificacion").neq("estado_verificacion", "en_revision").order("actualizado_en", { ascending: false }).limit(50),
    supabase.rpc("fn_documentos_a_purgar"),
  ]);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold text-slate-900">Verificaciones</h1>
        <Tarjeta titulo={`En revisión (${cola?.length ?? 0})`}>
          {cola?.length ? (
            <ul className="divide-y divide-slate-100">
              {cola.map((p) => (
                <li key={p.perfil_id}>
                  <Link href={`/admin/verificaciones/${p.perfil_id}`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:bg-slate-50">
                    <span><span className="font-semibold text-slate-900">{p.nombre_publico}</span>{p.fundador ? <span className="ml-2 text-xs text-violet-700">⭐ fundador</span> : null}<br /><span className="text-xs text-slate-500">Enviado {fecha(p.actualizado_en)}</span></span>
                    <span className="text-sm font-semibold text-marca">Revisar →</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">No hay verificaciones pendientes. 🎉</p>}
        </Tarjeta>
        <Tarjeta titulo="Otros profesionales">
          <ul className="divide-y divide-slate-100">
            {(otros ?? []).map((p) => (
              <li key={p.perfil_id}>
                <Link href={`/admin/verificaciones/${p.perfil_id}`} className="flex min-h-12 items-center justify-between py-2 hover:bg-slate-50">
                  <span className="text-slate-900">{p.nombre_publico}</span><span className="text-xs font-semibold uppercase text-slate-500">{p.estado_verificacion.replace("_", " ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta titulo="Documentos vencidos">
          <p className="mb-3 text-sm text-slate-600">{vencidos?.length ? `${vencidos.length} imagen(es) de cédula/selfie ya pasaron el plazo de conservación.` : "No hay imágenes vencidas."}</p>
          {vencidos?.length ? <form action={purgarDocumentos}><button type="submit" className="h-12 rounded-xl border border-red-200 px-5 font-semibold text-red-700 hover:bg-red-50">Borrar imágenes vencidas</button></form> : null}
        </Tarjeta>
        <Link href="/admin/invitaciones" className="inline-block text-sm font-semibold text-marca hover:underline">Invitaciones de fundadores →</Link>
      </main>
    </>
  );
}
