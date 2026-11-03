import type { Sesion } from "../clients/transporteApi";

type ExpedienteApi = {
  estado: "SOLICITADO" | "COTIZADO" | "APROBADO" | "RECHAZADO";
  creadoPor: { id: number } | null;
  cotizacion: {
    estado: "BORRADOR" | "ENVIADA" | "ACEPTADA";
    aprobacionManual: string | null;
    ruta?: { especial?: boolean };
    recorridoPropuesto?: unknown;
    recorridoDevueltoNota?: string | null;
    recorridoPropuestoPor?: { id: number } | null;
  } | null;
  asignacion: {
    resultadoUnidad: string;
    resultadoChofer: string;
    auxiliarId?: number | null;
    resultadoAuxiliar?: string | null;
    detalle?: { requisitos?: { requiereAuxiliar?: boolean } };
  } | null;
};

/**
 * Qué puede hacer quien entró sobre este expediente. La consola muestra solo esos botones;
 * igual cada acción se vuelve a validar al llamarla.
 */
export function accionesDelExpediente(exp: ExpedienteApi, sesion: Sesion) {
  const p = (x: string) => sesion.permisos.includes(x);
  const abierto = exp.estado === "SOLICITADO" || exp.estado === "COTIZADO";
  const cot = exp.cotizacion;
  const esCreador = exp.creadoPor?.id === sesion.usuario.id;
  const a = exp.asignacion;
  // R28: el auxiliar elegido debe estar Apto, y si la regla lo exige debe haber uno.
  const auxiliarOk = a?.auxiliarId ? a.resultadoAuxiliar === "CUMPLE" : !a?.detalle?.requisitos?.requiereAuxiliar;
  const verificado = a?.resultadoUnidad === "CUMPLE" && a.resultadoChofer === "CUMPLE" && auxiliarOk;
  // Ruta especial que espera a Gerencia: Operaciones propone el recorrido y Gerencia lo aprueba.
  const especialPendiente =
    exp.estado === "SOLICITADO" &&
    cot?.estado === "BORRADOR" &&
    !!cot.ruta?.especial &&
    cot.aprobacionManual === "PENDIENTE";
  const propuesto = especialPendiente && !!cot?.recorridoPropuesto && !cot?.recorridoDevueltoNota;

  return {
    editarSolicitud: p("solicitud.editar") && exp.estado === "SOLICITADO",
    adjuntar: (p("solicitud.crear") || p("solicitud.editar")) && abierto,
    cotizar: p("cotizacion.crear") && exp.estado === "SOLICITADO" && (!cot || cot.estado === "BORRADOR"),
    ajustarValor: p("cotizacion.ajustar"),
    decidirValorManual: p("param.tarifas.editar") && cot?.aprobacionManual === "PENDIENTE",
    proponerRecorrido: p("param.rutas.editar") && especialPendiente,
    devolverRecorrido: p("param.tarifas.editar") && propuesto,
    /** La ruta especial se aprueba solo con un recorrido propuesto por otra persona. */
    aprobarRecorrido: p("param.tarifas.editar") && propuesto && cot?.recorridoPropuestoPor?.id !== sesion.usuario.id,
    enviarCotizacion: p("cotizacion.enviar") && cot?.estado === "BORRADOR",
    registrarAceptacion: p("cotizacion.enviar") && cot?.estado === "ENVIADA" && exp.estado === "COTIZADO",
    verVerificacion: p("transportista.ver") && cot != null,
    verificar: p("transportista.verificar") && abierto && cot != null,
    aprobar: p("solicitud.aprobar") && exp.estado === "COTIZADO" && verificado && !esCreador,
    rechazar: p("solicitud.aprobar") && abierto,
    /** Tiene el permiso pero creó la solicitud: la regla de separación de funciones lo bloquea. */
    bloqueadoPorSeparacion: p("solicitud.aprobar") && esCreador && abierto,
  };
}
