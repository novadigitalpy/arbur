import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { formatoGs } from "@/lib/dinero";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioCrearPro } from "@/components/formularios/FormularioCrearPro";

export const metadata = { title: "Panel profesional · Arburt" };

// Las pantallas /professional/* son del esquema ANTERIOR (tablas inglesas) y no existen en arbur-dev.
// Solo se enlazan si se activa explícitamente (p. ej. en el entorno que todavía tiene esas tablas). Se rehacen en M3.
const MOSTRAR_LEGACY = process.env.NEXT_PUBLIC_MOSTRAR_LEGACY === "1";

const ESTADOS: Record<string, { texto: string; clase: string; ayuda: string }> = {
  pendiente: { texto: "Pendiente de verificación", clase: "bg-amber-100 text-amber-800", ayuda: "Subí tu cédula y antecedentes para que podamos verificarte." },
  en_revision: { texto: "En revisión", clase: "bg-blue-100 text-blue-800", ayuda: "Estamos revisando tus documentos." },
  aprobado: { texto: "Verificado", clase: "bg-green-100 text-green-800", ayuda: "Ya aparecés en las búsquedas y podés cotizar." },
  rechazado: { texto: "Rechazado", clase: "bg-red-100 text-red-800", ayuda: "Revisá el motivo y volvé a enviar tus documentos." },
  suspendido: { texto: "Suspendido", clase: "bg-slate-200 text-slate-700", ayuda: "Contactanos para resolverlo." },
};

export default async function PanelProfesional() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/pro");

  if (!ctx.esProfesional) {
    return (
      <>
        <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
        <main className="mx-auto max-w-md space-y-4 px-4 py-6">
          <Tarjeta titulo="Ofrecé tus servicios en Arburt">
            <p className="mb-4 text-sm text-slate-600">Recibí pedidos de clientes de tu zona. Primero creamos tu perfil y después lo verificamos.</p>
            <FormularioCrearPro sugerido={ctx.nombre ?? ""} />
          </Tarjeta>
        </main>
      </>
    );
  }

  // RLS: cada consulta devuelve solo lo propio.
  const [{ data: pro }, { data: billetera }] = await Promise.all([
    supabase.from("profesionales").select("nombre_publico, estado_verificacion, destacado_hasta, trabajos_completados").eq("perfil_id", ctx.userId).single(),
    supabase.from("billeteras").select("saldo_gs, retenido_gs").eq("profesional_id", ctx.userId).single(),
  ]);
  const estado = ESTADOS[pro?.estado_verificacion ?? "pendiente"]!;

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">{pro?.nombre_publico}</h1>
          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${estado.clase}`}>{estado.texto}</span>
        </div>
        <p className="text-sm text-slate-600">{estado.ayuda}</p>

        <Tarjeta titulo="Tu billetera">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Disponible" valor={formatoGs(billetera?.saldo_gs ?? 0)} />
            <Dato etiqueta="Retenido" valor={formatoGs(billetera?.retenido_gs ?? 0)} />
          </div>
          <p className="mt-3 text-xs text-slate-500">
            El saldo retenido es la comisión de trabajos aceptados que todavía no terminaron. Se cobra al completarse o se libera si se cancela.
          </p>
        </Tarjeta>

        <Tarjeta titulo="Tus servicios">
          {MOSTRAR_LEGACY ? (
            <>
              <p className="mb-3 text-sm text-slate-600">Gestioná tus servicios y tu perfil con la versión actual mientras terminamos la nueva.</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Link href="/professional/services" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Mis servicios</Link>
                <Link href="/professional/profile" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50">Mi perfil</Link>
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-600">
              Estamos rehaciendo la carga de servicios, precios, zonas de trabajo y fotos. Muy pronto vas a poder completarlos desde acá.
            </p>
          )}
        </Tarjeta>
      </main>
    </>
  );
}
