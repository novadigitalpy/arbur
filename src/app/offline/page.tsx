export const metadata = { title: "Sin conexión · Arburt", robots: { index: false } };

export default function SinConexion() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
      <p aria-hidden className="text-5xl">📡</p>
      <h1 className="text-2xl font-extrabold text-slate-900">Sin conexión</h1>
      <p className="text-slate-600">No hay internet en este momento. Revisá tu conexión y probá de nuevo: tus pedidos y mensajes siguen guardados.</p>
    </main>
  );
}
