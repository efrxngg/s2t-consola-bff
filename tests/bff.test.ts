import { beforeEach, describe, expect, test } from "bun:test";
import { Hono } from "hono";
import { crearApp } from "../src/app";
import { Geocodificador } from "../src/clients/geocodificador";
import { TransporteApi } from "../src/clients/transporteApi";
import { RUTAS_REENVIADAS } from "../src/routes/tabla";
import { accionesDelExpediente } from "../src/routes/vistas";

const PERMISOS: Record<string, string[]> = {
  COMERCIAL: [
    "tablero.ver_propio",
    "solicitud.ver",
    "solicitud.crear",
    "solicitud.editar",
    "cotizacion.crear",
    "cotizacion.enviar",
    "param.rutas.ver",
  ],
  OPERACIONES: [
    "tablero.ver_todo",
    "solicitud.ver",
    "solicitud.aprobar",
    "transportista.ver",
    "transportista.verificar",
    "param.operacion.ver",
    "param.operacion.editar",
    "param.rutas.editar",
  ],
  GERENCIA: [
    "tablero.ver_todo",
    "solicitud.ver",
    "param.rutas.editar",
    "param.tarifas.editar",
    "seguridad.usuarios",
    "seguridad.roles",
  ],
};

type Llamada = { ruta: string; autorizacion: string | null; tipo: string | null; cuerpo: string };
let llamadas: Llamada[];

/** Token de acceso de mentira: «t-<usuario>-<rol>». La API de verdad lo firma y lo valida. */
const tokenDe = (usuario: number, rol: string) => `t-${usuario}-${rol}`;

/** API falsa: responde el contexto de sesión y registra lo que recibe. */
function apiFalsa() {
  const api = new Hono();
  api.use(async (c, next) => {
    llamadas.push({
      ruta: c.req.path + new URL(c.req.url).search,
      autorizacion: c.req.header("Authorization") ?? null,
      tipo: c.req.header("content-type") ?? null,
      cuerpo: c.req.method === "GET" ? "" : await c.req.raw.clone().text(),
    });
    await next();
  });
  api.get("/accesos/contexto", (c) => {
    const [, id, rol = ""] = /^Bearer t-(\d+)-(\w+)$/.exec(c.req.header("Authorization") ?? "") ?? [];
    const usuario = Number(id);
    if (!id) return c.json({ error: { codigo: "TOKEN_INVALIDO", mensaje: "El token de acceso no es válido" } }, 401);
    if (usuario === 9)
      return c.json({ error: { codigo: "USUARIO_INACTIVO", mensaje: "El usuario está desactivado" } }, 403);
    return c.json({
      usuario: { id: usuario, nombre: `Usuario ${usuario}`, cargo: "", correo: "" },
      rol: { id: 1, codigo: rol, nombre: rol },
      permisos: PERMISOS[rol] ?? [],
    });
  });
  api.post("/oauth/token", async (c) =>
    c.json({ access_token: tokenDe(2, "COMERCIAL"), token_type: "Bearer", echo: await c.req.text() }, 200, {
      "Cache-Control": "no-store",
    }),
  );
  api.post("/oauth/revoke", (c) => c.body(null, 200));
  api.get("/tablero", (c) => c.json({ conteos: {}, expedientes: [] }));
  api.get("/expedientes/:id/adjuntos/:a", (c) =>
    c.body("%PDF", 200, { "Content-Type": "application/pdf", "Content-Disposition": "attachment; filename=a.pdf" }),
  );
  api.get("/expedientes/:id", (c) =>
    c.json({
      id: Number(c.req.param("id")),
      estado: "COTIZADO",
      creadoPor: { id: c.req.param("id") === "1" ? 2 : 5 },
      cotizacion: { estado: "ENVIADA", aprobacionManual: null },
      asignacion: { resultadoUnidad: "CUMPLE", resultadoChofer: "CUMPLE" },
    }),
  );
  api.all("*", (c) => c.json({ ok: true, ruta: c.req.path }));
  return api;
}

/** Nominatim falso: devuelve un lugar y guarda la consulta. */
let consultasMapa: Request[] = [];
const geocodificador = new Geocodificador("http://mapa.test", async (r) => {
  consultasMapa.push(r);
  if (new URL(r.url).pathname === "/reverse") {
    return Response.json({
      display_name: "Jipijapa, Manabí, Ecuador",
      address: { town: "Jipijapa", state: "Manabí", country: "Ecuador" },
    });
  }
  return Response.json([
    {
      display_name: "Manta, Manabí, Ecuador",
      name: "Manta",
      category: "boundary",
      lat: "-0.95",
      lon: "-80.70",
      address: { county: "Manta", state: "Manabí", country: "Ecuador" },
    },
    {
      display_name: "Manta, Manabí, Ecuador",
      name: "Manta",
      category: "place",
      lat: "-0.9677",
      lon: "-80.7089",
      address: { city: "Manta", state: "Manabí", country: "Ecuador" },
    },
  ]);
});
const bff = () =>
  crearApp(new TransporteApi("http://api.test", (r) => Promise.resolve(apiFalsa().fetch(r))), { geocodificador });
const pedir = (ruta: string, usuario?: number, rol?: string, init: RequestInit = {}) => {
  const headers = new Headers(init.headers);
  if (usuario && rol) headers.set("Authorization", `Bearer ${tokenDe(usuario, rol)}`);
  return bff().request(`/api${ruta}`, { ...init, headers });
};
// biome-ignore lint/suspicious/noExplicitAny: las pruebas leen respuestas JSON arbitrarias
const leer = (r: Response): Promise<any> => r.json();
const llamadasA = (ruta: string) => llamadas.filter((l) => l.ruta.startsWith(ruta));

beforeEach(() => {
  llamadas = [];
});

describe("Sesión con el token de acceso (OAuth 2.0)", () => {
  test("sin token no entra y no se llama a la API", async () => {
    const r = await pedir("/tablero");
    expect(r.status).toBe(401);
    expect((await leer(r)).error.codigo).toBe("SIN_TOKEN");
    expect(llamadas).toHaveLength(0);
  });

  test("un token que la API no acepta da 401 con su código, para que la consola lo renueve", async () => {
    const r = await bff().request("/api/tablero", { headers: { Authorization: "Bearer vencido" } });
    expect(r.status).toBe(401);
    expect((await leer(r)).error.codigo).toBe("TOKEN_INVALIDO");
  });

  test("las cabeceras X-User y X-Role ya no identifican a nadie", async () => {
    const r = await bff().request("/api/tablero", { headers: { "X-User": "1", "X-Role": "GERENCIA" } });
    expect(r.status).toBe(401);
  });

  test("el inicio de sesión es público: la petición llega a la API tal cual y sin token", async () => {
    const cuerpo = JSON.stringify({ grant_type: "password", username: "a@b.test", password: "x" });
    const r = await bff().request("/api/oauth/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: cuerpo,
    });
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect((await leer(r)).echo).toBe(cuerpo);
    expect(llamadasA("/oauth/token")[0]).toMatchObject({ autorizacion: null, tipo: "application/json" });
    expect((await bff().request("/api/oauth/revoke", { method: "POST", body: "{}" })).status).toBe(200);
  });

  test("el selector de ingreso de la seguridad simulada ya no existe", async () => {
    expect((await pedir("/ingreso/usuarios")).status).toBe(401);
    expect((await pedir("/ingreso", 2, "COMERCIAL", { method: "POST" })).status).toBe(404);
  });

  test("un usuario desactivado o sin ese rol queda fuera", async () => {
    const r = await pedir("/tablero", 9, "COMERCIAL");
    expect(r.status).toBe(403);
    expect((await leer(r)).error.codigo).toBe("USUARIO_INACTIVO");
  });

  test("la sesión devuelve los permisos del rol elegido", async () => {
    const r = await pedir("/sesion", 2, "COMERCIAL");
    expect((await leer(r)).permisos).toContain("solicitud.crear");
  });

  test("el token viaja a la API en cada llamada", async () => {
    await pedir("/rutas?activas=true", 2, "COMERCIAL");
    expect(llamadasA("/rutas")[0]).toMatchObject({
      autorizacion: `Bearer ${tokenDe(2, "COMERCIAL")}`,
      ruta: "/rutas?activas=true",
    });
  });
});

describe("R17 · control de acceso en cada acción", () => {
  test("sin el permiso la llamada directa se rechaza y no llega a la API", async () => {
    const r = await pedir("/expedientes/1/aprobacion", 2, "COMERCIAL", { method: "POST" });
    expect(r.status).toBe(403);
    expect((await leer(r)).error.codigo).toBe("SIN_PERMISO");
    expect(llamadasA("/expedientes/1/aprobacion")).toHaveLength(0);
  });

  test("con el permiso se reenvía", async () => {
    const r = await pedir("/expedientes/1/aprobacion", 3, "OPERACIONES", { method: "POST" });
    expect(r.status).toBe(200);
    expect(llamadasA("/expedientes/1/aprobacion")).toHaveLength(1);
  });

  test("todas las rutas que cambian datos exigen algún permiso", () => {
    expect(RUTAS_REENVIADAS.filter((r) => r.metodo !== "get" && r.permisos.length === 0)).toEqual([]);
  });
});

describe("R30 y R31 · clientes, archivos y fotos", () => {
  test("Comercial registra clientes; Operaciones solo los consulta", async () => {
    expect((await pedir("/clientes", 2, "COMERCIAL", { method: "POST", body: "{}" })).status).toBe(200);
    expect((await pedir("/clientes", 3, "OPERACIONES", { method: "POST", body: "{}" })).status).toBe(403);
    expect((await pedir("/clientes/1", 3, "OPERACIONES")).status).toBe(200);
  });

  test("subir archivos de la flota exige param.operacion.editar", async () => {
    const form = new FormData();
    form.append("archivo", new File(["x"], "foto.jpg", { type: "image/jpeg" }));
    expect((await pedir("/unidades/1/fotos", 2, "COMERCIAL", { method: "POST", body: form })).status).toBe(403);
  });
});

describe("Permisos administrables", () => {
  test("restablecer la contraseña de un usuario exige seguridad.usuarios", async () => {
    const poner = { method: "PUT", body: JSON.stringify({ clave: "NuevaClave2026" }) };
    expect((await pedir("/accesos/usuarios/3/clave", 2, "COMERCIAL", poner)).status).toBe(403);
    expect((await pedir("/accesos/usuarios/3/clave", 1, "GERENCIA", poner)).status).toBe(200);
    expect(llamadasA("/accesos/usuarios/3/clave")).toHaveLength(1);
  });

  test("solo quien administra roles agrega, edita o desactiva permisos", async () => {
    const crear = { method: "POST", body: "{}" };
    expect((await pedir("/accesos/permisos", 2, "COMERCIAL", crear)).status).toBe(403);
    expect((await pedir("/accesos/permisos", 1, "GERENCIA", crear)).status).toBe(200);
    const estado = await pedir("/accesos/permisos/flota.exportar/estado", 1, "GERENCIA", crear);
    expect(estado.status).toBe(200);
    expect(llamadasA("/accesos/permisos/flota.exportar/estado")).toHaveLength(1);
  });
});

describe("Parametrización · clases de carga y auditoría", () => {
  test("las clases de carga se cambian con param.operacion.editar", async () => {
    const crear = { method: "POST", body: "{}" };
    expect((await pedir("/clases-carga", 2, "COMERCIAL", crear)).status).toBe(403);
    expect((await pedir("/clases-carga", 3, "OPERACIONES", crear)).status).toBe(200);
    expect((await pedir("/clases-carga/GRANEL/estado", 3, "OPERACIONES", crear)).status).toBe(200);
  });

  test("quien consulta la parametrización ve su auditoría; la general sigue siendo de seguridad.roles", async () => {
    expect((await pedir("/parametros/auditoria?entidad=ruta", 2, "COMERCIAL")).status).toBe(200);
    expect(llamadasA("/parametros/auditoria")[0]?.ruta).toBe("/parametros/auditoria?entidad=ruta");
    expect((await pedir("/auditoria", 2, "COMERCIAL")).status).toBe(403);
  });
});

describe("Mapa · ubicar localidades", () => {
  test("quien edita rutas busca un lugar y el BFF se identifica ante Nominatim", async () => {
    consultasMapa = [];
    const r = await pedir("/geocodificacion?q=Manta%20Ecuador", 3, "GERENCIA");
    expect(r.status).toBe(200);
    // La ciudad va antes que el cantón del mismo nombre, que no se repite.
    expect(await leer(r)).toEqual([
      {
        nombre: "Manta, Manabí, Ecuador",
        ciudad: "Manta",
        provincia: "Manabí",
        pais: "Ecuador",
        latitud: -0.9677,
        longitud: -80.7089,
      },
    ]);
    const consulta = consultasMapa[0];
    expect(new URL(consulta?.url ?? "").searchParams.get("q")).toBe("Manta Ecuador");
    expect(consulta?.headers.get("User-Agent")).toContain("s2t-consola-bff");
  });

  test("un punto del mapa devuelve ciudad, provincia y país a quien registra solicitudes", async () => {
    const r = await pedir("/geocodificacion/punto?lat=-1.35&lon=-80.58", 2, "COMERCIAL");
    expect(r.status).toBe(200);
    expect(await leer(r)).toMatchObject({ ciudad: "Jipijapa", provincia: "Manabí", pais: "Ecuador", latitud: -1.35 });
    expect((await pedir("/geocodificacion/punto?lat=200&lon=0", 2, "COMERCIAL")).status).toBe(400);
    expect((await pedir("/geocodificacion/punto?lat=-1&lon=-80", 8, "CONSULTA")).status).toBe(403);
  });

  test("quien registra solicitudes también busca lugares que no están en el catálogo", async () => {
    expect((await pedir("/geocodificacion?q=Guaranda", 2, "COMERCIAL")).status).toBe(200);
  });

  test("sin permiso para elegir lugares o con una consulta corta no se busca", async () => {
    expect((await pedir("/geocodificacion?q=Manta", 8, "CONSULTA")).status).toBe(403);
    expect((await pedir("/geocodificacion?q=Ma", 3, "GERENCIA")).status).toBe(400);
  });
});

describe("Localidades · origen y destino del catálogo", () => {
  test("quien registra solicitudes elige localidades y consulta la ruta sugerida", async () => {
    expect((await pedir("/localidades?activas=true", 2, "COMERCIAL")).status).toBe(200);
    expect((await pedir("/rutas/sugerida?origenId=1&destinoId=2", 2, "COMERCIAL")).status).toBe(200);
    expect(llamadasA("/rutas/sugerida")[0]?.ruta).toBe("/rutas/sugerida?origenId=1&destinoId=2");
    expect((await pedir("/clientes/1/rutas-recientes", 2, "COMERCIAL")).status).toBe(200);
  });

  test("las alternativas de ruta son de quien cotiza; la preferida la marca quien edita rutas", async () => {
    const q = "/rutas/alternativas?origenId=1&destinoId=2&tipoVehiculoId=1";
    expect((await pedir(q, 2, "COMERCIAL")).status).toBe(200);
    expect(llamadasA("/rutas/alternativas")[0]?.ruta).toBe(q);
    expect((await pedir("/rutas/3/preferida", 2, "COMERCIAL", { method: "POST" })).status).toBe(403);
    expect((await pedir("/rutas/3/preferida", 1, "GERENCIA", { method: "POST" })).status).toBe(200);
  });

  test("las condiciones de la última cotización son de quien cotiza y pasan el expediente a excluir", async () => {
    expect((await pedir("/clientes/1/ultimas-condiciones?excluir=4", 2, "COMERCIAL")).status).toBe(200);
    expect(llamadasA("/clientes/1/ultimas-condiciones")[0]?.ruta).toBe("/clientes/1/ultimas-condiciones?excluir=4");
    expect((await pedir("/clientes/1/ultimas-condiciones", 3, "OPERACIONES")).status).toBe(403);
  });

  test("las etiquetas en uso son de quien consulta rutas", async () => {
    expect((await pedir("/localidades/etiquetas", 2, "COMERCIAL")).status).toBe(200);
    expect(llamadasA("/localidades/etiquetas")).toHaveLength(1);
    expect((await pedir("/localidades/etiquetas", 8, "CONSULTA")).status).toBe(403);
  });

  test("la búsqueda paginada es de quien consulta rutas y pasa sus filtros a la API", async () => {
    expect((await pedir("/localidades/buscar?q=tulcan&pagina=2", 2, "COMERCIAL")).status).toBe(200);
    expect(llamadasA("/localidades/buscar")[0]?.ruta).toBe("/localidades/buscar?q=tulcan&pagina=2");
    expect((await pedir("/localidades/buscar", 3, "OPERACIONES")).status).toBe(403);
  });

  test("el catálogo solo lo cambia quien edita rutas", async () => {
    const crear = { method: "POST", body: "{}" };
    expect((await pedir("/localidades", 2, "COMERCIAL", crear)).status).toBe(403);
    expect((await pedir("/localidades", 3, "OPERACIONES")).status).toBe(403);
  });
});

describe("R01 · alcance del tablero y de los expedientes", () => {
  test("un comercial ve solo sus solicitudes", async () => {
    const r = await pedir("/tablero?q=manta", 2, "COMERCIAL");
    expect((await leer(r)).alcance).toBe("PROPIO");
    expect(llamadasA("/tablero")[0]?.ruta).toBe("/tablero?q=manta&creadoPor=2");
  });

  test("operaciones ve todo", async () => {
    await pedir("/tablero", 3, "OPERACIONES");
    expect(llamadasA("/tablero")[0]?.ruta).toBe("/tablero");
  });

  test("un comercial no abre ni cotiza el expediente de otro", async () => {
    expect((await pedir("/expedientes/1", 2, "COMERCIAL")).status).toBe(200);
    expect((await pedir("/expedientes/7", 2, "COMERCIAL")).status).toBe(403);
    const cotizarAjeno = await pedir("/expedientes/7/cotizacion", 2, "COMERCIAL", { method: "PUT", body: "{}" });
    expect(cotizarAjeno.status).toBe(403);
  });
});

describe("Vista del expediente", () => {
  test("arma las acciones según el rol y bloquea al creador por separación de funciones", async () => {
    const comoOperaciones = await leer(await pedir("/expedientes/7", 3, "OPERACIONES"));
    expect(comoOperaciones.acciones.aprobar).toBe(true);
    expect(comoOperaciones.acciones.cotizar).toBe(false);

    const comoCreador = await leer(await pedir("/expedientes/7", 5, "OPERACIONES"));
    expect(comoCreador.acciones.aprobar).toBe(false);
    expect(comoCreador.acciones.bloqueadoPorSeparacion).toBe(true);
  });
});

describe("R28 · auxiliar en la vista", () => {
  test("no ofrece aprobar si la regla exige auxiliar y no hay uno", async () => {
    const { accionesDelExpediente } = await import("../src/routes/vistas");
    const sesion = {
      usuario: { id: 3, nombre: "", cargo: "", correo: "" },
      rol: { id: 2, codigo: "OPERACIONES", nombre: "" },
      permisos: ["solicitud.aprobar"],
    };
    const base = {
      estado: "COTIZADO" as const,
      creadoPor: { id: 2 },
      cotizacion: { estado: "ENVIADA" as const, aprobacionManual: null },
    };
    const sinAuxiliar = {
      resultadoUnidad: "CUMPLE",
      resultadoChofer: "CUMPLE",
      detalle: { requisitos: { requiereAuxiliar: true } },
    };
    expect(accionesDelExpediente({ ...base, asignacion: sinAuxiliar }, sesion).aprobar).toBe(false);
    const conAuxiliar = { ...sinAuxiliar, auxiliarId: 9, resultadoAuxiliar: "CUMPLE" };
    expect(accionesDelExpediente({ ...base, asignacion: conAuxiliar }, sesion).aprobar).toBe(true);
  });
});

describe("Condiciones comerciales", () => {
  test("las consulta quien cotiza y solo Gerencia las cambia o autoriza crédito", async () => {
    expect((await pedir("/condiciones-pago", 2, "COMERCIAL")).status).toBe(200);
    expect((await pedir("/ofertas/vigencia", 2, "COMERCIAL")).status).toBe(200);
    const cambiar = { method: "PUT", body: "{}" };
    expect((await pedir("/ofertas/vigencia", 2, "COMERCIAL", cambiar)).status).toBe(403);
    expect((await pedir("/clientes/1/condiciones-pago", 2, "COMERCIAL", cambiar)).status).toBe(403);
    expect((await pedir("/clientes/1/condiciones-pago", 1, "GERENCIA", cambiar)).status).toBe(200);
  });
});

describe("Ruta especial: Operaciones propone y Gerencia aprueba", () => {
  const sesion = (id: number, permisos: string[]) => ({
    usuario: { id, nombre: "", cargo: "", correo: "" },
    rol: { id: 1, codigo: "X", nombre: "" },
    permisos,
  });
  const operaciones = sesion(3, ["param.rutas.editar"]);
  const gerencia = sesion(1, ["param.rutas.editar", "param.tarifas.editar"]);
  const especial = (extra: Record<string, unknown> = {}) => ({
    estado: "SOLICITADO" as const,
    creadoPor: { id: 2 },
    asignacion: null,
    cotizacion: { estado: "BORRADOR" as const, aprobacionManual: "PENDIENTE", ruta: { especial: true }, ...extra },
  });

  test("sin propuesta, Operaciones la propone y Gerencia aún no aprueba", () => {
    expect(accionesDelExpediente(especial(), operaciones).proponerRecorrido).toBe(true);
    expect(accionesDelExpediente(especial(), gerencia).aprobarRecorrido).toBe(false);
  });

  test("con propuesta de otro, Gerencia aprueba o devuelve; si la propuso ella, no aprueba", () => {
    const propuesta = { recorridoPropuesto: {}, recorridoPropuestoPor: { id: 3 } };
    const a = accionesDelExpediente(especial(propuesta), gerencia);
    expect(a.aprobarRecorrido && a.devolverRecorrido).toBe(true);
    const propia = accionesDelExpediente(especial({ ...propuesta, recorridoPropuestoPor: { id: 1 } }), gerencia);
    expect(propia.aprobarRecorrido).toBe(false);
    const devuelta = accionesDelExpediente(especial({ ...propuesta, recorridoDevueltoNota: "Falta" }), gerencia);
    expect(devuelta.aprobarRecorrido || devuelta.devolverRecorrido).toBe(false);
  });

  test("el recorrido lo propone quien edita rutas y lo devuelve quien aprueba tarifas", async () => {
    const proponer = { method: "PUT", body: "{}" };
    expect((await pedir("/expedientes/1/cotizacion/recorrido", 2, "COMERCIAL", proponer)).status).toBe(403);
    expect((await pedir("/expedientes/1/cotizacion/recorrido", 3, "OPERACIONES", proponer)).status).toBe(200);
    const devolver = { method: "POST", body: "{}" };
    expect((await pedir("/expedientes/1/cotizacion/recorrido/devolucion", 3, "OPERACIONES", devolver)).status).toBe(
      403,
    );
  });
});

describe("Reenvío de archivos", () => {
  test("el multipart llega intacto a la API", async () => {
    const form = new FormData();
    form.append("archivo", new File(["%PDF-1.4"], "correo.pdf", { type: "application/pdf" }));
    const r = await pedir("/expedientes/1/adjuntos", 2, "COMERCIAL", { method: "POST", body: form });
    expect(r.status).toBe(200);
    const l = llamadasA("/expedientes/1/adjuntos")[0];
    expect(l?.tipo).toStartWith("multipart/form-data");
    expect(l?.cuerpo).toContain("%PDF-1.4");
  });

  test("la descarga conserva tipo y nombre del archivo", async () => {
    const r = await pedir("/expedientes/1/adjuntos/3", 2, "COMERCIAL");
    expect(r.headers.get("content-type")).toBe("application/pdf");
    expect(r.headers.get("content-disposition")).toContain("a.pdf");
    expect(await r.text()).toBe("%PDF");
  });
});
