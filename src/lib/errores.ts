/** Traduce los códigos de error de la base (fn_* y triggers) a mensajes claros en español paraguayo. */
const MENSAJES: Record<string, string> = {
  NO_AUTENTICADO: "Iniciá sesión para continuar.",
  CUENTA_BLOQUEADA: "Tu cuenta está bloqueada. Escribinos para ayudarte.",
  NO_AUTORIZADO: "No tenés permiso para hacer esto.",
  SALDO_INSUFICIENTE: "No alcanza el saldo de tu billetera. Recargá para continuar.",
  PEDIDO_NO_EXISTE: "No encontramos ese pedido.",
  PEDIDO_NO_ABIERTO: "Este pedido ya no recibe cotizaciones.",
  PEDIDO_EXPIRADO: "Este pedido venció.",
  PEDIDO_NO_ACEPTABLE: "Este pedido ya no se puede aceptar.",
  COTIZACION_NO_VIGENTE: "Esa cotización ya no está vigente.",
  COTIZACION_VENCIDA: "Esa cotización venció.",
  COTIZACION_YA_ENVIADA: "Ya enviaste una cotización para este pedido.",
  PROFESIONAL_NO_APROBADO: "Tu perfil todavía no fue verificado.",
  PROFESIONAL_NO_DISPONIBLE: "Ese profesional no está disponible.",
  FUERA_DE_ZONA: "Este pedido está fuera de tu zona o de tus servicios.",
  AUTOCONTRATACION: "No podés contratarte a vos mismo.",
  CONTACTO_BLOQUEADO:
    "Por tu seguridad, hasta aceptar la cotización no se pueden compartir teléfonos, correos ni enlaces. Podés coordinar todo por este chat.",
  HILO_INVALIDO: "Solo pueden chatear quienes participan del pedido.",
  RESENA_NO_PERMITIDA: "Solo podés calificar trabajos completados.",
  MONTO_INVALIDO: "El monto no es válido.",
  MONTO_MENOR_AL_MINIMO: "El monto es menor al mínimo permitido.",
  COMPROBANTE_INVALIDO: "El comprobante no es válido.",
  MOTIVO_REQUERIDO: "Indicá el motivo.",
  ESTADO_INVALIDO: "Esa acción no se puede hacer en el estado actual.",
  TRANSICION_INVALIDA: "Ese cambio de estado no está permitido.",
  YA_REEMBOLSADO: "Este pedido ya fue reembolsado.",
  PROFESIONAL_NO_EXISTE: "Primero creá tu perfil profesional.",
  PERFIL_INCOMPLETO: "Falta completar tu perfil antes de enviarlo.",
  DEMASIADOS_ARCHIVOS: "Llegaste al máximo de archivos permitidos.",
  RUTA_INVALIDA: "Archivo no válido.",
  INVITACION_INVALIDA: "Ese código de invitación no es válido o ya se usó.",
  COTIZACION_NO_EXISTE: "No encontramos esa cotización.",
  LIMITE_PEDIDOS_ABIERTOS: "Ya tenés 5 pedidos abiertos. Cerrá o cancelá alguno para crear otro.",
  LIMITE_PEDIDOS_DIA: "Llegaste al máximo de pedidos por hoy. Probá mañana.",
  LIMITE_COTIZACIONES_DIA: "Llegaste al máximo de cotizaciones por hoy. Probá mañana.",
  CHAT_CERRADO: "Este chat está cerrado porque el pedido ya terminó.",
  LIMITE_MENSAJES: "Estás enviando mensajes muy rápido. Esperá un momento.",
  REFERENCIA_REQUERIDA: "Ingresá el número de operación o referencia de la transferencia (4 a 40 caracteres).",
  REFERENCIA_REPETIDA: "Ese número de operación ya fue presentado. Revisá que sea el de tu comprobante.",
  DEMASIADAS_PENDIENTES: "Ya tenés recargas esperando revisión. Esperá a que las revisemos para enviar otra.",
  MONTO_MAYOR_AL_MAXIMO: "El monto supera el máximo permitido por recarga.",
  NO_ES_PROFESIONAL: "Esta función es solo para profesionales.",
  RECARGA_NO_EXISTE: "No encontramos esa recarga.",
  PRECIO_INVALIDO: "El precio no es válido.",
  DURACION_INVALIDA: "La duración debe estar entre 1 y 366 días.",
  SLUG_INVALIDO: "El identificador solo admite minúsculas, números y guiones.",
  NOMBRE_INVALIDO: "El nombre no es válido.",
  BENEFICIOS_INVALIDOS: "Los beneficios no son válidos.",
  PLAN_NO_EXISTE: "No encontramos ese plan.",
  PORCENTAJE_INVALIDO: "El porcentaje debe estar entre 0 y 50.",
  LIMITES_INVALIDOS: "Los montos mínimo y máximo no son válidos (el mínimo no puede superar al máximo).",
  CATEGORIA_INVALIDA: "La categoría no existe.",
  PLAN_NO_DISPONIBLE: "Ese plan no está disponible.",
};

/** Devuelve un mensaje para mostrar al usuario. El error técnico real se registra aparte, nunca se muestra. */
export function mensajeDeError(error: { message?: string } | null | undefined): string {
  const texto = error?.message ?? "";
  for (const codigo of Object.keys(MENSAJES)) {
    if (texto.includes(codigo)) return MENSAJES[codigo]!;
  }
  if (/row-level security|permission denied/i.test(texto)) return MENSAJES.NO_AUTORIZADO!;
  return "Ocurrió un problema. Probá de nuevo en unos minutos.";
}
