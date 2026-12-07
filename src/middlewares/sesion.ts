import type { Context, MiddlewareHandler } from "hono";
import type { Sesion, TransporteApi } from "../clients/transporteApi";

export type Env = { Variables: { sesion: Sesion; token: string; api: TransporteApi } };

export function error(c: Context, status: 400 | 401 | 403 | 404 | 502, codigo: string, mensaje: string) {
  return c.json({ error: { codigo, mensaje } }, status);
}

/**
 * La consola manda el token de acceso de OAuth 2.0 en `Authorization: Bearer`. La API lo valida
 * (firma, vigencia) y responde quién es y qué permisos tiene su rol; el BFF los usa para validar
 * cada pantalla y acción, y reenvía el mismo token a la API en cada llamada.
 */
export const sesionDesdeToken: MiddlewareHandler<Env> = async (c, next) => {
  const token = /^Bearer\s+(\S+)$/i.exec(c.req.header("Authorization") ?? "")?.[1];
  if (!token) return error(c, 401, "SIN_TOKEN", "Inicie sesión para continuar");
  const r = await c.var.api.sesion(token);
  const datos = r.datos as unknown as { error?: { codigo: string; mensaje: string } } | null;
  if (r.status === 401) {
    return error(c, 401, datos?.error?.codigo ?? "TOKEN_INVALIDO", datos?.error?.mensaje ?? "La sesión venció");
  }
  if (r.status === 403 || r.status === 404) {
    return error(c, 403, datos?.error?.codigo ?? "SIN_ACCESO", datos?.error?.mensaje ?? "Usuario o rol no válido");
  }
  if (r.status !== 200) return error(c, 502, "API_NO_DISPONIBLE", "No se pudo validar el usuario");
  c.set("sesion", r.datos);
  c.set("token", token);
  await next();
};

export function tiene(sesion: Sesion, permiso: string) {
  return sesion.permisos.includes(permiso);
}

/** Exige al menos uno de los permisos. Sin permiso, la llamada directa se rechaza (R17). */
export function requiere(...permisos: string[]): MiddlewareHandler<Env> {
  return async (c, next) => {
    if (permisos.length && !permisos.some((p) => tiene(c.var.sesion, p))) {
      return error(c, 403, "SIN_PERMISO", `Su rol no tiene el permiso ${permisos.join(" o ")}`);
    }
    await next();
  };
}
