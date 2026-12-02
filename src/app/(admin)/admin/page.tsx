import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { formatoGs } from "@/lib/dinero";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { ChequearAhora } from "@/components/admin/FormulariosOperacion";

export const metadata = { title: "Administración · Arburt" };

type Periodo = { creados: number; aceptados: number; cancelados: number; completados: number; gmv_gs: number; comision_gs: number };
type Tablero = {
  mes: Periodo; anterior: Periodo; profesionales_aprobados: number; profesionales_pendientes: number; profesionales_activos_30d: number;
  clientes_total: number; clientes_nuevos_mes: number; reclamos_abiertos: number; reclamos_horas_prom: number | null; recargas_pendientes: number;
  denuncias_abiertas: number; saldos_gs: number; retenido_gs: number; ciudades: { ciudad: string; pedidos: number }[];
};

function Variacion({ ahora, antes }: { ahora: number; antes: number }) {
  if (!antes) return <span className="text-xs text-slate-500">sin datos del mes anterior</span>;
  const pct = Math.round(((ahora - antes) / antes) * 100);
  return <span className={`text-xs font-semibold ${pct >= 0 ? "text-emerald-700" : "text-red-700"}`}>{pct >= 0 ? "▲" : "▼"} {Math.abs(pct)} % vs. mes anterior</span>;
}
const Cifra = ({ t, v, ahora, antes }: { t: string; v: React.ReactNode; ahora?: number; antes?: number }) => (
  <div className="rounded-xl bg-slate-50 px-4 py-3"><p className="text-xs text-slate-500">{t}</p><p className="text-xl font-bold text-slate-900">{v}</p>{ahora !== undefined && antes !== undefined ? <Variacion ahora={ahora} antes={antes} /> : null}</div>
);
const enlace = "inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-5 font-semibold text-slate-800 hover:bg-slate-50";

export default async function PanelAdmin() {
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/admin");
  if (!ctx.esAdmin) redirect("/cuenta");
  if (ctx.aal !== "aal2") redirect("/seguridad?next=/admin");

  const [{ data }, { data: salud }] = await Promise.all([supabase.rpc("fn_dashboard"), supabase.rpc("fn_estado_sistema")]);
  const t = data as unknown as Tablero | null;
  const [{ count: docs }] = await Promise.all([supabase.from("verificaciones").select("*", { count: "exact", head: true }).eq("estado", "pendiente")]);
  const conv = (p: Periodo) => (p.creados ? Math.round((p.aceptados / p.creados) * 100) : 0);

  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold text-slate-900">Administración</h1>
        {t ? (
          <>
            <Tarjeta titulo="Para atender hoy">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5" data-testid="pendientes">
                <Dato etiqueta="Profesionales" valor={t.profesionales_pendientes} />
                <Dato etiqueta="Documentos" valor={docs ?? 0} />
                <Dato etiqueta="Recargas" valor={t.recargas_pendientes} />
                <Dato etiqueta="Reclamos" valor={t.reclamos_abiertos} />
                <Dato etiqueta="Denuncias" valor={t.denuncias_abiertas} />
              </div>
            </Tarjeta>
            <Tarjeta titulo="Este mes">
              <div className="grid grid-cols-2 gap-3" data-testid="tablero-mes">
                <Cifra t="Pedidos creados" v={t.mes.creados} ahora={t.mes.creados} antes={t.anterior.creados} />
                <Cifra t="Trabajos completados" v={t.mes.completados} ahora={t.mes.completados} antes={t.anterior.completados} />
                <Cifra t="Valor de los trabajos (GMV)" v={formatoGs(t.mes.gmv_gs)} ahora={t.mes.gmv_gs} antes={t.anterior.gmv_gs} />
                <Cifra t="Comisiones cobradas" v={formatoGs(t.mes.comision_gs)} ahora={t.mes.comision_gs} antes={t.anterior.comision_gs} />
              </div>
            </Tarjeta>
            <Tarjeta titulo="Del pedido al trabajo (embudo del mes)">
              <ol className="space-y-2 text-sm" data-testid="embudo">
                {[["Pedidos creados", t.mes.creados], ["Aceptaron una cotización", t.mes.aceptados], ["Trabajos completados", t.mes.completados]].map(([n, v]) => (
                  <li key={String(n)} className="flex items-center gap-3"><span className="w-48 shrink-0 text-slate-700">{n}</span>
                    <span className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-marca" style={{ width: `${t.mes.creados ? Math.min(100, Math.round((Number(v) / t.mes.creados) * 100)) : 0}%` }} /></span>
                    <b className="w-8 text-right">{String(v)}</b></li>
                ))}
              </ol>
              <p className="mt-2 text-xs text-slate-500">Conversión a cotización aceptada: <b>{conv(t.mes)} %</b> (mes anterior: {conv(t.anterior)} %). Cancelados o vencidos este mes: {t.mes.cancelados}.</p>
            </Tarjeta>
            <Tarjeta titulo="Personas y dinero">
              <div className="grid grid-cols-2 gap-3">
                <Dato etiqueta="Profesionales aprobados" valor={t.profesionales_aprobados} />
                <Dato etiqueta="Activos en 30 días" valor={t.profesionales_activos_30d} />
                <Dato etiqueta="Clientes" valor={`${t.clientes_total} (+${t.clientes_nuevos_mes} este mes)`} />
                <Dato etiqueta="Respuesta a reclamos" valor={t.reclamos_horas_prom == null ? "—" : `${t.reclamos_horas_prom} h en promedio`} />
                <Dato etiqueta="Saldos de profesionales" valor={formatoGs(t.saldos_gs)} />
                <Dato etiqueta="Retenido en trabajos" valor={formatoGs(t.retenido_gs)} />
              </div>
              {t.ciudades.length ? <p className="mt-3 text-sm text-slate-700">Ciudades con más pedidos (30 días): {t.ciudades.map((c) => `${c.ciudad} (${c.pedidos})`).join(" · ")}</p> : null}
            </Tarjeta>
          </>
        ) : <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">No pudimos cargar el tablero. Probá de nuevo en unos minutos.</p>}

        <Tarjeta titulo="Salud del sistema">
          <ul className="space-y-1 text-sm" data-testid="salud-sistema">
            {(salud ?? []).map((c) => (
              <li key={c.clave} className="flex items-start gap-2"><span aria-hidden>{c.ok ? "✅" : "🔴"}</span><span className={c.ok ? "text-slate-700" : "font-semibold text-red-700"}>{({ libro: "Libro de movimientos", cola_avisos: "Cola de avisos", recargas: "Recargas a tiempo", reclamos: "Reclamos a tiempo" } as Record<string, string>)[c.clave] ?? c.clave}{c.ok ? "" : ` — ${c.detalle}`}</span></li>
            ))}
            {!salud?.length ? <li className="text-slate-600">Todavía no hay chequeos. Se hacen cada 15 minutos; podés correrlo ahora.</li> : null}
          </ul>
          <div className="mt-3"><ChequearAhora /></div>
        </Tarjeta>
        <Tarjeta titulo="Atender">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Link href="/admin/verificaciones" className={enlace}>Verificaciones</Link>
            <Link href="/admin/recargas" className={enlace}>Recargas</Link>
            <Link href="/admin/reclamos" data-testid="ir-reclamos" className={enlace}>Reclamos</Link>
            <Link href="/admin/resenas" data-testid="ir-resenas-admin" className={enlace}>Reseñas</Link>
          </div>
        </Tarjeta>
        <Tarjeta titulo="Gestionar">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Link href="/admin/usuarios" data-testid="ir-usuarios" className={enlace}>Usuarios</Link>
            <Link href="/admin/catalogo" data-testid="ir-catalogo" className={enlace}>Catálogo</Link>
            <Link href="/admin/billeteras" className={enlace}>Billeteras</Link>
            <Link href="/admin/finanzas" className={enlace}>Finanzas</Link>
            <Link href="/admin/planes" className={enlace}>Planes</Link>
            <Link href="/admin/comisiones" className={enlace}>Comisiones</Link>
            <Link href="/admin/cuentas" className={enlace}>Cuentas de cobro</Link>
            <Link href="/admin/invitaciones" className={enlace}>Invitaciones</Link>
          </div>
        </Tarjeta>
        <Tarjeta titulo="Comunicación y control">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <Link href="/admin/notificaciones" className={enlace}>Avisos</Link>
            <Link href="/admin/mensajes" className={enlace}>Mensajes</Link>
            <Link href="/admin/configuracion" className={enlace}>Parámetros</Link>
            <Link href="/admin/auditoria" data-testid="ir-auditoria" className={enlace}>Auditoría</Link>
            <Link href="/admin/equipo" data-testid="ir-equipo" className={enlace}>Equipo</Link>
            <Link href="/admin/privacidad" data-testid="ir-privacidad" className={enlace}>Privacidad</Link>
            <Link href="/admin/seguridad" data-testid="ir-seguridad" className={enlace}>Mi seguridad</Link>
          </div>
        </Tarjeta>
      </main>
    </>
  );
}
