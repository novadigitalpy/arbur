import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type EstadoPro = Database["public"]["Enums"]["estado_verificacion"];

export type ResumenPro = {
  userId: string;
  nombrePublico: string;
  slug: string;
  fotoPath: string | null;
  descripcion: string | null;
  anios: number | null;
  estado: EstadoPro;
  fundador: boolean;
  telefono: string | null;
  servicios: number;
  zonas: number;
  fotosTrabajos: number;
  docs: { cedula_frente: boolean; cedula_dorso: boolean; selfie: boolean; antecedentes: boolean };
  motivoRechazo: string | null;
  pasos: { clave: string; titulo: string; ruta: string; hecho: boolean; obligatorio: boolean }[];
  completo: boolean;
};

/** Carga todo lo del onboarding en pocas consultas (RLS: solo devuelve lo propio). */
export async function cargarResumenPro(supabase: SupabaseClient<Database>, userId: string): Promise<ResumenPro | null> {
  const [pro, perfil, srv, cob, fot, docs] = await Promise.all([
    supabase.from("profesionales").select("nombre_publico, slug, foto_path, descripcion, anios_experiencia, estado_verificacion, fundador").eq("perfil_id", userId).maybeSingle(),
    supabase.from("perfiles").select("telefono").eq("id", userId).maybeSingle(),
    supabase.from("profesional_servicios").select("id", { count: "exact", head: true }).eq("profesional_id", userId).eq("activo", true),
    supabase.from("profesional_cobertura").select("id", { count: "exact", head: true }).eq("profesional_id", userId),
    supabase.from("fotos_trabajos").select("id", { count: "exact", head: true }).eq("profesional_id", userId),
    supabase.from("verificaciones").select("tipo, estado, motivo_rechazo, creado_en").eq("profesional_id", userId).order("creado_en", { ascending: false }),
  ]);
  if (!pro.data) return null;
  const vigentes = (docs.data ?? []).filter((d) => d.estado !== "rechazado");
  const tiene = (t: string) => vigentes.some((d) => d.tipo === t);
  const rechazado = (docs.data ?? []).find((d) => d.estado === "rechazado" && d.motivo_rechazo);
  const d = {
    cedula_frente: tiene("cedula_frente"), cedula_dorso: tiene("cedula_dorso"), selfie: tiene("selfie"), antecedentes: tiene("antecedentes"),
  };
  const p = pro.data;
  const pasos = [
    { clave: "datos", titulo: "Tus datos", ruta: "/pro/perfil", hecho: !!p.foto_path && (p.descripcion?.length ?? 0) >= 20 && !!perfil.data?.telefono, obligatorio: true },
    { clave: "servicios", titulo: "Servicios y precios", ruta: "/pro/servicios", hecho: (srv.count ?? 0) > 0, obligatorio: true },
    { clave: "zonas", titulo: "Zonas de trabajo", ruta: "/pro/zonas", hecho: (cob.count ?? 0) > 0, obligatorio: true },
    { clave: "fotos", titulo: "Fotos de tus trabajos", ruta: "/pro/fotos", hecho: (fot.count ?? 0) > 0, obligatorio: false },
    { clave: "verificacion", titulo: "Verificación de identidad", ruta: "/pro/verificacion", hecho: d.cedula_frente && d.cedula_dorso && d.selfie, obligatorio: true },
  ];
  return {
    userId, nombrePublico: p.nombre_publico, slug: p.slug, fotoPath: p.foto_path, descripcion: p.descripcion, anios: p.anios_experiencia,
    estado: p.estado_verificacion, fundador: p.fundador, telefono: perfil.data?.telefono ?? null,
    servicios: srv.count ?? 0, zonas: cob.count ?? 0, fotosTrabajos: fot.count ?? 0, docs: d,
    motivoRechazo: rechazado?.motivo_rechazo ?? null,
    pasos, completo: pasos.filter((x) => x.obligatorio).every((x) => x.hecho),
  };
}
