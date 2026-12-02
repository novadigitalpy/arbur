import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { obtenerCiudades } from "@/lib/publico/datos";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioAvisoMasivo, FormularioPlantilla, GenerarSecreto } from "@/components/admin/FormulariosAdmin";

export const metadata = { title: "Avisos · Admin · Arburt" };

export default async function AdminAvisos() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/notificaciones");
  const [{ data: estado }, { data: plantillas }, ciudades] = await Promise.all([
    supabase.rpc("fn_estado_despachador"),
    supabase.from("plantillas_notificacion").select("tipo, nombre, titulo, cuerpo, activa, canal_push, canal_email").order("nombre"),
    obtenerCiudades(),
  ]);
  const e = (estado ?? {}) as Record<string, number | boolean>;
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Avisos y notificaciones</h1>
        <Tarjeta titulo="Estado del envío (push y correo)">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Dato etiqueta="Pendientes" valor={Number(e.pendientes ?? 0)} />
            <Dato etiqueta="Enviados 24 h" valor={Number(e.procesadas_24h ?? 0)} />
            <Dato etiqueta="Fallidos 24 h" valor={Number(e.fallidas_24h ?? 0)} />
            <Dato etiqueta="Dispositivos" valor={Number(e.suscripciones_push ?? 0)} />
          </div>
          <p className="mt-3 text-sm text-slate-600">{e.configurado ? "El despachador está configurado." : "El despachador todavía no tiene clave: los avisos quedan en la app pero no salen por push ni correo."} Una tarea programada debe llamar cada minuto a <code>/api/despachar</code> con esa clave.</p>
          <div className="mt-3"><GenerarSecreto /></div>
        </Tarjeta>
        <Tarjeta titulo="Enviar un aviso a las personas">
          <FormularioAvisoMasivo ciudades={ciudades.map((c) => ({ slug: c.slug, nombre: c.nombre }))} />
        </Tarjeta>
        <Tarjeta titulo="Textos y canales de cada aviso">
          <p className="mb-3 text-sm text-slate-600">Cambiá el texto, apagá un aviso o elegí por qué canal sale. Los cambios valen para los avisos nuevos.</p>
          <div className="space-y-3">{(plantillas ?? []).map((p) => <FormularioPlantilla key={p.tipo} p={p} />)}</div>
        </Tarjeta>
      </main>
    </>
  );
}
