"use client";

import { useActionState } from "react";
import { Aviso, Boton, Campo } from "@/components/ui/campos";
import { crearPerfilProfesional } from "@/app/(profesional)/pro/acciones";

export function FormularioCrearPro({ sugerido, refCodigo }: { sugerido: string; refCodigo?: string }) {
  const [estado, accion, pendiente] = useActionState(crearPerfilProfesional, undefined);
  return (
    <form action={accion} className="space-y-4" noValidate>
      {estado?.error ? <Aviso tipo="error">{estado.error}</Aviso> : null}
      {refCodigo ? <input type="hidden" name="ref" value={refCodigo} /> : null}
      <Campo etiqueta="Nombre con el que te van a ver los clientes" name="nombre_publico" defaultValue={sugerido} errores={estado?.campos?.nombre_publico} required />
      <Boton type="submit" disabled={pendiente}>{pendiente ? "Creando…" : "Crear mi perfil profesional"}</Boton>
    </form>
  );
}
