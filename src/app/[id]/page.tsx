import { notFound, permanentRedirect } from "next/navigation";
import { createClientePublico } from "@/lib/supabase/publico";
import { uuid } from "@/lib/validacion/comunes";

/**
 * Ruta del esquema anterior (/<uuid-del-profesional>). Si el UUID corresponde a un profesional público,
 * redirige de forma permanente a su nueva URL /profesional/<slug>. Cualquier otra URL devuelve un 404 real.
 */
export default async function PerfilLegacy({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { data } = await createClientePublico().from("profesionales").select("slug").eq("perfil_id", id).maybeSingle();
  if (!data?.slug) notFound();
  permanentRedirect(`/profesional/${data.slug}`);
}
