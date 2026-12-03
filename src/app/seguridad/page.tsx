import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { destinoSeguro, exigirSesion, panelPorRol } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { ActivarMfa, RecuperarMfa, VerificarMfa } from "@/components/seguridad/Mfa";

export const metadata = { title: "Seguridad de la cuenta · Arburt" };

export default async function Seguridad({ searchParams }: { searchParams: Promise<{ next?: string; reiniciada?: string }> }) {
  const { next, reiniciada } = await searchParams;
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/seguridad");
  const { data: factores } = await supabase.auth.mfa.listFactors();
  const verificado = factores?.totp?.find((f) => f.status === "verified");
  // Un administrador siempre termina en el panel; el resto vuelve a donde estaba.
  const destino = destinoSeguro(next) ?? (ctx.esAdmin ? "/admin" : panelPorRol({ ...ctx, aal: "aal2" }));
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta={ctx.esAdmin ? "Admin" : "Mi cuenta"} />
      <main className="mx-auto max-w-md space-y-4 px-4 py-6">
        <h1 className="text-2xl font-semibold text-slate-900">Verificación en dos pasos</h1>
        {reiniciada ? <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" data-testid="mfa-reiniciada">Reiniciamos tu verificación. Registrá la app de nuevo y generá códigos de respaldo nuevos.</p> : null}
        {ctx.aal === "aal2" && verificado ? (
          <Tarjeta titulo="Está activa">
            <p className="text-sm text-slate-700" data-testid="mfa-activa">Tu cuenta está protegida con una app autenticadora.</p>
            <Link href={destino} className="mt-3 inline-flex h-12 w-full items-center justify-center rounded-xl bg-marca font-semibold text-white hover:bg-marca-oscuro">Continuar</Link>
            {ctx.esAdmin ? <Link href="/admin/seguridad" className="mt-2 inline-flex h-12 w-full items-center justify-center rounded-xl border border-slate-300 font-semibold text-slate-800 hover:bg-slate-50">Códigos de respaldo y sesiones</Link> : null}
          </Tarjeta>
        ) : verificado ? (
          <>
            <Tarjeta titulo="Confirmá que sos vos"><VerificarMfa factorId={verificado.id} destino={destino} /></Tarjeta>
            {ctx.esAdmin ? (
              <Tarjeta titulo="¿Perdiste el celular?">
                <p className="mb-3 text-sm text-slate-600">Usá uno de los códigos de respaldo que guardaste. Se reinicia la verificación y la configurás de nuevo.</p>
                <RecuperarMfa />
              </Tarjeta>
            ) : null}
          </>
        ) : (
          <Tarjeta titulo={ctx.esAdmin ? "Activala para entrar al panel" : "Protegé tu cuenta"}><ActivarMfa destino={destino} /></Tarjeta>
        )}
        <Tarjeta titulo="Sesiones">
          <p className="mb-3 text-sm text-slate-600">“Salir” cierra la sesión solo en este dispositivo. Si usaste una computadora ajena o sospechás de tu cuenta, cerrala en todos.</p>
          <form action="/auth/salir" method="post">
            <input type="hidden" name="todos" value="1" />
            <button type="submit" data-testid="cerrar-todas" className="h-12 w-full rounded-xl border border-slate-300 font-semibold text-slate-800 hover:bg-slate-50">Cerrar sesión en todos los dispositivos</button>
          </form>
        </Tarjeta>
      </main>
    </>
  );
}
