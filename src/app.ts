import { Hono, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { logger } from "hono/logger";
import { Geocodificador } from "./clients/geocodificador";
import type { TransporteApi } from "./clients/transporteApi";
import { type Env, error, requiere, sesionDesdeCabeceras, tiene } from "./middlewares/sesion";
import { RUTAS_REENVIADAS } from "./routes/tabla";
import { accionesDelExpediente } from "./routes/vistas";

const usuario = (c: { var: Env["Variables"] }) => ({ id: c.var.sesion.usuario.id, rol: c.var.sesion.rol.codigo });

/** Respuesta de la API devuelta al navegador sin tocar (JSON o archivo). */
function copiar(res: Response) {
  const headers = new Headers();
  for (const h of ["content-type", "content-disposition"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(res.body, { status: res.status, headers });
}

/** Un rol sin tablero.ver_todo solo entra a los expedientes que creó. */
const alcanceDelExpediente: MiddlewareHandler<Env> = async (c, next) => {
  if (tiene(c.var.sesion, "tablero.ver_todo")) return next();
  const id = c.req.param("id");
  const r = await c.var.api.json<{ creadoPor?: { id: number } }>("GET", `/expedientes/${id}`, usuario(c));
  if (r.status !== 200) return c.json(r.datos as object, r.status as 404);
  if (r.datos.creadoPor?.id !== c.var.sesion.usuario.id) {
    return error(c, 403, "FUERA_DE_ALCANCE", "Solo puede ver las solicitudes que usted creó");
  }
  await next();
};

export function crearApp(
  api: TransporteApi,
  opciones: { corsOrigin?: string; log?: boolean; geocodificador?: Geocodificador } = {},
) {
  const geocodificador = opciones.geocodificador ?? new Geocodificador();
  const app = new Hono<Env>().basePath("/api");
  if (opciones.log) app.use(logger());
  if (opciones.corsOrigin) {
    app.use(cors({ origin: opciones.corsOrigin, allowHeaders: ["X-User", "X-Role", "Content-Type"] }));
  }
  app.use(async (c, next) => {
    c.set("api", api);
    await next();
  });
  app.onError((err, c) => {
    console.error(err);
    return c.json({ error: { codigo: "API_NO_DISPONIBLE", mensaje: "No se pudo completar la operación" } }, 502);
  });

  // ---------- Público ----------
  app.get("/salud", (c) => c.json({ ok: true }));
  app.get("/ingreso/usuarios", async (c) => copiar(await api.reenviar(c.req.raw, "/accesos/ingreso/usuarios", null)));

  // ---------- Con usuario y rol ----------
  app.use(sesionDesdeCabeceras);

  app.get("/sesion", (c) => c.json(c.var.sesion));
  app.post("/ingreso", async (c) => {
    const r = await api.json("POST", "/accesos/ingreso", usuario(c));
    return r.status === 200 ? c.json(c.var.sesion) : c.json(r.datos as object, r.status as 403);
  });

  app.get("/tablero", requiere("tablero.ver_propio", "tablero.ver_todo"), async (c) => {
    const params = new URLSearchParams();
    for (const k of ["q", "estado"]) {
      const v = c.req.query(k);
      if (v) params.set(k, v);
    }
    const verTodo = tiene(c.var.sesion, "tablero.ver_todo");
    if (!verTodo) params.set("creadoPor", String(c.var.sesion.usuario.id));
    const r = await api.json<Record<string, unknown>>("GET", `/tablero${params.size ? `?${params}` : ""}`, usuario(c));
    if (r.status !== 200) return c.json(r.datos, r.status as 400);
    return c.json({
      ...r.datos,
      alcance: verTodo ? "TODO" : "PROPIO",
      acciones: { crearSolicitud: tiene(c.var.sesion, "solicitud.crear") },
    });
  });

  app.get("/expedientes/numero/:numero", requiere("solicitud.ver"), async (c) =>
    copiar(
      await api.reenviar(c.req.raw, `/expedientes/numero/${encodeURIComponent(c.req.param("numero"))}`, usuario(c)),
    ),
  );

  app.get("/expedientes/:id", requiere("solicitud.ver"), alcanceDelExpediente, async (c) => {
    const r = await api.json<Parameters<typeof accionesDelExpediente>[0]>(
      "GET",
      `/expedientes/${c.req.param("id")}`,
      usuario(c),
    );
    if (r.status !== 200) return c.json(r.datos as object, r.status as 404);
    return c.json({ ...r.datos, acciones: accionesDelExpediente(r.datos, c.var.sesion) });
  });

  // Quien elige origen y destino o edita rutas: buscar un lugar por nombre en OpenStreetMap
  // (Nominatim), para ubicar una localidad o usar una ciudad que no está en el catálogo.
  const BUSCAR_LUGAR = ["solicitud.crear", "solicitud.editar", "cotizacion.crear", "param.rutas.editar"];

  app.get("/geocodificacion", requiere(...BUSCAR_LUGAR), async (c) => {
    const q = c.req.query("q")?.trim() ?? "";
    if (q.length < 3) return error(c, 400, "CONSULTA_CORTA", "Escriba al menos 3 letras para buscar");
    try {
      return c.json(await geocodificador.buscar(q));
    } catch (e) {
      console.error(e);
      return error(c, 502, "MAPA_NO_DISPONIBLE", "No se pudo consultar el mapa; ubique el punto a mano");
    }
  });

  // Qué lugar hay donde se hizo clic en el mapa: para usarlo como ciudad no catalogada en la
  // solicitud o la cotización, o para agregarlo al catálogo desde una ruta.
  app.get("/geocodificacion/punto", requiere(...BUSCAR_LUGAR), async (c) => {
    const lat = Number(c.req.query("lat"));
    const lon = Number(c.req.query("lon"));
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      return error(c, 400, "PUNTO_INVALIDO", "El punto del mapa no es válido");
    }
    try {
      return c.json(await geocodificador.enPunto(lat, lon));
    } catch (e) {
      console.error(e);
      return error(c, 502, "MAPA_NO_DISPONIBLE", "No se pudo consultar el mapa; escriba el nombre de la ciudad");
    }
  });

  for (const ruta of RUTAS_REENVIADAS) {
    const middlewares: MiddlewareHandler<Env>[] = [requiere(...ruta.permisos)];
    if (ruta.alcanceExpediente) middlewares.push(alcanceDelExpediente);
    app.on([ruta.metodo.toUpperCase()], [ruta.ruta], ...middlewares, async (c) => {
      const destino = c.req.path.replace(/^\/api/, "");
      const query = new URL(c.req.url).search;
      return copiar(await api.reenviar(c.req.raw, destino, usuario(c), query));
    });
  }

  app.notFound((c) => error(c, 404, "NO_ENCONTRADO", "Ruta no encontrada"));
  return app;
}
