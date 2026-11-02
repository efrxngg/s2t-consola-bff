import type { Fetch } from "./transporteApi";

export type Lugar = { nombre: string; latitud: number; longitud: number };

/** Lo que hay en un punto del mapa, separado como lo pide una localidad. */
export type LugarDelPunto = Lugar & { ciudad: string | null; provincia: string | null; pais: string | null };

type Direccion = Partial<
  Record<"city" | "town" | "village" | "hamlet" | "municipality" | "county" | "state" | "region" | "country", string>
>;

/**
 * Consulta Nominatim (el buscador de OpenStreetMap): un lugar por nombre o qué hay en un punto
 * del mapa. Nominatim pide identificar la aplicación y no más de una consulta por segundo: aquí
 * solo se consulta cuando alguien pulsa «Buscar en el mapa» o hace clic en el mapa.
 */
export class Geocodificador {
  constructor(
    private readonly baseUrl = "https://nominatim.openstreetmap.org",
    private readonly fetcher: Fetch = (r) => fetch(r),
  ) {}

  private async consultar<T>(ruta: string, params: Record<string, string>): Promise<T> {
    const query = new URLSearchParams({ ...params, format: "jsonv2", "accept-language": "es" });
    const res = await this.fetcher(
      new Request(`${this.baseUrl.replace(/\/$/, "")}/${ruta}?${query}`, {
        headers: { "User-Agent": "s2t-consola-bff (SCRUM2TRANS, UEES)" },
      }),
    );
    if (!res.ok) throw new Error(`Nominatim respondió ${res.status}`);
    return (await res.json()) as T;
  }

  async buscar(texto: string): Promise<Lugar[]> {
    const filas = await this.consultar<{ display_name: string; lat: string; lon: string }[]>("search", {
      q: texto,
      limit: "5",
    });
    return filas.map((f) => ({ nombre: f.display_name, latitud: Number(f.lat), longitud: Number(f.lon) }));
  }

  /** La ciudad o el poblado más cercano al punto; null si el punto cae en el mar o sin datos. */
  async enPunto(latitud: number, longitud: number): Promise<LugarDelPunto | null> {
    const r = await this.consultar<{ error?: string; display_name?: string; address?: Direccion }>("reverse", {
      lat: String(latitud),
      lon: String(longitud),
      zoom: "10",
    });
    if (r.error || !r.address) return null;
    const a = r.address;
    return {
      nombre: r.display_name ?? "",
      ciudad: a.city ?? a.town ?? a.village ?? a.hamlet ?? a.municipality ?? a.county ?? null,
      provincia: a.state ?? a.region ?? null,
      pais: a.country ?? null,
      latitud,
      longitud,
    };
  }
}
