# s2t-consola-bff

BFF (Bun + Hono) de s2t-consola-web. El PRD está en `docs/prd-mvp.md`.

- Sin dominio ni base de datos: valida usuario, rol y permisos y reenvía a s2t-transporte-api.
- Única salida a un servicio externo: Nominatim (OpenStreetMap), con su `User-Agent` y `NOMINATIM_URL`. `GET /api/geocodificacion` busca un lugar por nombre (ubicar una localidad o usar una ciudad no catalogada) y `GET /api/geocodificacion/punto` dice qué lugar hay donde se hizo clic en el mapa; las usa quien elige origen y destino o edita rutas.
- Autenticación OAuth 2.0 de la API: el BFF no emite ni firma tokens. `/api/oauth/token` y `/api/oauth/revoke` se pasan a la API; el resto exige `Authorization: Bearer`, que la API valida (`GET /accesos/contexto`) y se reenvía en cada llamada (`middlewares/sesion.ts`).
- Toda ruta expuesta va en `src/routes/tabla.ts` con sus permisos (basta uno). Las que arman vistas están en `src/app.ts`.
- No compartir código con la API ni con la web.
- Tras cambiar rutas: `bun run contract` y `bun test`.
- Commits con Conventional Commits; versión en `package.json` y etiqueta `vX.Y.Z`.
- El PRD v1.1 agrega R27–R31 a partir de los formatos de la empresa (originales en `s2t-consola-web/docs/formatos/`).
- No incluir la línea `Co-Authored-By` de Claude ni ninguna otra atribución en commits ni PR: los mensajes llevan solo el Conventional Commit.
