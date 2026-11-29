import Link from "next/link";

export const metadata = { title: "Página no encontrada · Arburt" };

export default function NoEncontrada() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 text-center">
      <p className="text-5xl font-bold text-green-700">404</p>
      <h1 className="mt-3 text-xl font-semibold text-slate-900">No encontramos esa página</h1>
      <p className="mt-2 text-sm text-slate-600">Revisá que la dirección esté bien escrita o volvé al inicio.</p>
      <Link href="/" className="mt-6 inline-flex h-12 items-center rounded-xl bg-green-600 px-6 font-semibold text-white hover:bg-green-700">
        Ir al inicio
      </Link>
    </main>
  );
}
