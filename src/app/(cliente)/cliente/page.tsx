import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";

export const metadata = { title: "Mi cuenta · Arburt" };

export default async function PanelCliente() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/cliente");
  // RLS: solo cuenta los pedidos del propio cliente.
  const { count } = await supabase.from("pedidos").select("id", { count: "exact", head: true });

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Cliente" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold text-slate-900">Hola{ctx.nombre ? `, ${ctx.nombre}` : ""} 👋</h1>
        <Tarjeta titulo="Tus pedidos">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Pedidos" valor={count ?? 0} />
          </div>
          <p className="mt-4 text-sm text-slate-600">
            Pronto vas a poder pedir un servicio y recibir cotizaciones de profesionales verificados.
          </p>
        </Tarjeta>
        {!ctx.esProfesional ? (
          <Tarjeta titulo="¿Ofrecés un servicio?">
            <p className="mb-3 text-sm text-slate-600">Conseguí clientes en tu zona. Es gratis empezar.</p>
            <Link href="/pro" className="inline-flex h-12 items-center rounded-xl bg-green-600 px-5 font-semibold text-white hover:bg-green-700">
              Quiero ofrecer mis servicios
            </Link>
          </Tarjeta>
        ) : null}
      </main>
    </>
  );
}
