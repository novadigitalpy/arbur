import { createClient } from "@/lib/supabase/server";
import { destinoSeguro, exigirSesion } from "@/lib/permisos";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioTelefono } from "@/components/formularios/FormulariosCliente";

export const metadata = { title: "Un último dato · Arburt", robots: { index: false } };

export default async function CompletarPerfil({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, "/completar-perfil");
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Mi cuenta" />
      <main className="mx-auto max-w-md space-y-4 px-4 py-6">
        <Tarjeta titulo="Un último dato">
          <p className="mb-4 text-sm text-slate-600">Necesitamos tu teléfono para coordinar los trabajos. Solo se comparte con el profesional cuando aceptás una cotización.</p>
          <FormularioTelefono next={destinoSeguro(next) ?? "/cuenta"} />
        </Tarjeta>
      </main>
    </>
  );
}
