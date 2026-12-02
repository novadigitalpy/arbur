import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion, panelPorRol } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioBaja } from "@/components/privacidad/FormularioBaja";

export const metadata = { title: "Mis datos y privacidad · Arburt" };

export default async function MisDatos() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/cuenta/privacidad");
  const { data: sol } = await supabase.from("solicitudes_privacidad").select("id, estado, nota, creado_en, atendida_en").order("creado_en", { ascending: false }).limit(3);
  const abierta = (sol ?? []).some((s) => s.estado === "pendiente");
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Mi cuenta" />
      <main className="mx-auto max-w-md space-y-4 px-4 py-6">
        <Link href={panelPorRol(ctx)} className="text-sm font-semibold text-marca hover:underline">← Mi panel</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Mis datos y privacidad</h1>
        <Tarjeta titulo="Descargar mis datos">
          <p className="mb-3 text-sm text-slate-600">Un archivo con tu perfil, direcciones, pedidos, cotizaciones, reseñas, mensajes, reclamos, movimientos y avisos.</p>
          {/* Es una descarga (ruta de servidor), no una página: va con <a>. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/cuenta/privacidad/exportar" data-testid="exportar-datos" className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-marca font-semibold text-white hover:bg-marca-oscuro">Descargar (JSON)</a>
        </Tarjeta>
        <Tarjeta titulo="Pedir la baja de mi cuenta">
          <p className="mb-3 text-sm text-slate-600">Una persona del equipo revisa tu pedido. Por obligaciones legales y contables, algunos registros (movimientos de dinero, reclamos) se conservan por el plazo que corresponde; te lo explicamos en la respuesta.</p>
          {abierta ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="baja-pendiente">Tu pedido está en revisión. Te avisamos apenas lo atendamos.</p> : <FormularioBaja />}
          {(sol ?? []).filter((s) => s.estado === "atendida").map((s) => <p key={s.id} className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">Atendido el {s.atendida_en ? fechaHora(s.atendida_en) : ""}: {s.nota}</p>)}
        </Tarjeta>
      </main>
    </>
  );
}
