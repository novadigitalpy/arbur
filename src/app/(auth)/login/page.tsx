import Link from "next/link";
import { FormularioLogin } from "@/components/formularios/FormularioAuth";
import { Aviso, Boton } from "@/components/ui/campos";
import { iniciarConGoogle } from "../acciones";
import { destinoSeguro } from "@/lib/permisos";

export const metadata = { title: "Ingresar · Arburt" };

const ERRORES: Record<string, string> = {
  google: "Todavía no se puede ingresar con Google. Usá tu correo y contraseña.",
  callback: "El enlace venció o ya se usó. Pedí uno nuevo.",
  google_cancelado: "No se completó el ingreso con Google. Si cancelaste, podés intentarlo de nuevo.",
  google_fallo:
    "No pudimos completar el ingreso con Google en este momento. Probá de nuevo o ingresá con tu correo. Si sigue pasando, avisanos.",
  navegador:
    "El enlace se abrió en otro navegador o ventana distinta de donde empezaste. Volvé a empezar y abrilo todo en el mismo navegador (sin cambiar de perfil ni de ventana privada).",
  bloqueado: "Tu cuenta está bloqueada. Escribinos para ayudarte.",
  demasiados: "Hiciste muchos intentos seguidos. Esperá unos minutos y probá de nuevo.",
  inactividad: "Cerramos tu sesión por inactividad. Ingresá de nuevo.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const destino = destinoSeguro(next) ?? undefined;
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Ingresá a tu cuenta</h1>
      {error && ERRORES[error] ? <Aviso tipo="error">{ERRORES[error]}</Aviso> : null}
      <FormularioLogin next={destino} />
      <div className="relative text-center text-xs uppercase tracking-wide text-slate-400">
        <span className="bg-white px-2">o</span>
      </div>
      <form action={iniciarConGoogle}>
        <input type="hidden" name="next" value={destino ?? ""} />
        <Boton type="submit" variante="secundario">Continuar con Google</Boton>
      </form>
      <p className="text-center text-sm text-slate-600">
        ¿No tenés cuenta?{" "}
        <Link href="/registro" className="font-medium text-marca hover:underline">Creá una gratis</Link>
      </p>
    </div>
  );
}
