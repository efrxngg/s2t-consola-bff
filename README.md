# s2t-consola-bff

BFF delgado de `s2t-consola-web`. No guarda datos ni tiene capa de dominio:

1. Lee el token de acceso (`Authorization: Bearer`, OAuth 2.0) que la consola manda.
2. Confirma con `s2t-transporte-api`, que valida el token, quién es el usuario, que está activo y con qué rol entró, y obtiene los permisos de ese rol.
3. Valida el permiso de cada pantalla y acción (R17) y el alcance: un rol sin `tablero.ver_todo` solo ve y toca los expedientes que creó.
4. Reenvía la llamada a la API con el mismo token y arma las vistas que lo necesitan (`/api/tablero`, `/api/expedientes/:id` con sus `acciones`).

El PRD está en [docs/prd-mvp.md](docs/prd-mvp.md).

> **Autenticación.** El servidor de autorización de OAuth 2.0 es `s2t-transporte-api` (ver su README). El BFF deja pasar sin token solo `POST /api/oauth/token` (iniciar sesión o renovar), `POST /api/oauth/revoke` (cerrar sesión) y `GET /api/salud`.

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
  middlewares/sesion.ts  token Bearer → sesión y permisos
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
