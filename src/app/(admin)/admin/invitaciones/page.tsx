import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { obtenerCategorias, obtenerCiudades } from "@/lib/publico/datos";
import { SITIO } from "@/lib/sitio";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioInvitacion } from "@/components/admin/FormulariosAdmin";
import { activarInvitacion } from "../acciones";

export const metadata = { title: "Invitaciones · Admin · Arburt" };

export default async function Invitaciones() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/invitaciones");
  const [ciudades, categorias, { data: invs }] = await Promise.all([
    obtenerCiudades(), obtenerCategorias(),
    supabase.from("invitaciones").select("id, codigo, usos, usos_max, activa, nota, ciudades(nombre), categorias(nombre)").order("creado_en", { ascending: false }).limit(50),
  ]);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold text-slate-900">Invitaciones de fundadores</h1>
        <p className="text-sm text-slate-600">Compartí el enlace por WhatsApp con los primeros profesionales de cada ciudad. Quien lo usa queda con la insignia “Fundador”; igual pasa por la verificación.</p>
        <Tarjeta titulo="Nueva invitación"><FormularioInvitacion ciudades={ciudades.map((c) => ({ slug: c.slug, nombre: c.nombre }))} categorias={categorias.map((c) => ({ slug: c.slug, nombre: c.nombre }))} /></Tarjeta>
        <Tarjeta titulo="Invitaciones creadas">
          <ul className="space-y-3">
            {(invs ?? []).map((i) => (
              <li key={i.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                <p className="font-semibold text-slate-900">{[i.categorias?.nombre, i.ciudades?.nombre].filter(Boolean).join(" · ") || "Cualquier ciudad y categoría"} <span className="font-normal text-slate-500">({i.usos}/{i.usos_max} usos)</span></p>
                {i.nota ? <p className="text-slate-600">{i.nota}</p> : null}
                <p className="mt-1 break-all rounded bg-slate-50 p-2 font-mono text-xs">{SITIO.url}/registro?tipo=profesional&amp;ref={i.codigo}</p>
                <form action={activarInvitacion.bind(null, i.id, !i.activa)} className="mt-2">
                  <button type="submit" className="h-10 rounded-lg border border-slate-300 px-3 font-medium text-slate-700 hover:bg-slate-50">{i.activa ? "Desactivar" : "Activar"}</button>
                </form>
              </li>
            ))}
            {!invs?.length ? <li className="text-slate-600">Todavía no creaste invitaciones.</li> : null}
          </ul>
        </Tarjeta>
      </main>
    </>
  );
}
