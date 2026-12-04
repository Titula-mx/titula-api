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
//   - https, salvo en la propia máquina.
//
// Nunca imprime ni devuelve en errores el token ni la llave.
//
// No sigue redirecciones: pide `redirect: "manual"` (Cloudflare Workers, donde corren las funciones de Base44, sólo admite
// "follow" y "manual") y trata cualquier 3xx como error, para que el token nunca viaje a otro sitio.

export const VERSION = "0.2.0";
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
  crearTitulo: op("POST", "/v1/titulos", { idempotencia: true }),
  listarTitulos: op("GET", "/v1/titulos"),
  obtenerTitulo: op("GET", "/v1/titulos/{folio}"),
  crearSesionFirma: op("POST", "/v1/titulos/{folio}/sesiones-firma", { idempotencia: true }),
  anularTitulo: op("POST", "/v1/titulos/{folio}/anulacion", { idempotencia: true }),
  agregarAval: op("POST", "/v1/titulos/{folio}/avales", { idempotencia: true }),
  endosarTitulo: op("POST", "/v1/titulos/{folio}/endosos", { idempotencia: true }),
  registrarPago: op("POST", "/v1/titulos/{folio}/pagos", { idempotencia: true }),
  cancelarTitulo: op("POST", "/v1/titulos/{folio}/cancelacion", { idempotencia: true }),
  listarEventos: op("GET", "/v1/titulos/{folio}/eventos"),
  obtenerPruebaInclusion: op("GET", "/v1/titulos/{folio}/eventos/{evento_id}/prueba-inclusion"),
  descargarExpediente: op("GET", "/v1/titulos/{folio}/expediente", { respuesta: "binaria" }),
  descargarDocumento: op("GET", "/v1/titulos/{folio}/documento", { respuesta: "binaria" }),
  crearConsultaJudicial: op("POST", "/v1/titulos/{folio}/consultas-judiciales", { idempotencia: true }),
  listarConsultasJudiciales: op("GET", "/v1/titulos/{folio}/consultas-judiciales"),
  revocarConsultaJudicial: op("POST", "/v1/titulos/{folio}/consultas-judiciales/{consulta_id}/revocacion", {
    idempotencia: true,
  }),
  consultarTituloJudicial: op("GET", "/v1/consultas-judiciales/{codigo}", { publica: true }),
  cerrarLoteSandbox: op("POST", "/v1/sandbox/lotes"),
  verificarFolio: op("GET", "/v1/verificacion/{folio}", { publica: true }),
  verificarArchivo: op("POST", "/v1/verificacion/archivo", { publica: true }),
  registrarWebhook: op("POST", "/v1/webhooks"),
  listarWebhooks: op("GET", "/v1/webhooks"),
  eliminarWebhook: op("DELETE", "/v1/webhooks/{webhook_id}"),
  listarAvisos: op("GET", "/v1/avisos"),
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
 * @property {string} [webhook_id]  Parámetro de ruta de eliminarWebhook.
 * @property {string} [consulta_id]  Parámetro de ruta de revocarConsultaJudicial.
 * @property {string} [codigo]  Código de consulta judicial (consultarTituloJudicial).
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
 * @property {Operacion} crearTitulo  Exige `idempotencia`.
 * @property {Operacion} listarTitulos
 * @property {Operacion} obtenerTitulo
 * @property {Operacion} crearSesionFirma  Exige `idempotencia`.
 * @property {Operacion} anularTitulo  Exige `idempotencia`.
 * @property {Operacion} agregarAval  Exige `idempotencia`.
 * @property {Operacion} endosarTitulo  Exige `idempotencia`.
 * @property {Operacion} registrarPago  Exige `idempotencia`.
 * @property {Operacion} cancelarTitulo  Exige `idempotencia`.
 * @property {Operacion} listarEventos
 * @property {Operacion} obtenerPruebaInclusion
 * @property {OperacionDescarga} descargarExpediente  ZIP del expediente.
 * @property {OperacionDescarga} descargarDocumento  PDF vigente del título.
 * @property {Operacion} crearConsultaJudicial  Exige `idempotencia`. El código se muestra sólo en la respuesta.
 * @property {Operacion} listarConsultasJudiciales
 * @property {Operacion} revocarConsultaJudicial  Exige `idempotencia`.
 * @property {Operacion} consultarTituloJudicial  Pública: la usa el juzgado con el código.
 * @property {Operacion} cerrarLoteSandbox  Sólo en el sandbox.
 * @property {Operacion} verificarFolio  Pública: no necesita credenciales.
 * @property {Operacion} verificarArchivo  Pública: no necesita credenciales.
 * @property {Operacion} registrarWebhook
 * @property {Operacion} listarWebhooks
 * @property {Operacion} eliminarWebhook
 * @property {Operacion} listarAvisos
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
 * Evento de un título, como lo describe spec/schemas/evento.schema.json.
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
      const v = args[p];
      if (typeof v !== "string" || !SEGMENTO.test(v)) {
        throw new ErrorUso(`${nombre}: ${p} debe ser texto con letras, dígitos, "_" o "-"`);
      }
      return v;
    });
  }

  /**
   * Llama una operación por su operationId.
   * args: parámetros de ruta por nombre (folio, evento_id, webhook_id, consulta_id, codigo), `consulta`, `cuerpo`, `formulario`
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
      if (reintentable && REINTENTAR.has(r.status) && intento < reintentos) {
        const espera = Number(r.headers.get("Retry-After"));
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
  if (o.respuesta === "binaria") return { contenido: new Uint8Array(await r.arrayBuffer()), tipo };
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
