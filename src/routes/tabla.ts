// Cada ruta de la consola con el permiso que exige y la ruta de la API a la que se reenvía.
// Es la fuente de verdad del control de acceso por pantalla y acción (R17) y del contrato del BFF.

export type Metodo = "get" | "post" | "put";

export type RutaBff = {
  metodo: Metodo;
  ruta: string;
  resumen: string;
  /** Basta con uno. Vacío = cualquier usuario que entró. */
  permisos: string[];
  /** La ruta es de un expediente: un rol sin tablero.ver_todo solo accede a los que creó. */
  alcanceExpediente?: boolean;
};

const r = (metodo: Metodo, ruta: string, resumen: string, permisos: string[], alcanceExpediente = false): RutaBff => ({
  metodo,
  ruta,
  resumen,
  permisos,
  alcanceExpediente,
});

const VER_OPERACION = ["param.operacion.ver"];
const EDITAR_OPERACION = ["param.operacion.editar"];
const MANTENER_CLIENTE = ["solicitud.crear", "solicitud.editar"];
// Origen y destino se eligen del catálogo al registrar la solicitud y al cotizar.
const ELEGIR_LUGAR = ["param.rutas.ver", ...MANTENER_CLIENTE, "cotizacion.crear"];
// Buscar en OpenStreetMap: quien elige origen y destino o edita rutas.
const ELEGIR_EN_MAPA = [...MANTENER_CLIENTE, "cotizacion.crear", "param.rutas.editar"];

/** Rutas que se reenvían sin cambios a la API. Las que arman vistas están en vistas.ts. */
export const RUTAS_REENVIADAS: RutaBff[] = [
  // Solicitud
  // Clientes (R30): se mantienen con los permisos de la solicitud
  r("get", "/clientes", "Buscar clientes", ["solicitud.ver", "solicitud.crear"]),
  r("post", "/clientes", "Registrar cliente como prospecto", ["solicitud.crear"]),
  r("get", "/clientes/:id", "Ficha del cliente", ["solicitud.ver"]),
  r("put", "/clientes/:id", "Editar cliente", MANTENER_CLIENTE),
  r("put", "/clientes/:id/documentos", "Registrar documento del cliente", MANTENER_CLIENTE),
  r("post", "/clientes/:id/documentos/:tipoDocumentoId/archivo", "Subir archivo del documento", MANTENER_CLIENTE),
  r("get", "/clientes/:id/documentos/:tipoDocumentoId/archivo", "Descargar archivo del documento", ["solicitud.ver"]),
  r("post", "/clientes/:id/registro", "Pasar el cliente a Registrado", MANTENER_CLIENTE),
  r("get", "/clientes/:id/rutas-recientes", "Últimas rutas que pidió el cliente", MANTENER_CLIENTE),
  // El crédito del cliente lo autoriza quien aprueba tarifas (Gerencia), no quien vende.
  r("put", "/clientes/:id/condiciones-pago", "Condiciones de pago autorizadas al cliente", ["param.tarifas.editar"]),
  r("get", "/clientes/:id/ultimas-condiciones", "Condiciones de la última cotización al cliente", ["cotizacion.crear"]),
  r("post", "/expedientes", "Registrar solicitud", ["solicitud.crear"]),
  r("put", "/expedientes/:id/solicitud", "Editar solicitud", ["solicitud.editar"], true),
  r("post", "/expedientes/:id/adjuntos", "Adjuntar respaldo PDF o .eml", ["solicitud.crear", "solicitud.editar"], true),
  r("get", "/expedientes/:id/adjuntos/:adjuntoId", "Descargar adjunto", ["solicitud.ver"], true),
  // Cotización
  r("post", "/expedientes/:id/cotizacion/calculo", "Calcular cotización", ["cotizacion.crear"], true),
  r("put", "/expedientes/:id/cotizacion", "Guardar cotización", ["cotizacion.crear"], true),
  r("post", "/expedientes/:id/cotizacion/valor-manual", "Aprobar valor manual", ["param.tarifas.editar"], true),
  // Ruta especial: Operaciones (quien mantiene rutas) propone el recorrido; Gerencia lo devuelve.
  r(
    "put",
    "/expedientes/:id/cotizacion/recorrido",
    "Proponer recorrido de ruta especial",
    ["param.rutas.editar"],
    true,
  ),
  r(
    "post",
    "/expedientes/:id/cotizacion/recorrido/devolucion",
    "Devolver recorrido a Operaciones",
    ["param.tarifas.editar"],
    true,
  ),
  r("post", "/expedientes/:id/cotizacion/envio", "Enviar cotización", ["cotizacion.enviar"], true),
  r("post", "/expedientes/:id/cotizacion/aceptacion", "Registrar aceptación", ["cotizacion.enviar"], true),
  // Verificación y aprobación
  r("get", "/expedientes/:id/verificacion", "Verificar transportista", ["transportista.ver"], true),
  r("put", "/expedientes/:id/asignacion", "Elegir unidad y chofer", ["transportista.verificar"], true),
  r("post", "/expedientes/:id/aprobacion", "Aprobar solicitud", ["solicitud.aprobar"], true),
  r("post", "/expedientes/:id/rechazo", "Rechazar solicitud", ["solicitud.aprobar"], true),
  // Localidades, rutas, tarifas e IVA
  r("get", "/localidades", "Localidades", ELEGIR_LUGAR),
  r("get", "/localidades/buscar", "Página del catálogo de localidades con filtros", ["param.rutas.ver"]),
  r("get", "/localidades/etiquetas", "Etiquetas en uso de las localidades (hotel, gasolinera…)", ["param.rutas.ver"]),
  r("post", "/localidades", "Crear localidad", ["param.rutas.editar"]),
  r("put", "/localidades/:id", "Editar localidad", ["param.rutas.editar"]),
  r("post", "/localidades/:id/estado", "Activar o desactivar localidad", ["param.rutas.editar"]),
  r("get", "/rutas", "Rutas autorizadas", ["param.rutas.ver", "cotizacion.crear"]),
  r("get", "/rutas/sugerida", "Ruta autorizada entre dos localidades", ELEGIR_LUGAR),
  r("get", "/rutas/alternativas", "Rutas activas entre dos localidades con su tarifa", [
    "param.rutas.ver",
    "cotizacion.crear",
  ]),
  r("post", "/rutas/:id/preferida", "Marcar la ruta preferida entre su origen y destino", ["param.rutas.editar"]),
  r("post", "/rutas", "Crear ruta", ["param.rutas.editar"]),
  r("put", "/rutas/:id", "Editar ruta", ["param.rutas.editar"]),
  r("post", "/rutas/:id/estado", "Activar o desactivar ruta", ["param.rutas.editar"]),
  // Condiciones comerciales: las fija Gerencia; quien cotiza o mantiene rutas las consulta.
  r("get", "/condiciones-pago", "Condiciones de pago", ["param.tarifas.ver", "cotizacion.crear", "param.rutas.ver"]),
  r("post", "/condiciones-pago", "Crear condición de pago", ["param.tarifas.editar"]),
  r("put", "/condiciones-pago/:id", "Editar condición de pago", ["param.tarifas.editar"]),
  r("post", "/condiciones-pago/:id/estado", "Activar o desactivar condición de pago", ["param.tarifas.editar"]),
  r("get", "/ofertas/vigencia", "Vigencia sugerida y máxima de las ofertas", ["param.tarifas.ver", "cotizacion.crear"]),
  r("put", "/ofertas/vigencia", "Cambiar la vigencia de las ofertas", ["param.tarifas.editar"]),
  r("get", "/tarifas", "Tarifas por ruta y tipo", ["param.tarifas.ver"]),
  r("put", "/tarifas", "Cambiar tarifa", ["param.tarifas.editar"]),
  r("get", "/tarifas/:id/historial", "Historial de tarifa", ["param.tarifas.ver"]),
  r("get", "/impuestos", "IVA por servicio", ["param.tarifas.ver"]),
  r("put", "/impuestos/:servicio", "Cambiar IVA", ["param.tarifas.editar"]),
  // Catálogos
  r("get", "/clases-carga", "Clases de carga", []),
  r("post", "/clases-carga", "Crear clase de carga", EDITAR_OPERACION),
  r("put", "/clases-carga/:codigo", "Cambiar nombre de clase de carga", EDITAR_OPERACION),
  r("post", "/clases-carga/:codigo/estado", "Activar o desactivar clase de carga", EDITAR_OPERACION),
  r("get", "/licencias", "Categorías de licencia", []),
  // Flota
  r("get", "/tipos-vehiculo", "Tipos de vehículo", [...VER_OPERACION, "cotizacion.crear"]),
  r("post", "/tipos-vehiculo", "Crear tipo de vehículo", EDITAR_OPERACION),
  r("put", "/tipos-vehiculo/:id", "Editar tipo de vehículo", EDITAR_OPERACION),
  r("get", "/transportistas", "Transportistas", VER_OPERACION),
  r("post", "/transportistas", "Crear transportista", EDITAR_OPERACION),
  r("put", "/transportistas/:id", "Editar transportista", EDITAR_OPERACION),
  r("post", "/transportistas/:id/calificacion", "Calificar tercero", EDITAR_OPERACION),
  r("get", "/transportistas/:id/documentos", "Documentos del transportista", VER_OPERACION),
  r("get", "/unidades", "Unidades", VER_OPERACION),
  r("post", "/unidades", "Crear unidad", EDITAR_OPERACION),
  r("put", "/unidades/:id", "Editar unidad", EDITAR_OPERACION),
  r("get", "/unidades/:id/documentos", "Documentos de la unidad", VER_OPERACION),
  r("get", "/choferes", "Choferes", VER_OPERACION),
  r("post", "/choferes", "Crear chofer", EDITAR_OPERACION),
  r("put", "/choferes/:id", "Editar chofer", EDITAR_OPERACION),
  r("get", "/choferes/:id/documentos", "Documentos del chofer", VER_OPERACION),
  r("get", "/tipos-documento", "Tipos de documento", VER_OPERACION),
  r("post", "/tipos-documento", "Crear tipo de documento", EDITAR_OPERACION),
  r("put", "/tipos-documento/:id", "Editar tipo de documento", EDITAR_OPERACION),
  r("put", "/documentos", "Registrar documento", EDITAR_OPERACION),
  r("post", "/documentos/:id/archivo", "Subir archivo del documento", EDITAR_OPERACION),
  r("get", "/documentos/:id/archivo", "Descargar archivo del documento", VER_OPERACION),
  r("get", "/unidades/:id/fotos", "Fotos de la unidad", VER_OPERACION),
  r("post", "/unidades/:id/fotos", "Subir foto de la unidad", EDITAR_OPERACION),
  r("get", "/unidades/:id/fotos/:fotoId", "Descargar foto de la unidad", VER_OPERACION),
  r("get", "/documentos/por-vencer", "Documentos por vencer", VER_OPERACION),
  r("get", "/reglas-chofer", "Reglas de calificación", VER_OPERACION),
  r("post", "/reglas-chofer", "Crear regla", EDITAR_OPERACION),
  r("put", "/reglas-chofer/:id", "Editar regla", EDITAR_OPERACION),
  ...["tipos-vehiculo", "transportistas", "unidades", "choferes", "tipos-documento", "reglas-chofer"].map((s) =>
    r("post", `/${s}/:id/estado`, "Activar o desactivar", EDITAR_OPERACION),
  ),
  // Usuarios, roles y permisos
  r("get", "/accesos/usuarios", "Usuarios", ["seguridad.usuarios", "seguridad.roles"]),
  r("post", "/accesos/usuarios", "Crear usuario", ["seguridad.usuarios"]),
  r("put", "/accesos/usuarios/:id", "Editar usuario", ["seguridad.usuarios"]),
  r("post", "/accesos/usuarios/:id/estado", "Activar o desactivar usuario", ["seguridad.usuarios"]),
  r("put", "/accesos/usuarios/:id/roles", "Asignar roles", ["seguridad.usuarios"]),
  r("put", "/accesos/usuarios/:id/clave", "Restablecer la contraseña de un usuario", ["seguridad.usuarios"]),
  r("get", "/accesos/roles", "Roles", ["seguridad.usuarios", "seguridad.roles"]),
  r("post", "/accesos/roles", "Crear rol", ["seguridad.roles"]),
  r("put", "/accesos/roles/:id", "Editar rol", ["seguridad.roles"]),
  r("get", "/accesos/permisos", "Catálogo de permisos", ["seguridad.usuarios", "seguridad.roles"]),
  r("post", "/accesos/permisos", "Agregar permiso", ["seguridad.roles"]),
  r("put", "/accesos/permisos/:codigo", "Editar permiso", ["seguridad.roles"]),
  r("post", "/accesos/permisos/:codigo/estado", "Activar o desactivar permiso", ["seguridad.roles"]),
  r("get", "/auditoria", "Auditoría de parámetros y expedientes", ["seguridad.roles"]),
  // Quien ve alguna parte de la parametrización ve su historial de cambios.
  r("get", "/parametros/auditoria", "Auditoría de la parametrización", [
    "param.rutas.ver",
    "param.tarifas.ver",
    "param.operacion.ver",
  ]),
];

/** Rutas con lógica propia del BFF (vistas armadas). Se listan para el contrato. */
export const RUTAS_DE_VISTA: RutaBff[] = [
  r("get", "/sesion", "Usuario, rol y permisos de quien entró", []),
  r("get", "/tablero", "Tablero; un rol sin tablero.ver_todo ve solo lo suyo", [
    "tablero.ver_propio",
    "tablero.ver_todo",
  ]),
  r("get", "/expedientes/:id", "Expediente con las acciones que el rol puede hacer", ["solicitud.ver"], true),
  r("get", "/expedientes/numero/:numero", "Buscar expediente por número", ["solicitud.ver"]),
  r("get", "/geocodificacion", "Buscar un lugar en OpenStreetMap (localidad o ciudad no catalogada)", ELEGIR_EN_MAPA),
  r("get", "/geocodificacion/punto", "Qué lugar hay en un punto del mapa (OpenStreetMap)", ELEGIR_EN_MAPA),
];

export const RUTAS_PUBLICAS = [
  { metodo: "get" as const, ruta: "/salud", resumen: "Estado del BFF" },
  {
    metodo: "post" as const,
    ruta: "/oauth/token",
    resumen: "Iniciar sesión (correo y contraseña) o renovar el acceso (OAuth 2.0); lo resuelve la API",
  },
  { metodo: "post" as const, ruta: "/oauth/revoke", resumen: "Cerrar la sesión (OAuth 2.0); lo resuelve la API" },
];
