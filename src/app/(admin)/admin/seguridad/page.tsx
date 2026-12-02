import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { CerrarOtrasSesiones, CodigosRespaldo } from "@/components/admin/FormulariosPanel";

export const metadata = { title: "Mi seguridad · Admin · Arburt" };

export default async function AdminSeguridad() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/seguridad");
  const { data: restantes } = await supabase.rpc("fn_codigos_respaldo_restantes");
  const { data: cfg } = await supabase.from("configuracion").select("valor").eq("clave", "minutos_inactividad_admin").maybeSingle();
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Mi seguridad</h1>
        <Tarjeta titulo="Verificación en dos pasos"><p className="text-sm text-slate-700">Activa. El panel pide el código de tu app en cada ingreso y cierra la sesión tras {String(cfg?.valor ?? 30)} minutos sin actividad.</p></Tarjeta>
        <Tarjeta titulo="Códigos de respaldo"><p className="mb-3 text-sm text-slate-600">Sirven para volver a entrar si perdés el celular: ingresás con tu contraseña y uno de estos códigos, y registrás la app de nuevo.</p><CodigosRespaldo restantes={restantes ?? 0} /></Tarjeta>
        <Tarjeta titulo="Sesiones"><p className="mb-3 text-sm text-slate-600">Si usaste una computadora ajena, cerrá la sesión en todos los demás dispositivos.</p><CerrarOtrasSesiones /></Tarjeta>
      </main>
    </>
  );
}
