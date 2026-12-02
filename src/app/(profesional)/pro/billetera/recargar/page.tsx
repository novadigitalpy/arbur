import Link from "next/link";
import { cargarPaginaPro } from "@/lib/pro/pagina";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioRecarga } from "@/components/billetera/FormularioRecarga";

export const metadata = { title: "Recargar saldo · Arburt" };

export default async function Recargar() {
  const { supabase, ctx } = await cargarPaginaPro("/pro/billetera/recargar");
  const { data: cfg } = await supabase.from("configuracion").select("clave, valor").in("clave", ["recarga_cuentas", "recarga_minima_gs", "recarga_maxima_gs", "recarga_montos_sugeridos_gs", "horas_meta_recarga"]);
  const v = (k: string) => cfg?.find((c) => c.clave === k)?.valor;
  const cuentas = ((Array.isArray(v("recarga_cuentas")) ? v("recarga_cuentas") : []) as { metodo: string; titular: string; cuenta: string; detalle: string; activo?: boolean }[]).filter((c) => c.activo !== false);
  const sugeridos = (Array.isArray(v("recarga_montos_sugeridos_gs")) ? v("recarga_montos_sugeridos_gs") : [50000, 100000, 200000]) as number[];
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
        <Link href="/pro/billetera" className="text-sm font-semibold text-marca hover:underline">← Mi billetera</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Recargar saldo</h1>
        <Tarjeta titulo="Cómo funciona">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
            <li>Elegí el monto y transferí a nuestra cuenta.</li>
            <li>Subí el comprobante y el número de operación.</li>
            <li>Lo revisamos y se acredita en tu billetera.</li>
          </ol>
        </Tarjeta>
        {cuentas.length ? (
          <Tarjeta titulo="Tu recarga">
            <FormularioRecarga cuentas={cuentas} minimo={Number(v("recarga_minima_gs") ?? 50000)} maximo={Number(v("recarga_maxima_gs") ?? 20000000)} sugeridos={sugeridos} horasMeta={Number(v("horas_meta_recarga") ?? 24)} />
          </Tarjeta>
        ) : <p role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">Las recargas todavía no están habilitadas. Escribinos para ayudarte.</p>}
      </main>
    </>
  );
}
