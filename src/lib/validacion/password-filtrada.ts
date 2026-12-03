import { createHash } from "node:crypto";

/**
 * ¿Aparece esta contraseña en filtraciones conocidas? Usa Have I Been Pwned con k-anonymity: solo se envían los primeros 5 caracteres del SHA-1
 * (la contraseña y su hash completo nunca salen del servidor) y se pide relleno ("Add-Padding") para que el tamaño de la respuesta no delate nada.
 * Devuelve true/false, o null si no se pudo consultar (la persona NO queda bloqueada por una caída del servicio externo).
 * Es la alternativa en la aplicación a la "protección contra contraseñas filtradas" de Supabase, que es de pago.
 */
export async function contrasenaFiltrada(password: string, pedir: typeof fetch = fetch): Promise<boolean | null> {
  const sha1 = createHash("sha1").update(password, "utf8").digest("hex").toUpperCase();
  const prefijo = sha1.slice(0, 5), sufijo = sha1.slice(5);
  try {
    const res = await pedir(`https://api.pwnedpasswords.com/range/${prefijo}`, { headers: { "Add-Padding": "true" }, signal: AbortSignal.timeout(3000), cache: "no-store" });
    if (!res.ok) return null;
    const texto = await res.text();
    for (const linea of texto.split(/\r?\n/)) {
      const [s, n] = linea.split(":");
      if (s?.trim().toUpperCase() === sufijo && Number(n) > 0) return true;
    }
    return false;
  } catch {
    return null;
  }
}

export const MENSAJE_PASSWORD_FILTRADA = "Esa contraseña apareció en filtraciones de datos de otros sitios. Elegí una distinta.";
