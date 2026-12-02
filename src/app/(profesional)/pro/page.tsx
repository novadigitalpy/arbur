import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { formatoGs } from "@/lib/dinero";
import { cargarResumenPro } from "@/lib/pro/estado";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { Notificaciones } from "@/components/ui/Notificaciones";
import { FormularioCrearPro } from "@/components/formularios/FormularioCrearPro";

export const metadata = { title: "Panel profesional · Arburt" };

const ESTADOS: Record<string, { texto: string; clase: string; ayuda: string }> = {
  pendiente: { texto: "Perfil incompleto", clase: "bg-amber-100 text-amber-800", ayuda: "Completá los pasos y enviá tu perfil para que lo verifiquemos." },
  en_revision: { texto: "En revisión", clase: "bg-blue-100 text-blue-800", ayuda: "Estamos revisando tus documentos. Te avisamos apenas terminemos (normalmente en 24 horas)." },
  aprobado: { texto: "Verificado", clase: "bg-green-100 text-green-800", ayuda: "Ya aparecés en las búsquedas de Arburt." },
  rechazado: { texto: "Necesita correcciones", clase: "bg-red-100 text-red-800", ayuda: "Revisá el motivo, corregí y volvé a enviar." },
  suspendido: { texto: "Suspendido", clase: "bg-slate-200 text-slate-700", ayuda: "Escribinos para resolverlo." },
};

export default async function PanelProfesional({ searchParams }: { searchParams: Promise<{ ref?: string }> }) {
  const { ref } = await searchParams;
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/pro");
  const resumen = ctx.esProfesional ? await cargarResumenPro(supabase, ctx.userId) : null;

  if (!resumen) {
    const refValido = ref && /^[A-Fa-f0-9]{10}$/.test(ref) ? ref.toUpperCase() : undefined;
    return (
      <>
        <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
        <main className="mx-auto max-w-md space-y-4 px-4 py-6">
          <Tarjeta titulo="Ofrecé tus servicios en Arburt">
            <p className="mb-4 text-sm text-slate-600">Recibí pedidos de clientes de tu zona. Primero creamos tu perfil y después lo verificamos.</p>
            <FormularioCrearPro sugerido={ctx.nombre ?? ""} refCodigo={refValido} />
          </Tarjeta>
        </main>
      </>
    );
  }

  const { data: billetera } = await supabase.from("billeteras").select("saldo_gs, retenido_gs").eq("profesional_id", ctx.userId).single();
  const estado = ESTADOS[resumen.estado]!;
  const siguiente = resumen.pasos.find((p) => !p.hecho && p.obligatorio);

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">{resumen.nombrePublico}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${estado.clase}`}>{estado.texto}</span>
          {resumen.fundador ? <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-semibold text-violet-800">⭐ Fundador</span> : null}
        </div>
        <p className="text-sm text-slate-600">{estado.ayuda}</p>
        {resumen.estado === "rechazado" && resumen.motivoRechazo ? (
          <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><b>Motivo:</b> {resumen.motivoRechazo}</p>
        ) : null}

        <Notificaciones supabase={supabase} />

        {resumen.estado === "aprobado" || resumen.estado === "suspendido" ? null : (
          <Tarjeta titulo="Completá tu perfil">
            <ol className="space-y-2">
              {resumen.pasos.map((p) => (
                <li key={p.clave}>
                  <Link href={p.ruta} className="flex min-h-12 items-center justify-between rounded-xl border border-slate-200 px-4 hover:bg-slate-50">
                    <span className="flex items-center gap-3 text-base font-medium text-slate-900">
                      <span aria-hidden className={`grid h-7 w-7 place-items-center rounded-full text-sm font-bold ${p.hecho ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{p.hecho ? "✔" : "•"}</span>
                      {p.titulo}{p.obligatorio ? "" : " (opcional)"}
                    </span>
                    <span className="text-sm font-semibold text-marca">{p.hecho ? "Editar" : "Completar"}</span>
                  </Link>
                </li>
              ))}
            </ol>
            {siguiente ? (
              <Link href={siguiente.ruta} className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Continuar: {siguiente.titulo}</Link>
            ) : resumen.estado === "pendiente" || resumen.estado === "rechazado" ? (
              <Link href="/pro/verificacion" className="mt-4 inline-flex h-12 w-full items-center justify-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Enviar para revisión</Link>
            ) : null}
          </Tarjeta>
        )}

        {resumen.estado === "aprobado" ? (
          <Tarjeta titulo="Tu perfil público">
            <p className="mb-3 text-sm text-slate-600">Así te ven los clientes. Podés seguir editando tus datos, servicios, zonas y fotos.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link href={`/profesional/${resumen.slug}`} className="inline-flex h-12 items-center justify-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Ver mi perfil público</Link>
              {resumen.pasos.filter((p) => p.clave !== "verificacion").map((p) => (
                <Link key={p.clave} href={p.ruta} className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">{p.titulo}</Link>
              ))}
            </div>
          </Tarjeta>
        ) : null}

        {resumen.estado === "aprobado" ? (
          <Link href="/pro/pedidos" className="flex min-h-14 items-center justify-between rounded-2xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">
            <span>Pedidos y trabajos</span><span aria-hidden>→</span>
          </Link>
        ) : null}

        <Tarjeta titulo="Tu billetera">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Disponible" valor={formatoGs(billetera?.saldo_gs ?? 0)} />
            <Dato etiqueta="Retenido" valor={formatoGs(billetera?.retenido_gs ?? 0)} />
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <Link href="/pro/billetera/recargar" className="inline-flex h-12 items-center justify-center rounded-xl bg-marca px-5 font-semibold text-white hover:bg-marca-oscuro">Recargar saldo</Link>
            <Link href="/pro/billetera" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Ver movimientos</Link>
            <Link href="/pro/planes" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Planes</Link>
            <Link href="/pro/resenas" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50" data-testid="ir-resenas">Mis reseñas</Link>
          </div>
          <p className="mt-3 text-xs text-slate-500">El saldo retenido es la comisión de trabajos aceptados que todavía no terminaron. Se cobra al completarse o se libera si se cancela.</p>
        </Tarjeta>
        <p className="pt-2 text-center text-xs text-slate-500"><Link href="/cuenta/privacidad" className="underline" data-testid="ir-privacidad">Mis datos y privacidad</Link></p>
      </main>
    </>
  );
}
