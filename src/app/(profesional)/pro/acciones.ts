"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { mensajeDeError } from "@/lib/errores";
import { erroresDeCampos } from "@/lib/validacion/comunes";

export type EstadoPro = { error?: string; campos?: Record<string, string[] | undefined> } | undefined;

const crearSchema = z.object({
  nombre_publico: z.string().trim().min(2, "Ingresá tu nombre o el de tu negocio.").max(80),
});

/** Crea el perfil profesional del usuario. Nace 'pendiente': un admin lo verifica. */
export async function crearPerfilProfesional(_: EstadoPro, fd: FormData): Promise<EstadoPro> {
  const parsed = crearSchema.safeParse({ nombre_publico: fd.get("nombre_publico") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/pro");

  const { error } = await supabase.from("profesionales").insert({
    perfil_id: user.id,
    nombre_publico: parsed.data.nombre_publico,
  });
  if (error && error.code !== "23505") {
    console.error("[pro] crear perfil falló:", error.message);
    return { error: mensajeDeError(error) };
  }
  redirect("/pro");
}
