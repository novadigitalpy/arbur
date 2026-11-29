import Link from "next/link";
import { FormularioRegistro } from "@/components/formularios/FormularioAuth";
import { Boton } from "@/components/ui/campos";
import { iniciarConGoogle } from "../acciones";

export const metadata = { title: "Crear cuenta · Arburt" };

export default async function RegistroPage({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Creá tu cuenta</h1>
      <FormularioRegistro tipoInicial={tipo === "profesional" ? "profesional" : "cliente"} />
      <form action={iniciarConGoogle}>
        <Boton type="submit" variante="secundario">Registrarme con Google</Boton>
      </form>
      <p className="text-center text-sm text-slate-600">
        ¿Ya tenés cuenta?{" "}
        <Link href="/login" className="font-medium text-green-700 hover:underline">Ingresá</Link>
      </p>
    </div>
  );
}
