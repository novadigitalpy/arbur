import { notFound } from "next/navigation";
import { uuid } from "@/lib/validacion/comunes";
import PerfilPublicoLegacy from "./PerfilPublicoLegacy";

/**
 * Ruta del esquema anterior (/<uuid-del-profesional>). Cualquier otra URL (por ejemplo "/login." o "/nope")
 * devuelve un 404 REAL, en vez de intentar buscar un perfil y mostrar un error de la base de datos.
 * M2 la reemplaza por /profesional/[slug].
 */
export default async function PerfilPublicoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  return <PerfilPublicoLegacy professionalId={id} />;
}
