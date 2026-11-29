import Link from "next/link";
import { FormularioRecuperar } from "@/components/formularios/FormularioAuth";

export const metadata = { title: "Recuperar contraseña · Arburt" };

export default function RecuperarPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Recuperá tu contraseña</h1>
      <p className="text-sm text-slate-600">Ingresá tu correo y te mandamos un enlace para crear una nueva.</p>
      <FormularioRecuperar />
      <p className="text-center text-sm">
        <Link href="/login" className="font-medium text-green-700 hover:underline">Volver a ingresar</Link>
      </p>
    </div>
  );
}
