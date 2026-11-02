import type { Context, MiddlewareHandler } from "hono";
import type { Sesion, TransporteApi } from "../clients/transporteApi";

export type Env = { Variables: { sesion: Sesion; api: TransporteApi } };

export function error(c: Context, status: 400 | 401 | 403 | 404 | 502, codigo: string, mensaje: string) {
  return c.json({ error: { codigo, mensaje } }, status);
}

/**
 * Seguridad simulada del MVP: la consola manda el usuario elegido en X-User y el rol con que
 * entró en X-Role. Se confirma con la API que el usuario está activo y tiene ese rol, y se
 * cargan los permisos de ese rol para validar cada pantalla y acción.
 */
export const sesionDesdeCabeceras: MiddlewareHandler<Env> = async (c, next) => {
  const usuario = c.req.header("X-User");
  const rol = c.req.header("X-Role");
  if (!usuario || !/^\d+$/.test(usuario) || !rol) {
    return error(c, 401, "SIN_USUARIO", "Elija un usuario y un rol para entrar");
  }
  const r = await c.var.api.sesion(Number(usuario), rol);
  if (r.status === 403 || r.status === 404) {
    const datos = r.datos as unknown as { error?: { codigo: string; mensaje: string } };
    return error(c, 403, datos?.error?.codigo ?? "SIN_ACCESO", datos?.error?.mensaje ?? "Usuario o rol no válido");
  }
  if (r.status !== 200) return error(c, 502, "API_NO_DISPONIBLE", "No se pudo validar el usuario");
  c.set("sesion", r.datos);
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
