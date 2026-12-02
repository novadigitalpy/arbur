import Link from "next/link";
import { FormularioRegistro } from "@/components/formularios/FormularioAuth";
import { Boton } from "@/components/ui/campos";
import { iniciarConGoogle } from "../acciones";
import { createClientePublico } from "@/lib/supabase/publico";

export const metadata = { title: "Crear cuenta · Arburt" };

export default async function RegistroPage({ searchParams }: { searchParams: Promise<{ tipo?: string; ref?: string }> }) {
  const { tipo, ref } = await searchParams;
  // Invitación de fundador: solo se muestra si el código existe y está vigente.
  const codigo = ref && /^[A-Fa-f0-9]{10}$/.test(ref) ? ref.toUpperCase() : null;
  const { data: inv } = codigo ? await createClientePublico().rpc("fn_validar_invitacion", { p_codigo: codigo }) : { data: null };
  const invitacion = inv?.[0] ?? null;
  const refValido = invitacion ? codigo! : undefined;
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-semibold text-slate-900">Creá tu cuenta</h1>
      {invitacion ? (
        <p className="rounded-xl border border-violet-200 bg-marca-tinte px-4 py-3 text-sm text-marca-oscuro">
          🎉 Te invitaron a ser <b>profesional fundador</b>{invitacion.categoria ? <> de {invitacion.categoria}</> : null}{invitacion.ciudad ? <> en {invitacion.ciudad}</> : null}.
        </p>
      ) : null}
      <FormularioRegistro tipoInicial={tipo === "profesional" || refValido ? "profesional" : "cliente"} refCodigo={refValido} />
      <form action={iniciarConGoogle}>
        {refValido ? <input type="hidden" name="next" value={`/pro?ref=${refValido}`} /> : null}
        <Boton type="submit" variante="secundario">Registrarme con Google</Boton>
      </form>
      <p className="text-center text-sm text-slate-600">
        ¿Ya tenés cuenta?{" "}
        <Link href="/login" className="font-medium text-marca hover:underline">Ingresá</Link>
      </p>
    </div>
  );
}
