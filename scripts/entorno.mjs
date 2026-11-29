// Lógica pura (testeable) de la guarda anti-producción.
export const REF_PRODUCCION = "kbpfrmggcufdtlionoar"; // proyecto Supabase "arbur" = PRODUCCIÓN

/**
 * @param {{ url?: string, permitirProd?: string, enDespliegue?: boolean }} o
 * @returns {{ bloquear: boolean, motivo?: string }}
 */
export function evaluarEntorno({ url = "", permitirProd, enDespliegue = false }) {
  const apuntaAProd = url.includes(REF_PRODUCCION);
  if (!apuntaAProd) return { bloquear: false };
  // Un despliegue real (Vercel/CI) SÍ usa producción: ahí no se bloquea.
  if (enDespliegue) return { bloquear: false };
  if (permitirProd === "1") return { bloquear: false };
  return { bloquear: true, motivo: "La URL de Supabase configurada es la de PRODUCCIÓN." };
}
