const esDesarrollo = process.env.NODE_ENV !== "production";
let supabaseHost = "";
try {
  supabaseHost = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
} catch {
  supabaseHost = "";
}

// Content-Security-Policy. Next.js inyecta scripts/estilos en línea para hidratar, por eso 'unsafe-inline'
// (una CSP con nonce exige renderizado dinámico en todo el sitio: se evalúa al endurecer en M9).
// Aun así bloquea: incrustar el sitio en otros (frame-ancestors), cargar scripts/recursos de dominios no listados,
// enviar datos a servidores no listados (connect-src) y formularios hacia destinos no permitidos.
// Turnstile (CAPTCHA opcional): solo si hay clave pública, se permite su script, su iframe y su verificación.
const turnstile = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ? " https://challenges.cloudflare.com" : "";

const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${esDesarrollo ? " 'unsafe-eval'" : ""}${turnstile}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://*.supabase.co",
  "font-src 'self' data:",
  `connect-src 'self' https://*.supabase.co wss://*.supabase.co${turnstile}${esDesarrollo ? " ws://localhost:* http://localhost:*" : ""}`,
  `frame-src ${turnstile ? turnstile.trim() : "'none'"}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  "worker-src 'self'",
  "manifest-src 'self'",
  // Google/Supabase: el botón "Continuar con Google" redirige a Supabase y de ahí a accounts.google.com.
  "form-action 'self' https://*.supabase.co https://accounts.google.com",
  ...(esDesarrollo ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false, // no anunciar "X-Powered-By: Next.js"
  // Fotos de perfil y de trabajos: viven en Supabase Storage (buckets públicos avatares/trabajos).
  images: {
    remotePatterns: supabaseHost ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/public/**" }] : [],
  },
  async redirects() {
    return [{ source: "/register", destination: "/registro", permanent: true }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
      // El service worker nunca se cachea (así las actualizaciones llegan) y solo controla este sitio.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
};

export default nextConfig;
