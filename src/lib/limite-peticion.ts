import { headers } from "next/headers";
import { claveIdentificador, configIp, excedido, ipDe, limitar, registrarFallo, type Tope } from "./limite";

export type ResultadoTope = { permitido: boolean; reintentarEnSeg: number };
const LIBRE: ResultadoTope = { permitido: true, reintentarEnSeg: 0 };
let avisoSinIp = false;

/** IP de la petición actual según IP_CONFIANZA (null si no hay una IP en la que se pueda confiar; ver docs/SEGURIDAD.md). */
export async function ipActual(): Promise<string | null> { return ipDe(await headers(), configIp()); }

/** Tope por IP. Sin IP confiable NO se bloquea por IP (se avisa una vez en logs): la protección por identificador sigue activa. */
export async function topePorIp(accion: string, tope: Tope): Promise<ResultadoTope> {
  const ip = await ipActual();
  if (!ip) {
    if (!avisoSinIp && configIp().modo === "ninguno") { avisoSinIp = true; console.warn("[limite] IP_CONFIANZA=ninguno: no hay límite por IP (solo por correo/usuario). Configurá IP_CONFIANZA según docs/SEGURIDAD.md."); }
    return LIBRE;
  }
  return limitar(`${accion}:${ip}`, tope);
}

/** Tope por identificador (correo normalizado, id de usuario): no depende de la IP, no se evade cambiando cabeceras. */
export function topePorIdentificador(accion: string, identificador: string, tope: Tope): ResultadoTope {
  if (!identificador.trim()) return LIBRE;
  return limitar(`${accion}:${claveIdentificador(identificador)}`, tope);
}

/** ¿Ya se agotaron los FALLOS permitidos para este identificador? No cuenta nada: los intentos exitosos no consumen el límite. */
export function fallosAgotados(accion: string, identificador: string, tope: Tope): boolean {
  if (!identificador.trim()) return false;
  return !excedido(`${accion}:${claveIdentificador(identificador)}`, tope).permitido;
}
/** Anota un intento FALLIDO para este identificador. */
export function anotarFallo(accion: string, identificador: string, tope: Tope): void {
  if (identificador.trim()) registrarFallo(`${accion}:${claveIdentificador(identificador)}`, tope);
}

export const MENSAJE_DEMASIADOS_INTENTOS = "Hiciste muchos intentos seguidos. Esperá unos minutos y probá de nuevo.";
