import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export default async function Inicio() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col justify-center px-4 py-12">
      <p className="mb-2 text-sm font-semibold uppercase tracking-wide text-green-700">Servicios a domicilio en todo Paraguay</p>
      <h1 className="text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">Encontrá al profesional que necesitás, sin vueltas.</h1>
      <p className="mt-4 text-lg text-slate-600">Profesionales verificados, cotizaciones claras y trabajos con garantía de la plataforma.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        {user ? (
          <Link href="/cuenta" className="inline-flex h-12 items-center justify-center rounded-xl bg-green-600 px-6 font-semibold text-white hover:bg-green-700">Ir a mi cuenta</Link>
        ) : (
          <>
            <Link href="/registro" className="inline-flex h-12 items-center justify-center rounded-xl bg-green-600 px-6 font-semibold text-white hover:bg-green-700">Crear cuenta</Link>
            <Link href="/login" className="inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 px-6 font-semibold text-slate-800 hover:bg-slate-50">Ingresar</Link>
          </>
        )}
      </div>
    </main>
  );
}
