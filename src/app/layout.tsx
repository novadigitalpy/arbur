import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SITIO } from "@/lib/sitio";
import { RegistroSW } from "@/components/RegistroSW";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITIO.url),
  title: { default: `${SITIO.nombre} · ${SITIO.eslogan}`, template: "%s" },
  description: SITIO.descripcion,
  openGraph: { type: "website", locale: "es_PY", siteName: SITIO.nombre },
  applicationName: SITIO.nombre,
  appleWebApp: { capable: true, title: SITIO.nombre, statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#6D28D9" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-PY">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        {children}
        <RegistroSW />
      </body>
    </html>
  );
}
