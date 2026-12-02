import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { Notificaciones } from "@/components/ui/Notificaciones";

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
        <Notificaciones supabase={supabase} />
        <Tarjeta titulo="Tu cuenta">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/cliente/perfil" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Mis datos</Link>
            <Link href="/cliente/direcciones" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Mis direcciones</Link>
          </div>
        </Tarjeta>
        <Tarjeta titulo="Tus pedidos">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Pedidos" valor={count ?? 0} />
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Link href="/cliente/pedidos/nuevo" className="inline-flex h-12 items-center justify-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Pedir un servicio</Link>
            <Link href="/cliente/pedidos" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Mis pedidos</Link>
          </div>
        </Tarjeta>
        {!ctx.esProfesional ? (
          <Tarjeta titulo="¿Ofrecés un servicio?">
            <p className="mb-3 text-sm text-slate-600">Conseguí clientes en tu zona. Es gratis empezar.</p>
            <Link href="/pro" className="inline-flex h-12 items-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">
              Quiero ofrecer mis servicios
            </Link>
          </Tarjeta>
        ) : null}
        <p className="pt-2 text-center text-xs text-slate-500"><Link href="/cuenta/privacidad" className="underline" data-testid="ir-privacidad">Mis datos y privacidad</Link></p>
      </main>
    </>
  );
}
