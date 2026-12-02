import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { AtenderSolicitud } from "@/components/admin/FormulariosOperacion";

export const metadata = { title: "Privacidad · Admin · Arburt" };

export default async function AdminPrivacidad() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/privacidad");
  const { data } = await supabase.from("solicitudes_privacidad").select("id, perfil_id, motivo, estado, nota, creado_en, atendida_en, perfiles!solicitudes_privacidad_perfil_id_fkey(nombre, apellido)").order("creado_en", { ascending: false }).limit(50);
  const pendientes = (data ?? []).filter((s) => s.estado === "pendiente");
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Pedidos de baja y privacidad</h1>
        <p className="text-sm text-slate-600">La baja no borra datos sola: antes revisá si hay saldo, trabajos en curso o reclamos abiertos, y explicale a la persona qué se conserva por obligación legal. Tu nota la ve la persona.</p>
        <Tarjeta titulo={`Pendientes (${pendientes.length})`}>
          {pendientes.length ? <ul className="space-y-4">{pendientes.map((s) => (
            <li key={s.id} className="rounded-xl border border-slate-200 p-3" data-testid={`solicitud-${s.id}`}>
              <p className="font-semibold text-slate-900">{[s.perfiles?.nombre, s.perfiles?.apellido].filter(Boolean).join(" ") || "(sin nombre)"} · <Link className="text-marca underline" href={`/admin/usuarios/${s.perfil_id}`}>ver ficha</Link></p>
              <p className="text-xs text-slate-500">{fechaHora(s.creado_en)}</p>
              {s.motivo ? <p className="mt-1 text-sm text-slate-700">“{s.motivo}”</p> : null}
              <AtenderSolicitud id={s.id} />
            </li>))}</ul> : <p className="text-sm text-slate-600">No hay pedidos pendientes.</p>}
        </Tarjeta>
        <Tarjeta titulo="Últimos atendidos">
          <ul className="space-y-2 text-sm">{(data ?? []).filter((s) => s.estado === "atendida").map((s) => <li key={s.id}>{[s.perfiles?.nombre, s.perfiles?.apellido].filter(Boolean).join(" ")} — {s.nota} <span className="text-slate-500">({s.atendida_en ? fechaHora(s.atendida_en) : ""})</span></li>)}</ul>
        </Tarjeta>
      </main>
    </>
  );
}
