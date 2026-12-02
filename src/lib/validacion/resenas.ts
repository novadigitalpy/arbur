import { z } from "zod";
import { uuid } from "./comunes";

export const MOTIVOS_RECLAMO = {
  no_se_presento: "El profesional no se presentó",
  trabajo_mal_hecho: "El trabajo quedó mal hecho",
  cobro_distinto: "Me cobran distinto a lo acordado",
  mal_trato: "Hubo mal trato",
  otro: "Otro motivo",
} as const;

export const MOTIVOS_DENUNCIA = {
  insultos: "Insultos o lenguaje ofensivo",
  datos_personales: "Datos personales",
  no_corresponde: "No corresponde al trabajo realizado",
  spam: "Spam o publicidad",
  otro: "Otro motivo",
} as const;

export const RESULTADOS_RECLAMO = {
  cancelar_pedido: "Cancelar el pedido (se libera la comisión retenida)",
  completar_pedido: "Completar el pedido (se cobra la comisión)",
  reembolsar_comision: "Reembolsar la comisión al profesional (trabajo ya completado)",
  sin_cambios: "Rechazar el reclamo, sin cambios",
} as const;

export const resenaSchema = z.object({
  pedido_id: uuid,
  calificacion: z.coerce.number({ error: "Elegí de 1 a 5 estrellas." }).int().min(1, "Elegí de 1 a 5 estrellas.").max(5, "Elegí de 1 a 5 estrellas."),
  comentario: z.string().trim().max(1500, "El comentario es demasiado largo.").optional().transform((v) => (v ? v : null)),
  mostrar_nombre: z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean()),
});

export const respuestaResenaSchema = z.object({
  resena_id: uuid,
  texto: z.string().trim().min(2, "Escribí tu respuesta.").max(1500, "La respuesta es demasiado larga."),
});

export const denunciaSchema = z.object({
  resena_id: uuid,
  motivo: z.enum(Object.keys(MOTIVOS_DENUNCIA) as [keyof typeof MOTIVOS_DENUNCIA, ...(keyof typeof MOTIVOS_DENUNCIA)[]], { error: "Elegí un motivo." }),
  detalle: z.string().trim().max(500, "Es demasiado largo.").optional().transform((v) => (v ? v : null)),
});

export const reclamoSchema = z.object({
  motivo: z.enum(Object.keys(MOTIVOS_RECLAMO) as [keyof typeof MOTIVOS_RECLAMO, ...(keyof typeof MOTIVOS_RECLAMO)[]], { error: "Elegí un motivo." }),
  descripcion: z.string().trim().min(10, "Contanos qué pasó (mínimo 10 caracteres).").max(2000, "Es demasiado largo."),
  fotos: z.array(z.string()).max(3, "Podés subir hasta 3 fotos.").default([]),
});

export const mensajeReclamoSchema = z.object({
  cuerpo: z.string().trim().min(2, "Escribí tu mensaje.").max(2000, "Es demasiado largo."),
  fotos: z.array(z.string()).max(3, "Podés subir hasta 3 fotos.").default([]),
});

export const resolverReclamoSchema = z.object({
  resultado: z.enum(Object.keys(RESULTADOS_RECLAMO) as [keyof typeof RESULTADOS_RECLAMO, ...(keyof typeof RESULTADOS_RECLAMO)[]], { error: "Elegí cómo se resuelve." }),
  resolucion: z.string().trim().min(10, "Explicá la resolución (mínimo 10 caracteres).").max(1000, "Es demasiado largo."),
});

export const moderacionSchema = z.object({ motivo: z.string().trim().min(5, "Explicá el motivo (mínimo 5 caracteres).").max(300, "Es demasiado largo.") });

/** Resultados válidos según el estado del pedido (espejo de las reglas de fn_resolver_reclamo). */
export function resultadosPosibles(estadoPedido: string, comisionGs: number): (keyof typeof RESULTADOS_RECLAMO)[] {
  if (estadoPedido === "en_disputa") return ["cancelar_pedido", "completar_pedido"];
  if (estadoPedido === "completado") return comisionGs > 0 ? ["reembolsar_comision", "sin_cambios"] : ["sin_cambios"];
  return ["sin_cambios"];
}

export const ESTADOS_RECLAMO = {
  abierto: { texto: "Abierto", clase: "bg-amber-100 text-amber-800" },
  en_revision: { texto: "En revisión", clase: "bg-blue-100 text-blue-800" },
  resuelto: { texto: "Resuelto", clase: "bg-emerald-100 text-emerald-800" },
  rechazado: { texto: "Cerrado sin cambios", clase: "bg-slate-200 text-slate-700" },
} as const;

/** Horas transcurridas desde una fecha (para marcar reclamos que pasaron la meta de respuesta). */
export function horasDesde(iso: string, ahora: number): number {
  return Math.floor((ahora - new Date(iso).getTime()) / 3_600_000);
}
