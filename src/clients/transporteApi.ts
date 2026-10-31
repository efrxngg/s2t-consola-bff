export type Sesion = {
  usuario: { id: number; nombre: string; cargo: string; correo: string };
  rol: { id: number; codigo: string; nombre: string };
  permisos: string[];
};

export type Fetch = (input: Request) => Promise<Response>;

/** Cliente HTTP hacia s2t-transporte-api. Pasa siempre el usuario y el rol en X-User y X-Role. */
export class TransporteApi {
  constructor(
    private readonly baseUrl: string,
    private readonly fetcher: Fetch = (r) => fetch(r),
  ) {}

  private url(ruta: string, query = "") {
    return `${this.baseUrl.replace(/\/$/, "")}${ruta}${query}`;
  }

  private cabeceras(usuario: { id: number; rol: string } | null, extra?: Record<string, string>) {
    const h = new Headers(extra);
    if (usuario) {
      h.set("X-User", String(usuario.id));
      h.set("X-Role", usuario.rol);
    }
    return h;
  }

  /** Reenvía la petición del navegador tal cual (JSON, multipart o descarga). */
  async reenviar(original: Request, ruta: string, usuario: { id: number; rol: string } | null, query = "") {
    const extra: Record<string, string> = {};
    const tipo = original.headers.get("content-type");
    if (tipo) extra["content-type"] = tipo;
    const conCuerpo = !["GET", "HEAD"].includes(original.method);
    return this.fetcher(
      new Request(this.url(ruta, query), {
        method: original.method,
        headers: this.cabeceras(usuario, extra),
        body: conCuerpo ? await original.arrayBuffer() : undefined,
      }),
    );
  }

  async json<T>(metodo: string, ruta: string, usuario: { id: number; rol: string } | null, cuerpo?: unknown) {
    const res = await this.fetcher(
      new Request(this.url(ruta), {
        method: metodo,
        headers: this.cabeceras(usuario, cuerpo === undefined ? undefined : { "content-type": "application/json" }),
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      }),
    );
    const datos = (await res.json().catch(() => null)) as T;
    return { status: res.status, datos };
  }

  sesion(usuarioId: number, rol: string) {
    return this.json<Sesion>("GET", "/accesos/contexto", { id: usuarioId, rol });
  }
}
