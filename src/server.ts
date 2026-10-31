import { crearApp } from "./app";
import { TransporteApi } from "./clients/transporteApi";

const port = Number(process.env.PORT ?? 3001);
const apiUrl = process.env.TRANSPORTE_API_URL ?? "http://localhost:3002";
const app = crearApp(new TransporteApi(apiUrl), { corsOrigin: process.env.CORS_ORIGIN, log: true });

export default { port, fetch: app.fetch };
console.log(`s2t-consola-bff escuchando en http://localhost:${port} (API: ${apiUrl})`);
