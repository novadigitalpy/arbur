
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "auditoria": {
                  Row: {
                    "accion": string,"actor_id": string | null,"antes": Json | null,"creado_en": string,"despues": Json | null,"entidad": string,"entidad_id": string | null,"id": number,"ip": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "accion": string,"actor_id"?: string | null,"antes"?: Json | null,"creado_en"?: string,"despues"?: Json | null,"entidad": string,"entidad_id"?: string | null,"id"?: never,"ip"?: string | null
                  }
                  Update: {
                    "accion"?: string,"actor_id"?: string | null,"antes"?: Json | null,"creado_en"?: string,"despues"?: Json | null,"entidad"?: string,"entidad_id"?: string | null,"id"?: never,"ip"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"billeteras": {
                  Row: {
                    "actualizado_en": string,"profesional_id": string,"retenido_gs": number,"saldo_gs": number
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"profesional_id": string,"retenido_gs"?: number,"saldo_gs"?: number
                  }
                  Update: {
                    "actualizado_en"?: string,"profesional_id"?: string,"retenido_gs"?: number,"saldo_gs"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "billeteras_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: true
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    }
                  ]
                },"categorias": {
                  Row: {
                    "activo": boolean,"color_clave": string,"descripcion": string | null,"icono": string | null,"id": string,"nombre": string,"orden": number,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"color_clave"?: string,"descripcion"?: string | null,"icono"?: string | null,"id"?: string,"nombre": string,"orden"?: number,"slug": string
                  }
                  Update: {
                    "activo"?: boolean,"color_clave"?: string,"descripcion"?: string | null,"icono"?: string | null,"id"?: string,"nombre"?: string,"orden"?: number,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ciudades": {
                  Row: {
                    "activo": boolean,"departamento_id": string,"id": string,"nombre": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"departamento_id": string,"id"?: string,"nombre": string,"slug": string
                  }
                  Update: {
                    "activo"?: boolean,"departamento_id"?: string,"id"?: string,"nombre"?: string,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ciudades_departamento_id_fkey"
      columns: ["departamento_id"]
isOneToOne: false
      referencedRelation: "departamentos"
      referencedColumns: ["id"]
    }
                  ]
                },"comisiones_config": {
                  Row: {
                    "categoria_id": string | null,"creado_en": string,"creado_por": string | null,"id": string,"monto_max_gs": number | null,"monto_min_gs": number | null,"porcentaje": number,"vigente_desde": string
                  }
                  ComputedFields: never
                  Insert: {
                    "categoria_id"?: string | null,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"monto_max_gs"?: number | null,"monto_min_gs"?: number | null,"porcentaje": number,"vigente_desde"?: string
                  }
                  Update: {
                    "categoria_id"?: string | null,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"monto_max_gs"?: number | null,"monto_min_gs"?: number | null,"porcentaje"?: number,"vigente_desde"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comisiones_config_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    }
                  ]
                },"configuracion": {
                  Row: {
                    "actualizado_en": string,"clave": string,"descripcion": string | null,"valor": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"clave": string,"descripcion"?: string | null,"valor": NonNullable<Json>
                  }
                  Update: {
                    "actualizado_en"?: string,"clave"?: string,"descripcion"?: string | null,"valor"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"cotizaciones": {
                  Row: {
                    "comision_estimada_gs": number,"creado_en": string,"estado": Database["public"]['Enums']["estado_cotizacion"],"id": string,"mensaje": string | null,"monto_gs": number,"pedido_id": string,"profesional_id": string,"valida_hasta": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comision_estimada_gs"?: number,"creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_cotizacion"],"id"?: string,"mensaje"?: string | null,"monto_gs": number,"pedido_id": string,"profesional_id": string,"valida_hasta": string
                  }
                  Update: {
                    "comision_estimada_gs"?: number,"creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_cotizacion"],"id"?: string,"mensaje"?: string | null,"monto_gs"?: number,"pedido_id"?: string,"profesional_id"?: string,"valida_hasta"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cotizaciones_pedido_id_fkey"
      columns: ["pedido_id"]
isOneToOne: false
      referencedRelation: "pedidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cotizaciones_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    }
                  ]
                },"departamentos": {
                  Row: {
                    "codigo": number,"id": string,"nombre": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "codigo": number,"id"?: string,"nombre": string,"slug": string
                  }
                  Update: {
                    "codigo"?: number,"id"?: string,"nombre"?: string,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"direcciones": {
                  Row: {
                    "alias": string,"calle": string,"ciudad_id": string,"creado_en": string,"es_principal": boolean,"id": string,"lat": number | null,"lng": number | null,"perfil_id": string,"referencia": string | null,"zona_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alias"?: string,"calle": string,"ciudad_id": string,"creado_en"?: string,"es_principal"?: boolean,"id"?: string,"lat"?: number | null,"lng"?: number | null,"perfil_id": string,"referencia"?: string | null,"zona_id"?: string | null
                  }
                  Update: {
                    "alias"?: string,"calle"?: string,"ciudad_id"?: string,"creado_en"?: string,"es_principal"?: boolean,"id"?: string,"lat"?: number | null,"lng"?: number | null,"perfil_id"?: string,"referencia"?: string | null,"zona_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "direcciones_ciudad_id_fkey"
      columns: ["ciudad_id"]
isOneToOne: false
      referencedRelation: "ciudades"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "direcciones_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "direcciones_zona_id_fkey"
      columns: ["zona_id"]
isOneToOne: false
      referencedRelation: "zonas"
      referencedColumns: ["id"]
    }
                  ]
                },"fotos_trabajos": {
                  Row: {
                    "creado_en": string,"descripcion": string | null,"id": string,"orden": number,"path": string,"profesional_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"descripcion"?: string | null,"id"?: string,"orden"?: number,"path": string,"profesional_id": string
                  }
                  Update: {
                    "creado_en"?: string,"descripcion"?: string | null,"id"?: string,"orden"?: number,"path"?: string,"profesional_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fotos_trabajos_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    }
                  ]
                },"invitaciones": {
                  Row: {
                    "activa": boolean,"categoria_id": string | null,"ciudad_id": string | null,"codigo": string,"creado_en": string,"creado_por": string | null,"id": string,"nota": string | null,"usos": number,"usos_max": number
                  }
                  ComputedFields: never
                  Insert: {
                    "activa"?: boolean,"categoria_id"?: string | null,"ciudad_id"?: string | null,"codigo": string,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"nota"?: string | null,"usos"?: number,"usos_max"?: number
                  }
                  Update: {
                    "activa"?: boolean,"categoria_id"?: string | null,"ciudad_id"?: string | null,"codigo"?: string,"creado_en"?: string,"creado_por"?: string | null,"id"?: string,"nota"?: string | null,"usos"?: number,"usos_max"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitaciones_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    },
                    {
      foreignKeyName: "invitaciones_ciudad_id_fkey"
      columns: ["ciudad_id"]
isOneToOne: false
      referencedRelation: "ciudades"
      referencedColumns: ["id"]
    },
                    {
      foreignKeyName: "invitaciones_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"invitaciones_canjes": {
                  Row: {
                    "creado_en": string,"invitacion_id": string,"profesional_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"invitacion_id": string,"profesional_id": string
                  }
                  Update: {
                    "creado_en"?: string,"invitacion_id"?: string,"profesional_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitaciones_canjes_invitacion_id_fkey"
      columns: ["invitacion_id"]
isOneToOne: false
      referencedRelation: "invitaciones"
      referencedColumns: ["id"]
    },
                    {
      foreignKeyName: "invitaciones_canjes_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: true
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    }
                  ]
                },"plantillas_notificacion": {
                  Row: {
                    "activa": boolean,"actualizado_en": string,"canal_email": boolean,"canal_push": boolean,"cuerpo": string | null,"nombre": string,"tipo": string,"titulo": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activa"?: boolean,"actualizado_en"?: string,"canal_email"?: boolean,"canal_push"?: boolean,"cuerpo"?: string | null,"nombre": string,"tipo": string,"titulo"?: string | null
                  }
                  Update: {
                    "activa"?: boolean,"actualizado_en"?: string,"canal_email"?: boolean,"canal_push"?: boolean,"cuerpo"?: string | null,"nombre": string,"tipo": string,"titulo"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"preferencias_notificacion": {
                  Row: {
                    "actualizado_en": string,"email": boolean,"perfil_id": string,"push": boolean,"silenciados": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"email"?: boolean,"perfil_id": string,"push"?: boolean,"silenciados"?: (string)[]
                  }
                  Update: {
                    "actualizado_en"?: string,"email"?: boolean,"perfil_id": string,"push"?: boolean,"silenciados"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "preferencias_notificacion_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: true
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"push_suscripciones": {
                  Row: {
                    "agente": string | null,"auth": string,"creado_en": string,"endpoint": string,"id": string,"p256dh": string,"perfil_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agente"?: string | null,"auth": string,"creado_en"?: string,"endpoint": string,"id"?: string,"p256dh": string,"perfil_id": string
                  }
                  Update: {
                    "agente"?: string | null,"auth": string,"creado_en"?: string,"endpoint": string,"id"?: string,"p256dh": string,"perfil_id": string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_suscripciones_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"interesados": {
                  Row: {
                    "categoria_id": string | null,"ciudad_id": string,"consentimiento": boolean,"creado_en": string,"email": string | null,"id": string,"origen": string,"telefono": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "categoria_id"?: string | null,"ciudad_id": string,"consentimiento": boolean,"creado_en"?: string,"email"?: string | null,"id"?: string,"origen"?: string,"telefono"?: string | null
                  }
                  Update: {
                    "categoria_id"?: string | null,"ciudad_id"?: string,"consentimiento"?: boolean,"creado_en"?: string,"email"?: string | null,"id"?: string,"origen"?: string,"telefono"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "interesados_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interesados_ciudad_id_fkey"
      columns: ["ciudad_id"]
isOneToOne: false
      referencedRelation: "ciudades"
      referencedColumns: ["id"]
    }
                  ]
                },"mensajes": {
                  Row: {
                    "adjunto_path": string | null,"creado_en": string,"cuerpo": string,"emisor_id": string,"filtrado": boolean,"id": string,"leido_en": string | null,"pedido_id": string,"profesional_id": string,"oculto": boolean,"oculto_motivo": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adjunto_path"?: string | null,"creado_en"?: string,"cuerpo": string,"emisor_id": string,"filtrado"?: boolean,"id"?: string,"leido_en"?: string | null,"pedido_id": string,"profesional_id": string,"oculto"?: boolean,"oculto_motivo"?: string | null
                  }
                  Update: {
                    "adjunto_path"?: string | null,"creado_en"?: string,"cuerpo"?: string,"emisor_id"?: string,"filtrado"?: boolean,"id"?: string,"leido_en"?: string | null,"pedido_id"?: string,"profesional_id"?: string,"oculto"?: boolean,"oculto_motivo"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "mensajes_emisor_id_fkey"
      columns: ["emisor_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mensajes_pedido_id_fkey"
      columns: ["pedido_id"]
isOneToOne: false
      referencedRelation: "pedidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "mensajes_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    }
                  ]
                },"movimientos": {
                  Row: {
                    "billetera_id": string,"creado_en": string,"creado_por": string | null,"delta_retenido_gs": number,"delta_saldo_gs": number,"id": string,"idempotency_key": string,"monto_gs": number,"motivo": string | null,"pedido_id": string | null,"recarga_id": string | null,"retenido_post_gs": number,"saldo_post_gs": number,"tipo": Database["public"]['Enums']["tipo_movimiento"]
                  }
                  ComputedFields: never
                  Insert: {
                    "billetera_id": string,"creado_en"?: string,"creado_por"?: string | null,"delta_retenido_gs": number,"delta_saldo_gs": number,"id"?: string,"idempotency_key": string,"monto_gs": number,"motivo"?: string | null,"pedido_id"?: string | null,"recarga_id"?: string | null,"retenido_post_gs": number,"saldo_post_gs": number,"tipo": Database["public"]['Enums']["tipo_movimiento"]
                  }
                  Update: {
                    "billetera_id"?: string,"creado_en"?: string,"creado_por"?: string | null,"delta_retenido_gs"?: number,"delta_saldo_gs"?: number,"id"?: string,"idempotency_key"?: string,"monto_gs"?: number,"motivo"?: string | null,"pedido_id"?: string | null,"recarga_id"?: string | null,"retenido_post_gs"?: number,"saldo_post_gs"?: number,"tipo"?: Database["public"]['Enums']["tipo_movimiento"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "movimientos_billetera_id_fkey"
      columns: ["billetera_id"]
isOneToOne: false
      referencedRelation: "billeteras"
      referencedColumns: ["profesional_id"]
    },{
      foreignKeyName: "movimientos_pedido_id_fkey"
      columns: ["pedido_id"]
isOneToOne: false
      referencedRelation: "pedidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "movimientos_recarga_id_fkey"
      columns: ["recarga_id"]
isOneToOne: false
      referencedRelation: "recargas"
      referencedColumns: ["id"]
    }
                  ]
                },"notificaciones": {
                  Row: {
                    "canales_enviados": NonNullable<Json>,"creado_en": string,"cuerpo": string | null,"id": string,"leida": boolean,"perfil_id": string,"tipo": string,"titulo": string,"url": string | null,"intentos": number,"procesada_en": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "canales_enviados"?: NonNullable<Json>,"creado_en"?: string,"cuerpo"?: string | null,"id"?: string,"leida"?: boolean,"perfil_id": string,"tipo": string,"titulo": string,"url"?: string | null,"intentos"?: number,"procesada_en"?: string | null
                  }
                  Update: {
                    "canales_enviados"?: NonNullable<Json>,"creado_en"?: string,"cuerpo"?: string | null,"id"?: string,"leida"?: boolean,"perfil_id"?: string,"tipo"?: string,"titulo"?: string,"url"?: string | null,"intentos"?: number,"procesada_en"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notificaciones_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pedidos": {
                  Row: {
                    "actualizado_en": string,"autoconfirma_en": string | null,"ciudad_id": string,"cliente_id": string,"comision_gs": number | null,"comision_pct": number | null,"completado_en": string | null,"cotizacion_aceptada_id": string | null,"creado_en": string,"descripcion": string,"direccion_id": string | null,"estado": Database["public"]['Enums']["estado_pedido"],"expira_en": string | null,"fecha_preferida": string | null,"fotos": (string)[],"franja": Database["public"]['Enums']["franja_horaria"],"id": string,"modo": Database["public"]['Enums']["modo_pedido"],"monto_acordado_gs": number | null,"profesional_id": string | null,"servicio_id": string,"terminado_en": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"autoconfirma_en"?: string | null,"ciudad_id": string,"cliente_id": string,"comision_gs"?: number | null,"comision_pct"?: number | null,"completado_en"?: string | null,"cotizacion_aceptada_id"?: string | null,"creado_en"?: string,"descripcion": string,"direccion_id"?: string | null,"estado"?: Database["public"]['Enums']["estado_pedido"],"expira_en"?: string | null,"fecha_preferida"?: string | null,"fotos"?: (string)[],"franja"?: Database["public"]['Enums']["franja_horaria"],"id"?: string,"modo"?: Database["public"]['Enums']["modo_pedido"],"monto_acordado_gs"?: number | null,"profesional_id"?: string | null,"servicio_id": string,"terminado_en"?: string | null
                  }
                  Update: {
                    "actualizado_en"?: string,"autoconfirma_en"?: string | null,"ciudad_id"?: string,"cliente_id"?: string,"comision_gs"?: number | null,"comision_pct"?: number | null,"completado_en"?: string | null,"cotizacion_aceptada_id"?: string | null,"creado_en"?: string,"descripcion"?: string,"direccion_id"?: string | null,"estado"?: Database["public"]['Enums']["estado_pedido"],"expira_en"?: string | null,"fecha_preferida"?: string | null,"fotos"?: (string)[],"franja"?: Database["public"]['Enums']["franja_horaria"],"id"?: string,"modo"?: Database["public"]['Enums']["modo_pedido"],"monto_acordado_gs"?: number | null,"profesional_id"?: string | null,"servicio_id"?: string,"terminado_en"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pedidos_ciudad_id_fkey"
      columns: ["ciudad_id"]
isOneToOne: false
      referencedRelation: "ciudades"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pedidos_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pedidos_cotizacion_aceptada_fk"
      columns: ["cotizacion_aceptada_id"]
isOneToOne: false
      referencedRelation: "cotizaciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pedidos_direccion_id_fkey"
      columns: ["direccion_id"]
isOneToOne: false
      referencedRelation: "direcciones"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "pedidos_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    },{
      foreignKeyName: "pedidos_servicio_id_fkey"
      columns: ["servicio_id"]
isOneToOne: false
      referencedRelation: "servicios"
      referencedColumns: ["id"]
    }
                  ]
                },"pedidos_estados": {
                  Row: {
                    "a": Database["public"]['Enums']["estado_pedido"],"actor_id": string | null,"creado_en": string,"de": Database["public"]['Enums']["estado_pedido"] | null,"id": string,"motivo": string | null,"pedido_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "a": Database["public"]['Enums']["estado_pedido"],"actor_id"?: string | null,"creado_en"?: string,"de"?: Database["public"]['Enums']["estado_pedido"] | null,"id"?: string,"motivo"?: string | null,"pedido_id": string
                  }
                  Update: {
                    "a"?: Database["public"]['Enums']["estado_pedido"],"actor_id"?: string | null,"creado_en"?: string,"de"?: Database["public"]['Enums']["estado_pedido"] | null,"id"?: string,"motivo"?: string | null,"pedido_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pedidos_estados_pedido_id_fkey"
      columns: ["pedido_id"]
isOneToOne: false
      referencedRelation: "pedidos"
      referencedColumns: ["id"]
    }
                  ]
                },"perfiles": {
                  Row: {
                    "actualizado_en": string,"apellido": string | null,"creado_en": string,"es_admin": boolean,"estado": Database["public"]['Enums']["estado_cuenta"],"foto_path": string | null,"id": string,"nombre": string | null,"telefono": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"apellido"?: string | null,"creado_en"?: string,"es_admin"?: boolean,"estado"?: Database["public"]['Enums']["estado_cuenta"],"foto_path"?: string | null,"id": string,"nombre"?: string | null,"telefono"?: string | null
                  }
                  Update: {
                    "actualizado_en"?: string,"apellido"?: string | null,"creado_en"?: string,"es_admin"?: boolean,"estado"?: Database["public"]['Enums']["estado_cuenta"],"foto_path"?: string | null,"id"?: string,"nombre"?: string | null,"telefono"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"planes": {
                  Row: {
                    "activo": boolean,"beneficios": NonNullable<Json>,"duracion_dias": number,"id": string,"nombre": string,"precio_gs": number,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"beneficios"?: NonNullable<Json>,"duracion_dias": number,"id"?: string,"nombre": string,"precio_gs": number,"slug": string
                  }
                  Update: {
                    "activo"?: boolean,"beneficios"?: NonNullable<Json>,"duracion_dias"?: number,"id"?: string,"nombre"?: string,"precio_gs"?: number,"slug"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profesional_cobertura": {
                  Row: {
                    "ciudad_id": string,"id": string,"profesional_id": string,"zona_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ciudad_id": string,"id"?: string,"profesional_id": string,"zona_id"?: string | null
                  }
                  Update: {
                    "ciudad_id"?: string,"id"?: string,"profesional_id"?: string,"zona_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profesional_cobertura_ciudad_id_fkey"
      columns: ["ciudad_id"]
isOneToOne: false
      referencedRelation: "ciudades"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profesional_cobertura_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    },{
      foreignKeyName: "profesional_cobertura_zona_id_fkey"
      columns: ["zona_id"]
isOneToOne: false
      referencedRelation: "zonas"
      referencedColumns: ["id"]
    }
                  ]
                },"profesional_plan_publico": {
                  Row: {
                    "etiqueta": string,"hasta": string,"profesional_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "etiqueta": string,"hasta": string,"profesional_id": string
                  }
                  Update: {
                    "etiqueta"?: string,"hasta"?: string,"profesional_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profesional_plan_publico_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: true
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    }
                  ]
                },"profesional_servicios": {
                  Row: {
                    "activo": boolean,"creado_en": string,"descripcion": string | null,"id": string,"precio_desde_gs": number | null,"profesional_id": string,"servicio_id": string,"titulo": string,"unidad": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"creado_en"?: string,"descripcion"?: string | null,"id"?: string,"precio_desde_gs"?: number | null,"profesional_id": string,"servicio_id": string,"titulo": string,"unidad"?: string | null
                  }
                  Update: {
                    "activo"?: boolean,"creado_en"?: string,"descripcion"?: string | null,"id"?: string,"precio_desde_gs"?: number | null,"profesional_id"?: string,"servicio_id"?: string,"titulo"?: string,"unidad"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "profesional_servicios_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    },{
      foreignKeyName: "profesional_servicios_servicio_id_fkey"
      columns: ["servicio_id"]
isOneToOne: false
      referencedRelation: "servicios"
      referencedColumns: ["id"]
    }
                  ]
                },"profesionales": {
                  Row: {
                    "actualizado_en": string,"anios_experiencia": number | null,"calificacion_prom": number,"creado_en": string,"descripcion": string | null,"destacado_hasta": string | null,"estado_verificacion": Database["public"]['Enums']["estado_verificacion"],"foto_path": string | null,"nombre_publico": string,"perfil_id": string,"resenas_total": number,"slug": string,"tiempo_resp_prom_min": number | null,"trabajos_completados": number,"visible": boolean,"fundador": boolean,"insignia_antecedentes": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "actualizado_en"?: string,"anios_experiencia"?: number | null,"calificacion_prom"?: number,"creado_en"?: string,"descripcion"?: string | null,"destacado_hasta"?: string | null,"estado_verificacion"?: Database["public"]['Enums']["estado_verificacion"],"foto_path"?: string | null,"nombre_publico": string,"perfil_id": string,"resenas_total"?: number,"slug"?: string,"tiempo_resp_prom_min"?: number | null,"trabajos_completados"?: number,"visible"?: boolean,"fundador"?: boolean,"insignia_antecedentes"?: boolean
                  }
                  Update: {
                    "actualizado_en"?: string,"anios_experiencia"?: number | null,"calificacion_prom"?: number,"creado_en"?: string,"descripcion"?: string | null,"destacado_hasta"?: string | null,"estado_verificacion"?: Database["public"]['Enums']["estado_verificacion"],"foto_path"?: string | null,"nombre_publico"?: string,"perfil_id"?: string,"resenas_total"?: number,"slug"?: string,"tiempo_resp_prom_min"?: number | null,"trabajos_completados"?: number,"visible"?: boolean,"fundador"?: boolean,"insignia_antecedentes"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "profesionales_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: true
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"recargas": {
                  Row: {
                    "comprobante_path": string | null,"creado_en": string,"estado": Database["public"]['Enums']["estado_recarga"],"id": string,"idempotency_key": string | null,"metodo": string,"monto_gs": number,"motivo_rechazo": string | null,"profesional_id": string,"ref_externa": string | null,"revisado_en": string | null,"revisado_por": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "comprobante_path"?: string | null,"creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_recarga"],"id"?: string,"idempotency_key"?: string | null,"metodo": string,"monto_gs": number,"motivo_rechazo"?: string | null,"profesional_id": string,"ref_externa"?: string | null,"revisado_en"?: string | null,"revisado_por"?: string | null
                  }
                  Update: {
                    "comprobante_path"?: string | null,"creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_recarga"],"id"?: string,"idempotency_key"?: string | null,"metodo"?: string,"monto_gs"?: number,"motivo_rechazo"?: string | null,"profesional_id"?: string,"ref_externa"?: string | null,"revisado_en"?: string | null,"revisado_por"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recargas_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    },{
      foreignKeyName: "recargas_revisado_por_fkey"
      columns: ["revisado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"resenas_reportes": {
                  Row: {
                    "id": string,"resena_id": string,"reportado_por": string,"motivo": string,"detalle": string | null,"estado": string,"resolucion": string | null,"resuelto_por": string | null,"creado_en": string,"resuelto_en": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"resena_id"?: string,"reportado_por"?: string,"motivo"?: string,"detalle"?: string | null,"estado"?: string,"resolucion"?: string | null,"resuelto_por"?: string | null,"creado_en"?: string,"resuelto_en"?: string | null
                  }
                  Update: {
                    "id"?: string,"resena_id"?: string,"reportado_por"?: string,"motivo"?: string,"detalle"?: string | null,"estado"?: string,"resolucion"?: string | null,"resuelto_por"?: string | null,"creado_en"?: string,"resuelto_en"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "resenas_reportes_resena_id_fkey"
      columns: ["resena_id"]
isOneToOne: false
      referencedRelation: "resenas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_reportes_reportado_por_fkey"
      columns: ["reportado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_reportes_resuelto_por_fkey"
      columns: ["resuelto_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reclamos_mensajes": {
                  Row: {
                    "id": string,"reclamo_id": string,"autor_id": string,"rol": string,"cuerpo": string,"fotos": (string)[],"creado_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"reclamo_id"?: string,"autor_id"?: string,"rol"?: string,"cuerpo"?: string,"fotos"?: (string)[],"creado_en"?: string
                  }
                  Update: {
                    "id"?: string,"reclamo_id"?: string,"autor_id"?: string,"rol"?: string,"cuerpo"?: string,"fotos"?: (string)[],"creado_en"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reclamos_mensajes_reclamo_id_fkey"
      columns: ["reclamo_id"]
isOneToOne: false
      referencedRelation: "reclamos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reclamos_mensajes_autor_id_fkey"
      columns: ["autor_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"chequeos_sistema": {
                  Row: {
                    "id": number,"clave": string,"ok": boolean,"detalle": string | null,"creado_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"clave"?: string,"ok"?: boolean,"detalle"?: string | null,"creado_en"?: string
                  }
                  Update: {
                    "id"?: number,"clave"?: string,"ok"?: boolean,"detalle"?: string | null,"creado_en"?: string
                  }
                  Relationships: []
                },"solicitudes_privacidad": {
                  Row: {
                    "id": string,"perfil_id": string,"motivo": string | null,"estado": string,"nota": string | null,"atendida_por": string | null,"atendida_en": string | null,"creado_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"perfil_id"?: string,"motivo"?: string | null,"estado"?: string,"nota"?: string | null,"atendida_por"?: string | null,"atendida_en"?: string | null,"creado_en"?: string
                  }
                  Update: {
                    "id"?: string,"perfil_id"?: string,"motivo"?: string | null,"estado"?: string,"nota"?: string | null,"atendida_por"?: string | null,"atendida_en"?: string | null,"creado_en"?: string
                  }
                  Relationships: [{
      foreignKeyName: "solicitudes_privacidad_perfil_id_fkey"
      columns: ["perfil_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "solicitudes_privacidad_atendida_por_fkey"
      columns: ["atendida_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }]
                },"auditoria_archivo": {
                  Row: {
                    "id": number,"actor_id": string | null,"accion": string,"entidad": string,"entidad_id": string | null,"antes": Json | null,"despues": Json | null,"ip": string | null,"creado_en": string,"archivado_en": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: number,"actor_id"?: string | null,"accion"?: string,"entidad"?: string,"entidad_id"?: string | null,"antes"?: Json | null,"despues"?: Json | null,"ip"?: string | null,"creado_en"?: string,"archivado_en"?: string
                  }
                  Update: {
                    "id"?: number,"actor_id"?: string | null,"accion"?: string,"entidad"?: string,"entidad_id"?: string | null,"antes"?: Json | null,"despues"?: Json | null,"ip"?: string | null,"creado_en"?: string,"archivado_en"?: string
                  }
                  Relationships: []
                },"reclamos": {
                  Row: {
                    "creado_en": string,"creado_por": string,"descripcion": string | null,"estado": Database["public"]['Enums']["estado_reclamo"],"id": string,"motivo": string,"pedido_id": string,"resolucion": string | null,"resuelto_en": string | null,"resuelto_por": string | null,"resultado": string | null,"fotos": (string)[],"tomado_por": string | null,"tomado_en": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"creado_por": string,"descripcion"?: string | null,"estado"?: Database["public"]['Enums']["estado_reclamo"],"id"?: string,"motivo": string,"pedido_id": string,"resolucion"?: string | null,"resuelto_en"?: string | null,"resuelto_por"?: string | null,"resultado"?: string | null,"fotos"?: (string)[],"tomado_por"?: string | null,"tomado_en"?: string | null
                  }
                  Update: {
                    "creado_en"?: string,"creado_por"?: string,"descripcion"?: string | null,"estado"?: Database["public"]['Enums']["estado_reclamo"],"id"?: string,"motivo"?: string,"pedido_id"?: string,"resolucion"?: string | null,"resuelto_en"?: string | null,"resuelto_por"?: string | null,"resultado"?: string | null,"fotos"?: (string)[],"tomado_por"?: string | null,"tomado_en"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reclamos_creado_por_fkey"
      columns: ["creado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reclamos_pedido_id_fkey"
      columns: ["pedido_id"]
isOneToOne: false
      referencedRelation: "pedidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reclamos_resuelto_por_fkey"
      columns: ["resuelto_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"resenas": {
                  Row: {
                    "calificacion": number,"cliente_id": string,"comentario": string | null,"creado_en": string,"id": string,"pedido_id": string,"profesional_id": string,"respuesta_pro": string | null,"visible": boolean,"mostrar_nombre": boolean,"editada_en": string | null,"respuesta_en": string | null,"moderacion_motivo": string | null,"moderada_por": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "calificacion": number,"cliente_id": string,"comentario"?: string | null,"creado_en"?: string,"id"?: string,"pedido_id": string,"profesional_id": string,"respuesta_pro"?: string | null,"visible"?: boolean,"mostrar_nombre"?: boolean,"editada_en"?: string | null,"respuesta_en"?: string | null,"moderacion_motivo"?: string | null,"moderada_por"?: string | null
                  }
                  Update: {
                    "calificacion"?: number,"cliente_id"?: string,"comentario"?: string | null,"creado_en"?: string,"id"?: string,"pedido_id"?: string,"profesional_id"?: string,"respuesta_pro"?: string | null,"visible"?: boolean,"mostrar_nombre"?: boolean,"editada_en"?: string | null,"respuesta_en"?: string | null,"moderacion_motivo"?: string | null,"moderada_por"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "resenas_cliente_id_fkey"
      columns: ["cliente_id"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_pedido_id_fkey"
      columns: ["pedido_id"]
isOneToOne: true
      referencedRelation: "pedidos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "resenas_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    }
                  ]
                },"servicios": {
                  Row: {
                    "activo": boolean,"categoria_id": string,"descripcion": string | null,"id": string,"nombre": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"categoria_id": string,"descripcion"?: string | null,"id"?: string,"nombre": string,"slug": string
                  }
                  Update: {
                    "activo"?: boolean,"categoria_id"?: string,"descripcion"?: string | null,"id"?: string,"nombre"?: string,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "servicios_categoria_id_fkey"
      columns: ["categoria_id"]
isOneToOne: false
      referencedRelation: "categorias"
      referencedColumns: ["id"]
    }
                  ]
                },"suscripciones": {
                  Row: {
                    "desde": string,"estado": Database["public"]['Enums']["estado_suscripcion"],"hasta": string,"id": string,"movimiento_id": string | null,"plan_id": string,"profesional_id": string,"aviso_vencimiento_en": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "desde": string,"estado"?: Database["public"]['Enums']["estado_suscripcion"],"hasta": string,"id"?: string,"movimiento_id"?: string | null,"plan_id": string,"profesional_id": string,"aviso_vencimiento_en"?: string | null
                  }
                  Update: {
                    "desde"?: string,"estado"?: Database["public"]['Enums']["estado_suscripcion"],"hasta"?: string,"id"?: string,"movimiento_id"?: string | null,"plan_id"?: string,"profesional_id"?: string,"aviso_vencimiento_en"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "suscripciones_movimiento_id_fkey"
      columns: ["movimiento_id"]
isOneToOne: false
      referencedRelation: "movimientos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suscripciones_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "planes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suscripciones_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    }
                  ]
                },"verificaciones": {
                  Row: {
                    "creado_en": string,"estado": Database["public"]['Enums']["estado_documento"],"id": string,"motivo_rechazo": string | null,"path": string,"profesional_id": string,"revisado_en": string | null,"revisado_por": string | null,"tipo": Database["public"]['Enums']["tipo_verificacion"],"purgado_en": string | null,"purgar_desde": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_documento"],"id"?: string,"motivo_rechazo"?: string | null,"path": string,"profesional_id": string,"revisado_en"?: string | null,"revisado_por"?: string | null,"tipo": Database["public"]['Enums']["tipo_verificacion"],"purgado_en"?: string | null,"purgar_desde"?: string | null
                  }
                  Update: {
                    "creado_en"?: string,"estado"?: Database["public"]['Enums']["estado_documento"],"id"?: string,"motivo_rechazo"?: string | null,"path"?: string,"profesional_id"?: string,"revisado_en"?: string | null,"revisado_por"?: string | null,"tipo"?: Database["public"]['Enums']["tipo_verificacion"],"purgado_en"?: string | null,"purgar_desde"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "verificaciones_profesional_id_fkey"
      columns: ["profesional_id"]
isOneToOne: false
      referencedRelation: "profesionales"
      referencedColumns: ["perfil_id"]
    },{
      foreignKeyName: "verificaciones_revisado_por_fkey"
      columns: ["revisado_por"]
isOneToOne: false
      referencedRelation: "perfiles"
      referencedColumns: ["id"]
    }
                  ]
                },"zonas": {
                  Row: {
                    "activo": boolean,"ciudad_id": string,"id": string,"nombre": string,"slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activo"?: boolean,"ciudad_id": string,"id"?: string,"nombre": string,"slug": string
                  }
                  Update: {
                    "activo"?: boolean,"ciudad_id"?: string,"id"?: string,"nombre"?: string,"slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "zonas_ciudad_id_fkey"
      columns: ["ciudad_id"]
isOneToOne: false
      referencedRelation: "ciudades"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "fn_aceptar_cotizacion":
{ Args: { "p_cotizacion_id": string,"p_idem"?: string }; Returns: string
                           },
"fn_ajuste_admin":
{ Args: { "p_delta_gs": number,"p_idem": string,"p_motivo": string,"p_profesional_id": string }; Returns: string
                           },
"fn_aprobar_recarga":
{ Args: { "p_recarga_id": string }; Returns: string
                           },
"fn_buscar_profesionales":
{ Args: { "p_calif_min"?: number,"p_categoria"?: string,"p_ciudad"?: string,"p_limite"?: number,"p_offset"?: number,"p_orden"?: string,"p_servicio"?: string,"p_texto"?: string }; Returns: {
              "anios_experiencia": number,"calificacion_prom": number,"categorias": (string)[],"ciudades": (string)[],"descripcion": string,"destacado": boolean,"foto_path": string,"nombre_publico": string,"precio_desde_gs": number,"resenas_total": number,"servicios": (string)[],"slug": string,"total": number,"trabajos_completados": number
            }[]
                           },
"fn_canjear_invitacion":
{ Args: { "p_codigo": string }; Returns: undefined
                           },
"fn_crear_invitacion":
{ Args: { "p_categoria"?: string,"p_ciudad"?: string,"p_nota"?: string,"p_usos_max"?: number }; Returns: string
                           },
"fn_documentos_a_purgar":
{ Args: Record<PropertyKey, never>; Returns: {
              "id": string,"path": string
            }[]
                           },
"fn_enviar_verificacion":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"fn_marcar_purgados":
{ Args: { "p_ids": (string)[] }; Returns: number
                           },
"fn_registrar_vista_documentos":
{ Args: { "p_profesional_id": string }; Returns: undefined
                           },
"fn_resolver_verificacion":
{ Args: { "p_aprobar": boolean,"p_motivo"?: string,"p_profesional_id": string }; Returns: undefined
                           },
"fn_suspender_profesional":
{ Args: { "p_motivo"?: string,"p_profesional_id": string,"p_suspender": boolean }; Returns: undefined
                           },
"fn_validar_invitacion":
{ Args: { "p_codigo": string }; Returns: {
              "categoria": string,"ciudad": string
            }[]
                           },
"fn_aviso_masivo":
{ Args: { "p_audiencia": string,"p_ciudad"?: string,"p_cuerpo"?: string,"p_titulo": string,"p_url"?: string }; Returns: number
                           },
"fn_borrar_suscripcion":
{ Args: { "p_endpoint": string,"p_secreto": string }; Returns: undefined
                           },
"fn_cerrar_notificacion":
{ Args: { "p_id": string,"p_reintentar"?: boolean,"p_resultado": Json,"p_secreto": string }; Returns: undefined
                           },
"fn_cola_notificaciones":
{ Args: { "p_limite"?: number,"p_secreto": string }; Returns: {
              "cuerpo": string | null,"email": string | null,"id": string,"perfil_id": string,"quiere_email": boolean,"quiere_push": boolean,"suscripciones": Json,"tipo": string,"titulo": string,"url": string | null
            }[]
                           },
"fn_configurar_despachador":
{ Args: { "p_secreto_hash": string }; Returns: undefined
                           },
"fn_estado_despachador":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"fn_guardar_configuracion":
{ Args: { "p_clave": string,"p_valor": Json }; Returns: undefined
                           },
"fn_guardar_plantilla":
{ Args: { "p_activa": boolean,"p_canal_email": boolean,"p_canal_push": boolean,"p_cuerpo": string,"p_tipo": string,"p_titulo": string }; Returns: undefined
                           },
"fn_moderar_mensaje":
{ Args: { "p_mensaje_id": string,"p_motivo"?: string,"p_ocultar": boolean }; Returns: undefined
                           },
"fn_guardar_plan":
{ Args: { "p_activo": boolean,"p_beneficios": Json,"p_duracion_dias": number,"p_id": string,"p_nombre": string,"p_precio_gs": number,"p_slug": string }; Returns: string
                           },
"fn_guardar_comision":
{ Args: { "p_categoria": string,"p_max_gs": number,"p_min_gs": number,"p_porcentaje": number }; Returns: string
                           },
"fn_verificar_ledger":
{ Args: Record<PropertyKey, never>; Returns: {
              "nombre": string,"profesional_id": string,"retenido_calculado": number,"retenido_gs": number,"saldo_calculado": number,"saldo_gs": number
            }[]
                           },
"fn_resumen_financiero":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"fn_cancelar_pedido":
{ Args: { "p_motivo"?: string,"p_pedido_id": string }; Returns: undefined
                           },
"fn_combinaciones_activas":
{ Args: Record<PropertyKey, never>; Returns: {
              "categoria": string,"ciudad": string,"profesionales": number
            }[]
                           },
"fn_editar_resena":
{ Args: { "p_resena": string,"p_calificacion": number,"p_comentario": string,"p_mostrar_nombre": boolean }; Returns: undefined
                           },
"fn_responder_resena":
{ Args: { "p_resena": string,"p_texto": string }; Returns: undefined
                           },
"fn_denunciar_resena":
{ Args: { "p_resena": string,"p_motivo": string,"p_detalle"?: string | null }; Returns: string
                           },
"fn_moderar_resena":
{ Args: { "p_resena": string,"p_ocultar": boolean,"p_motivo"?: string | null }; Returns: undefined
                           },
"fn_resolver_denuncia":
{ Args: { "p_reporte": string,"p_ocultar": boolean,"p_motivo": string }; Returns: undefined
                           },
"fn_alertas_resenas":
{ Args: Record<PropertyKey, never>; Returns: {
              "cliente_id": string,"profesional_id": string,"nombre_profesional": string,"cantidad": number,"promedio": number
            }[]
                           },
"fn_resenas_publicas":
{ Args: { "p_slug": string,"p_limite"?: number,"p_offset"?: number }; Returns: {
              "id": string,"calificacion": number,"comentario": string | null,"respuesta_pro": string | null,"creado_en": string,"servicio": string,"nombre_cliente": string | null,"total": number
            }[]
                           },
"fn_resumen_resenas":
{ Args: { "p_slug": string }; Returns: Json
                           },
"fn_abrir_reclamo":
{ Args: { "p_pedido": string,"p_motivo": string,"p_descripcion": string,"p_fotos"?: (string)[] }; Returns: string
                           },
"fn_responder_reclamo":
{ Args: { "p_reclamo": string,"p_cuerpo": string,"p_fotos"?: (string)[] }; Returns: string
                           },
"fn_tomar_reclamo":
{ Args: { "p_reclamo": string }; Returns: undefined
                           },
"fn_resolver_reclamo":
{ Args: { "p_reclamo": string,"p_resultado": string,"p_resolucion": string }; Returns: undefined
                           },
"fn_generar_codigos_respaldo":
{ Args: Record<PropertyKey, never>; Returns: (string)[]
                           },
"fn_codigos_respaldo_restantes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"fn_recuperar_mfa":
{ Args: { "p_codigo": string }; Returns: boolean
                           },
"fn_dar_admin":
{ Args: { "p_perfil": string,"p_dar": boolean,"p_motivo": string }; Returns: undefined
                           },
"fn_bloquear_cuenta":
{ Args: { "p_perfil": string,"p_bloquear": boolean,"p_motivo": string }; Returns: number
                           },
"fn_buscar_usuarios":
{ Args: { "p_texto"?: string | null,"p_rol"?: string | null,"p_estado"?: string | null,"p_limite"?: number,"p_offset"?: number }; Returns: {
              "id": string,"nombre": string | null,"apellido": string | null,"email": string | null,"telefono": string | null,"es_admin": boolean,"es_profesional": boolean,"estado": string,"creado_en": string,"total": number
            }[]
                           },
"fn_ficha_usuario":
{ Args: { "p_id": string }; Returns: Json
                           },
"fn_guardar_categoria":
{ Args: { "p_id": string | null,"p_nombre": string,"p_slug": string,"p_descripcion": string | null,"p_orden": number,"p_activo": boolean }; Returns: string
                           },
"fn_guardar_servicio":
{ Args: { "p_id": string | null,"p_categoria_id": string,"p_nombre": string,"p_slug": string,"p_descripcion": string | null,"p_activo": boolean }; Returns: string
                           },
"fn_guardar_ciudad":
{ Args: { "p_id": string | null,"p_departamento_id": string,"p_nombre": string,"p_slug": string,"p_activo": boolean }; Returns: string
                           },
"fn_dashboard":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"fn_estado_sistema":
{ Args: Record<PropertyKey, never>; Returns: {
              "clave": string,"ok": boolean,"detalle": string | null,"creado_en": string
            }[]
                           },
"fn_chequear_ahora":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"fn_archivar_auditoria":
{ Args: { "p_hasta": string }; Returns: number
                           },
"fn_exportar_mis_datos":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"fn_solicitar_baja":
{ Args: { "p_motivo"?: string | null }; Returns: string
                           },
"fn_atender_solicitud":
{ Args: { "p_id": string,"p_nota": string }; Returns: undefined
                           },
"fn_completar_pedido":
{ Args: { "p_pedido_id": string }; Returns: undefined
                           },
"fn_comprar_plan":
{ Args: { "p_idem"?: string,"p_plan_id": string }; Returns: string
                           },
"fn_estimar_comision":
{ Args: { "p_monto_gs": number,"p_servicio_id": string }; Returns: {
              "comision_gs": number,"porcentaje": number
            }[]
                           },
"fn_enviar_cotizacion":
{ Args: { "p_mensaje"?: string,"p_monto_gs": number,"p_pedido_id": string }; Returns: string
                           },
"fn_iniciar_pedido":
{ Args: { "p_pedido_id": string }; Returns: undefined
                           },
"fn_marcar_terminado":
{ Args: { "p_pedido_id": string }; Returns: undefined
                           },
"fn_rechazar_recarga":
{ Args: { "p_motivo": string,"p_recarga_id": string }; Returns: undefined
                           },
"fn_reembolso":
{ Args: { "p_motivo": string,"p_pedido_id": string }; Returns: string
                           },
"fn_retirar_cotizacion":
{ Args: { "p_cotizacion_id": string }; Returns: undefined
                           },
"fn_solicitar_recarga":
{ Args: { "p_comprobante_path": string,"p_idem"?: string,"p_metodo": string,"p_monto_gs": number,"p_referencia"?: string }; Returns: string
                           }
          }
          Enums: {
            "estado_cotizacion": "enviada"|"aceptada"|"rechazada"|"retirada"|"expirada","estado_cuenta": "activo"|"bloqueado","estado_documento": "pendiente"|"aprobado"|"rechazado","estado_pedido": "abierto"|"con_cotizaciones"|"aceptado"|"en_curso"|"terminado_por_pro"|"completado"|"cancelado"|"en_disputa"|"expirado","estado_recarga": "pendiente"|"aprobada"|"rechazada","estado_reclamo": "abierto"|"en_revision"|"resuelto"|"rechazado","estado_suscripcion": "activa"|"vencida"|"cancelada","estado_verificacion": "pendiente"|"en_revision"|"aprobado"|"rechazado"|"suspendido","franja_horaria": "manana"|"tarde"|"noche"|"cualquiera","modo_pedido": "directo"|"abierto","tipo_movimiento": "recarga"|"retencion"|"liberacion"|"comision"|"suscripcion"|"ajuste_admin"|"reembolso","tipo_verificacion": "cedula_frente"|"cedula_dorso"|"selfie"|"antecedentes"|"certificado"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "estado_cotizacion": ["enviada", "aceptada", "rechazada", "retirada", "expirada"],"estado_cuenta": ["activo", "bloqueado"],"estado_documento": ["pendiente", "aprobado", "rechazado"],"estado_pedido": ["abierto", "con_cotizaciones", "aceptado", "en_curso", "terminado_por_pro", "completado", "cancelado", "en_disputa", "expirado"],"estado_recarga": ["pendiente", "aprobada", "rechazada"],"estado_reclamo": ["abierto", "en_revision", "resuelto", "rechazado"],"estado_suscripcion": ["activa", "vencida", "cancelada"],"estado_verificacion": ["pendiente", "en_revision", "aprobado", "rechazado", "suspendido"],"franja_horaria": ["manana", "tarde", "noche", "cualquiera"],"modo_pedido": ["directo", "abierto"],"tipo_movimiento": ["recarga", "retencion", "liberacion", "comision", "suscripcion", "ajuste_admin", "reembolso"],"tipo_verificacion": ["cedula_frente", "cedula_dorso", "selfie", "antecedentes", "certificado"]
          }
        }
} as const
