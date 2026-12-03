/**
 * CAPTCHA opcional (Cloudflare Turnstile). Solo se exige si están definidas NEXT_PUBLIC_TURNSTILE_SITE_KEY y TURNSTILE_SECRET_KEY:
 * sin ellas todo sigue funcionando igual (no se activa nada por sorpresa). El secreto vive solo en el servidor.
 */
export const captchaActivo = (): boolean => !!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !!process.env.TURNSTILE_SECRET_KEY;

export const MENSAJE_CAPTCHA = "No pudimos comprobar que sos una persona. Recargá la página e intentá de nuevo.";

/** true si no hay CAPTCHA configurado o si el token es válido. Con el servicio caído se deja pasar (y se registra) para no cortar los registros. */
export async function captchaValido(token: string | null, ip: string | null, pedir: typeof fetch = fetch): Promise<boolean> {
  if (!captchaActivo()) return true;
  if (!token || token.length > 2048) return false;
  try {
    const cuerpo = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token });
    if (ip) cuerpo.set("remoteip", ip);
    const res = await pedir("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: cuerpo, signal: AbortSignal.timeout(4000) });
    if (!res.ok) { console.error("[captcha] Turnstile respondió", res.status, "(se deja pasar)"); return true; }
    const j = (await res.json()) as { success?: boolean };
    return j.success === true;
  } catch (e) {
    console.error("[captcha] no se pudo consultar Turnstile (se deja pasar):", e instanceof Error ? e.message : e);
    return true;
  }
}
