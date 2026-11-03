import type { Fetch } from "./transporteApi";

/** Un lugar de OpenStreetMap, separado como lo pide una localidad. */
export type Lugar = {
  nombre: string;
  ciudad: string | null;
  provincia: string | null;
  pais: string | null;
  latitud: number;
  longitud: number;
};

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

  /**
   * Lugares por nombre: primero los poblados (ciudad, pueblo) y después el resto (un cantón o una
   * provincia del mismo nombre), sin repetir el mismo nombre. Cada uno trae su ciudad, provincia
   * y país, porque el centro de un cantón puede caer en otra parroquia.
   */
  async buscar(texto: string): Promise<Lugar[]> {
    const filas = await this.consultar<
      { display_name: string; name?: string; category?: string; lat: string; lon: string; address?: Direccion }[]
    >("search", { q: texto, limit: "8", addressdetails: "1" });
    const vistos = new Set<string>();
    return [...filas]
      .sort((a, b) => Number(b.category === "place") - Number(a.category === "place"))
      .filter((f) => !vistos.has(f.display_name) && vistos.add(f.display_name))
      .slice(0, 5)
      .map((f) => ({
        nombre: f.display_name,
        ciudad: f.name || f.display_name.split(",")[0]?.trim() || null,
        provincia: f.address?.state ?? f.address?.region ?? null,
        pais: f.address?.country ?? null,
        latitud: Number(f.lat),
        longitud: Number(f.lon),
      }));
  }

  /** La ciudad o el poblado más cercano al punto; null si el punto cae en el mar o sin datos. */
  async enPunto(latitud: number, longitud: number): Promise<Lugar | null> {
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
