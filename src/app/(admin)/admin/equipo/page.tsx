import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";

export const metadata = { title: "Equipo · Admin · Arburt" };

export default async function AdminEquipo() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/equipo");
  const { data: equipo } = await supabase.rpc("fn_buscar_usuarios", { p_rol: "admin", p_limite: 50, p_offset: 0 });
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Equipo de administración</h1>
        <Tarjeta titulo={`Personas con acceso (${equipo?.length ?? 0})`}>
          <ul className="divide-y divide-slate-100" data-testid="lista-equipo">
            {(equipo ?? []).map((u) => (
              <li key={u.id}><Link href={`/admin/usuarios/${u.id}`} className="flex flex-wrap justify-between gap-2 py-3 hover:underline"><span className="font-semibold text-slate-900">{[u.nombre, u.apellido].filter(Boolean).join(" ") || u.email}{u.id === ctx.userId ? " (vos)" : ""}</span><span className="text-sm text-slate-500">{u.email} · desde {fechaHora(u.creado_en)}</span></Link></li>
            ))}
          </ul>
        </Tarjeta>
        <Tarjeta titulo="Sumar a alguien al equipo">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>La persona crea su cuenta y activa la verificación en dos pasos en <b>/seguridad</b>.</li>
            <li>La buscás en <Link href="/admin/usuarios" className="font-semibold text-marca underline">Usuarios</Link> y tocás “Dar acceso de administración”, con el motivo.</li>
          </ol>
          <p className="mt-3 text-xs text-slate-500">Todos los cambios de acceso quedan en la auditoría. Nadie puede cambiar su propio acceso y siempre tiene que quedar al menos una persona administradora.</p>
        </Tarjeta>
      </main>
    </>
  );
}
