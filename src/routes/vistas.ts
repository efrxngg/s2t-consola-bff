import type { Sesion } from "../clients/transporteApi";

type ExpedienteApi = {
  estado: "SOLICITADO" | "COTIZADO" | "APROBADO" | "RECHAZADO";
  creadoPor: { id: number } | null;
  cotizacion: { estado: "BORRADOR" | "ENVIADA" | "ACEPTADA"; aprobacionManual: string | null } | null;
  asignacion: { resultadoUnidad: string; resultadoChofer: string } | null;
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
  const verificado = exp.asignacion?.resultadoUnidad === "CUMPLE" && exp.asignacion.resultadoChofer === "CUMPLE";

  return {
    editarSolicitud: p("solicitud.editar") && exp.estado === "SOLICITADO",
    adjuntar: (p("solicitud.crear") || p("solicitud.editar")) && abierto,
    cotizar: p("cotizacion.crear") && exp.estado === "SOLICITADO" && (!cot || cot.estado === "BORRADOR"),
    ajustarValor: p("cotizacion.ajustar"),
    decidirValorManual: p("param.tarifas.editar") && cot?.aprobacionManual === "PENDIENTE",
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
