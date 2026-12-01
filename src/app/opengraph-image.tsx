import { ImageResponse } from "next/og";
import { MARCA, TINTA } from "@/lib/publico/paleta";
import { SITIO } from "@/lib/sitio";

export const alt = "Arburt · Servicios a domicilio en Paraguay";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Imagen() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "center", background: TINTA, color: "#fff", padding: 80 }}>
        <div style={{ fontSize: 96, fontWeight: 800, color: "#C4B5FD" }}>{SITIO.nombre}</div>
        <div style={{ fontSize: 48, marginTop: 24 }}>{SITIO.eslogan}</div>
        <div style={{ width: 240, height: 12, borderRadius: 6, background: MARCA, marginTop: 40 }} />
      </div>
    ),
    size,
  );
}
