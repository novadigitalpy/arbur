import { z } from "zod";
import { uuid } from "./comunes";

export const motivoAdminSchema = z.string().trim().min(5, "Explicá el motivo (mínimo 5 caracteres).").max(300, "Es demasiado largo.");

const nombre = z.string().trim().min(2, "El nombre es muy corto.").max(80, "El nombre es demasiado largo.");
const slug = z.string().trim().max(60, "Es demasiado largo.").regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Solo minúsculas, números y guiones (ej.: aire-acondicionado).");
const textoOpcional = z.string().trim().max(300, "Es demasiado largo.").optional().transform((v) => (v ? v : null));
const casilla = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

export const categoriaSchema = z.object({
  id: z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable()),
  nombre, slug, descripcion: textoOpcional,
  orden: z.coerce.number({ error: "Ingresá un número." }).int("Sin decimales.").min(0, "Mínimo 0.").max(9999, "Máximo 9999."),
  activo: casilla,
});
export const servicioSchema = z.object({
  id: z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable()),
  categoria_id: uuid, nombre, slug, descripcion: textoOpcional, activo: casilla,
});
export const ciudadSchema = z.object({
  id: z.preprocess((v) => (v === "" || v == null ? null : v), uuid.nullable()),
  departamento_id: uuid, nombre, slug, activo: casilla,
});

export const codigoRespaldoSchema = z.string().trim().regex(/^[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}$/, "El código tiene 12 caracteres, por ejemplo 1a2b-3c4d-5e6f.");
export const codigoTotpSchema = z.string().trim().regex(/^\d{6}$/, "Ingresá los 6 números de tu app.");

export const POR_PAGINA = 25;
export function paginaDe(v: string | undefined): number { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 10_000 ? n : 1; }

/** Texto de una acción de auditoría en lenguaje claro (las desconocidas se muestran tal cual, sin guiones bajos). */
const ACCIONES: Record<string, string> = {
  dar_admin: "Dio acceso de administración", quitar_admin: "Quitó acceso de administración", bloquear_cuenta: "Bloqueó una cuenta", desbloquear_cuenta: "Desbloqueó una cuenta",
  generar_codigos_mfa: "Generó códigos de respaldo", mfa_recuperada: "Reinició su verificación en dos pasos", mfa_recuperacion_fallida: "Intento fallido de recuperar la verificación",
  crear_categoria: "Creó una categoría", editar_categoria: "Editó una categoría", crear_servicio: "Creó un servicio", editar_servicio: "Editó un servicio",
  crear_ciudad: "Creó una ciudad", editar_ciudad: "Editó una ciudad", ocultar_resena: "Ocultó una reseña", mostrar_resena: "Volvió a mostrar una reseña", resolver_reclamo: "Resolvió un reclamo",
  suspender_profesional: "Suspendió a un profesional", reactivar_profesional: "Reactivó a un profesional",
};
export function textoAccion(accion: string): string { return ACCIONES[accion] ?? accion.replace(/_/g, " "); }
