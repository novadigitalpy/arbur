import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type Rol = "admin" | "profesional" | "cliente";

export type Contexto = {
  userId: string;
  email: string | undefined;
  nombre: string | null;
  telefono: string | null;
  esAdmin: boolean;
  esProfesional: boolean;
  /** Nivel de autenticación de la sesión: 'aal2' = pasó MFA (obligatorio para admin). */
  aal: "aal1" | "aal2";
  estadoCuenta: "activo" | "bloqueado";
};

/** Lee la sesión y los roles del usuario. Devuelve null si no hay sesión. */
export async function obtenerContexto(supabase: SupabaseClient<Database>): Promise<Contexto | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const [{ data: perfil }, { data: pro }, { data: aal }] = await Promise.all([
    supabase.from("perfiles").select("nombre, telefono, es_admin, estado").eq("id", user.id).maybeSingle(),
    supabase.from("profesionales").select("perfil_id").eq("perfil_id", user.id).maybeSingle(),
    supabase.auth.mfa.getAuthenticatorAssuranceLevel(),
  ]);

  return {
    userId: user.id,
    email: user.email,
    nombre: perfil?.nombre ?? null,
    telefono: perfil?.telefono ?? null,
    esAdmin: perfil?.es_admin ?? false,
    esProfesional: !!pro,
    aal: aal?.currentLevel === "aal2" ? "aal2" : "aal1",
    estadoCuenta: perfil?.estado ?? "activo",
  };
}

/** Panel al que corresponde ir según el rol (admin con MFA > profesional > cliente). */
export function panelPorRol(c: Pick<Contexto, "esAdmin" | "esProfesional" | "aal">): string {
  if (c.esAdmin) return c.aal === "aal2" ? "/admin" : "/seguridad";
  if (c.esProfesional) return "/pro";
  return "/cliente";
}

/** Exige sesión en una página del servidor. La seguridad real igual está en RLS: esto es experiencia de usuario. */
export async function exigirSesion(supabase: SupabaseClient<Database>, destino: string): Promise<Contexto> {
  const ctx = await obtenerContexto(supabase);
  if (!ctx) redirect(`/login?next=${encodeURIComponent(destino)}`);
  if (ctx.estadoCuenta === "bloqueado") redirect("/login?error=bloqueado");
  return ctx;
}

/** Evita redirecciones abiertas: solo rutas internas. */
export function destinoSeguro(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return null;
  return next;
}

/** Para pantallas de administración: exige sesión, rol admin y MFA (aal2). La seguridad real está en RLS/funciones. */
export async function exigirAdmin(supabase: SupabaseClient<Database>, destino: string): Promise<Contexto> {
  const ctx = await exigirSesion(supabase, destino);
  if (!ctx.esAdmin) redirect("/cuenta");
  if (ctx.aal !== "aal2") redirect(`/seguridad?next=${encodeURIComponent(destino)}`);
  return ctx;
}
