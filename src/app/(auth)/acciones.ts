"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { destinoSeguro } from "@/lib/permisos";
import { loginSchema, nuevaPasswordSchema, recuperarSchema, registroSchema } from "@/lib/validacion/auth";
import { erroresDeCampos } from "@/lib/validacion/comunes";
import { MENSAJE_DEMASIADOS_INTENTOS, anotarFallo, fallosAgotados, ipActual, topePorIdentificador, topePorIp } from "@/lib/limite-peticion";
import { topes } from "@/lib/limite";
import { MENSAJE_CAPTCHA, captchaValido } from "@/lib/captcha";
import { MENSAJE_PASSWORD_FILTRADA, contrasenaFiltrada } from "@/lib/validacion/password-filtrada";

export type EstadoForm =
  | {
      error?: string;
      exito?: string;
      campos?: Record<string, string[] | undefined>;
      /** Lo que escribió la persona (nunca la contraseña), para no hacerle tipear todo de nuevo. */
      valores?: Record<string, string>;
    }
  | undefined;

function valoresDe(fd: FormData, claves: string[]): Record<string, string> {
  return Object.fromEntries(claves.map((k) => [k, String(fd.get(k) ?? "")]));
}

async function urlSitio(): Promise<string> {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function iniciarSesion(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const parsed = loginSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error), valores: valoresDe(fd, ["email"]) };

  const T = topes();
  // Por IP se cuenta todo intento; por correo SOLO los fallos (un ingreso correcto no gasta el límite de la cuenta).
  if (!(await topePorIp("login", T.login)).permitido || fallosAgotados("login_email", parsed.data.email, T.login_email)) return { error: MENSAJE_DEMASIADOS_INTENTOS, valores: valoresDe(fd, ["email"]) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    console.error("[auth] login falló:", error.message);
    anotarFallo("login_email", parsed.data.email, T.login_email);
    return { error: "Correo o contraseña incorrectos.", valores: valoresDe(fd, ["email"]) };
  }
  redirect(destinoSeguro(String(fd.get("next") ?? "")) ?? "/cuenta");
}

export async function registrarse(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const parsed = registroSchema.safeParse({
    nombre: fd.get("nombre"),
    apellido: fd.get("apellido"),
    telefono: fd.get("telefono"),
    email: fd.get("email"),
    password: fd.get("password"),
  });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error), valores: valoresDe(fd, ["tipo", "nombre", "apellido", "telefono", "email"]) };

  const valoresReg = valoresDe(fd, ["tipo", "nombre", "apellido", "telefono", "email"]);
  if (!(await topePorIp("registro", topes().registro)).permitido) return { error: MENSAJE_DEMASIADOS_INTENTOS, valores: valoresReg };
  if (!(await captchaValido(String(fd.get("cf-turnstile-response") ?? "") || null, await ipActual()))) return { error: MENSAJE_CAPTCHA, valores: valoresReg };
  if ((await contrasenaFiltrada(parsed.data.password)) === true) return { campos: { password: [MENSAJE_PASSWORD_FILTRADA] }, valores: valoresReg };
  const quierePro = fd.get("tipo") === "profesional";
  // Invitación de fundador: solo con formato válido (se canjea al crear el perfil profesional).
  const ref = /^[A-Fa-f0-9]{10}$/.test(String(fd.get("ref") ?? "")) ? String(fd.get("ref")).toUpperCase() : null;
  const destinoPro = ref ? `/pro?ref=${ref}` : "/pro";
  const supabase = await createClient();
  const { nombre, apellido, telefono, email, password } = parsed.data;
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      // El trigger de alta toma SOLO nombre/apellido/telefono. Roles y permisos nunca salen de acá.
      data: { nombre, apellido, telefono },
      emailRedirectTo: `${await urlSitio()}/auth/callback?next=${encodeURIComponent(quierePro ? destinoPro : "/cuenta")}`,
    },
  });
  if (error) {
    console.error("[auth] registro falló:", error.message);
    if (/already|registered/i.test(error.message)) return { error: "Ese correo ya tiene una cuenta. Probá iniciar sesión.", valores: valoresDe(fd, ["tipo", "nombre", "apellido", "telefono", "email"]) };
    if (/password|weak|pwned|leaked/i.test(error.message))
      return { error: "Esa contraseña es muy débil o fue filtrada. Elegí otra.", valores: valoresDe(fd, ["tipo", "nombre", "apellido", "telefono", "email"]) };
    return { error: "No pudimos crear tu cuenta. Probá de nuevo en unos minutos.", valores: valoresDe(fd, ["tipo", "nombre", "apellido", "telefono", "email"]) };
  }
  if (data.session) redirect(quierePro ? destinoPro : "/cuenta");
  return { exito: "¡Listo! Te enviamos un correo para confirmar tu cuenta. Revisá también el spam." };
}

/**
 * ¿Está habilitado Google en este proyecto de Supabase? Si no, `signInWithOAuth` igual devuelve una URL
 * y la persona terminaría en una pantalla de error en JSON de Supabase. Se consulta antes (público, sin clave secreta).
 * Si la consulta falla, se sigue adelante: es solo una mejora de experiencia.
 */
async function googleHabilitado(): Promise<boolean> {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return true;
    const ajustes = (await res.json()) as { external?: { google?: boolean } };
    return ajustes.external?.google === true;
  } catch {
    return true;
  }
}

export async function iniciarConGoogle(fd: FormData): Promise<void> {
  if (!(await topePorIp("google", topes().google)).permitido) redirect("/login?error=demasiados");
  if (!(await googleHabilitado())) redirect("/login?error=google");
  const supabase = await createClient();
  const next = destinoSeguro(String(fd.get("next") ?? "")) ?? "/cuenta";
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await urlSitio()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) {
    console.error("[auth] google falló:", error?.message);
    redirect("/login?error=google");
  }
  redirect(data.url);
}

export async function recuperarPassword(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const parsed = recuperarSchema.safeParse({ email: fd.get("email") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error), valores: valoresDe(fd, ["email"]) };
  const T = topes();
  if (!(await topePorIp("recuperar", T.recuperar)).permitido || !topePorIdentificador("recuperar_email", parsed.data.email, T.recuperar_email).permitido) return { error: MENSAJE_DEMASIADOS_INTENTOS, valores: valoresDe(fd, ["email"]) };
  if (!(await captchaValido(String(fd.get("cf-turnstile-response") ?? "") || null, await ipActual()))) return { error: MENSAJE_CAPTCHA, valores: valoresDe(fd, ["email"]) };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${await urlSitio()}/auth/callback?next=/nueva-password`,
  });
  if (error) console.error("[auth] recuperar falló:", error.message);
  // Misma respuesta exista o no la cuenta: no revelamos qué correos están registrados.
  return { exito: "Si ese correo tiene una cuenta, te enviamos un enlace para crear una contraseña nueva." };
}

export async function cambiarPassword(_: EstadoForm, fd: FormData): Promise<EstadoForm> {
  const parsed = nuevaPasswordSchema.safeParse({ password: fd.get("password") });
  if (!parsed.success) return { campos: erroresDeCampos(parsed.error) };
  if ((await contrasenaFiltrada(parsed.data.password)) === true) return { campos: { password: [MENSAJE_PASSWORD_FILTRADA] } };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    console.error("[auth] cambiar password falló:", error.message);
    return { error: "No pudimos cambiar la contraseña. Pedí un enlace nuevo e intentá otra vez." };
  }
  // Cambiar la contraseña cierra TODAS las demás sesiones (por si alguien la tenía): esta queda abierta.
  const { error: eOtras } = await supabase.auth.signOut({ scope: "others" });
  if (eOtras) console.error("[auth] no se pudieron cerrar las otras sesiones:", eOtras.message);
  redirect("/cuenta");
}
