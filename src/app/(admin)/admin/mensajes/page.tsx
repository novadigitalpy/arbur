import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioModerar } from "@/components/admin/FormulariosAdmin";

export const metadata = { title: "Mensajes · Admin · Arburt" };

export default async function AdminMensajes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const texto = (q ?? "").trim().slice(0, 80).replace(/[%_\\]/g, "");
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/mensajes");
  let consulta = supabase.from("mensajes").select("id, cuerpo, adjunto_path, oculto, oculto_motivo, creado_en, pedido_id, emisor_id, profesional_id, pedidos(servicios(nombre))")
    .order("creado_en", { ascending: false }).limit(100);
  if (texto) consulta = consulta.ilike("cuerpo", `%${texto}%`);
  const { data: mensajes } = await consulta;
  const ids = [...new Set((mensajes ?? []).flatMap((m) => [m.emisor_id]))];
  const { data: personas } = ids.length ? await supabase.from("perfiles").select("id, nombre, apellido").in("id", ids) : { data: [] };
  const nombre = new Map((personas ?? []).map((p) => [p.id, `${p.nombre ?? ""} ${p.apellido ?? ""}`.trim()]));
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Moderación de mensajes</h1>
        <form className="flex gap-2" role="search">
          <input name="q" defaultValue={texto} placeholder="Buscar en los mensajes…" aria-label="Buscar" className="h-12 min-w-0 flex-1 rounded-xl border border-slate-300 px-4 text-base" />
          <button className="h-12 rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Buscar</button>
        </form>
        <Tarjeta titulo={`Últimos mensajes (${mensajes?.length ?? 0})`}>
          <ul className="divide-y divide-slate-100">
            {(mensajes ?? []).map((m) => (
              <li key={m.id} className="py-3">
                <p className="text-xs text-slate-500">{nombre.get(m.emisor_id) || "—"} · {m.pedidos?.servicios?.nombre} · {fechaHora(m.creado_en)}</p>
                <p className={`mt-0.5 whitespace-pre-wrap break-words text-slate-900 ${m.oculto ? "line-through opacity-60" : ""}`}>{m.cuerpo}{m.adjunto_path ? " 📷" : ""}</p>
                {m.oculto ? <p className="text-xs text-red-700">Oculto: {m.oculto_motivo}</p> : null}
                <FormularioModerar id={m.id} oculto={m.oculto} />
              </li>
            ))}
            {!mensajes?.length ? <li className="py-3 text-sm text-slate-600">No hay mensajes.</li> : null}
          </ul>
        </Tarjeta>
      </main>
    </>
  );
}
