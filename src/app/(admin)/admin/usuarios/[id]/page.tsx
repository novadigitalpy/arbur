import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { uuid } from "@/lib/validacion/comunes";
import { formatoGs } from "@/lib/dinero";
import { fechaHora } from "@/lib/pedidos";
import { textoAccion } from "@/lib/validacion/admin";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { AccionConMotivo } from "@/components/admin/FormulariosPanel";

export const metadata = { title: "Usuario · Admin · Arburt" };

type Ficha = {
  id: string; nombre: string | null; apellido: string | null; telefono: string | null; email: string | null; estado: "activo" | "bloqueado"; es_admin: boolean; creado_en: string; mfa: boolean;
  profesional: { nombre_publico: string; slug: string; verificacion: string; calificacion: number; resenas: number; trabajos: number } | null;
  pedidos_como_cliente: number; pedidos_como_profesional: number; completados: number; reclamos: number; saldo_gs: number | null; retenido_gs: number | null;
};

export default async function FichaUsuario({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, `/admin/usuarios/${id}`);
  const { data, error } = await supabase.rpc("fn_ficha_usuario", { p_id: id });
  if (error || !data) notFound();
  const f = data as unknown as Ficha;
  const { data: hist } = await supabase.from("auditoria").select("id, accion, creado_en, despues").eq("entidad", "perfiles").eq("entidad_id", id).order("creado_en", { ascending: false }).limit(10);
  const yo = ctx.userId === id;
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin/usuarios" className="text-sm font-semibold text-marca hover:underline">← Usuarios</Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900" data-testid="ficha-nombre">{[f.nombre, f.apellido].filter(Boolean).join(" ") || "(sin nombre)"}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${f.estado === "bloqueado" ? "bg-red-100 text-red-800" : "bg-emerald-100 text-emerald-800"}`} data-testid="ficha-estado">{f.estado === "bloqueado" ? "Bloqueado" : "Activo"}</span>
          {f.es_admin ? <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">Administración</span> : null}
        </div>
        <Tarjeta titulo="Datos">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Correo" valor={<span className="break-all">{f.email}</span>} />
            <Dato etiqueta="Teléfono" valor={f.telefono ?? "—"} />
            <Dato etiqueta="Registro" valor={fechaHora(f.creado_en)} />
            <Dato etiqueta="Verificación en dos pasos" valor={f.mfa ? "Activa" : "No activada"} />
          </div>
        </Tarjeta>
        <Tarjeta titulo="Actividad">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Dato etiqueta="Pedidos como cliente" valor={f.pedidos_como_cliente} />
            <Dato etiqueta="Trabajos como profesional" valor={f.pedidos_como_profesional} />
            <Dato etiqueta="Completados" valor={f.completados} />
            <Dato etiqueta="Reclamos" valor={<span data-testid="ficha-reclamos">{f.reclamos}</span>} />
          </div>
          {f.profesional ? (
            <p className="mt-3 text-sm text-slate-700">Profesional: <Link className="font-semibold text-marca underline" href={`/profesional/${f.profesional.slug}`}>{f.profesional.nombre_publico}</Link> · {f.profesional.verificacion} · {Number(f.profesional.calificacion).toFixed(1)} ★ ({f.profesional.resenas}) · saldo {formatoGs(f.saldo_gs ?? 0)}, retenido {formatoGs(f.retenido_gs ?? 0)}.
              {" "}<Link className="underline" href={`/admin/billeteras/${f.id}`}>Ver billetera</Link></p>
          ) : null}
        </Tarjeta>
        {yo ? <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">Esta es tu propia cuenta: no podés bloquearte ni cambiar tu acceso. Tus códigos y sesiones están en <Link className="font-semibold text-marca underline" href="/admin/seguridad">Mi seguridad</Link>.</p> : (
          <Tarjeta titulo="Acciones">
            <div className="space-y-5">
              {f.es_admin ? <AccionConMotivo id={id} tipo="quitar_admin" etiqueta="Quitar acceso de administración" peligro /> : (
                <>
                  {f.estado === "bloqueado" ? <AccionConMotivo id={id} tipo="desbloquear" etiqueta="Desbloquear cuenta" /> : <AccionConMotivo id={id} tipo="bloquear" etiqueta="Bloquear cuenta" peligro />}
                  {f.estado === "activo" ? (
                    f.mfa ? <AccionConMotivo id={id} tipo="dar_admin" etiqueta="Dar acceso de administración" />
                      : <p className="text-sm text-slate-600">Para darle acceso de administración, primero tiene que activar la verificación en dos pasos desde su cuenta (/seguridad).</p>
                  ) : null}
                </>
              )}
            </div>
            <p className="mt-3 text-xs text-slate-500">Al bloquear, la persona pierde el acceso y la otra parte de cada trabajo activo recibe un aviso. Nada se cancela solo y la comisión retenida no se mueve.</p>
          </Tarjeta>
        )}
        <Tarjeta titulo="Últimos movimientos de administración sobre esta cuenta">
          {hist?.length ? <ul className="space-y-1 text-sm">{hist.map((h) => <li key={h.id} className="flex justify-between gap-3"><span>{textoAccion(h.accion)}{(h.despues as { motivo?: string } | null)?.motivo ? ` — ${(h.despues as { motivo?: string }).motivo}` : ""}</span><span className="text-slate-500">{fechaHora(h.creado_en)}</span></li>)}</ul> : <p className="text-sm text-slate-600">Sin movimientos.</p>}
        </Tarjeta>
      </main>
    </>
  );
}
