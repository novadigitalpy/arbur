import type { MetadataRoute } from "next";
import { SITIO } from "@/lib/sitio";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${SITIO.nombre} · ${SITIO.eslogan}`,
    short_name: SITIO.nombre,
    description: SITIO.descripcion,
    start_url: "/cuenta",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    lang: "es-PY",
    background_color: "#FAF8F5",
    theme_color: "#6D28D9",
    icons: [
      { src: "/icons/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
