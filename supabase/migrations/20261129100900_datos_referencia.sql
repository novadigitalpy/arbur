-- M1 · 9/9 (b) · Datos de referencia (idempotentes: se pueden re-ejecutar sin duplicar).
-- GEOGRAFÍA: departamentos con código DGEEC. Ciudades = lista INICIAL de las principales por
-- departamento; debe validarse contra la fuente oficial (DGEEC/INE) y el resto se carga desde el admin.

insert into public.departamentos (codigo, nombre, slug) values
  (0, 'Asunción (Capital)', 'asuncion-capital'),
  (1, 'Concepción', 'concepcion'),
  (2, 'San Pedro', 'san-pedro'),
  (3, 'Cordillera', 'cordillera'),
  (4, 'Guairá', 'guaira'),
  (5, 'Caaguazú', 'caaguazu'),
  (6, 'Caazapá', 'caazapa'),
  (7, 'Itapúa', 'itapua'),
  (8, 'Misiones', 'misiones'),
  (9, 'Paraguarí', 'paraguari'),
  (10, 'Alto Paraná', 'alto-parana'),
  (11, 'Central', 'central'),
  (12, 'Ñeembucú', 'neembucu'),
  (13, 'Amambay', 'amambay'),
  (14, 'Canindeyú', 'canindeyu'),
  (15, 'Presidente Hayes', 'presidente-hayes'),
  (16, 'Boquerón', 'boqueron'),
  (17, 'Alto Paraguay', 'alto-paraguay')
on conflict (codigo) do nothing;

insert into public.ciudades (departamento_id, nombre, slug)
select d.id, v.nombre, v.slug from (values
  (0, 'Asunción', 'asuncion'),
  (1, 'Concepción', 'concepcion'),
  (1, 'Horqueta', 'horqueta'),
  (2, 'San Pedro del Ycuamandyyú', 'san-pedro-del-ycuamandyyu'),
  (2, 'Santaní', 'santani'),
  (2, 'San Estanislao', 'san-estanislao'),
  (3, 'Caacupé', 'caacupe'),
  (3, 'Tobatí', 'tobati'),
  (3, 'Atyrá', 'atyra'),
  (3, 'Eusebio Ayala', 'eusebio-ayala'),
  (4, 'Villarrica', 'villarrica'),
  (4, 'Independencia', 'independencia'),
  (5, 'Coronel Oviedo', 'coronel-oviedo'),
  (5, 'Caaguazú', 'caaguazu'),
  (5, 'Doctor Juan Eulogio Estigarribia', 'doctor-juan-eulogio-estigarribia'),
  (5, 'Repatriación', 'repatriacion'),
  (6, 'Caazapá', 'caazapa'),
  (6, 'San Juan Nepomuceno', 'san-juan-nepomuceno'),
  (7, 'Encarnación', 'encarnacion'),
  (7, 'Cambyretá', 'cambyreta'),
  (7, 'Hohenau', 'hohenau'),
  (7, 'Obligado', 'obligado'),
  (7, 'Natalio', 'natalio'),
  (7, 'Bella Vista', 'bella-vista'),
  (8, 'San Juan Bautista', 'san-juan-bautista'),
  (8, 'Ayolas', 'ayolas'),
  (8, 'Santa Rosa', 'santa-rosa'),
  (9, 'Paraguarí', 'paraguari'),
  (9, 'Carapeguá', 'carapegua'),
  (9, 'Yaguarón', 'yaguaron'),
  (9, 'Pirayú', 'pirayu'),
  (10, 'Ciudad del Este', 'ciudad-del-este'),
  (10, 'Presidente Franco', 'presidente-franco'),
  (10, 'Hernandarias', 'hernandarias'),
  (10, 'Minga Guazú', 'minga-guazu'),
  (10, 'Santa Rita', 'santa-rita'),
  (11, 'San Lorenzo', 'san-lorenzo'),
  (11, 'Luque', 'luque'),
  (11, 'Fernando de la Mora', 'fernando-de-la-mora'),
  (11, 'Lambaré', 'lambare'),
  (11, 'Capiatá', 'capiata'),
  (11, 'Limpio', 'limpio'),
  (11, 'Ñemby', 'nemby'),
  (11, 'Mariano Roque Alonso', 'mariano-roque-alonso'),
  (11, 'Villa Elisa', 'villa-elisa'),
  (11, 'Itauguá', 'itaugua'),
  (11, 'Areguá', 'aregua'),
  (11, 'Ypacaraí', 'ypacarai'),
  (11, 'San Antonio', 'san-antonio'),
  (11, 'Villeta', 'villeta'),
  (11, 'Itá', 'ita'),
  (11, 'Guarambaré', 'guarambare'),
  (11, 'Ypané', 'ypane'),
  (12, 'Pilar', 'pilar'),
  (13, 'Pedro Juan Caballero', 'pedro-juan-caballero'),
  (14, 'Salto del Guairá', 'salto-del-guaira'),
  (14, 'Curuguaty', 'curuguaty'),
  (15, 'Villa Hayes', 'villa-hayes'),
  (15, 'Benjamín Aceval', 'benjamin-aceval'),
  (16, 'Filadelfia', 'filadelfia'),
  (16, 'Loma Plata', 'loma-plata'),
  (17, 'Fuerte Olimpo', 'fuerte-olimpo')
) as v(codigo, nombre, slug)
join public.departamentos d on d.codigo = v.codigo
on conflict (slug) do nothing;

insert into public.categorias (nombre, slug, descripcion, icono, orden) values
  ('Hogar', 'hogar', 'Servicios para el hogar', 'home', 10),
  ('Limpieza', 'limpieza', 'Servicios de limpieza', 'spray-can', 20),
  ('Plomería', 'plomeria', 'Instalación y reparación de agua y desagües', 'droplets', 30),
  ('Electricidad', 'electricidad', 'Instalaciones y arreglos eléctricos', 'zap', 40),
  ('Pintura', 'pintura', 'Pintura de interiores y exteriores', 'paint-roller', 50),
  ('Construcción', 'construccion', 'Construcción y reparaciones', 'hammer', 60),
  ('Jardinería', 'jardineria', 'Jardines, podas y mantenimiento', 'trees', 70),
  ('Automotriz', 'automotriz', 'Servicios para vehículos', 'car', 80),
  ('Tecnología', 'tecnologia', 'Servicios tecnológicos', 'laptop', 90),
  ('Belleza', 'belleza', 'Belleza y cuidado personal a domicilio', 'sparkles', 100),
  ('Clases', 'clases', 'Clases particulares y apoyo escolar', 'graduation-cap', 110),
  ('Mascotas', 'mascotas', 'Cuidado de mascotas', 'paw-print', 120),
  ('Eventos', 'eventos', 'Servicios para eventos', 'calendar', 130),
  ('Otros', 'otros', 'Otros servicios profesionales', 'briefcase', 999)
on conflict (slug) do nothing;

-- Servicios: cada categoría tiene además un servicio 'General' (comodín para trabajos no listados).
insert into public.servicios (categoria_id, nombre, slug)
select c.id, v.nombre, v.slug from (values
  ('hogar', 'General', 'hogar-general'),
  ('hogar', 'Limpieza de hogar', 'limpieza-de-hogar'),
  ('hogar', 'Armado de muebles', 'armado-de-muebles'),
  ('hogar', 'Colocación de cortinas y cuadros', 'colocacion-de-cortinas-y-cuadros'),
  ('hogar', 'Mudanzas y fletes', 'mudanzas-y-fletes'),
  ('hogar', 'Fumigación', 'fumigacion'),
  ('limpieza', 'General', 'limpieza-general'),
  ('limpieza', 'Limpieza profunda', 'limpieza-profunda'),
  ('limpieza', 'Limpieza de oficinas', 'limpieza-de-oficinas'),
  ('limpieza', 'Limpieza post obra', 'limpieza-post-obra'),
  ('limpieza', 'Lavado de tapizados y colchones', 'lavado-de-tapizados-y-colchones'),
  ('plomeria', 'General', 'plomeria-general'),
  ('plomeria', 'Destape de cañerías', 'destape-de-canerias'),
  ('plomeria', 'Reparación de pérdidas', 'reparacion-de-perdidas'),
  ('plomeria', 'Instalación de sanitarios', 'instalacion-de-sanitarios'),
  ('plomeria', 'Instalación de termotanques', 'instalacion-de-termotanques'),
  ('electricidad', 'General', 'electricidad-general'),
  ('electricidad', 'Instalación eléctrica', 'instalacion-electrica'),
  ('electricidad', 'Reparación de cortocircuitos', 'reparacion-de-cortocircuitos'),
  ('electricidad', 'Instalación de luminarias', 'instalacion-de-luminarias'),
  ('electricidad', 'Tableros y medidores', 'tableros-y-medidores'),
  ('pintura', 'General', 'pintura-general'),
  ('pintura', 'Pintura de interiores', 'pintura-de-interiores'),
  ('pintura', 'Pintura de exteriores', 'pintura-de-exteriores'),
  ('pintura', 'Pintura de portones y rejas', 'pintura-de-portones-y-rejas'),
  ('construccion', 'General', 'construccion-general'),
  ('construccion', 'Albañilería', 'albanileria'),
  ('construccion', 'Reformas y ampliaciones', 'reformas-y-ampliaciones'),
  ('construccion', 'Techos y cielorrasos', 'techos-y-cielorrasos'),
  ('construccion', 'Colocación de pisos y revestimientos', 'colocacion-de-pisos-y-revestimientos'),
  ('jardineria', 'General', 'jardineria-general'),
  ('jardineria', 'Corte de césped', 'corte-de-cesped'),
  ('jardineria', 'Poda de árboles', 'poda-de-arboles'),
  ('jardineria', 'Diseño y mantenimiento de jardines', 'diseno-y-mantenimiento-de-jardines'),
  ('automotriz', 'General', 'automotriz-general'),
  ('automotriz', 'Detailing y pulido', 'detailing-y-pulido'),
  ('automotriz', 'Lavado a domicilio', 'lavado-a-domicilio'),
  ('automotriz', 'Chapería y pintura', 'chaperia-y-pintura'),
  ('automotriz', 'Mecánica ligera', 'mecanica-ligera'),
  ('automotriz', 'Aire acondicionado automotor', 'aire-acondicionado-automotor'),
  ('tecnologia', 'General', 'tecnologia-general'),
  ('tecnologia', 'Reparación de computadoras', 'reparacion-de-computadoras'),
  ('tecnologia', 'Instalación de redes y wifi', 'instalacion-de-redes-y-wifi'),
  ('tecnologia', 'Cámaras de seguridad', 'camaras-de-seguridad'),
  ('tecnologia', 'Soporte técnico a domicilio', 'soporte-tecnico-a-domicilio'),
  ('belleza', 'General', 'belleza-general'),
  ('belleza', 'Peluquería a domicilio', 'peluqueria-a-domicilio'),
  ('belleza', 'Manicura y pedicura', 'manicura-y-pedicura'),
  ('belleza', 'Maquillaje', 'maquillaje'),
  ('belleza', 'Masajes', 'masajes'),
  ('clases', 'General', 'clases-general'),
  ('clases', 'Apoyo escolar', 'apoyo-escolar'),
  ('clases', 'Clases de idiomas', 'clases-de-idiomas'),
  ('clases', 'Clases de música', 'clases-de-musica'),
  ('mascotas', 'General', 'mascotas-general'),
  ('mascotas', 'Paseo de perros', 'paseo-de-perros'),
  ('mascotas', 'Baño y peluquería canina', 'bano-y-peluqueria-canina'),
  ('mascotas', 'Cuidado de mascotas en casa', 'cuidado-de-mascotas-en-casa'),
  ('eventos', 'General', 'eventos-general'),
  ('eventos', 'Catering y cocina', 'catering-y-cocina'),
  ('eventos', 'Decoración', 'decoracion'),
  ('eventos', 'Fotografía y video', 'fotografia-y-video'),
  ('eventos', 'Animación y DJ', 'animacion-y-dj'),
  ('otros', 'General', 'otros-general')
) as v(cat, nombre, slug)
join public.categorias c on c.slug = v.cat
on conflict (slug) do nothing;

-- Comisión global inicial: 10 % (parámetro editable desde el admin; cada cambio agrega una fila nueva).
insert into public.comisiones_config (categoria_id, porcentaje, monto_min_gs, monto_max_gs, vigente_desde)
select null, 10.00, 5000, null, now()
where not exists (select 1 from public.comisiones_config where categoria_id is null);

-- Planes iniciales (precios a validar con el mercado; viven en la tabla, no en el código).
insert into public.planes (nombre, slug, precio_gs, duracion_dias, beneficios) values
  ('Destacado', 'destacado',  99000, 30, '{"destacado": true, "etiqueta": "Destacado", "fotos_extra": 5}'),
  ('Pro',       'pro',       199000, 30, '{"destacado": true, "etiqueta": "Pro", "insignia": true, "fotos_extra": 15, "prioridad_avisos": true}')
on conflict (slug) do nothing;

-- Configuración operativa.
insert into public.configuracion (clave, valor, descripcion) values
  ('horas_autoconfirmacion',      '48',     'Horas tras "terminado" para confirmar solo si el cliente no reclama'),
  ('horas_vigencia_cotizacion',   '72',     'Vigencia de una cotización enviada'),
  ('dias_expiracion_pedido',      '7',      'Días hasta que un pedido sin aceptar expira'),
  ('recarga_minima_gs',           '50000',  'Recarga mínima de billetera (Gs.)'),
  ('recarga_montos_sugeridos_gs', '[50000, 100000, 200000, 500000]', 'Montos sugeridos al recargar'),
  ('alerta_saldo_bajo_gs',        '20000',  'Saldo por debajo del cual se avisa al profesional'),
  ('min_profesionales_oleada',    '3',      'Profesionales verificados mínimos para promocionar una ciudad/categoría')
on conflict (clave) do nothing;
