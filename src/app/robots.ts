import type { MetadataRoute } from "next";
import { SITIO } from "@/lib/sitio";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/cliente", "/pro", "/admin", "/cuenta", "/auth", "/login", "/registro", "/recuperar", "/nueva-password", "/buscar"] }],
    sitemap: `${SITIO.url}/sitemap.xml`,
  };
}
