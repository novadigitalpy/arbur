import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion, panelPorRol } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { PreferenciasAvisos } from "@/components/notificaciones/PreferenciasAvisos";
import { marcarLeida } from "./acciones";
import { marcarNotificacionesLeidas } from "@/app/(profesional)/pro/acciones";

export const metadata = { title: "Avisos · Arburt", robots: { index: false } };

export default async function Avisos() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/notificaciones");
  const [{ data: lista }, { data: pref }] = await Promise.all([
    supabase.from("notificaciones").select("id, titulo, cuerpo, url, leida, creado_en").order("creado_en", { ascending: false }).limit(50),
    supabase.from("preferencias_notificacion").select("push, email, silenciados").eq("perfil_id", ctx.userId).maybeSingle(),
  ]);
  const sinLeer = (lista ?? []).filter((n) => !n.leida).length;
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Avisos" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href={panelPorRol(ctx)} className="text-sm font-semibold text-marca hover:underline">← Mi panel</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Avisos</h1>
        <Tarjeta titulo={`Tus avisos${sinLeer ? ` (${sinLeer} sin leer)` : ""}`}>
          {lista?.length ? (
            <>
              <ul className="divide-y divide-slate-100">
                {lista.map((n) => (
                  <li key={n.id} className={`py-3 ${n.leida ? "opacity-70" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-slate-900">{!n.leida ? <span aria-label="sin leer" className="mr-2 inline-block h-2 w-2 rounded-full bg-marca align-middle" /> : null}{n.titulo}</p>
                        {n.cuerpo ? <p className="text-sm text-slate-600">{n.cuerpo}</p> : null}
                        <p className="mt-0.5 text-xs text-slate-500">{fechaHora(n.creado_en)}</p>
                      </div>
                      <div className="flex shrink-0 flex-col gap-1">
                        {n.url ? <Link href={n.url} className="rounded-lg bg-marca-tinte px-3 py-2 text-center text-sm font-semibold text-marca-oscuro">Abrir</Link> : null}
                        {!n.leida ? <form action={marcarLeida.bind(null, n.id)}><button className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">Leído</button></form> : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              {sinLeer ? <form action={marcarNotificacionesLeidas} className="mt-3"><button className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">Marcar todos como leídos</button></form> : null}
            </>
          ) : <p className="text-sm text-slate-600">Todavía no tenés avisos.</p>}
        </Tarjeta>
        <Tarjeta titulo="Cómo querés recibir los avisos">
          <PreferenciasAvisos email={pref?.email ?? true} push={pref?.push ?? true} silenciados={pref?.silenciados ?? []} />
        </Tarjeta>
      </main>
    </>
  );
}
