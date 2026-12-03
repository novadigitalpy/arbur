"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui/campos";
import { CampoCaptcha } from "./CampoCaptcha";
import {
  cambiarPassword,
  iniciarSesion,
  recuperarPassword,
  registrarse,
  type EstadoForm,
} from "@/app/(auth)/acciones";

function Mensajes({ estado }: { estado: EstadoForm }) {
  return (
    <>
      {estado?.error ? <Aviso tipo="error">{estado.error}</Aviso> : null}
      {estado?.exito ? <Aviso tipo="exito">{estado.exito}</Aviso> : null}
    </>
  );
}

export function FormularioLogin({ next }: { next?: string }) {
  const [estado, accion, pendiente] = useActionState(iniciarSesion, undefined);
  return (
    <form action={accion} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next ?? ""} />
      <Mensajes estado={estado} />
      <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" inputMode="email" defaultValue={estado?.valores?.email} errores={estado?.campos?.email} required />
      <Campo etiqueta="Contraseña" name="password" type="password" autoComplete="current-password" errores={estado?.campos?.password} required />
      <Boton type="submit" disabled={pendiente}>{pendiente ? "Ingresando…" : "Ingresar"}</Boton>
      <p className="text-center text-sm">
        <Link href="/recuperar" className="font-medium text-marca hover:underline">¿Olvidaste tu contraseña?</Link>
      </p>
    </form>
  );
}

export function FormularioRegistro({ tipoInicial, refCodigo }: { tipoInicial: "cliente" | "profesional"; refCodigo?: string }) {
  const [estado, accion, pendiente] = useActionState(registrarse, undefined);
  return (
    <form action={accion} className="space-y-4" noValidate>
      <Mensajes estado={estado} />
      {refCodigo ? <input type="hidden" name="ref" value={refCodigo} /> : null}
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="mb-1.5 text-sm font-medium text-slate-700">¿Qué querés hacer?</legend>
        {(
          [
            ["cliente", "Contratar servicios"],
            ["profesional", "Ofrecer mis servicios"],
          ] as const
        ).map(([valor, texto]) => (
          <label key={valor} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-medium text-slate-800 has-[:checked]:border-marca has-[:checked]:bg-marca-tinte has-[:checked]:text-marca-oscuro">
            <input type="radio" name="tipo" value={valor} defaultChecked={(estado?.valores?.tipo ?? tipoInicial) === valor} className="sr-only" />
            {texto}
          </label>
        ))}
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Campo etiqueta="Nombre" name="nombre" autoComplete="given-name" defaultValue={estado?.valores?.nombre} errores={estado?.campos?.nombre} required />
        <Campo etiqueta="Apellido" name="apellido" autoComplete="family-name" defaultValue={estado?.valores?.apellido} errores={estado?.campos?.apellido} required />
      </div>
      <Campo etiqueta="Celular (WhatsApp)" name="telefono" type="tel" inputMode="tel" autoComplete="tel" placeholder="0981 123 456" defaultValue={estado?.valores?.telefono} errores={estado?.campos?.telefono} required />
      <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" inputMode="email" defaultValue={estado?.valores?.email} errores={estado?.campos?.email} required />
      <Campo etiqueta="Contraseña (mínimo 8 caracteres)" name="password" type="password" autoComplete="new-password" errores={estado?.campos?.password} required />
      <CampoCaptcha />
      <Boton type="submit" disabled={pendiente}>{pendiente ? "Creando tu cuenta…" : "Crear mi cuenta"}</Boton>
      <p className="text-center text-xs text-slate-500">
        Al crear tu cuenta aceptás los términos del servicio. Arburt conecta clientes con profesionales; no emplea a los profesionales.
      </p>
    </form>
  );
}

export function FormularioRecuperar() {
  const [estado, accion, pendiente] = useActionState(recuperarPassword, undefined);
  return (
    <form action={accion} className="space-y-4" noValidate>
      <Mensajes estado={estado} />
      <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" inputMode="email" defaultValue={estado?.valores?.email} errores={estado?.campos?.email} required />
      <CampoCaptcha />
      <Boton type="submit" disabled={pendiente}>{pendiente ? "Enviando…" : "Enviar enlace"}</Boton>
    </form>
  );
}

export function FormularioNuevaPassword() {
  const [estado, accion, pendiente] = useActionState(cambiarPassword, undefined);
  return (
    <form action={accion} className="space-y-4" noValidate>
      <Mensajes estado={estado} />
      <Campo etiqueta="Contraseña nueva (mínimo 8 caracteres)" name="password" type="password" autoComplete="new-password" errores={estado?.campos?.password} required />
      <Boton type="submit" disabled={pendiente}>{pendiente ? "Guardando…" : "Guardar contraseña"}</Boton>
    </form>
  );
}
