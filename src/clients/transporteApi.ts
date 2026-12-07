export type Sesion = {
  usuario: { id: number; nombre: string; cargo: string; correo: string };
  rol: { id: number; codigo: string; nombre: string };
  permisos: string[];
};

export type Fetch = (input: Request) => Promise<Response>;

/** Cliente HTTP hacia s2t-transporte-api. Reenvía el token de acceso (Authorization: Bearer) de quien llama. */
export class TransporteApi {
  constructor(
    private readonly baseUrl: string,
    private readonly fetcher: Fetch = (r) => fetch(r),
  ) {}

  private url(ruta: string, query = "") {
    return `${this.baseUrl.replace(/\/$/, "")}${ruta}${query}`;
  }

  private cabeceras(token: string | null, extra?: Record<string, string>) {
    const h = new Headers(extra);
    if (token) h.set("Authorization", `Bearer ${token}`);
    return h;
  }

  /** Reenvía la petición del navegador tal cual (JSON, multipart o descarga). */
  async reenviar(original: Request, ruta: string, token: string | null, query = "") {
    const extra: Record<string, string> = {};
    const tipo = original.headers.get("content-type");
    if (tipo) extra["content-type"] = tipo;
    const conCuerpo = !["GET", "HEAD"].includes(original.method);
    return this.fetcher(
      new Request(this.url(ruta, query), {
        method: original.method,
        headers: this.cabeceras(token, extra),
        body: conCuerpo ? await original.arrayBuffer() : undefined,
      }),
    );
  }

  async json<T>(metodo: string, ruta: string, token: string | null, cuerpo?: unknown) {
    const res = await this.fetcher(
      new Request(this.url(ruta), {
        method: metodo,
        headers: this.cabeceras(token, cuerpo === undefined ? undefined : { "content-type": "application/json" }),
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      }),
    );
    const datos = (await res.json().catch(() => null)) as T;
    return { status: res.status, datos };
  }

  /** Quién es el dueño del token y qué permisos tiene su rol; la API valida el token. */
  sesion(token: string) {
    return this.json<Sesion>("GET", "/accesos/contexto", token);
  }
}
