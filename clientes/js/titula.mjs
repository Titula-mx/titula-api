// Titula · cliente oficial en JavaScript (ADR-022).
//
// Un solo archivo, sin dependencias: corre igual en Deno (funciones de Base44), Node 20+ y navegadores modernos.
// Usa sólo `fetch` y WebCrypto. Cópialo tal cual a tu proyecto; para actualizarlo, reemplázalo completo.
//
// Lo que este cliente impone antes de llamar a la API:
//   - Idempotency-Key donde la especificación la exige (no la inventa: una llave nueva por reintento anula la
//     idempotencia; úsala derivada de tu propio registro, p. ej. "portal-pagare-<id>-v1");
//   - montos (`monto`) como texto decimal, nunca número;
//   - parámetros de ruta sólo con letras, dígitos, "_" y "-";
//   - https, salvo en la propia máquina;
//   - el secreto de una liga (`token`, `codigo`) va en el encabezado Titula-Liga, nunca en la dirección.
//
// Nunca imprime ni devuelve en errores el token ni la llave.
//
// No sigue redirecciones: pide `redirect: "manual"` (Cloudflare Workers, donde corren las funciones de Base44, sólo admite
// "follow" y "manual") y trata cualquier 3xx como error, para que el token nunca viaje a otro sitio.

export const VERSION = "0.3.0";
export const VERSION_API = "v0.1";

/**
 * @param {string} metodo
 * @param {string} ruta
 * @param {{idempotencia?: boolean, publica?: boolean, respuesta?: string}} [extra]
 */
function op(metodo, ruta, extra = {}) {
  return Object.freeze({ metodo, ruta, idempotencia: false, publica: false, respuesta: "json", ...extra });
}

// Una entrada por operationId de spec/openapi.yaml. tests/test_cliente_js.py compara esta lista con la especificación.
export const OPERACIONES = Object.freeze({
  listarPlantillas: op("GET", "/v1/plantillas"),
  obtenerTextoPlantilla: op("GET", "/v1/plantillas/{plantilla_id}/texto"),
  listarPlantillasCliente: op("GET", "/v1/plantillas-cliente"),
  crearPlantillaCliente: op("POST", "/v1/plantillas-cliente"),
  obtenerPlantillaCliente: op("GET", "/v1/plantillas-cliente/{plantilla_id}"),
  aceptarPlantillaCliente: op("POST", "/v1/plantillas-cliente/{plantilla_id}/versiones/{version}/aceptacion"),
  retirarPlantillaCliente: op("POST", "/v1/plantillas-cliente/{plantilla_id}/retiro"),
  crearTitulo: op("POST", "/v1/titulos", { idempotencia: true }),
  listarTitulos: op("GET", "/v1/titulos"),
  resumenCartera: op("GET", "/v1/cartera/resumen"),
  obtenerTitulo: op("GET", "/v1/titulos/{folio}"),
  crearSesionFirma: op("POST", "/v1/titulos/{folio}/sesiones-firma", { idempotencia: true }),
  anularTitulo: op("POST", "/v1/titulos/{folio}/anulacion", { idempotencia: true }),
  agregarAval: op("POST", "/v1/titulos/{folio}/avales", { idempotencia: true }),
  endosarTitulo: op("POST", "/v1/titulos/{folio}/endosos", { idempotencia: true }),
  buscarBoveda: op("POST", "/v1/bovedas/busqueda"),
  crearEntrega: op("POST", "/v1/titulos/{folio}/entregas", { idempotencia: true }),
  listarEntregas: op("GET", "/v1/titulos/{folio}/entregas"),
  listarEntregasAbiertas: op("GET", "/v1/entregas"),
  retirarEntrega: op("POST", "/v1/titulos/{folio}/entregas/{entrega_id}/retiro", { idempotencia: true }),
  listarCopiasSimples: op("GET", "/v1/copias-simples"),
  descargarCopiaSimple: op("GET", "/v1/copias-simples/{folio}/documento", { respuesta: "binaria" }),
  listarEndosos: op("GET", "/v1/endosos"),
  resumenEndosos: op("GET", "/v1/endosos/resumen"),
  crearAccesoRelacion: op("POST", "/v1/accesos-relacion", { idempotencia: true }),
  listarAccesosRelacion: op("GET", "/v1/accesos-relacion"),
  revocarAccesoRelacion: op("POST", "/v1/accesos-relacion/{acceso_id}/revocacion", { idempotencia: true }),
  obtenerRelacion: op("GET", "/v1/relaciones/{token}", { publica: true }),
  obtenerPruebasRelacion: op("GET", "/v1/relaciones/{token}/pruebas", { publica: true }),
  revisarLoteEndoso: op("POST", "/v1/endosos-por-lote/revision"),
  crearLoteEndoso: op("POST", "/v1/endosos-por-lote", { idempotencia: true }),
  listarLotesEndoso: op("GET", "/v1/endosos-por-lote"),
  obtenerLoteEndoso: op("GET", "/v1/endosos-por-lote/{lote_id}"),
  crearSesionFirmaLote: op("POST", "/v1/endosos-por-lote/{lote_id}/sesiones-firma", { idempotencia: true }),
  retirarLoteEndoso: op("POST", "/v1/endosos-por-lote/{lote_id}/retiro", { idempotencia: true }),
  descargarActaLote: op("GET", "/v1/endosos-por-lote/{lote_id}/acta", { respuesta: "binaria" }),
  liberarGarantia: op("POST", "/v1/titulos/{folio}/liberacion", { idempotencia: true }),
  crearLoteLiberacion: op("POST", "/v1/liberaciones-por-lote", { idempotencia: true }),
  crearCambio: op("POST", "/v1/cambios", { idempotencia: true }),
  listarCambios: op("GET", "/v1/cambios"),
  obtenerCambio: op("GET", "/v1/cambios/{cambio_id}"),
  retirarCambio: op("POST", "/v1/cambios/{cambio_id}/retiro"),
  aprobarCambio: op("POST", "/v1/cambios/{cambio_id}/aprobacion"),
  devolverPapel: op("POST", "/v1/cambios/{cambio_id}/papel-devuelto"),
  obtenerPapelDevuelto: op("GET", "/v1/papel-devuelto/{token}", { publica: true }),
  confirmarPapelDevuelto: op("POST", "/v1/papel-devuelto/{token}/confirmacion", { publica: true }),
  cancelarProcuracion: op("POST", "/v1/titulos/{folio}/procuraciones/{operacion_id}/cancelacion", { idempotencia: true }),
  pedirLiberacion: op("POST", "/v1/titulos/{folio}/peticiones-liberacion", { idempotencia: true }),
  listarPeticionesLiberacion: op("GET", "/v1/titulos/{folio}/peticiones-liberacion"),
  listarPeticionesLiberacionAbiertas: op("GET", "/v1/peticiones-liberacion"),
  recordarPeticionLiberacion: op("POST", "/v1/titulos/{folio}/peticiones-liberacion/{peticion_id}/recordatorio", { idempotencia: true }),
  retirarPeticionLiberacion: op("POST", "/v1/titulos/{folio}/peticiones-liberacion/{peticion_id}/retiro", { idempotencia: true }),
  descargarComprobantePeticion: op("GET", "/v1/titulos/{folio}/peticiones-liberacion/{peticion_id}/comprobante", { respuesta: "binaria" }),
  pedirCuentaCobro: op("POST", "/v1/titulos/{folio}/peticion-cuenta-cobro", { idempotencia: true }),
  encargarCobroLote: op("POST", "/v1/endosos-por-lote/{lote_id}/encargo", { idempotencia: true }),
  descargarContratoLote: op("GET", "/v1/endosos-por-lote/{lote_id}/contrato", { respuesta: "binaria" }),
  descargarInstruccionLote: op("GET", "/v1/endosos-por-lote/{lote_id}/instruccion", { respuesta: "binaria" }),
  cambiarQuienCobra: op("POST", "/v1/encargos-por-lote", { idempotencia: true }),
  listarCarterasEncargadas: op("GET", "/v1/carteras-encargadas"),
  obtenerCarteraEncargada: op("GET", "/v1/carteras-encargadas/{cartera_id}"),
  ponerLimitesCartera: op("PUT", "/v1/carteras-encargadas/{cartera_id}/limites"),
  obtenerCobranza: op("GET", "/v1/carteras-encargadas/{cartera_id}/cobranza"),
  declararDeposito: op("POST", "/v1/carteras-encargadas/{cartera_id}/depositos", { idempotencia: true }),
  listarReportesCartera: op("GET", "/v1/carteras-encargadas/{cartera_id}/reportes"),
  entregarReporteCartera: op("POST", "/v1/carteras-encargadas/{cartera_id}/reportes", { idempotencia: true }),
  descargarReporteCartera: op("GET", "/v1/carteras-encargadas/{cartera_id}/reportes/{reporte_id}", { respuesta: "binaria" }),
  listarPorDevolver: op("GET", "/v1/carteras-encargadas/{cartera_id}/por-devolver"),
  decirSigueEnCobro: op("POST", "/v1/carteras-encargadas/{cartera_id}/en-cobro"),
  listarMensajesCartera: op("GET", "/v1/carteras-encargadas/{cartera_id}/mensajes"),
  escribirEnCartera: op("POST", "/v1/carteras-encargadas/{cartera_id}/mensajes", { idempotencia: true }),
  designarEnCartera: op("POST", "/v1/carteras-encargadas/{cartera_id}/designaciones", { idempotencia: true }),
  listarDesignaciones: op("GET", "/v1/designaciones"),
  responderDesignacion: op("POST", "/v1/designaciones/{designacion_id}/respuesta", { idempotencia: true }),
  retirarDesignacion: op("POST", "/v1/designaciones/{designacion_id}/retiro", { idempotencia: true }),
  listarBancos: op("GET", "/v1/bancos"),
  avisarPago: op("POST", "/v1/titulos/{folio}/avisos-pago", { idempotencia: true }),
  listarAvisosPago: op("GET", "/v1/avisos-pago"),
  obtenerAvisoPago: op("GET", "/v1/avisos-pago/{aviso_id}"),
  pasarPago: op("POST", "/v1/avisos-pago/{aviso_id}/pase", { idempotencia: true }),
  responderAvisoPago: op("POST", "/v1/avisos-pago/{aviso_id}/respuesta", { idempotencia: true }),
  retirarAvisoPago: op("POST", "/v1/avisos-pago/{aviso_id}/retiro", { idempotencia: true }),
  revisarAvisoDeudores: op("POST", "/v1/avisos-deudores/revision"),
  avisarDeudores: op("POST", "/v1/avisos-deudores", { idempotencia: true }),
  listarAvisosDeudores: op("GET", "/v1/avisos-deudores"),
  obtenerAvisoDeudores: op("GET", "/v1/avisos-deudores/{envio_id}"),
  recordarDeudor: op("POST", "/v1/avisos-deudores/{envio_id}/deudores/{deudor_id}/recordatorio", { idempotencia: true }),
  cambiarCorreoDeudor: op("POST", "/v1/avisos-deudores/{envio_id}/deudores/{deudor_id}/correo", { idempotencia: true }),
  descargarAcuseDeudor: op("GET", "/v1/avisos-deudores/{envio_id}/deudores/{deudor_id}/acuse", { respuesta: "binaria" }),
  descargarAcusesDeudores: op("GET", "/v1/avisos-deudores/{envio_id}/acuses", { respuesta: "binaria" }),
  descargarDeudoresPorNotificar: op("GET", "/v1/avisos-deudores/{envio_id}/faltantes", { respuesta: "binaria" }),
  obtenerAvisoDeudor: op("GET", "/v1/avisos-deudor/{token}", { publica: true }),
  confirmarAvisoDeudor: op("POST", "/v1/avisos-deudor/{token}/enterado", { publica: true }),
  declararPagoPrevio: op("POST", "/v1/avisos-deudor/{token}/ya-pague", { publica: true }),
  descargarMiAcuse: op("GET", "/v1/avisos-deudor/{token}/acuse", { publica: true, respuesta: "binaria" }),
  obtenerCuentaCobro: op("GET", "/v1/organizacion/cuenta-cobro"),
  ponerCuentaCobro: op("PUT", "/v1/organizacion/cuenta-cobro"),
  detenerCambioCuentaCobro: op("POST", "/v1/organizacion/cuenta-cobro/detencion", { idempotencia: true }),
  obtenerEntrega: op("GET", "/v1/entregas/{token}", { publica: true }),
  rechazarEntrega: op("POST", "/v1/entregas/{token}/rechazo", { publica: true }),
  abrirBoveda: op("POST", "/v1/entregas/{token}/boveda", { publica: true }),
  registrarPago: op("POST", "/v1/titulos/{folio}/pagos", { idempotencia: true }),
  cancelarTitulo: op("POST", "/v1/titulos/{folio}/cancelacion", { idempotencia: true }),
  revisarCancelacion: op("POST", "/v1/titulos/{folio}/cancelacion/revision", { idempotencia: true }),
  listarOperacionesDelTitulo: op("GET", "/v1/titulos/{folio}/operaciones"),
  listarOperaciones: op("GET", "/v1/operaciones"),
  resumenOperaciones: op("GET", "/v1/operaciones/resumen"),
  subirDocumento: op("POST", "/v1/documentos", { idempotencia: true }),
  leerConstancia: op("POST", "/v1/lecturas", { idempotencia: true }),
  obtenerLectura: op("GET", "/v1/lecturas/{lectura_id}"),
  leerPoder: op("POST", "/v1/lecturas-poder", { idempotencia: true }),
  listarLecturasPoder: op("GET", "/v1/lecturas-poder"),
  obtenerLecturaPoder: op("GET", "/v1/lecturas-poder/{lectura_id}"),
  confirmarLecturaPoder: op("POST", "/v1/lecturas-poder/{lectura_id}/confirmacion", { idempotencia: true }),
  revisarFolio: op("POST", "/v1/lecturas-poder/{lectura_id}/folio", { idempotencia: true }),
  obtenerRevisionFolio: op("GET", "/v1/lecturas-poder/{lectura_id}/folio"),
  decidirRevisionFolio: op("POST", "/v1/lecturas-poder/{lectura_id}/folio/confirmacion", { idempotencia: true }),
  crearSolicitudDatos: op("POST", "/v1/solicitudes-datos", { idempotencia: true }),
  obtenerSolicitudDatos: op("GET", "/v1/solicitudes-datos/{solicitud_id}"),
  listarEventos: op("GET", "/v1/titulos/{folio}/eventos"),
  obtenerPruebaInclusion: op("GET", "/v1/titulos/{folio}/eventos/{evento_id}/prueba-inclusion"),
  descargarExpediente: op("GET", "/v1/titulos/{folio}/expediente", { respuesta: "binaria" }),
  obtenerAdeudo: op("GET", "/v1/titulos/{folio}/adeudo"),
  descargarPaqueteDemanda: op("GET", "/v1/titulos/{folio}/paquete-demanda", { respuesta: "binaria" }),
  descargarDocumento: op("GET", "/v1/titulos/{folio}/documento", { respuesta: "binaria" }),
  descargarConstanciaCierre: op("GET", "/v1/titulos/{folio}/constancia-cierre", { respuesta: "binaria" }),
  crearConsultaJudicial: op("POST", "/v1/titulos/{folio}/consultas-judiciales", { idempotencia: true }),
  listarConsultasJudiciales: op("GET", "/v1/titulos/{folio}/consultas-judiciales"),
  revocarConsultaJudicial: op("POST", "/v1/titulos/{folio}/consultas-judiciales/{consulta_id}/revocacion", {
    idempotencia: true,
  }),
  listarConsultasJudicialesDeLaOrganizacion: op("GET", "/v1/consultas-judiciales"),
  consultarTituloJudicial: op("GET", "/v1/consultas-judiciales/{codigo}", { publica: true }),
  listarOficiosJudiciales: op("GET", "/v1/oficios-judiciales"),
  registrarOficioJudicial: op("POST", "/v1/oficios-judiciales", { idempotencia: true }),
  obtenerTituloParaOficio: op("GET", "/v1/oficios-judiciales/titulos/{folio}"),
  descargarOficioJudicial: op("GET", "/v1/oficios-judiciales/{oficio_id}/documento", { respuesta: "binaria" }),
  verPaginaOficioJudicial: op("GET", "/v1/oficios-judiciales/{oficio_id}/paginas/{pagina}", { respuesta: "binaria" }),
  resolverOficioJudicial: op("POST", "/v1/oficios-judiciales/{oficio_id}/resolucion", { idempotencia: true }),
  listarLotes: op("GET", "/v1/lotes"),
  cerrarLoteSandbox: op("POST", "/v1/sandbox/lotes"),
  prepararReceptorAvisos: op("POST", "/v1/sandbox/receptor-avisos"),
  listarAvisosRecibidos: op("GET", "/v1/sandbox/receptor-avisos/recibidos"),
  recibirAvisoPrueba: op("POST", "/v1/sandbox/receptor-avisos/{receptor_id}", { publica: true }),
  verificarFolio: op("GET", "/v1/verificacion/{folio}", { publica: true }),
  verificarArchivo: op("POST", "/v1/verificacion/archivo", { publica: true }),
  registrarWebhook: op("POST", "/v1/webhooks"),
  listarWebhooks: op("GET", "/v1/webhooks"),
  eliminarWebhook: op("DELETE", "/v1/webhooks/{webhook_id}"),
  cambiarSecretoWebhook: op("POST", "/v1/webhooks/{webhook_id}/secreto"),
  reactivarWebhook: op("POST", "/v1/webhooks/{webhook_id}/reactivacion"),
  listarAvisos: op("GET", "/v1/avisos"),
  listarPersonas: op("GET", "/v1/organizacion/personas"),
  invitarPersona: op("POST", "/v1/organizacion/personas", { idempotencia: true }),
  cambiarRolesPersona: op("PUT", "/v1/organizacion/personas/{persona_id}/roles"),
  quitarAccesoPersona: op("DELETE", "/v1/organizacion/personas/{persona_id}/roles"),
  restablecerAccesoPersona: op("POST", "/v1/organizacion/personas/{persona_id}/restablecimiento"),
  obtenerMiAcceso: op("GET", "/v1/mi-acceso"),
  quitarFormaDeAcceso: op("DELETE", "/v1/mi-acceso/formas/{forma_id}"),
  cerrarMisOtrasSesiones: op("POST", "/v1/mi-acceso/cierre-sesiones"),
  pedirAyudaConMiAcceso: op("POST", "/v1/acceso/ayuda", { publica: true }),
  obtenerPoliticas: op("GET", "/v1/organizacion/politicas"),
  cambiarDobleAprobacion: op("PUT", "/v1/organizacion/politicas/doble-aprobacion"),
  cambiarVerificarIdentidad: op("PUT", "/v1/organizacion/politicas/verificar-identidad"),
  cambiarFolioAlDia: op("PUT", "/v1/organizacion/politicas/folio-al-dia"),
  obtenerPlan: op("GET", "/v1/organizacion/plan"),
  obtenerConsumo: op("GET", "/v1/organizacion/consumo"),
  obtenerDetalleConsumo: op("GET", "/v1/organizacion/consumo/detalle"),
  listarPlanes: op("GET", "/v1/planes"),
  listarComplementos: op("GET", "/v1/organizacion/complementos"),
  cambiarComplemento: op("PUT", "/v1/organizacion/complementos/{complemento}"),
  listarBitacora: op("GET", "/v1/organizacion/bitacora"),
  ponerTopeGasto: op("PUT", "/v1/organizacion/tope-gasto"),
  obtenerMarca: op("GET", "/v1/organizacion/marca"),
  obtenerOferta: op("GET", "/v1/contratacion/oferta", { publica: true }),
  crearContratacion: op("POST", "/v1/contrataciones", { publica: true }),
  obtenerContratacion: op("GET", "/v1/contrataciones/{token}", { publica: true }),
  cambiarPlanContratacion: op("PUT", "/v1/contrataciones/{token}/plan", { publica: true }),
  ponerEmpresaContratacion: op("PUT", "/v1/contrataciones/{token}/empresa", { publica: true }),
  cambiarCorreoContratacion: op("PUT", "/v1/contrataciones/{token}/correo", { publica: true }),
  verificarIdentidadContratacion: op("POST", "/v1/contrataciones/{token}/identidad", { publica: true }),
  obtenerRecuperacion: op("GET", "/v1/recuperaciones/{token}", { publica: true }),
  verificarIdentidadRecuperacion: op("POST", "/v1/recuperaciones/{token}/identidad", { publica: true }),
  terminarRecuperacion: op("POST", "/v1/recuperaciones/{token}/acceso", { publica: true }),
  detenerRecuperacion: op("POST", "/v1/recuperaciones/{token}/detencion", { publica: true }),
  pagarContratacion: op("POST", "/v1/contrataciones/{token}/cobro", { publica: true }),
  obtenerIdentidadOrganizacion: op("GET", "/v1/organizacion/identidad"),
  verificarIdentidadOrganizacion: op("POST", "/v1/organizacion/identidad"),
  listarCompras: op("GET", "/v1/organizacion/compras"),
  comprar: op("POST", "/v1/organizacion/compras", { idempotencia: true }),
  crearMarca: op("POST", "/v1/organizacion/marca", { idempotencia: true }),
  cambiarPapel: op("PUT", "/v1/organizacion/papel"),
  descargarLogoMarca: op("GET", "/v1/organizacion/marca/{version}/logo", { respuesta: "binaria" }),
});

/** Error de la API (RFC 9457) o de red. `estado` 0 = no hubo respuesta. Nunca lleva el token. */
export class ErrorTitula extends Error {
  /**
   * @param {string} operacion
   * @param {number} estado  Código HTTP; 0 si no hubo respuesta.
   * @param {any} [problema]  Cuerpo RFC 9457.
   */
  constructor(operacion, estado, problema) {
    const p = problema && typeof problema === "object" ? problema : {};
    const texto = [p.title, p.detail].filter(Boolean).join(": ") || (estado ? `HTTP ${estado}` : "sin respuesta");
    super(`${operacion}: ${texto}`);
    this.name = "ErrorTitula";
    this.operacion = operacion;
    this.estado = estado;
    this.tipo = p.type ?? null;
    this.titulo = p.title ?? null;
    this.detalle = p.detail ?? null;
    this.problema = p;
  }
}

/** Uso incorrecto del cliente: se detecta antes de llamar a la API. */
export class ErrorUso extends Error {
  /** @param {string} mensaje */
  constructor(mensaje) {
    super(mensaje);
    this.name = "ErrorUso";
  }
}

// ---------- tipos (JSDoc) ----------
// Sólo documentan: no cambian lo que el cliente hace. Con ellos, quien copia este archivo a un proyecto que revisa
// tipos (TypeScript, `deno check`, `// @ts-check`) no hereda avisos, y el editor completa métodos y argumentos.
// tests/test_cliente_js.py revisa este archivo con TypeScript estricto y laxo: cero avisos.

/**
 * Opciones de `crearCliente`. Usa `llave` (producción) o `token` (sandbox local o proveedor propio), no ambos.
 * @typedef {object} OpcionesCliente
 * @property {string} api  Origen de la API, p. ej. "https://sandbox.api.titula.mx". https salvo en la propia máquina.
 * @property {object|string} [llave]  JSON del usuario de servicio de Zitadel (guárdalo como secreto).
 * @property {{dominio?: string, emisor?: string, proyectoId: string}} [zitadel]  Obligatorio con `llave`.
 * @property {string|(() => Promise<string>)} [token]  Token fijo (sólo el sandbox local) o función que lo da.
 * @property {number} [reintentos=2]  Reintentos de lecturas y de operaciones con idempotencia.
 * @property {number} [tiempoLimiteMs=30000]  Límite por petición.
 * @property {typeof fetch} [fetch]  Implementación de fetch; por omisión la global.
 */

/**
 * Argumentos de una operación. Sólo se usan los que la operación declara en la especificación.
 * @typedef {object} ArgsOperacion
 * @property {string} [folio]  Folio del título (parámetro de ruta).
 * @property {string} [evento_id]  Parámetro de ruta de obtenerPruebaInclusion.
 * @property {string} [webhook_id]  Parámetro de ruta de eliminarWebhook, cambiarSecretoWebhook y reactivarWebhook.
 * @property {string} [persona_id]  Parámetro de ruta de cambiarRolesPersona y quitarAccesoPersona.
 * @property {string} [consulta_id]  Parámetro de ruta de revocarConsultaJudicial.
 * @property {string} [entrega_id]  Parámetro de ruta de retirarEntrega.
 * @property {string} [oficio_id]  Parámetro de ruta de descargarOficioJudicial, verPaginaOficioJudicial y resolverOficioJudicial.
 * @property {number} [pagina]  Parámetro de ruta de verPaginaOficioJudicial, desde 1.
 * @property {string} [codigo]  Código de consulta judicial (consultarTituloJudicial). Viaja en el encabezado Titula-Liga.
 * @property {string} [token]  El secreto de una liga. Viaja en el encabezado Titula-Liga, nunca en la dirección.
 * @property {Record<string, string|number|boolean|null|undefined>} [consulta]  Parámetros de consulta.
 * @property {object} [cuerpo]  Cuerpo JSON. Todo `monto` va como texto decimal.
 * @property {FormData} [formulario]  Sólo verificarArchivo.
 * @property {string} [idempotencia]  Idempotency-Key: 16 a 128 caracteres visibles, estable entre reintentos.
 */

/**
 * Respuesta de una descarga (descargarDocumento, descargarExpediente).
 * @typedef {{contenido: Uint8Array, tipo: string}} Descarga
 */

/**
 * @callback Operacion
 * @param {ArgsOperacion} [args]
 * @returns {Promise<any>}  El JSON de la respuesta; null en 204.
 */

/**
 * @callback OperacionDescarga
 * @param {ArgsOperacion} args
 * @returns {Promise<Descarga>}
 */

/**
 * Cliente de Titula. Un método por cada operationId de spec/openapi.yaml.
 * @typedef {object} ClienteTitula
 * @property {(nombre: string, args?: ArgsOperacion) => Promise<any>} llamar  Llama una operación por su operationId.
 * @property {string} version  Versión del cliente.
 * @property {Operacion} listarPlantillas
 * @property {Operacion} obtenerTextoPlantilla
 * @property {Operacion} listarPlantillasCliente  Plantillas con estipulaciones de la organización (ADR-074).
 * @property {Operacion} crearPlantillaCliente  Sólo personas con organizacion:administrar; corre la revisión (ADR-074).
 * @property {Operacion} obtenerPlantillaCliente  Con todas sus versiones (ADR-074).
 * @property {Operacion} aceptarPlantillaCliente  Una persona declara que revisó las recomendaciones (ADR-074).
 * @property {Operacion} retirarPlantillaCliente  Deja de ofrecerse para emitir (ADR-074).
 * @property {Operacion} crearTitulo  Exige `idempotencia`.
 * @property {Operacion} listarTitulos
 * @property {Operacion} resumenCartera  Cartera vigente agrupada por quién la tiene, o por emisor.
 * @property {Operacion} obtenerTitulo
 * @property {Operacion} crearSesionFirma  Exige `idempotencia`.
 * @property {Operacion} anularTitulo  Exige `idempotencia`.
 * @property {Operacion} agregarAval  Exige `idempotencia`.
 * @property {Operacion} endosarTitulo  Exige `idempotencia`.
 * @property {Operacion} buscarBoveda  Si un RFC ya tiene bóveda (ADR-121).
 * @property {Operacion} crearEntrega  Invita a abrir su bóveda a quien va a recibir el título. Exige `idempotencia`.
 * @property {Operacion} listarEntregas  Las invitaciones que mandaste para ese título.
 * @property {Operacion} listarEntregasAbiertas  Las tuyas en todos los títulos, o las que vienen en camino.
 * @property {Operacion} retirarEntrega  Exige `idempotencia`.
 * @property {Operacion} listarCopiasSimples  Los títulos que ya entregaste.
 * @property {OperacionDescarga} descargarCopiaSimple  PDF sin efectos cambiarios de un título que entregaste.
 * @property {Operacion} listarEndosos  Un renglón por endoso que firmaste, con su situación a la fecha de `corte` (ADR-122).
 * @property {Operacion} resumenEndosos  Cuántos y cuánto queda por cobrar por endosatario.
 * @property {Operacion} crearAccesoRelacion  Comparte la relación de un endosatario. Exige `idempotencia`.
 * @property {Operacion} listarAccesosRelacion  Quién puede ver tus relaciones.
 * @property {Operacion} revocarAccesoRelacion  Exige `idempotencia`.
 * @property {Operacion} obtenerRelacion  Con el `token` de la liga: lo que ve quien recibió el acceso.
 * @property {Operacion} obtenerPruebasRelacion  Con el `token` de la liga: con qué comprobar cada endoso.
 * @property {Operacion} revisarLoteEndoso  Cuáles de estos pagarés puedes endosar juntos y por qué no los demás. No crea nada (ADR-123).
 * @property {Operacion} crearLoteEndoso  Arma un lote de 1 a 200 pagarés para una misma persona. Exige `idempotencia`.
 * @property {Operacion} listarLotesEndoso  Los lotes que armaste o, con `relacion: "recibidos"`, los que te entregaron.
 * @property {Operacion} obtenerLoteEndoso  Un lote con cada uno de sus pagarés.
 * @property {Operacion} crearSesionFirmaLote  La liga para firmarlos todos abriendo la e.firma una vez. Exige `idempotencia`.
 * @property {Operacion} retirarLoteEndoso  Cierra sin efectos un lote que no se ha firmado. Exige `idempotencia`.
 * @property {OperacionDescarga} descargarActaLote  El acta firmada, en PDF, con la lista adentro.
 * @property {Operacion} liberarGarantia  Quien tiene el pagaré en garantía lo suelta (ADR-124). Exige `idempotencia`.
 * @property {Operacion} crearLoteLiberacion  Libera de 1 a 200 pagarés de un mismo dueño; se firma como un lote. Exige `idempotencia`.
 * @property {Operacion} crearCambio  Cambia unos pagarés por otros: divide, junta o pasa uno del papel (ADR-151). Exige `idempotencia`.
 * @property {Operacion} listarCambios
 * @property {Operacion} obtenerCambio
 * @property {Operacion} retirarCambio  Anula los nuevos, y los anteriores vuelven a circular.
 * @property {Operacion} aprobarCambio  Con la doble aprobación encendida, otra persona aprueba el cambio (ADR-155).
 * @property {Operacion} devolverPapel  Da la liga con la que el deudor confirma que ya tiene su pagaré en papel.
 * @property {Operacion} obtenerPapelDevuelto  Con el secreto de esa liga.
 * @property {Operacion} confirmarPapelDevuelto  En ese momento nace el electrónico.
 * @property {Operacion} cancelarProcuracion  Quita un encargo de cobro. Exige `idempotencia`.
 * @property {Operacion} pedirLiberacion  El dueño le pide a quien lo tiene en garantía que lo libere. Exige `idempotencia`.
 * @property {Operacion} listarPeticionesLiberacion  Las de un título, abiertas o no.
 * @property {Operacion} listarPeticionesLiberacionAbiertas  Las que te han hecho o, con `relacion: "enviadas"`, las que hiciste.
 * @property {Operacion} recordarPeticionLiberacion  Una vez al día. Exige `idempotencia`.
 * @property {Operacion} retirarPeticionLiberacion  Exige `idempotencia`.
 * @property {OperacionDescarga} descargarComprobantePeticion  El comprobante de pago que acompaña la petición, en PDF.
 * @property {Operacion} pedirCuentaCobro  Pedirle a quien tiene el pagaré que ponga su cuenta (ADR-135). Exige `idempotencia`.
 * @property {Operacion} encargarCobroLote  Encargar el cobro de la cartera que recibiste (ADR-136). Exige `idempotencia`.
 * @property {OperacionDescarga} descargarContratoLote  El contrato de administración que acompaña un lote.
 * @property {OperacionDescarga} descargarInstruccionLote  La instrucción que anexaste al cambiar quién cobra.
 * @property {Operacion} cambiarQuienCobra  Le quita el cobro a quien se lo encargaste y, si dices a quién, se lo da en el mismo acto (ADR-141). Exige `idempotencia`.
 * @property {Operacion} listarCarterasEncargadas  Las carteras que cobra alguien más: las tuyas, las que cobras, las que revisas y donde eres suplente (ADR-142).
 * @property {Operacion} obtenerCarteraEncargada  Cómo va una cartera que cobra alguien más.
 * @property {Operacion} ponerLimitesCartera  Desde cuándo quieres que te avisemos. Sólo el dueño.
 * @property {Operacion} obtenerCobranza  Lo cobrado en un mes contra lo que llegó al dueño.
 * @property {Operacion} declararDeposito  Con qué SPEI pasaste lo que cobraste. Exige `idempotencia`.
 * @property {Operacion} listarReportesCartera  Los reportes entregados.
 * @property {Operacion} entregarReporteCartera  Entregarle al dueño el reporte del mes. Exige `idempotencia`.
 * @property {OperacionDescarga} descargarReporteCartera  Un reporte, en PDF.
 * @property {Operacion} listarPorDevolver  Los que cobra otro, ya vencieron y no se han devuelto (ADR-150).
 * @property {Operacion} decirSigueEnCobro  Lo dice quien cobra, de un pagaré vencido que no se ha pagado.
 * @property {Operacion} listarMensajesCartera  Los mensajes de una cartera.
 * @property {Operacion} escribirEnCartera  Preguntarle a quien cobra, o avisarle al dueño. Exige `idempotencia`.
 * @property {Operacion} designarEnCartera  Proponer a un suplente, o a quien revise. Exige `idempotencia`.
 * @property {Operacion} listarDesignaciones  Lo que te propusieron y lo que ya aceptaste.
 * @property {Operacion} responderDesignacion  Aceptar ser suplente, o revisar. Exige `idempotencia`.
 * @property {Operacion} retirarDesignacion  Quitar a un suplente o a quien revisa. Exige `idempotencia`.
 * @property {Operacion} listarBancos  Los bancos del SPEI y su clave, para `banco_emisor`.
 * @property {Operacion} avisarPago  Un pago le llegó a quien ya no tiene el pagaré (ADR-134). Exige `idempotencia`.
 * @property {Operacion} listarAvisosPago  Los que mandaste y los que te tocan.
 * @property {Operacion} obtenerAvisoPago  Cómo va un pago avisado.
 * @property {Operacion} pasarPago  Con qué SPEI pasaste el dinero. Exige `idempotencia`.
 * @property {Operacion} responderAvisoPago  Confirmar que te llegó, o decir que no. Exige `idempotencia`.
 * @property {Operacion} retirarAvisoPago  Exige `idempotencia`.
 * @property {Operacion} revisarAvisoDeudores  Quién debe esos pagarés y a dónde se le escribiría. No manda nada (ADR-125).
 * @property {Operacion} avisarDeudores  Un correo a cada deudor con a quién pagarle ahora. Exige `idempotencia`.
 * @property {Operacion} listarAvisosDeudores  Los que mandaste y los que se mandaron a tu favor.
 * @property {Operacion} obtenerAvisoDeudores  Cómo va cada deudor de un envío.
 * @property {Operacion} recordarDeudor  Una vez al día. Exige `idempotencia`.
 * @property {Operacion} cambiarCorreoDeudor  Pone o corrige su correo y le manda el aviso. Exige `idempotencia`.
 * @property {OperacionDescarga} descargarAcuseDeudor  El acuse de un deudor, en PDF.
 * @property {OperacionDescarga} descargarAcusesDeudores  Todos los acuses y sus constancias NOM-151, en un .zip.
 * @property {OperacionDescarga} descargarDeudoresPorNotificar  Los que no han confirmado, para un fedatario.
 * @property {Operacion} obtenerAvisoDeudor  Con el `token` de la liga: lo que ve el deudor.
 * @property {Operacion} confirmarAvisoDeudor  Con el `token` de la liga: «Enterado».
 * @property {Operacion} declararPagoPrevio  Con el `token` de la liga: ya le había pagado a quien los tenía antes.
 * @property {OperacionDescarga} descargarMiAcuse  Con el `token` de la liga.
 * @property {Operacion} obtenerCuentaCobro  La cuenta en que quieres que te paguen, y el cambio en espera.
 * @property {Operacion} ponerCuentaCobro  Sólo una persona que administra; un cambio espera 24 horas.
 * @property {Operacion} detenerCambioCuentaCobro  Exige `idempotencia`.
 * @property {Operacion} obtenerEntrega  Con el `token` de la liga: lo que ve quien va a recibir.
 * @property {Operacion} rechazarEntrega  Con el `token` de la liga.
 * @property {Operacion} abrirBoveda  Con el `token` de la liga. Empieza el alta, sin costo.
 * @property {Operacion} registrarPago  Anota un abono; es opcional (ADR-150). Exige `idempotencia`.
 * @property {Operacion} cancelarTitulo  Exige `idempotencia`. Por resolución judicial registra una solicitud (202).
 * @property {Operacion} revisarCancelacion  Exige `idempotencia`. Sólo una persona distinta de quien pidió (ADR-039, ADR-070).
 * @property {Operacion} listarOperacionesDelTitulo  Avales y endosos del título que inició este cliente (ADR-041).
 * @property {Operacion} listarOperaciones  Avales y endosos que inició este cliente en todos sus títulos (ADR-041).
 * @property {Operacion} resumenOperaciones  Por firmar, registradas desde una fecha e importe endosado (ADR-060).
 * @property {Operacion} subirDocumento  Exige `idempotencia`. PDF en base64: poder, evidencia o tu liquidación (ADR-038 y 147).
 * @property {Operacion} leerConstancia  Exige `idempotencia`. CSF o constancia de la CURP en base64; devuelve la persona leída (ADR-057).
 * @property {Operacion} obtenerLectura
 * @property {Operacion} listarLecturasPoder  Con `consulta: { rfc }`. Las confirmadas que todavía se pueden citar (ADR-114).
 * @property {Operacion} leerPoder  Exige `idempotencia`. Lee la escritura y la boleta ya subidas; espera hasta dos minutos (ADR-112).
 * @property {Operacion} obtenerLecturaPoder
 * @property {Operacion} confirmarLecturaPoder  Exige `idempotencia`. Una persona declara que las facultades bastan (ADR-112).
 * @property {Operacion} revisarFolio  Exige `idempotencia`. Con los PDF de SIGER ya subidos, qué se inscribió después del poder (ADR-116).
 * @property {Operacion} obtenerRevisionFolio  La última, con su `estado` de hoy (ADR-116).
 * @property {Operacion} decidirRevisionFolio  Exige `idempotencia`. Una persona decide lo que Titula no pudo interpretar (ADR-116).
 * @property {Operacion} crearSolicitudDatos  Exige `idempotencia`. Liga para que la persona entregue su constancia (ADR-058); la `url` sólo viene aquí.
 * @property {Operacion} obtenerSolicitudDatos
 * @property {Operacion} listarEventos
 * @property {Operacion} obtenerPruebaInclusion
 * @property {OperacionDescarga} descargarExpediente  ZIP del expediente.
 * @property {Operacion} obtenerAdeudo  Lo que se debe de un título vencido, a una fecha (ADR-081).
 * @property {OperacionDescarga} descargarPaqueteDemanda  ZIP del expediente con la ficha para el abogado y la liquidación: la tuya, con `liquidacion`, o la de referencia (ADR-081, 090 y 147).
 * @property {OperacionDescarga} descargarDocumento  PDF vigente del título.
 * @property {OperacionDescarga} descargarConstanciaCierre  PDF con el cierre de un título cancelado (ADR-091).
 * @property {Operacion} crearConsultaJudicial  Exige `idempotencia`. El código se muestra sólo en la respuesta.
 * @property {Operacion} listarConsultasJudiciales
 * @property {Operacion} revocarConsultaJudicial  Exige `idempotencia`.
 * @property {Operacion} listarConsultasJudicialesDeLaOrganizacion  Los códigos que habilitó tu organización.
 * @property {Operacion} consultarTituloJudicial  Pública: la usa el juzgado con el código.
 * @property {Operacion} listarOficiosJudiciales  Sólo el equipo de Titula (ADR-095).
 * @property {Operacion} registrarOficioJudicial  Sólo el equipo de Titula. Exige `idempotencia`.
 * @property {Operacion} obtenerTituloParaOficio  Sólo el equipo de Titula. Comprueba el folio que cita un oficio (ADR-106).
 * @property {OperacionDescarga} descargarOficioJudicial  Sólo el equipo de Titula. PDF original del oficio; queda anotado quién lo descargó.
 * @property {OperacionDescarga} verPaginaOficioJudicial  Sólo el equipo de Titula. Una página del oficio como imagen (ADR-111); `paginas` dice cuántas hay.
 * @property {Operacion} resolverOficioJudicial  Sólo el equipo de Titula. Exige `idempotencia`.
 * @property {Operacion} listarLotes  Lotes cerrados y el estado de sus anclajes.
 * @property {Operacion} cerrarLoteSandbox  Sólo en el sandbox.
 * @property {Operacion} prepararReceptorAvisos  Sólo en el sandbox: receptor de avisos de prueba (ADR-045).
 * @property {Operacion} listarAvisosRecibidos  Sólo en el sandbox: lo que recibió el receptor de prueba.
 * @property {Operacion} recibirAvisoPrueba  Sólo en el sandbox; la llama Titula, como a cualquier destino.
 * @property {Operacion} verificarFolio  Pública: no necesita credenciales.
 * @property {Operacion} verificarArchivo  Pública: no necesita credenciales.
 * @property {Operacion} registrarWebhook
 * @property {Operacion} listarWebhooks
 * @property {Operacion} eliminarWebhook
 * @property {Operacion} cambiarSecretoWebhook  El secreto nuevo se muestra sólo en la respuesta (ADR-093).
 * @property {Operacion} reactivarWebhook  Quita la pausa y manda lo que esperaba (ADR-093).
 * @property {Operacion} listarAvisos
 * @property {Operacion} listarPersonas  Sólo personas, con su propia cuenta (ADR-047).
 * @property {Operacion} invitarPersona  Sólo personas (ADR-047).
 * @property {Operacion} cambiarRolesPersona  Sólo personas (ADR-047).
 * @property {Operacion} quitarAccesoPersona  Sólo personas (ADR-047).
 * @property {Operacion} restablecerAccesoPersona  Para quien perdió su segundo factor. Sólo personas (ADR-102).
 * @property {Operacion} obtenerMiAcceso  Mis formas de entrar y mis sesiones. Sólo personas (ADR-102).
 * @property {Operacion} quitarFormaDeAcceso  Sólo personas (ADR-102).
 * @property {Operacion} cerrarMisOtrasSesiones  Sólo personas (ADR-102).
 * @property {Operacion} pedirAyudaConMiAcceso  Pública, sin token (ADR-102).
 * @property {Operacion} obtenerPoliticas  Políticas de control de la organización (ADR-070).
 * @property {Operacion} cambiarDobleAprobacion  Sólo personas con organizacion:administrar (ADR-070).
 * @property {Operacion} cambiarVerificarIdentidad  Sólo personas con organizacion:administrar (ADR-097).
 * @property {Operacion} cambiarFolioAlDia  Desde qué importe se pide el folio revisado. Sólo personas con organizacion:administrar (ADR-116).
 * @property {Operacion} obtenerPlan  El plan y lo que incluye (ADR-096).
 * @property {Operacion} obtenerConsumo  Lo usado en un mes y lo que se cobra aparte (ADR-096).
 * @property {Operacion} obtenerDetalleConsumo  El consumo del mes, folio por folio (ADR-096).
 * @property {Operacion} listarBitacora  Quién hizo qué: cada cambio y cada descarga, con la persona o el cliente de API (ADR-165).
 * @property {Operacion} listarPlanes  Planes en venta, al mes y al año (ADR-096 y ADR-154).
 * @property {Operacion} listarComplementos  En desuso (ADR-152): contesta una lista vacía.
 * @property {Operacion} cambiarComplemento  En desuso (ADR-152): contesta 409.
 * @property {Operacion} ponerTopeGasto  Sólo personas con organizacion:administrar (ADR-096).
 * @property {Operacion} obtenerOferta  Pública: los planes para quien no es cliente (ADR-098).
 * @property {Operacion} crearContratacion  Pública. El `token` sólo viene aquí (ADR-098).
 * @property {Operacion} obtenerContratacion  Con el `token` de la contratación (ADR-098).
 * @property {Operacion} cambiarPlanContratacion  Antes de firmar (ADR-098).
 * @property {Operacion} ponerEmpresaContratacion  Con la constancia fiscal; en el sandbox, `ejemplo: true` (ADR-098).
 * @property {Operacion} cambiarCorreoContratacion  Si el correo ya tiene cuenta en otra organización (ADR-101).
 * @property {Operacion} pagarContratacion  Devuelve la página de pago en `cobro.url_pago` (ADR-098).
 * @property {Operacion} verificarIdentidadContratacion  Pública, con el secreto de la contratación (ADR-103).
 * @property {Operacion} obtenerRecuperacion  Pública, con el secreto del correo (ADR-103).
 * @property {Operacion} verificarIdentidadRecuperacion  Pública, con el secreto del correo (ADR-103).
 * @property {Operacion} terminarRecuperacion  Pública, con el secreto del correo (ADR-103).
 * @property {Operacion} detenerRecuperacion  Pública, con el secreto para detener (ADR-103).
 * @property {Operacion} obtenerIdentidadOrganizacion  En qué va la de quien administra; hace falta antes de la primera compra sin plan (ADR-153).
 * @property {Operacion} verificarIdentidadOrganizacion  Sólo personas con organizacion:administrar (ADR-153).
 * @property {Operacion} listarCompras  Paquetes y cambios de plan (ADR-098).
 * @property {Operacion} comprar  Pagarés sueltos, verificaciones o un plan. Sólo personas con organizacion:administrar. Exige `idempotencia` (ADR-098).
 * @property {Operacion} obtenerMarca  La marca de la organización (ADR-051).
 * @property {Operacion} crearMarca  Sólo personas con organizacion:administrar. Exige `idempotencia` (ADR-051).
 * @property {Operacion} cambiarPapel  Con qué papel se ve el pagaré en pantalla; el elegido viene en `obtenerMarca` (ADR-117).
 * @property {OperacionDescarga} descargarLogoMarca  PNG de una versión de la marca (ADR-051).
 */

/**
 * Argumentos de `verificarAviso`.
 * @typedef {object} ArgsVerificarAviso
 * @property {string} secreto  Secreto del webhook, el que Titula entregó una sola vez al registrarlo.
 * @property {string|null} firma  Encabezado `Titula-Firma` tal como llegó.
 * @property {string|Uint8Array|ArrayBuffer|ArrayBufferView} cuerpo  Bytes del cuerpo tal como llegaron.
 * @property {number} [tolerancia=300]  Segundos de diferencia admitidos con la marca de tiempo.
 * @property {number} [ahora]  Reloj en segundos Unix (pruebas).
 */

/**
 * Argumentos de `leerAviso`: los de `verificarAviso` más el encabezado `Titula-Aviso-Id`.
 * @typedef {ArgsVerificarAviso & {avisoId?: string|null}} ArgsLeerAviso
 */

/**
 * Evento de un título, como lo describe spec/schemas/evento.schema.json. En una alerta de consumo (`consumo.cerca`,
 * `consumo.alcanzado`; ADR-113) sólo vienen `id`, `tipo`, `ocurrido_en` y `datos`; en una novedad (`entrega.cambio`,
 * `aviso_pago.cambio`; ADR-134), además `folio`.
 * @typedef {object} EventoTitulo
 * @property {string} id
 * @property {string} tipo  P. ej. "titulo.emitido".
 * @property {string} folio
 * @property {number} secuencia
 * @property {string} ocurrido_en
 * @property {string} registrado_en
 * @property {object} actor
 * @property {object} datos
 * @property {string} [formato]
 * @property {any} [hash_anterior]
 * @property {any} [hash]
 */

/**
 * Aviso de Titula (esquema `Aviso` de spec/openapi.yaml).
 * @typedef {object} Aviso
 * @property {string} id  El mismo que `Titula-Aviso-Id`: deduplica por él.
 * @property {string} creado_en
 * @property {EventoTitulo} evento
 * @property {string} [webhook_id]
 * @property {"pendiente"|"entregado"|"agotado"|"cancelado"} [estado]
 * @property {number} [intentos]
 */

/**
 * @typedef {{token: () => Promise<string>, invalidar: () => void}} ProveedorTokens
 * @typedef {Readonly<{metodo: string, ruta: string, idempotencia: boolean, publica: boolean, respuesta: string}>}
 *   DefinicionOperacion
 */

const SEGMENTO = /^[A-Za-z0-9_-]{1,128}$/;
const SECRETOS = new Set(["token", "codigo"]);
const SECRETO = /^[A-Za-z0-9._-]{16,128}$/;
const LLAVE_IDEMPOTENCIA = /^[\x21-\x7e]{16,128}$/;
const REINTENTAR = new Set([429, 502, 503, 504]);
const LOCALES = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * @param {any} valor
 * @param {string} nombre
 * @returns {string}
 */
function origenSeguro(valor, nombre) {
  let u;
  try {
    u = new URL(valor);
  } catch {
    throw new ErrorUso(`${nombre} no es una URL`);
  }
  const local = u.protocol === "http:" && LOCALES.has(u.hostname);
  if (u.protocol !== "https:" && !local) throw new ErrorUso(`${nombre} debe ser https`);
  if (u.username || u.password || u.search || u.hash || (u.pathname !== "/" && u.pathname !== "")) {
    throw new ErrorUso(`${nombre} debe ser sólo el origen, p. ej. https://sandbox.api.titula.mx`);
  }
  return u.origin;
}

/**
 * @param {unknown} valor
 * @param {string} [ruta]
 */
function revisarMontos(valor, ruta = "cuerpo") {
  if (Array.isArray(valor)) {
    valor.forEach((v, i) => revisarMontos(v, `${ruta}[${i}]`));
  } else if (valor && typeof valor === "object") {
    for (const [k, v] of Object.entries(valor)) {
      if (k === "monto" && typeof v !== "string") {
        throw new ErrorUso(`${ruta}.monto debe ser texto decimal (p. ej. "150000.00"), no ${typeof v}`);
      }
      revisarMontos(v, `${ruta}.${k}`);
    }
  }
}

// ---------- utilidades de bytes ----------

const texto = new TextEncoder();

/**
 * @param {unknown} valor
 * @returns {Uint8Array}
 */
function aBytes(valor) {
  if (typeof valor === "string") return texto.encode(valor);
  if (valor instanceof Uint8Array) return valor;
  if (valor instanceof ArrayBuffer) return new Uint8Array(valor);
  if (ArrayBuffer.isView(valor)) return new Uint8Array(valor.buffer, valor.byteOffset, valor.byteLength);
  throw new ErrorUso("el cuerpo debe ser texto, Uint8Array o ArrayBuffer");
}

/**
 * @param {...(Uint8Array|number[])} partes
 * @returns {Uint8Array}
 */
function unir(...partes) {
  const total = partes.reduce((n, p) => n + p.length, 0);
  const salida = new Uint8Array(total);
  let i = 0;
  for (const p of partes) {
    salida.set(p, i);
    i += p.length;
  }
  return salida;
}

/** @param {Uint8Array} bytes */
function base64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** @param {Uint8Array} bytes */
function hex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * @param {string} a
 * @param {string} b
 */
function igualesTiempoConstante(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

// ---------- llave del usuario de servicio de Zitadel ----------

/**
 * @param {number} n
 * @returns {number[]}
 */
function longitudDer(n) {
  if (n < 0x80) return [n];
  const b = [];
  for (; n > 0; n >>= 8) b.unshift(n & 0xff);
  return [0x80 | b.length, ...b];
}

// Zitadel entrega la llave en PKCS#1 ("BEGIN RSA PRIVATE KEY"); WebCrypto sólo importa PKCS#8. La envolvemos.
/** @param {Uint8Array} pkcs1 */
function pkcs1APkcs8(pkcs1) {
  const algoritmo = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const octetos = [0x04, ...longitudDer(pkcs1.length)];
  const interior = 3 + algoritmo.length + octetos.length + pkcs1.length;
  return unir(Uint8Array.from([0x30, ...longitudDer(interior), 0x02, 0x01, 0x00, ...algoritmo, ...octetos]), pkcs1);
}

/**
 * @param {string} pem
 * @returns {Promise<CryptoKey>}
 */
async function importarLlave(pem) {
  const m = /-----BEGIN ((?:RSA |ENCRYPTED )?PRIVATE KEY)-----([\s\S]+?)-----END \1-----/.exec(pem ?? "");
  if (!m) throw new ErrorUso("la llave del usuario de servicio no trae una llave privada PEM");
  if (m[1] === "ENCRYPTED PRIVATE KEY") throw new ErrorUso("la llave está cifrada; usa el JSON que entrega Zitadel");
  let der;
  try {
    der = Uint8Array.from(atob(m[2].replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  } catch {
    throw new ErrorUso("la llave privada no es base64 válido");
  }
  if (m[1] === "RSA PRIVATE KEY") der = pkcs1APkcs8(der);
  try {
    return await crypto.subtle.importKey("pkcs8", /** @type {BufferSource} */ (der),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  } catch {
    throw new ErrorUso("la llave privada no es una llave RSA válida");
  }
}

/**
 * @param {any} llave
 * @returns {{key: string, keyId: string, userId: string}}
 */
function leerLlave(llave) {
  let l = llave;
  if (typeof l === "string") {
    try {
      l = JSON.parse(l);
    } catch {
      throw new ErrorUso("la llave debe ser el JSON del usuario de servicio de Zitadel");
    }
  }
  if (!l || typeof l !== "object" || typeof l.key !== "string" || typeof l.keyId !== "string" ||
      typeof l.userId !== "string") {
    throw new ErrorUso("a la llave le falta key, keyId o userId (JSON del usuario de servicio de Zitadel)");
  }
  return { key: l.key, keyId: l.keyId, userId: l.userId };
}

/**
 * Proveedor de tokens de Zitadel con la llave de un usuario de servicio (JWT profile, RFC 7523).
 * Guarda el token en memoria hasta un minuto antes de que venza y comparte una sola petición en vuelo.
 *
 * @param {{llave: unknown, zitadel: OpcionesCliente["zitadel"], fetch: typeof fetch, tiempoLimiteMs: number}} args
 * @returns {ProveedorTokens}
 */
function tokensZitadel({ llave, zitadel, fetch: hacerFetch, tiempoLimiteMs }) {
  const datos = leerLlave(llave);
  if (!zitadel || typeof zitadel.proyectoId !== "string" || !/^\d+$/.test(zitadel.proyectoId)) {
    throw new ErrorUso("zitadel.proyectoId es obligatorio (número del proyecto de Titula en Zitadel)");
  }
  const emisor = origenSeguro(zitadel.emisor ?? `https://${zitadel.dominio ?? ""}`, "zitadel.emisor o dominio");
  const alcances = ["openid", `urn:zitadel:iam:org:project:id:${zitadel.proyectoId}:aud`,
    "urn:zitadel:iam:org:projects:roles"].join(" ");
  /** @type {CryptoKey|null} */
  let llavePrivada = null;
  /** @type {{token: string, vence: number}|null} */
  let actual = null;
  /** @type {Promise<string>|null} */
  let enVuelo = null;

  async function pedir() {
    llavePrivada ??= await importarLlave(datos.key);
    const ahora = Math.floor(Date.now() / 1000);
    const cabecera = base64url(texto.encode(JSON.stringify({ alg: "RS256", typ: "JWT", kid: datos.keyId })));
    const claims = base64url(texto.encode(JSON.stringify(
      { iss: datos.userId, sub: datos.userId, aud: emisor, iat: ahora, exp: ahora + 300 })));
    const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", llavePrivada, texto.encode(`${cabecera}.${claims}`));
    const asercion = `${cabecera}.${claims}.${base64url(new Uint8Array(firma))}`;
    let r;
    try {
      r = await hacerFetch(`${emisor}/oauth/v2/token`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
        body: new URLSearchParams({
          grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: asercion, scope: alcances,
        }),
        redirect: "manual",
        signal: limiteDeTiempo(tiempoLimiteMs),
      });
    } catch (e) {
      throw new ErrorTitula("token", 0, { title: "Zitadel no respondió", detail: causa(e) });
    }
    if (esRedireccion(r)) {
      throw new ErrorTitula("token", r.status, { title: "Zitadel respondió con una redirección; el cliente no la sigue" });
    }
    const cuerpo = await r.json().catch(() => ({}));
    if (!r.ok || typeof cuerpo.access_token !== "string") {
      // Zitadel responde {error, error_description}; nunca trae el token aquí.
      throw new ErrorTitula("token", r.status, {
        title: "Zitadel rechazó la llave",
        detail: [cuerpo.error, cuerpo.error_description].filter(Boolean).join(": ").slice(0, 300) || undefined,
      });
    }
    const vida = Number.isFinite(cuerpo.expires_in) ? cuerpo.expires_in : 300;
    actual = { token: cuerpo.access_token, vence: Date.now() + Math.max(0, vida - 60) * 1000 };
    return actual.token;
  }

  return {
    async token() {
      if (actual && Date.now() < actual.vence) return actual.token;
      enVuelo ??= pedir().finally(() => {
        enVuelo = null;
      });
      return enVuelo;
    },
    invalidar() {
      actual = null;
    },
  };
}

/** @param {number} ms */
function limiteDeTiempo(ms) {
  return ms && typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined;
}

const esperar = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));

// Una respuesta de redirección (3xx, u «opaqueredirect» en navegadores) nunca se sigue.
const esRedireccion = (/** @type {Response} */ r) => r.type === "opaqueredirect" || (r.status >= 300 && r.status < 400);
const causa = (/** @type {any} */ e) => `${e?.name ?? "Error"}: ${String(e?.message ?? "error de red").slice(0, 200)}`;

/**
 * Crea un cliente.
 *
 * @param {OpcionesCliente} opciones
 * @returns {ClienteTitula}
 */
export function crearCliente(opciones = /** @type {OpcionesCliente} */ ({})) {
  const api = origenSeguro(opciones.api, "api");
  const hacerFetch = opciones.fetch ?? globalThis.fetch?.bind(globalThis);
  if (typeof hacerFetch !== "function") throw new ErrorUso("no hay fetch disponible");
  const reintentos = typeof opciones.reintentos === "number" && Number.isInteger(opciones.reintentos)
    ? Math.max(0, opciones.reintentos) : 2;
  const tiempoLimiteMs = opciones.tiempoLimiteMs ?? 30000;

  /** @type {ProveedorTokens|null} */
  let tokens = null;
  if (opciones.llave !== undefined) {
    if (opciones.token !== undefined) throw new ErrorUso("usa llave o token, no ambos");
    tokens = tokensZitadel({ llave: opciones.llave, zitadel: opciones.zitadel, fetch: hacerFetch, tiempoLimiteMs });
  } else if (typeof opciones.token === "string") {
    const fijo = opciones.token;
    tokens = { token: async () => fijo, invalidar() {} };
  } else if (typeof opciones.token === "function") {
    tokens = { token: opciones.token, invalidar() {} };
  }

  /**
   * @param {string} nombre
   * @param {string} plantilla
   * @param {Record<string, unknown>} args
   */
  function armarRuta(nombre, plantilla, args) {
    return plantilla.replace(/\{(\w+)\}/g, (/** @type {string} */ _, /** @type {string} */ p) => {
      if (SECRETOS.has(p)) return "liga"; // ADR-139
      const v = args[p];
      if (typeof v !== "string" || !SEGMENTO.test(v)) {
        throw new ErrorUso(`${nombre}: ${p} debe ser texto con letras, dígitos, "_" o "-"`);
      }
      return v;
    });
  }

  /**
   * Llama una operación por su operationId.
   * args: parámetros de ruta por nombre (folio, evento_id, webhook_id, consulta_id, oficio_id, codigo, persona_id), `consulta`, `cuerpo`, `formulario`
   * (FormData, sólo verificarArchivo) e `idempotencia`.
   * Devuelve el JSON; en descargas, { contenido: Uint8Array, tipo }; en 204, null.
   *
   * @param {string} nombre
   * @param {ArgsOperacion} [args]
   * @returns {Promise<any>}
   */
  async function llamar(nombre, args = {}) {
    const o = Object.hasOwn(OPERACIONES, nombre)
      ? /** @type {Record<string, DefinicionOperacion>} */ (OPERACIONES)[nombre] : undefined;
    if (!o) throw new ErrorUso(`operación desconocida: ${nombre}`);
    let url = api + armarRuta(nombre, o.ruta, args);
    if (args.consulta) {
      const q = new URLSearchParams();
      for (const [k, v] of Object.entries(args.consulta)) if (v !== undefined && v !== null) q.set(k, String(v));
      const consulta = q.toString();
      if (consulta) url += `?${consulta}`;
    }
    /** @type {Record<string, string>} */
    const encabezados = { Accept: "application/json, application/problem+json" };
    const secreto = [...SECRETOS].find((p) => o.ruta.includes(`{${p}}`));
    if (secreto) {
      const v = /** @type {any} */ (args)[secreto];
      if (typeof v !== "string" || !SECRETO.test(v)) {
        throw new ErrorUso(`${nombre}: ${secreto} debe ser el secreto de la liga, completo`);
      }
      encabezados["Titula-Liga"] = v;
    }
    if (o.idempotencia) {
      if (typeof args.idempotencia !== "string" || !LLAVE_IDEMPOTENCIA.test(args.idempotencia)) {
        throw new ErrorUso(`${nombre}: idempotencia es obligatoria (16 a 128 caracteres visibles, estable entre reintentos)`);
      }
      encabezados["Idempotency-Key"] = args.idempotencia;
    }
    let cuerpo;
    if (args.formulario !== undefined) {
      if (typeof FormData === "undefined" || !(args.formulario instanceof FormData)) {
        throw new ErrorUso(`${nombre}: formulario debe ser FormData`);
      }
      cuerpo = args.formulario;
    } else if (args.cuerpo !== undefined) {
      revisarMontos(args.cuerpo);
      cuerpo = JSON.stringify(args.cuerpo);
      encabezados["Content-Type"] = "application/json";
    }
    if (!o.publica && !tokens) throw new ErrorUso(`${nombre} necesita credenciales (llave o token)`);
    const reintentable = o.metodo === "GET" || o.idempotencia;
    let renovado = false;

    for (let intento = 0; ; intento++) {
      if (!o.publica) encabezados.Authorization = `Bearer ${await /** @type {ProveedorTokens} */ (tokens).token()}`;
      let r;
      try {
        r = await hacerFetch(url, { method: o.metodo, headers: encabezados, body: cuerpo, redirect: "manual",
          signal: limiteDeTiempo(tiempoLimiteMs) });
      } catch (e) {
        if (reintentable && intento < reintentos) {
          await esperar(300 * 2 ** intento);
          continue;
        }
        throw new ErrorTitula(nombre, 0, { title: "sin respuesta de Titula", detail: causa(e) });
      }
      if (esRedireccion(r)) {
        await r.body?.cancel?.();
        throw new ErrorTitula(nombre, r.status, { title: "Titula respondió con una redirección; el cliente no la sigue" });
      }
      if (r.status === 401 && !o.publica && !renovado) {
        // El token pudo vencer o revocarse; la API no procesó nada. Un solo intento con token nuevo.
        renovado = true;
        /** @type {ProveedorTokens} */ (tokens).invalidar();
        intento--;
        await r.body?.cancel?.();
        continue;
      }
      // Un 409 casi siempre es definitivo; el de una operación que sigue en curso, o un pagaré ocupado, no (ADR-157).
      const ocupado = r.status === 409 && /\/(en-curso|ocupado)$/.test((await r.clone().json().catch(() => null))?.type ?? "");
      if (reintentable && (ocupado || REINTENTAR.has(r.status)) && intento < reintentos) {
        const espera = parseFloat(r.headers.get("Retry-After") ?? "");
        await r.body?.cancel?.();
        await esperar(Number.isFinite(espera) && espera >= 0 ? Math.min(espera * 1000, 5000) : 300 * 2 ** intento);
        continue;
      }
      return procesar(nombre, o, r);
    }
  }

  /** @type {Record<string, any>} */
  const cliente = { llamar, version: VERSION };
  for (const nombre of Object.keys(OPERACIONES)) {
    cliente[nombre] = (/** @type {ArgsOperacion} */ args) => llamar(nombre, args);
  }
  return /** @type {ClienteTitula} */ (Object.freeze(cliente));
}

/**
 * @param {string} nombre
 * @param {DefinicionOperacion} o
 * @param {Response} r
 */
async function procesar(nombre, o, r) {
  const tipo = r.headers.get("Content-Type") ?? "";
  if (!r.ok) {
    let problema = null;
    if (tipo.includes("json")) problema = await r.json().catch(() => null);
    else problema = { detail: (await r.text().catch(() => "")).slice(0, 300) || undefined };
    throw new ErrorTitula(nombre, r.status, problema);
  }
  if (r.status === 204) return null;
  if (o.respuesta === "binaria") {
    const paginas = Number(r.headers.get("Titula-Paginas"));
    return { contenido: new Uint8Array(await r.arrayBuffer()), tipo, ...(paginas ? { paginas } : {}) };
  }
  return r.json();
}

// ---------- avisos (webhooks) ----------

/**
 * Valida el encabezado `Titula-Firma` de un aviso. `cuerpo` deben ser los bytes tal como llegaron
 * (en Deno: `await req.arrayBuffer()`, no un JSON vuelto a serializar).
 * Devuelve true sólo si la firma es correcta y la marca de tiempo está dentro de la tolerancia (segundos).
 *
 * @param {ArgsVerificarAviso} args
 * @returns {Promise<boolean>}
 */
export async function verificarAviso(
  { secreto, firma, cuerpo, tolerancia = 300, ahora } = /** @type {ArgsVerificarAviso} */ ({}),
) {
  if (typeof secreto !== "string" || secreto.length === 0) throw new ErrorUso("falta el secreto del webhook");
  if (typeof firma !== "string" || firma.length > 1024) return false;
  let t = null;
  const v1 = [];
  for (const parte of firma.split(",")) {
    const i = parte.indexOf("=");
    if (i < 0) return false;
    const k = parte.slice(0, i).trim();
    const v = parte.slice(i + 1).trim();
    if (k === "t") t = v;
    else if (k === "v1") v1.push(v.toLowerCase());
  }
  if (t === null || !/^\d{1,12}$/.test(t) || v1.length === 0) return false;
  const reloj = ahora ?? Date.now() / 1000;
  if (Math.abs(reloj - Number(t)) > tolerancia) return false;
  const clave = await crypto.subtle.importKey("raw", texto.encode(secreto), { name: "HMAC", hash: "SHA-256" },
    false, ["sign"]);
  const datos = /** @type {BufferSource} */ (unir(texto.encode(`${t}.`), aBytes(cuerpo)));
  const esperado = hex(new Uint8Array(await crypto.subtle.sign("HMAC", clave, datos)));
  let valido = false;
  for (const candidato of v1) valido = igualesTiempoConstante(esperado, candidato) || valido;
  return valido;
}

/**
 * Valida y lee un aviso. Lanza ErrorUso si la firma no es válida o si `Titula-Aviso-Id` no coincide con el cuerpo.
 * Devuelve { id, creado_en, evento }. Después: deduplica por `id`, ordena por `evento.secuencia` y vuelve a leer
 * el título por la API antes de cambiar nada en tu sistema.
 *
 * @param {ArgsLeerAviso} args
 * @returns {Promise<Aviso>}
 */
export async function leerAviso(
  { secreto, firma, avisoId, cuerpo, tolerancia, ahora } = /** @type {ArgsLeerAviso} */ ({}),
) {
  if (!(await verificarAviso({ secreto, firma, cuerpo, tolerancia, ahora }))) {
    throw new ErrorUso("aviso con firma inválida o fuera de tiempo");
  }
  const bytes = aBytes(cuerpo);
  const aviso = JSON.parse(new TextDecoder().decode(bytes));
  if (avisoId !== undefined && aviso?.id !== avisoId) throw new ErrorUso("Titula-Aviso-Id no coincide con el cuerpo");
  return aviso;
}
