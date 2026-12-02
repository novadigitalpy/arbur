/** Avisos que la persona puede silenciar (las preferencias guardan los desactivados). Los de seguridad/verificación no se silencian. */
export const TIPOS_USUARIO: Record<string, string> = {
  pedido_nuevo: "Pedidos nuevos en mi zona (profesionales)",
  pedido_directo: "Pedidos dirigidos a mí (profesionales)",
  cotizacion_nueva: "Cotizaciones que recibo (clientes)",
  cotizacion_aceptada: "Cuando aceptan mi cotización (profesionales)",
  cotizacion_rechazada: "Cuando eligen a otro profesional",
  trabajo_terminado: "Trabajo terminado, para confirmar (clientes)",
  trabajo_completado: "Trabajo confirmado (profesionales)",
  pedido_cancelado: "Pedidos cancelados",
  mensaje_nuevo: "Mensajes del chat",
};
