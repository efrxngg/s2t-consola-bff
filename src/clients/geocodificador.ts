import type { Fetch } from "./transporteApi";

export type Lugar = { nombre: string; latitud: number; longitud: number };

/**
 * Busca un lugar por nombre en Nominatim (el buscador de OpenStreetMap) para ubicar una
 * localidad en el mapa. Nominatim pide identificar la aplicación y no más de una consulta
 * por segundo: aquí solo se consulta cuando alguien pulsa «Buscar en el mapa».
 */
export class Geocodificador {
  constructor(
    private readonly baseUrl = "https://nominatim.openstreetmap.org",
    private readonly fetcher: Fetch = (r) => fetch(r),
  ) {}

  async buscar(texto: string): Promise<Lugar[]> {
    const params = new URLSearchParams({ q: texto, format: "jsonv2", limit: "5", "accept-language": "es" });
    const res = await this.fetcher(
      new Request(`${this.baseUrl.replace(/\/$/, "")}/search?${params}`, {
        headers: { "User-Agent": "s2t-consola-bff (SCRUM2TRANS, UEES)" },
      }),
    );
    if (!res.ok) throw new Error(`Nominatim respondió ${res.status}`);
    const filas = (await res.json()) as { display_name: string; lat: string; lon: string }[];
    return filas.map((f) => ({ nombre: f.display_name, latitud: Number(f.lat), longitud: Number(f.lon) }));
  }
}
