/**
 * Clasificación de los errores que pueden llegar a /auth/callback, para mostrar un mensaje honesto y
 * registrar la causa real en el servidor (sin códigos de autorización, tokens ni claves).
 */

/** Clave que se pasa a /login?error=<clave>; el texto de cada una vive en la pantalla de login. */
export type ClaveErrorLogin = "callback" | "google_cancelado" | "google_fallo" | "navegador";

/** Quita de un texto lo que NUNCA debe llegar a logs: códigos de Google (4/0A…), JWT, claves y secretos. */
export function redactar(texto: string, max = 220): string {
  return texto
    .replace(/4\/0[A-Za-z0-9_-]{3,}/g, "<codigo>")
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*/g, "<jwt>")
    .replace(/sb_(?:publishable|secret)_[A-Za-z0-9_-]+/g, "<clave>")
    .replace(/GOCSPX-[A-Za-z0-9_-]+/g, "<secreto>")
    .slice(0, max);
}

/**
 * Cuando Google o Supabase fallan, vuelven a la app con `?error=…&error_code=…&error_description=…` y SIN `code`.
 * Devuelve null si la URL no trae ningún error.
 */
export function clasificarErrorProveedor(params: URLSearchParams): { clave: ClaveErrorLogin; detalle: string } | null {
  const error = params.get("error");
  const codigo = params.get("error_code");
  if (!error && !codigo) return null;
  const descripcion = params.get("error_description") ?? "";
  const detalle = redactar([error, codigo, descripcion].filter(Boolean).join(" | "));

  // Enlace de correo vencido o ya usado (confirmación / recuperación de contraseña).
  if (codigo === "otp_expired" || /expired|invalid or has expired/i.test(descripcion)) return { clave: "callback", detalle };
  // La persona canceló en Google, o Google no le dio permiso.
  if (error === "access_denied") return { clave: "google_cancelado", detalle };
  // Todo lo demás es un fallo del lado del proveedor o de su configuración (p. ej. "invalid_client").
  return { clave: "google_fallo", detalle };
}

/** Error al canjear el `code` por una sesión (exchangeCodeForSession). */
export function clasificarErrorIntercambio(error: { message?: string } | null | undefined): ClaveErrorLogin {
  // Sin la cookie del verificador PKCE: el retorno llegó a otro navegador/perfil que el que inició el ingreso.
  if (/code verifier/i.test(error?.message ?? "")) return "navegador";
  // Código inválido, vencido o ya usado.
  return "callback";
}
