/**
 * Límite de velocidad (ventana deslizante, en memoria) y obtención SEGURA de la IP del cliente.
 *
 * QUÉ ES Y QUÉ NO ES
 *  - Vive en la memoria de cada instancia del servidor: es una primera barrera, NO un límite global exacto (en plataformas serverless hay varias
 *    instancias y se reinicia en cada arranque en frío).
 *  - Solo protege lo que pasa por ESTA aplicación. Quien llame directo a Supabase con la clave publicable (que es pública) no pasa por acá:
 *    esa protección es la de Supabase Auth (límites, CAPTCHA). Ver docs/SEGURIDAD.md.
 *  - La barrera contra abuso masivo debe ser el Firewall / rate limiting de la plataforma.
 *
 * IDENTIFICAR LA IP SIN DEJARSE ENGAÑAR
 *  Cualquier cabecera que el cliente pueda mandar (x-forwarded-for, x-real-ip, cf-connecting-ip, x-vercel-forwarded-for…) puede venir FALSIFICADA
 *  si no hay un proxy confiable que la fije o la sobrescriba. Falsificarla permitiría evadir el límite cambiando un valor por petición.
 *  Por eso NO se confía en ninguna cabecera por defecto: hay que declarar explícitamente de cuál fiarse (IP_CONFIANZA). Modos:
 *   - ninguno (por defecto): no se confía en ninguna. No hay límite por IP (sí por identificador: correo, usuario). Se avisa una vez en el log.
 *   - saltos: se cuenta desde la DERECHA de x-forwarded-for. Cada proxy confiable agrega al final la IP de quien le habló; lo que el cliente haya
 *       escrito queda a la izquierda. Con IP_SALTOS_PROXY = N (número de proxies confiables delante de la app) se toma la N-ésima desde la derecha.
 *       Correcto SOLO si hay exactamente N proxies que agregan/sobrescriben ese encabezado; con la app expuesta sin proxy sería falsificable.
 *   - cabecera: una cabecera (IP_CABECERA_CONFIABLE) que la plataforma FIJA o a la que AGREGA su valor al final. Se usa el ÚLTIMO valor (el del proxy
 *       confiable); el primero podría haberlo escrito el cliente. Hay que verificarlo en el despliegue real antes de activarlo (docs/SEGURIDAD.md).
 *   - cloudflare: se usa cf-connecting-ip SOLO si la petición trae un secreto compartido (cabecera x-arbur-origen) que Cloudflare agrega con una
 *       regla de transformación y que el cliente no conoce. Sin ese secreto, la cabecera se ignora.
 *  Las direcciones IPv6 se agrupan por /64 (una persona suele tener un /64 entero y podría rotar direcciones dentro de él).
 */
import { createHash, timingSafeEqual } from "node:crypto";

export type Tope = { max: number; ventanaMs: number };
export type Resultado = { permitido: boolean; reintentarEnSeg: number };
export type Accion = "login" | "login_email" | "registro" | "recuperar" | "recuperar_email" | "google" | "interes" | "exportar" | "despachador" | "salud";
type Env = Record<string, string | undefined>;

const MINUTO = 60_000;
/**
 * Valores por defecto. Pensados para NO castigar a quienes comparten IP (redes móviles con CGNAT, oficinas, universidades): los topes por IP son
 * holgados y la protección fina contra fuerza bruta va por identificador (correo/usuario). Se cambian con variables LIMITE_* (formato "max/segundos").
 */
export const TOPES_POR_DEFECTO: Record<Accion, Tope> = {
  login: { max: 60, ventanaMs: 10 * MINUTO },            // por IP
  login_email: { max: 10, ventanaMs: 10 * MINUTO },      // por correo (frena la fuerza bruta contra UNA cuenta, sin importar la IP)
  registro: { max: 20, ventanaMs: 60 * MINUTO },         // por IP
  recuperar: { max: 20, ventanaMs: 60 * MINUTO },        // por IP
  recuperar_email: { max: 3, ventanaMs: 60 * MINUTO },   // por correo (evita llenar de correos la casilla de una persona)
  google: { max: 60, ventanaMs: 10 * MINUTO },           // por IP
  interes: { max: 30, ventanaMs: 60 * MINUTO },          // por IP
  exportar: { max: 10, ventanaMs: 60 * MINUTO },         // por usuario autenticado (no depende de la IP)
  despachador: { max: 30, ventanaMs: MINUTO },           // intentos con secreto inválido, por IP
  salud: { max: 120, ventanaMs: MINUTO },                // por IP
};
const VARIABLES: Record<Accion, string> = {
  login: "LIMITE_LOGIN", login_email: "LIMITE_LOGIN_EMAIL", registro: "LIMITE_REGISTRO", recuperar: "LIMITE_RECUPERAR", recuperar_email: "LIMITE_RECUPERAR_EMAIL",
  google: "LIMITE_GOOGLE", interes: "LIMITE_INTERES", exportar: "LIMITE_EXPORTAR", despachador: "LIMITE_DESPACHADOR", salud: "LIMITE_SALUD",
};

const avisados = new Set<string>();
function avisarUnaVez(clave: string, texto: string) { if (!avisados.has(clave)) { avisados.add(clave); console.warn(`[limite] ${texto}`); } }

/** "60/600" = 60 intentos cada 600 segundos. Valores inválidos se ignoran (se usa el por defecto) y se avisa. */
export function leerTope(valor: string | undefined, porDefecto: Tope, nombre = "LIMITE"): Tope {
  if (valor === undefined || valor.trim() === "") return porDefecto;
  const m = /^(\d{1,6})\/(\d{1,6})$/.exec(valor.trim());
  const max = m ? Number(m[1]) : 0, seg = m ? Number(m[2]) : 0;
  if (!m || max < 1 || seg < 1 || seg > 86_400) { avisarUnaVez(nombre, `${nombre}="${valor}" no es válido (formato max/segundos, 1–86400 s): se usa el valor por defecto.`); return porDefecto; }
  return { max, ventanaMs: seg * 1000 };
}
export function topes(env: Env = process.env): Record<Accion, Tope> {
  const r = {} as Record<Accion, Tope>;
  for (const a of Object.keys(TOPES_POR_DEFECTO) as Accion[]) r[a] = leerTope(env[VARIABLES[a]], TOPES_POR_DEFECTO[a], VARIABLES[a]);
  return r;
}

const registros = new Map<string, number[]>();
/**
 * Tope DURO de claves en memoria. Las claves pueden ser controladas por quien ataca (correos distintos, IPs distintas), así que el mapa no puede
 * crecer sin límite. Estrategia: el Map conserva el orden de inserción; cada vez que se usa una clave se la mueve al final (el más reciente), y al
 * superar el tope se expulsa desde el principio (la menos usada recientemente). Nunca se recorre todo el mapa por petición.
 *
 * EXPULSIÓN POR LOTES. Expulsar de a UNA clave por petición NO es barato en V8: borrar siempre desde el principio de un Map deja entradas borradas
 * que `keys().next()` tiene que saltar cada vez (medido: ~40 µs por petición con el mapa lleno, frente a ~2 µs por lotes). Por eso, al superar el tope
 * se expulsan de una vez las LOTE_EXPULSION claves menos usadas, recorriéndolas con UN solo iterador (cada entrada se visita una sola vez).
 * Consecuencias, a propósito:
 *  - ESTADO TRANSITORIO: dentro de guardar(), entre el `set` y la expulsión, el mapa tiene hasta MAX_CLAVES + 1 = 10.001 entradas. Nadie puede
 *    observarlo: guardar() es síncrona (sin await ni callbacks), `registros` es privado del módulo y JavaScript corre un solo hilo por instancia,
 *    así que cualquier otra función o `clavesEnMemoria()` solo ve estados entre 9.901 y MAX_CLAVES (una vez lleno). Si una falla de memoria
 *    interrumpiera justo esa operación, la siguiente inserción lo corrige sola.
 *  - Tras una expulsión el mapa queda en MAX_CLAVES - LOTE_EXPULSION + 1 = 9.901 entradas (≈ 9.900) y vuelve a llenarse hasta MAX_CLAVES.
 *    Es decir, bajo inundación se "olvidan" hasta 99 contadores más que expulsando de a uno: es el precio de un costo amortizado bajo.
 *  - Se expulsan siempre las más antiguas en orden de uso; la clave recién guardada está al final y jamás entra en el lote.
 * Costo conocido: quien inunde con más de MAX_CLAVES claves nuevas puede expulsar contadores ajenos (el límite se "olvida"). Es la contrapartida de
 * acotar la memoria sin almacén compartido; el límite global y por persona real vive en la base / Supabase Auth / Firewall (docs/SEGURIDAD.md §4).
 */
export const MAX_CLAVES = 10_000;
/** Cuántas claves (las menos usadas recientemente) se expulsan de una vez al superar MAX_CLAVES. Debe ser menor que MAX_CLAVES. */
export const LOTE_EXPULSION = 100;

function guardar(clave: string, golpes: number[]): void {
  registros.delete(clave);                 // mover al final = "usada más recientemente"
  registros.set(clave, golpes);
  if (registros.size > MAX_CLAVES) {
    // Un solo iterador: avanza una vez por el principio del Map (las más antiguas) y no vuelve a saltar entradas ya borradas.
    // Se limita a size - 1 por si algún día LOTE_EXPULSION fuera >= MAX_CLAVES: la clave recién guardada nunca se expulsa.
    let quitar = Math.min(LOTE_EXPULSION, registros.size - 1);
    for (const masAntigua of registros.keys()) {
      if (quitar-- <= 0) break;
      registros.delete(masAntigua);        // borrar la entrada actual durante la iteración es seguro en un Map
    }
  }
}

/** Cuenta este intento y dice si se puede seguir. `ahora` se inyecta para poder probarlo. */
export function limitar(clave: string, tope: Tope, ahora: number = new Date().getTime()): Resultado {
  const desde = ahora - tope.ventanaMs;
  const golpes = (registros.get(clave) ?? []).filter((t) => t > desde);
  if (golpes.length >= tope.max) {
    guardar(clave, golpes);
    return { permitido: false, reintentarEnSeg: Math.max(1, Math.ceil((golpes[0]! + tope.ventanaMs - ahora) / 1000)) };
  }
  golpes.push(ahora);
  guardar(clave, golpes);
  return { permitido: true, reintentarEnSeg: 0 };
}

/**
 * ¿Está agotado el tope? NO cuenta nada. Se usa para límites que solo cuentan fallos (ver `registrarFallo`).
 * Es de SOLO LECTURA a propósito: no crea entradas (consultar claves inexistentes no puede inflar la memoria) ni cambia el orden de uso.
 * Limitación conocida: como no refresca, una clave bloqueada que solo recibe consultas puede ser expulsada por una inundación de ~MAX_CLAVES
 * claves nuevas, y entonces su contador de fallos vuelve a cero. Refrescar al consultar NO lo evita ante una inundación deliberada (el atacante
 * no consulta mientras inunda), vuelve ~7 veces más lenta cada consulta y convierte lecturas en escrituras. Ver docs/SEGURIDAD.md.
 */
export function excedido(clave: string, tope: Tope, ahora: number = new Date().getTime()): Resultado {
  const desde = ahora - tope.ventanaMs;
  const golpes = (registros.get(clave) ?? []).filter((t) => t > desde);
  if (golpes.length >= tope.max) return { permitido: false, reintentarEnSeg: Math.max(1, Math.ceil((golpes[0]! + tope.ventanaMs - ahora) / 1000)) };
  return { permitido: true, reintentarEnSeg: 0 };
}

/** Anota un fallo en la clave (sin consultar el tope). El arreglo nunca pasa de `tope.max` elementos. */
export function registrarFallo(clave: string, tope: Tope, ahora: number = new Date().getTime()): void {
  const desde = ahora - tope.ventanaMs;
  const golpes = (registros.get(clave) ?? []).filter((t) => t > desde);
  golpes.push(ahora);
  if (golpes.length > tope.max) golpes.splice(0, golpes.length - tope.max);
  guardar(clave, golpes);
}

/** Solo para pruebas / diagnóstico: cantidad de claves vivas en memoria. */
export function clavesEnMemoria(): number { return registros.size; }

/** Solo para pruebas. */
export function reiniciarLimites(): void { registros.clear(); avisados.clear(); }

/** Huella corta de un identificador (correo): la memoria no guarda el correo en claro. */
export function claveIdentificador(valor: string): string {
  return createHash("sha256").update(valor.trim().toLowerCase(), "utf8").digest("hex").slice(0, 16);
}

// ---------------------------------------------------------------------------------------------------------------- IP

export type ConfigIp =
  | { modo: "ninguno" }
  | { modo: "saltos"; saltos: number }
  | { modo: "cabecera"; cabecera: string }
  | { modo: "cloudflare"; secreto: string };

export function configIp(env: Env = process.env): ConfigIp {
  const modo = (env.IP_CONFIANZA ?? "ninguno").trim().toLowerCase();
  if (modo === "ninguno" || modo === "") return { modo: "ninguno" };
  if (modo === "saltos") {
    const n = Number(env.IP_SALTOS_PROXY ?? "1");
    if (!Number.isInteger(n) || n < 1 || n > 5) { avisarUnaVez("ip-saltos", `IP_SALTOS_PROXY="${env.IP_SALTOS_PROXY}" no es válido (entero de 1 a 5): se desactiva el límite por IP.`); return { modo: "ninguno" }; }
    return { modo: "saltos", saltos: n };
  }
  if (modo === "cabecera") {
    const c = (env.IP_CABECERA_CONFIABLE ?? "").trim().toLowerCase();
    if (!/^[a-z0-9-]{1,60}$/.test(c) || c === "x-forwarded-for") { avisarUnaVez("ip-cabecera", "IP_CABECERA_CONFIABLE falta o no es válida (para x-forwarded-for usar IP_CONFIANZA=saltos): se desactiva el límite por IP."); return { modo: "ninguno" }; }
    return { modo: "cabecera", cabecera: c };
  }
  if (modo === "cloudflare") {
    const s = env.CLOUDFLARE_SECRETO ?? "";
    if (s.length < 24) { avisarUnaVez("ip-cf", "IP_CONFIANZA=cloudflare exige CLOUDFLARE_SECRETO de al menos 24 caracteres: se desactiva el límite por IP."); return { modo: "ninguno" }; }
    return { modo: "cloudflare", secreto: s };
  }
  avisarUnaVez("ip-modo", `IP_CONFIANZA="${env.IP_CONFIANZA}" no es un modo conocido (ninguno | saltos | cabecera | cloudflare): se desactiva el límite por IP.`);
  return { modo: "ninguno" };
}

const iguales = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

/** Valida y normaliza una IP. IPv4-mapeada → IPv4; IPv6 → clave del /64. Devuelve null si no es una IP. */
export function normalizarIp(valor: string): string | null {
  const v = valor.trim().replace(/^\[|\]$/g, "");
  const ipv4 = (s: string) => { if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(s)) return null; const p = s.split(".").map(Number); return p.every((n) => n <= 255) ? p.join(".") : null; };
  const directa = ipv4(v);
  if (directa) return directa;
  if (!v.includes(":") || !/^[0-9a-fA-F:.]+$/.test(v) || v.length > 45) return null;
  const mapeada = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(v);
  if (mapeada) return ipv4(mapeada[1]!);
  if (v.includes(".")) return null;                                   // IPv4 embebida en otra forma: no se acepta
  const partes = v.split("::");
  if (partes.length > 2) return null;
  const izq = partes[0] ? partes[0].split(":") : [], der = partes.length === 2 && partes[1] ? partes[1].split(":") : [];
  if (partes.length === 1 && izq.length !== 8) return null;
  if (partes.length === 2 && izq.length + der.length > 7) return null;
  const hex = [...izq, ...Array(partes.length === 2 ? 8 - izq.length - der.length : 0).fill("0"), ...der];
  if (hex.length !== 8 || !hex.every((h) => /^[0-9a-fA-F]{1,4}$/.test(h))) return null;
  return hex.slice(0, 4).map((h) => parseInt(h, 16).toString(16)).join(":") + "::/64";
}

/** IP del cliente según el modo de confianza configurado. Devuelve null cuando no hay una IP en la que se pueda confiar. */
export function ipDe(h: { get(nombre: string): string | null }, cfg: ConfigIp = configIp()): string | null {
  switch (cfg.modo) {
    case "ninguno": return null;
    case "saltos": {
      const partes = (h.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      if (partes.length < cfg.saltos) return null;                    // menos entradas que proxies declarados: configuración o petición anómala
      return normalizarIp(partes[partes.length - cfg.saltos]!);
    }
    case "cabecera": {
      // Si la plataforma AGREGA su valor a lo que mandó el cliente, el primero es del cliente; el último es el que agregó el proxy confiable.
      const v = h.get(cfg.cabecera);
      return v ? normalizarIp(v.split(",").pop()!) : null;
    }
    case "cloudflare": {
      const secreto = h.get("x-arbur-origen");
      if (!secreto || !iguales(secreto, cfg.secreto)) return null;    // no se pudo confirmar que viene de Cloudflare
      const v = h.get("cf-connecting-ip");
      return v ? normalizarIp(v) : null;
    }
  }
}
