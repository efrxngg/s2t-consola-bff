import { stringify } from "yaml";
import paquete from "../package.json";
import { RUTAS_DE_VISTA, RUTAS_PUBLICAS, RUTAS_REENVIADAS } from "../src/routes/tabla";

/** Contrato del BFF hacia s2t-consola-web, con los permisos que acepta cada operación (x-permisos). */
export function construirOpenApi() {
  const paths: Record<string, Record<string, unknown>> = {};
  const agregar = (metodo: string, ruta: string, resumen: string, permisos: string[] | null, tag: string) => {
    const r = `/api${ruta.replace(/:(\w+)/g, "{$1}")}`;
    const parametros: unknown[] = [...ruta.matchAll(/:(\w+)/g)].map(([, name]) => ({
      name,
      in: "path",
      required: true,
      schema: { type: "string" },
    }));
    if (permisos) parametros.push({ $ref: "#/components/parameters/XUser" }, { $ref: "#/components/parameters/XRole" });
    paths[r] = {
      ...paths[r],
      [metodo]: {
        tags: [tag],
        summary: resumen,
        parameters: parametros,
        ...(permisos ? { "x-permisos": permisos } : {}),
        responses: {
          "200": { description: "OK" },
          ...(permisos
            ? { "401": { $ref: "#/components/responses/Error" }, "403": { $ref: "#/components/responses/Error" } }
            : {}),
        },
      },
    };
  };
  for (const r of RUTAS_PUBLICAS) agregar(r.metodo, r.ruta, r.resumen, null, "Público");
  for (const r of RUTAS_DE_VISTA) agregar(r.metodo, r.ruta, r.resumen, r.permisos, "Vistas");
  for (const r of RUTAS_REENVIADAS) agregar(r.metodo, r.ruta, r.resumen, r.permisos, "Reenvío a s2t-transporte-api");

  return {
    openapi: "3.1.0",
    info: {
      title: "s2t-consola-bff",
      version: paquete.version,
      description:
        "BFF de s2t-consola-web. Valida el usuario y el rol de X-User y X-Role, aplica los permisos de cada operación (x-permisos: basta uno) y reenvía a s2t-transporte-api. Los cuerpos y respuestas de las rutas reenviadas son los del contrato de la API.",
    },
    servers: [{ url: "http://localhost:3001" }],
    paths,
    components: {
      parameters: {
        XUser: { name: "X-User", in: "header", required: true, schema: { type: "string", pattern: "^\\d+$" } },
        XRole: { name: "X-Role", in: "header", required: true, schema: { type: "string" } },
      },
      responses: {
        Error: {
          description: "Error",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  error: { type: "object", properties: { codigo: { type: "string" }, mensaje: { type: "string" } } },
                },
              },
            },
          },
        },
      },
    },
  };
}

export const openApiYaml = () => stringify(construirOpenApi(), { lineWidth: 0 });
