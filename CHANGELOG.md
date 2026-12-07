# Changelog

Formato de [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones con [SemVer](https://semver.org/lang/es/).

## [0.16.0] - 2026-12-06

### Añadido

- `/api/oauth/token` y `/api/oauth/revoke` se reenvían a la API sin autenticación previa.
- Ruta `PUT /api/accesos/usuarios/:id/clave` para restablecer contraseñas (permiso `seguridad.usuarios`).

### Cambiado

- La sesión se valida con el token de acceso (`Authorization: Bearer`): el BFF consulta `GET /accesos/contexto` para obtener usuario, rol y permisos y reenvía el token a la API. Responde 401 `SIN_TOKEN` si falta.
- Se eliminan `X-User` / `X-Role` y las rutas `/api/ingreso`.
- CORS admite la cabecera `Authorization`; se copian `Cache-Control` y `Pragma` de las respuestas de la API.

## [0.15.0] - 2026-11-02

### Añadido

- Rutas de condiciones de pago, vigencia de ofertas y crédito por cliente: las consulta quien cotiza o mantiene rutas; las cambia quien aprueba tarifas (Gerencia).

## [0.14.0] - 2026-11-02

### Añadido

- `GET /api/localidades/etiquetas` para quien consulta rutas.

## [0.13.0] - 2026-11-02

### Añadido

- `PUT /api/expedientes/:id/cotizacion/recorrido` (quien edita rutas) y `POST /api/expedientes/:id/cotizacion/recorrido/devolucion` (quien aprueba tarifas).
- Acciones del expediente `proponerRecorrido`, `devolverRecorrido` y `aprobarRecorrido` (no para quien propuso el recorrido).

## [0.12.0] - 2026-11-02

### Cambiado

- `GET /api/geocodificacion` (buscar un lugar por nombre en OpenStreetMap) ahora también es para quien registra solicitudes o cotiza, no solo para quien edita rutas.
- Cada resultado trae ciudad, provincia y país; los poblados van antes que un cantón o una provincia del mismo nombre y no se repiten.

## [0.11.0] - 2026-11-02

### Añadido

- `GET /api/rutas/alternativas` para quien cotiza o consulta rutas, y `POST /api/rutas/:id/preferida` para quien edita rutas.

## [0.10.0] - 2026-11-02

### Añadido

- `GET /api/clientes/:id/ultimas-condiciones`: condiciones de la última cotización al cliente, para quien cotiza (`cotizacion.crear`).

## [0.9.0] - 2026-11-02

### Añadido

- `GET /api/geocodificacion/punto?lat=&lon=`: qué ciudad, provincia y país hay en un punto del mapa (Nominatim reverse), para quien registra solicitudes, cotiza o edita rutas.

## [0.8.0] - 2026-11-02

### Añadido

- Reenvío de `GET /api/localidades/buscar` con `param.rutas.ver`.

## [0.7.0] - 2026-11-02

### Añadido

- Reenvío del alta, el cambio de nombre y la desactivación de clases de carga (`param.operacion.editar`).
- `GET /api/parametros/auditoria` para quien consulta alguna parte de la parametrización; `/api/auditoria` sigue siendo de `seguridad.roles`.

### Cambiado

- PRD v1.6.

## [0.6.0] - 2026-11-02

### Añadido

- `GET /api/geocodificacion`: busca un lugar en Nominatim (OpenStreetMap) para ubicar una localidad; exige `param.rutas.editar` y se identifica con su `User-Agent`. La URL se cambia con `NOMINATIM_URL` (R32).

## [0.5.0] - 2026-11-02

### Añadido

- Reenvío del alta, la edición y la desactivación de permisos, con `seguridad.roles` (R16).

## [0.4.0] - 2026-11-02

### Corregido

- El contrato OpenAPI lleva la versión publicada (en 0.3.0 quedó con la anterior y fallaba su prueba).

## [0.3.0] - 2026-11-01

### Añadido

- Reenvío de localidades (lectura para quien registra solicitudes o cotiza; cambios con `param.rutas.editar`), ruta sugerida y rutas recientes del cliente (R32).

## [0.2.1] - 2026-10-31

### Corregido

- La acción «aprobar» de la vista del expediente exige el conductor auxiliar Apto cuando la regla lo pide (R28).

## [0.2.0] - 2026-10-31

### Añadido

- Rutas de clientes (R30): búsqueda, alta, ficha, edición, documentos con archivo y paso a Registrado; se consultan con `solicitud.ver` y se mantienen con `solicitud.crear` o `solicitud.editar`.
- Archivos de documentos y fotos de la unidad (R31) con `param.operacion.ver` y `param.operacion.editar`.
- La asignación acepta el conductor auxiliar (R28).

## [0.1.0] - 2026-10-30

### Añadido

- Seguridad simulada: usuario y rol en `X-User` y `X-Role`, confirmados con la API en cada llamada.
- Control de acceso por permiso en cada ruta (R17) y alcance propio del tablero y los expedientes para roles sin `tablero.ver_todo` (R01).
- Vista del expediente con las acciones permitidas al rol y aviso de separación de funciones (R12).
- Reenvío a s2t-transporte-api de JSON, multipart y descargas.
- Contrato `contract/openapi.yaml` con los permisos de cada operación.
