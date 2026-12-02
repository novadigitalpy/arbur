"use client";

import { useEffect } from "react";

/** Registra el service worker (avisos push y pantalla sin conexión). Solo en producción. */
export function RegistroSW() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    }
  }, []);
  return null;
}
