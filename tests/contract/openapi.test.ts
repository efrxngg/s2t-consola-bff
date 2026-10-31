import { expect, test } from "bun:test";
import Ajv from "ajv";
import { parse } from "yaml";
import { openApiYaml } from "../../scripts/openapi";

const archivo = await Bun.file("contract/openapi.yaml").text();

test("contract/openapi.yaml está al día con la tabla de rutas (bun run contract)", () => {
  expect(archivo).toBe(openApiYaml());
});

test("cada operación protegida declara sus permisos y el esquema de error compila", () => {
  const contrato = parse(archivo);
  type Op = { parameters: { $ref?: string }[]; "x-permisos"?: string[] };
  for (const [ruta, metodos] of Object.entries<Record<string, Op>>(contrato.paths)) {
    for (const op of Object.values(metodos)) {
      const protegida = op.parameters.some((p) => p.$ref === "#/components/parameters/XUser");
      expect(protegida, ruta).toBe(Array.isArray(op["x-permisos"]));
    }
  }
  expect(() =>
    new Ajv({ strict: false }).compile(contrato.components.responses.Error.content["application/json"].schema),
  ).not.toThrow();
});
