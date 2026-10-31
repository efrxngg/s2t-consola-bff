# s2t-consola-bff

BFF delgado de `s2t-consola-web`. No guarda datos ni tiene capa de dominio:

1. Lee el usuario y el rol que la consola manda en `X-User` y `X-Role`.
2. Confirma con `s2t-transporte-api` que el usuario está activo y tiene ese rol, y obtiene los permisos del rol.
3. Valida el permiso de cada pantalla y acción (R17) y el alcance: un rol sin `tablero.ver_todo` solo ve y toca los expedientes que creó.
4. Reenvía la llamada a la API con las mismas cabeceras y arma las vistas que lo necesitan (`/api/tablero`, `/api/expedientes/:id` con sus `acciones`).

El PRD está en [docs/prd-mvp.md](docs/prd-mvp.md).

> **Seguridad simulada.** El MVP no tiene contraseñas, JWT ni sesiones: quien elige un usuario y un rol en la consola actúa como esa persona. Sirve para validar el flujo y los permisos; no es apto para producción.

## Arrancar

```bash
bun install
cp .env.example .env
bun run dev    # http://localhost:3001/api (necesita s2t-transporte-api en :3002)
```

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto del BFF (3001) |
| `CORS_ORIGIN` | Origen de la consola en desarrollo |
| `TRANSPORTE_API_URL` | URL de s2t-transporte-api |

## Estructura

```
src/
  app.ts                 rutas públicas, sesión, vistas y reenvío
  routes/tabla.ts        cada ruta con su permiso: fuente del control de acceso y del contrato
  routes/vistas.ts       acciones permitidas sobre un expediente
  middlewares/sesion.ts  X-User / X-Role → sesión y permisos
  clients/transporteApi.ts
```

Para exponer una ruta nueva de la API, agréguela en `routes/tabla.ts` con su permiso y corra `bun run contract`.

## Scripts

| Script | Qué hace |
| --- | --- |
| `bun run dev` | BFF con recarga |
| `bun test` | Pruebas con una API falsa y del contrato |
| `bun run contract` | Regenera `contract/openapi.yaml` desde la tabla de rutas |
| `bun run lint` · `bun run typecheck` | Biome y `tsc --noEmit` |

## Versionado

SemVer con etiquetas `vX.Y.Z` y Conventional Commits. Ver [CHANGELOG.md](CHANGELOG.md).
