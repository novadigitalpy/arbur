import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioCuentas, FormularioFiscal } from "@/components/admin/FormulariosFinanzas";

export const metadata = { title: "Datos de cobro · Admin · Arburt" };

export default async function AdminCuentas() {
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, "/admin/cuentas");
  const { data } = await supabase.from("configuracion").select("clave, valor").in("clave", ["recarga_cuentas", "recarga_minima_gs", "recarga_maxima_gs", "recarga_montos_sugeridos_gs", "horas_meta_recarga", "datos_fiscales"]);
  const v = (k: string) => data?.find((c) => c.clave === k)?.valor;
  const cuentas = (Array.isArray(v("recarga_cuentas")) ? v("recarga_cuentas") : []) as { metodo: string; titular: string; cuenta: string; detalle: string; activo?: boolean }[];
  const fiscal = (v("datos_fiscales") ?? {}) as { razon_social?: string; ruc?: string; estado?: string };
  const pendientes = cuentas.some((c) => /COMPLETAR/i.test(`${c.titular} ${c.cuenta}`));
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin/recargas" className="text-sm font-semibold text-marca hover:underline">← Recargas</Link>
        <h1 className="text-2xl font-semibold text-slate-900">Datos de cobro</h1>
        {pendientes ? <p role="alert" className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"><b>Faltan completar los datos reales.</b> Mientras tanto los profesionales ven textos de ejemplo. Completalos antes de abrir la plataforma.</p> : null}
        <Tarjeta titulo="Dónde reciben tu plata los profesionales">
          <FormularioCuentas cuentas={cuentas} minima={Number(v("recarga_minima_gs") ?? 50000)} maxima={Number(v("recarga_maxima_gs") ?? 20000000)} sugeridos={(Array.isArray(v("recarga_montos_sugeridos_gs")) ? v("recarga_montos_sugeridos_gs") : [50000, 100000, 200000, 500000]) as number[]} horas={Number(v("horas_meta_recarga") ?? 24)} />
        </Tarjeta>
        <section id="fiscal">
          <Tarjeta titulo="Datos fiscales (próximamente)">
            <FormularioFiscal razonSocial={fiscal.razon_social ?? ""} ruc={fiscal.ruc ?? ""} estado={fiscal.estado ?? "pendiente"} />
          </Tarjeta>
        </section>
      </main>
    </>
  );
}
