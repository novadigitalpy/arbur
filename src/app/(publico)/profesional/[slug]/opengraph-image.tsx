import { ImageResponse } from "next/og";
import { obtenerPerfil } from "@/lib/publico/datos";
import { COLORES_CATEGORIA, colorDe, TINTA } from "@/lib/publico/paleta";
import { SITIO } from "@/lib/sitio";

export const alt = "Perfil de profesional";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const revalidate = 3600;

export default async function Imagen({ params }: { params: Promise<{ slug: string }> }) {
  const p = await obtenerPerfil((await params).slug).catch(() => null);
  const c = COLORES_CATEGORIA[colorDe(p?.servicios[0]?.categoria.color)];
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: c.base, color: c.sobre, padding: 72 }}>
        <div style={{ fontSize: 40, fontWeight: 800 }}>{SITIO.nombre}</div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 76, fontWeight: 800, lineHeight: 1.1 }}>{p?.nombre ?? "Profesional verificado"}</div>
          <div style={{ fontSize: 36, marginTop: 16, opacity: 0.9 }}>{p?.servicios[0]?.categoria.nombre ?? ""}{p?.zonas[0] ? ` · ${p.zonas[0].ciudad}` : ""}</div>
        </div>
        <div style={{ fontSize: 28, color: c.sobre === "#FFFFFF" ? "#FFFFFFcc" : TINTA }}>Profesionales verificados en Paraguay</div>
      </div>
    ),
    size,
  );
}
