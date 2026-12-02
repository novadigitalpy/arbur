import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { fechaHora } from "@/lib/pedidos";
import { POR_PAGINA, paginaDe } from "@/lib/validacion/admin";
import { Encabezado } from "@/components/ui/Encabezado";

export const metadata = { title: "Usuarios · Admin · Arburt" };
type Q = { q?: string; rol?: string; estado?: string; pagina?: string };

export default async function AdminUsuarios({ searchParams }: { searchParams: Promise<Q> }) {
  const sp = await searchParams;
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/usuarios");
  const pagina = paginaDe(sp.pagina);
  const rol = ["cliente", "profesional", "admin"].includes(sp.rol ?? "") ? sp.rol! : null;
  const estado = ["activo", "bloqueado"].includes(sp.estado ?? "") ? sp.estado! : null;
  const { data: filas } = await supabase.rpc("fn_buscar_usuarios", { p_texto: (sp.q ?? "").slice(0, 80) || null, p_rol: rol, p_estado: estado, p_limite: POR_PAGINA, p_offset: (pagina - 1) * POR_PAGINA });
  const total = Number(filas?.[0]?.total ?? 0);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (p: number) => `/admin/usuarios?${new URLSearchParams({ ...(sp.q ? { q: sp.q } : {}), ...(rol ? { rol } : {}), ...(estado ? { estado } : {}), pagina: String(p) })}`;
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin" className="text-sm font-semibold text-marca hover:underline">← Administración</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Usuarios</h1>
        <form className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-white p-4 sm:grid-cols-4" role="search">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="Nombre, teléfono o correo" aria-label="Buscar" data-testid="buscar-usuario" className="h-11 rounded-lg border border-slate-300 px-3 sm:col-span-2" />
          <select name="rol" defaultValue={rol ?? ""} aria-label="Rol" className="h-11 rounded-lg border border-slate-300 bg-white px-3"><option value="">Todos los roles</option><option value="cliente">Clientes</option><option value="profesional">Profesionales</option><option value="admin">Administración</option></select>
          <select name="estado" defaultValue={estado ?? ""} aria-label="Estado" className="h-11 rounded-lg border border-slate-300 bg-white px-3"><option value="">Todos los estados</option><option value="activo">Activos</option><option value="bloqueado">Bloqueados</option></select>
          <button type="submit" className="h-11 rounded-lg bg-marca font-semibold text-white sm:col-span-4" data-testid="filtrar-usuarios">Buscar</button>
        </form>
        <p className="text-sm text-slate-600" data-testid="total-usuarios">{total} resultado{total === 1 ? "" : "s"}</p>
        <ul className="space-y-2">
          {(filas ?? []).map((u) => (
            <li key={u.id}>
              <Link href={`/admin/usuarios/${u.id}`} data-testid={`usuario-${u.id}`} className="block rounded-xl border border-slate-200 bg-white p-3 hover:bg-slate-50">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{[u.nombre, u.apellido].filter(Boolean).join(" ") || "(sin nombre)"}</span>
                  {u.es_admin ? <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-800">Administración</span> : u.es_profesional ? <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">Profesional</span> : <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">Cliente</span>}
                  {u.estado === "bloqueado" ? <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Bloqueado</span> : null}
                </div>
                <p className="mt-1 break-all text-sm text-slate-600">{u.email}{u.telefono ? ` · ${u.telefono}` : ""}</p>
                <p className="text-xs text-slate-500">Registro: {fechaHora(u.creado_en)}</p>
              </Link>
            </li>
          ))}
        </ul>
        {!filas?.length ? <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">No encontramos personas con ese filtro.</p> : null}
        <nav className="flex items-center justify-between gap-2" aria-label="Páginas">
          {pagina > 1 ? <Link href={enlace(pagina - 1)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">← Anterior</Link> : <span />}
          <span className="text-sm text-slate-600">Página {pagina} de {paginas}</span>
          {pagina < paginas ? <Link href={enlace(pagina + 1)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold">Siguiente →</Link> : <span />}
        </nav>
      </main>
    </>
  );
}
