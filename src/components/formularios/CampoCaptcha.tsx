"use client";

import Script from "next/script";
import { useEffect, useId, useRef, useState } from "react";

declare global { interface Window { turnstile?: { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id?: string) => void } } }

/**
 * Widget de Turnstile. Solo se muestra si hay clave pública configurada. Guarda el token en un input oculto CONTROLADO (así sobrevive al
 * reinicio de formularios de React 19) y pide uno nuevo después de cada envío, porque cada token sirve una sola vez.
 */
export function CampoCaptcha() {
  const clave = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const caja = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [token, setToken] = useState("");
  const id = useId();
  useEffect(() => {
    if (!clave) return;
    const intentar = () => {
      if (!window.turnstile || !caja.current || widget.current) return false;
      widget.current = window.turnstile.render(caja.current, { sitekey: clave, callback: (t: string) => setToken(t), "expired-callback": () => setToken(""), "error-callback": () => setToken("") });
      return true;
    };
    if (intentar()) return;
    const t = setInterval(() => { if (intentar()) clearInterval(t); }, 300);
    const form = caja.current?.closest("form");
    const alEnviar = () => setTimeout(() => { setToken(""); if (widget.current) window.turnstile?.reset(widget.current); }, 1500);
    form?.addEventListener("submit", alEnviar);
    return () => { clearInterval(t); form?.removeEventListener("submit", alEnviar); };
  }, [clave]);
  if (!clave) return null;
  return (
    <div>
      <Script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit" strategy="afterInteractive" />
      <div ref={caja} id={id} data-testid="captcha" />
      <input type="hidden" name="cf-turnstile-response" value={token} readOnly />
    </div>
  );
}
