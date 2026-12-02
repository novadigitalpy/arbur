import Link from "next/link";
import { cargarPaginaPro } from "@/lib/pro/pagina";
import { formatoGs } from "@/lib/dinero";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { BotonPlan } from "@/components/billetera/BotonPlan";

export const metadata = { title: "Planes y destacados · Arburt" };

type Beneficios = { destacado?: boolean; etiqueta?: string; insignia?: boolean; fotos_extra?: number; prioridad_avisos?: boolean };

export default async function Planes() {
  const { supabase, ctx, resumen } = await cargarPaginaPro("/pro/planes");
  const [{ data: planes }, { data: b }, { data: subs }] = await Promise.all([
    supabase.from("planes").select("id, nombre, precio_gs, duracion_dias, beneficios").eq("activo", true).order("precio_gs"),
    supabase.from("billeteras").select("saldo_gs").eq("profesional_id", ctx.userId).maybeSingle(),
    supabase.from("suscripciones").select("hasta, planes(nombre)").eq("profesional_id", ctx.userId).eq("estado", "activa").gt("hasta", new Date().toISOString()).order("hasta", { ascending: false }),
  ]);
  const saldo = b?.saldo_gs ?? 0;
  const vigente = subs?.[0];
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/pro/billetera" className="text-sm font-semibold text-marca hover:underline">← Mi billetera</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Planes y destacados</h1>
        {vigente ? <p role="status" className="rounded-xl border border-violet-200 bg-marca-tinte px-4 py-3 text-sm text-marca-oscuro" data-testid="plan-vigente">Tenés el plan <b>{vigente.planes?.nombre}</b> hasta el <b>{new Date(vigente.hasta).toLocaleDateString("es-PY")}</b>. Si comprás otro, se suma al final.</p> : null}
        {resumen.estado !== "aprobado" ? <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Los planes se pueden comprar cuando tu perfil esté verificado.</p> : null}
        <p className="text-sm text-slate-600">Tu saldo: <b>{formatoGs(saldo)}</b>. Los planes se pagan con tu saldo y no se renuevan solos: te avisamos 3 días antes de que venzan.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(planes ?? []).map((p) => {
            const be = (p.beneficios ?? {}) as Beneficios;
            return (
              <Tarjeta key={p.id} titulo={p.nombre}>
                <p className="text-2xl font-extrabold text-slate-900">{formatoGs(p.precio_gs)} <span className="text-sm font-normal text-slate-500">/ {p.duracion_dias} días</span></p>
                <ul className="my-3 space-y-1 text-sm text-slate-700">
                  {be.destacado ? <li>⭐ Aparecés primero en las búsquedas, con la etiqueta “{be.etiqueta ?? p.nombre}”</li> : null}
                  {be.insignia ? <li>🏅 Insignia en tu perfil</li> : null}
                  {be.prioridad_avisos ? <li>⚡ Recibís primero los avisos de pedidos nuevos</li> : null}
                  {be.fotos_extra ? <li>📷 Más fotos para mostrar tu trabajo</li> : null}
                </ul>
                {resumen.estado === "aprobado" ? <BotonPlan planId={p.id} nombre={p.nombre} precio={p.precio_gs} dias={p.duracion_dias} saldo={saldo} /> : null}
              </Tarjeta>
            );
          })}
        </div>
      </main>
    </>
  );
}
