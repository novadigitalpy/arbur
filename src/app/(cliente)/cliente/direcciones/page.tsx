import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { obtenerCiudades } from "@/lib/publico/datos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioDireccion } from "@/components/formularios/FormulariosCliente";
import { borrarDireccion, hacerPrincipal } from "../acciones";

export const metadata = { title: "Mis direcciones · Arburt" };

export default async function Direcciones() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/cliente/direcciones");
  const [ciudades, { data: dirs }] = await Promise.all([
    obtenerCiudades(),
    supabase.from("direcciones").select("id, alias, calle, referencia, es_principal, ciudades(nombre)").eq("perfil_id", ctx.userId).order("creado_en"),
  ]);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Cliente" />
      <main className="mx-auto max-w-md space-y-4 px-4 py-6">
        <Link href="/cliente" className="text-sm font-semibold text-marca hover:underline">← Mi cuenta</Link>
        <Tarjeta titulo="Mis direcciones">
          {dirs?.length ? (
            <ul className="space-y-3">
              {dirs.map((d) => (
                <li key={d.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="font-semibold text-slate-900">{d.alias}{d.es_principal ? <span className="ml-2 rounded-full bg-violet-100 px-2 py-0.5 text-xs text-violet-800">Principal</span> : null}</p>
                  <p className="text-sm text-slate-600">{d.calle} · {d.ciudades?.nombre}</p>
                  {d.referencia ? <p className="text-sm text-slate-500">{d.referencia}</p> : null}
                  <div className="mt-2 flex gap-2">
                    {!d.es_principal ? <form action={hacerPrincipal.bind(null, d.id)}><button className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Hacer principal</button></form> : null}
                    <form action={borrarDireccion.bind(null, d.id)}><button className="h-10 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700 hover:bg-red-50">Borrar</button></form>
                  </div>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-600">Todavía no guardaste direcciones.</p>}
        </Tarjeta>
        <Tarjeta titulo="Agregar una dirección"><FormularioDireccion ciudades={ciudades.map((c) => ({ id: c.id, nombre: c.nombre }))} /></Tarjeta>
      </main>
    </>
  );
}
