import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import Link from "next/link";
import { redirect } from "next/navigation";

export const metadata = { title: "Administración · Arburt" };

export default async function PanelAdmin() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/admin");
  if (!ctx.esAdmin) redirect("/cuenta");

  if (ctx.aal !== "aal2") {
    return (
      <>
        <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
        <main className="mx-auto max-w-md px-4 py-6">
          <Tarjeta titulo="Falta la verificación en dos pasos">
            <p className="text-sm text-slate-600">
              Por seguridad, el panel de administración exige que actives y uses la verificación en dos pasos (MFA). Se habilita en el módulo de administración (M8).
            </p>
          </Tarjeta>
        </main>
      </>
    );
  }

  const cuenta = async (tabla: "profesionales" | "recargas" | "verificaciones" | "reclamos" | "resenas_reportes", columna: string, valor: string) => {
    const { count } = await supabase.from(tabla).select("*", { count: "exact", head: true }).eq(columna, valor);
    return count ?? 0;
  };
  const [pros, recargas, docs, reclamos, denuncias] = await Promise.all([
    cuenta("profesionales", "estado_verificacion", "pendiente"),
    cuenta("recargas", "estado", "pendiente"),
    cuenta("verificaciones", "estado", "pendiente"),
    cuenta("reclamos", "estado", "abierto"),
    cuenta("resenas_reportes", "estado", "abierto"),
  ]);

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold text-slate-900">Administración</h1>
        <Tarjeta titulo="Pendientes de revisar">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Dato etiqueta="Profesionales" valor={pros} />
            <Dato etiqueta="Documentos" valor={docs} />
            <Dato etiqueta="Recargas" valor={recargas} />
            <Dato etiqueta="Reclamos" valor={reclamos} />
            <Dato etiqueta="Denuncias" valor={denuncias} />
          </div>
        </Tarjeta>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Link href="/admin/verificaciones" className="inline-flex h-12 items-center justify-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Verificaciones</Link>
          <Link href="/admin/invitaciones" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Invitaciones</Link>
          <Link href="/admin/recargas" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Recargas</Link>
          <Link href="/admin/billeteras" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Billeteras</Link>
          <Link href="/admin/finanzas" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Finanzas</Link>
          <Link href="/admin/reclamos" data-testid="ir-reclamos" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Reclamos</Link>
          <Link href="/admin/resenas" data-testid="ir-resenas-admin" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Reseñas</Link>
          <Link href="/admin/planes" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Planes</Link>
          <Link href="/admin/comisiones" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Comisiones</Link>
          <Link href="/admin/notificaciones" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Avisos</Link>
          <Link href="/admin/mensajes" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Mensajes</Link>
          <Link href="/admin/configuracion" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Parámetros</Link>
        </div>
      </main>
    </>
  );
}
