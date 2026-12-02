import { sendNotification, setVapidDetails } from "web-push";
import { createClientePublico } from "@/lib/supabase/publico";
import { urlAbsoluta, SITIO } from "@/lib/sitio";
import type { Database } from "@/types/database";

export type ItemCola = Database["public"]["Functions"]["fn_cola_notificaciones"]["Returns"][number];
type Suscripcion = { endpoint: string; p256dh: string; auth: string };
export type Resultado = { push?: string; email?: string };

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Carga útil del push: SOLO título, texto corto y enlace. Nunca datos de contacto ni direcciones. */
export function cargaPush(n: Pick<ItemCola, "titulo" | "cuerpo" | "url" | "id">): string {
  return JSON.stringify({ titulo: n.titulo, cuerpo: n.cuerpo ?? "", url: n.url && n.url.startsWith("/") ? n.url : "/notificaciones", tag: n.id });
}

export function armarCorreo(n: Pick<ItemCola, "titulo" | "cuerpo" | "url">) {
  const enlace = urlAbsoluta(n.url && n.url.startsWith("/") ? n.url : "/notificaciones");
  const prefs = urlAbsoluta("/notificaciones");
  const cuerpo = n.cuerpo ?? "";
  return {
    asunto: n.titulo,
    texto: `${n.titulo}\n\n${cuerpo ? cuerpo + "\n\n" : ""}Abrilo acá: ${enlace}\n\nPodés cambiar qué avisos recibís en ${prefs}\n— ${SITIO.nombre}`,
    html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto"><h2 style="color:#5B21B6">${esc(n.titulo)}</h2>${cuerpo ? `<p>${esc(cuerpo)}</p>` : ""}<p><a href="${esc(enlace)}" style="display:inline-block;background:#6D28D9;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">Abrir en ${esc(SITIO.nombre)}</a></p><p style="color:#666;font-size:12px">Podés cambiar qué avisos recibís desde <a href="${esc(prefs)}">tus preferencias</a>.</p></div>`,
  };
}

export type Dependencias = {
  /** Envía un push; lanza un error con `statusCode` si el servicio de push lo rechaza. */
  enviarPush: (s: Suscripcion, carga: string) => Promise<void>;
  /** Envía un correo; devuelve false si no hay proveedor configurado. */
  enviarCorreo: (para: string, c: ReturnType<typeof armarCorreo>) => Promise<boolean>;
};

export function dependenciasReales(env: NodeJS.ProcessEnv = process.env): Dependencias {
  const vapidOk = !!(env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
  if (vapidOk) setVapidDetails(env.VAPID_SUBJECT ?? SITIO.url, env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!);
  return {
    enviarPush: async (s, carga) => {
      if (!vapidOk) throw Object.assign(new Error("sin_vapid"), { statusCode: 0, sinVapid: true });
      await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, { TTL: 3600, timeout: 10000 });
    },
    enviarCorreo: async (para, c) => {
      if (!env.RESEND_API_KEY || !env.EMAIL_REMITENTE) return false;
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: env.EMAIL_REMITENTE, to: [para], subject: c.asunto, text: c.texto, html: c.html }),
        signal: AbortSignal.timeout(10000),
      });
      if (!r.ok) throw Object.assign(new Error(`correo ${r.status}`), { statusCode: r.status });
      return true;
    },
  };
}

/**
 * Procesa la cola de notificaciones: push y correo según preferencias y plantillas.
 * No usa la clave de servicio: se autentica ante la base con el secreto del despachador.
 */
export async function despachar(secreto: string, deps: Dependencias = dependenciasReales(), limite = 50) {
  const db = createClientePublico();
  const resumen = { revisadas: 0, push_ok: 0, correos_ok: 0, dispositivos_borrados: 0, reintentos: 0, errores: 0 };
  const { data: cola, error } = await db.rpc("fn_cola_notificaciones", { p_secreto: secreto, p_limite: limite });
  if (error) throw new Error(`cola: ${error.code ?? ""} ${error.message}`);

  for (const n of cola ?? []) {
    resumen.revisadas++;
    const r: Resultado = {};
    let reintentar = false;

    if (!n.quiere_push) r.push = "omitido";
    else {
      const subs = (n.suscripciones as Suscripcion[]) ?? [];
      if (subs.length === 0) r.push = "sin_dispositivos";
      else {
        let algunoOk = false;
        for (const s of subs) {
          try { await deps.enviarPush(s, cargaPush(n)); algunoOk = true; resumen.push_ok++; }
          catch (e) {
            const st = (e as { statusCode?: number }).statusCode ?? 0;
            if (st === 404 || st === 410) {          // el dispositivo ya no existe: se limpia
              await db.rpc("fn_borrar_suscripcion", { p_secreto: secreto, p_endpoint: s.endpoint });
              resumen.dispositivos_borrados++;
            } else if ((e as { sinVapid?: boolean }).sinVapid) { r.push = "sin_vapid"; }
            else { reintentar = true; resumen.errores++; }
          }
        }
        r.push ??= algunoOk ? "ok" : reintentar ? "fallo" : "sin_dispositivos";
      }
    }

    if (!n.quiere_email || !n.email) r.email = "omitido";
    else {
      try { r.email = (await deps.enviarCorreo(n.email, armarCorreo(n))) ? "ok" : "sin_proveedor"; if (r.email === "ok") resumen.correos_ok++; }
      catch { r.email = "fallo"; reintentar = true; resumen.errores++; }
    }

    if (reintentar) resumen.reintentos++;
    await db.rpc("fn_cerrar_notificacion", { p_secreto: secreto, p_id: n.id, p_resultado: r, p_reintentar: reintentar });
  }
  return resumen;
}
