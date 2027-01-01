# Titula · Guía para desarrolladores (API v0.1, sandbox)

Esta guía explica cómo conectar tu sistema a Titula para emitir, firmar, circular y verificar pagarés electrónicos. El contrato que manda es `spec/openapi.yaml`. Si esta guía y la especificación no coinciden, vale la especificación, y avísanos para corregir la guía.

El sandbox no tiene efecto legal. Usa sólo datos de prueba: no admite personas, RFC ni CURP reales.

## 1. Antes de empezar

Titula te da de alta como **cliente de API**. Esa alta incluye:

| Qué | Para qué |
|---|---|
| Usuario de servicio en el Zitadel de Titula, con su llave (JSON) | Pedir tokens. La llave es un secreto: guárdala en el gestor de secretos de tu plataforma, nunca en código, chats ni repositorios. |
| Emisor al que representas | Cada título que creas queda a nombre de ese emisor. No ves ni operas títulos de otros emisores: para ti no existen (404). |
| Alcances permitidos | Qué puedes hacer (tabla de la sección 3). |
| Orígenes de retorno | Las direcciones `https://nombre[:puerto]` a las que puede regresar el firmante (`url_retorno`, ADR-021). |

Hoy el alta del cliente de API la hace el equipo de Titula. Para cambiar la llave sin dejar de operar, pide otra: las dos sirven a la vez. Pon la nueva en tu sistema, comprueba que entra y pide que se quite la anterior.

**Ambientes**

| Ambiente | API | Zitadel |
|---|---|---|
| Sandbox | `https://sandbox.api.titula.mx` (ADR-024). La dirección anterior de Cloud Run sigue respondiendo mientras los integradores cambian a esta. | `titula-sandbox-3ze23e.us1.zitadel.cloud`, proyecto `401955729310774522` (`herramientas/zitadel-sandbox.json`) |
| Producción | `https://api.titula.mx` (aún no disponible) | `https://auth.titula.mx` |

## 2. Cliente oficial o HTTP directo

- **JavaScript:** `clientes/js/titula.mjs`. Un solo archivo sin dependencias, para Cloudflare Workers (funciones de Base44), Deno, Node 20+ y navegadores. Ya hace por ti lo que piden las secciones 3 a 6: tokens, idempotencia obligatoria, montos como texto, reintentos seguros y validación de avisos. Trae tipos en JSDoc: TypeScript y `deno check` lo revisan sin avisos y marcan los usos equivocados. Instrucciones en `clientes/js/LEEME.md`.
- **Otro lenguaje:** genera el cliente desde `spec/openapi.yaml` o llama por HTTP. Esta guía dice lo que tu código debe cumplir.

## 3. Autenticación

1. Firma un JWT con la llave de tu usuario de servicio (`private_key_jwt`, RFC 7523; `iss` y `sub` = `userId`, `aud` = el emisor de Zitadel).
2. Cámbialo en `POST {zitadel}/oauth/v2/token` por un token de acceso, con `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer` y los alcances `openid urn:zitadel:iam:org:project:id:{proyecto}:aud urn:zitadel:iam:org:projects:roles`.
3. Manda el token en `Authorization: Bearer …`. Vive a lo más una hora. Guárdalo en memoria y pide otro antes de que venza.

`herramientas/token_zitadel.py` hace los pasos 1 y 2 desde tu computadora, para probar con curl.

Errores: sin token o con token inválido, 401; sin el alcance, 403. Un 401 no procesó nada: pide un token nuevo y reintenta una vez.

| Alcance | Con la llave de tu sistema | Sólo una persona, con su cuenta |
|---|---|---|
| `titulos:leer` | listarPlantillas, obtenerTextoPlantilla, listarPlantillasCliente, obtenerPlantillaCliente, listarTitulos, resumenCartera, obtenerTitulo, listarEventos, obtenerPruebaInclusion, descargarDocumento, descargarConstanciaCierre, descargarExpediente, obtenerAdeudo, descargarPaqueteDemanda, listarEntregas, listarEntregasAbiertas, listarCopiasSimples, descargarCopiaSimple, listarCambios, obtenerCambio, listarLotesEndoso, obtenerLoteEndoso, descargarActaLote, descargarContratoLote, descargarInstruccionLote, listarCarterasEncargadas, obtenerCarteraEncargada, listarPorDevolver, obtenerCobranza, listarReportesCartera, descargarReporteCartera, listarMensajesCartera, listarDesignaciones, listarPeticionesLiberacion, listarPeticionesLiberacionAbiertas, descargarComprobantePeticion, listarAvisosDeudores, obtenerAvisoDeudores, descargarAcuseDeudor, descargarAcusesDeudores, descargarDeudoresPorNotificar, obtenerCuentaCobro, listarBancos, listarAvisosPago, obtenerAvisoPago, listarEndosos, resumenEndosos, listarAccesosRelacion, listarConsultasJudiciales, listarConsultasJudicialesDeLaOrganizacion, listarOperacionesDelTitulo, listarOperaciones, resumenOperaciones, listarLotes, cerrarLoteSandbox, obtenerPoliticas, obtenerPlan, listarComplementos, obtenerMarca, descargarLogoMarca | |
| `titulos:emitir` | crearTitulo, crearCambio, retirarCambio, devolverPapel, crearSesionFirma, anularTitulo, agregarAval, subirDocumento, leerConstancia, obtenerLectura, leerPoder, listarLecturasPoder, obtenerLecturaPoder, confirmarLecturaPoder, revisarFolio, obtenerRevisionFolio, decidirRevisionFolio, crearSolicitudDatos, obtenerSolicitudDatos | |
| `titulos:endosar` | endosarTitulo, crearSesionFirma, buscarBoveda, crearEntrega, retirarEntrega, revisarLoteEndoso, crearLoteEndoso, crearSesionFirmaLote, retirarLoteEndoso, encargarCobroLote, cambiarQuienCobra, ponerLimitesCartera, designarEnCartera, responderDesignacion, retirarDesignacion, liberarGarantia, crearLoteLiberacion, cancelarProcuracion, pedirLiberacion, recordarPeticionLiberacion, retirarPeticionLiberacion, pedirCuentaCobro, revisarAvisoDeudores, avisarDeudores, recordarDeudor, cambiarCorreoDeudor, crearAccesoRelacion, revocarAccesoRelacion | |
| `titulos:pagos` | registrarPago, decirSigueEnCobro, avisarPago, pasarPago, responderAvisoPago, retirarAvisoPago, declararDeposito, entregarReporteCartera, escribirEnCartera | |
| `titulos:cancelar` | cancelarTitulo, subirDocumento | revisarCancelacion, por pago total o acuerdo (ADR-070); aprobarCambio (ADR-155) |
| `titulos:revision-juridica` | | revisarCancelacion, por resolución judicial (ADR-039) |
| `titulos:consulta-judicial` | crearConsultaJudicial, revocarConsultaJudicial (ADR-027) | |
| `webhooks:administrar` | registrarWebhook, listarWebhooks, eliminarWebhook, cambiarSecretoWebhook, reactivarWebhook, listarAvisos; en el sandbox, prepararReceptorAvisos y listarAvisosRecibidos | |
| `organizacion:administrar` | listarBitacora, obtenerConsumo, obtenerDetalleConsumo, listarPlanes, listarCompras, obtenerIdentidadOrganizacion, cambiarPapel | listarPersonas, invitarPersona, cambiarRolesPersona, quitarAccesoPersona, restablecerAccesoPersona, cambiarDobleAprobacion, cambiarVerificarIdentidad, cambiarFolioAlDia, ponerTopeGasto, cambiarComplemento, ponerCuentaCobro, detenerCambioCuentaCobro, verificarIdentidadOrganizacion, comprar, crearMarca, crearPlantillaCliente, aceptarPlantillaCliente, retirarPlantillaCliente |
| (sin alcance) | | obtenerMiAcceso, quitarFormaDeAcceso, cerrarMisOtrasSesiones |
| (pública) | verificarFolio, verificarArchivo, consultarTituloJudicial, obtenerOferta; en el sandbox, recibirAvisoPrueba | |

**Todo lo que hace la consola pasa por esta API.** Lo de la tercera columna también, pero sólo con la cuenta de una persona: son decisiones que alguien tiene que firmar con su nombre (quién entra, qué texto se usa, cuánto se gasta, quién aprueba). Con la llave de un sistema responden 403 `Sólo personas`. En la especificación llevan `x-solo-persona: true` (ADR-113).

Además, dos grupos que no usa quien integra: los pasos de la contratación en línea, de la invitación a recibir un pagaré, del pagaré en papel que se devuelve, de la relación compartida y de la recuperación de acceso, que se autorizan con el secreto de la liga en el encabezado `Titula-Liga`, con la palabra `liga` en su lugar en la ruta (obtenerRelacion, obtenerPruebasRelacion, obtenerPapelDevuelto, confirmarPapelDevuelto, obtenerEntrega, rechazarEntrega, abrirBoveda, crearContratacion, obtenerContratacion, cambiarPlanContratacion, ponerEmpresaContratacion, cambiarCorreoContratacion, verificarIdentidadContratacion, pagarContratacion, pedirAyudaConMiAcceso, obtenerRecuperacion, verificarIdentidadRecuperacion, terminarRecuperacion, detenerRecuperacion), y los oficios de juzgado, que atiende el equipo de Titula (listarOficiosJudiciales, registrarOficioJudicial, obtenerTituloParaOficio, descargarOficioJudicial, verPaginaOficioJudicial, resolverOficioJudicial).

## 4. Reglas que la API exige siempre

- **Idempotencia.** Toda operación que crea o mueve un título exige `Idempotency-Key` (16 a 128 caracteres; Titula la guarda 30 días).
  - Derívala de tu propio registro, por ejemplo `portal-pagare-{id}-v{version}`, y repite la misma en cada reintento.
  - Una llave nueva por intento anula la protección y puede crear dos títulos.
  - La misma llave con otro cuerpo responde 409. Una llave cuya operación falló queda libre.
- **Montos como texto decimal:** `{"monto": "150000.00", "moneda": "MXN"}`. Nunca como número: un flotante pierde centavos y la API lo rechaza.
- **Fechas en ISO 8601** y campos en español, tal como los nombra la especificación.
- **Errores en RFC 9457** (`application/problem+json`): `type`, `title`, `status`, `detail`, y `errores[]` con `campo` y `mensaje` cuando el cuerpo no pasa la validación (422).
- **Límites.** 1,200 solicitudes por minuto desde una misma dirección, y 120 en las páginas y rutas que no piden credenciales. Al pasarte recibes 429.
- **Reintentos.** Reintenta sólo lecturas y operaciones con idempotencia, ante falla de red, 429, 502, 503 o 504, con espera creciente. Respeta `Retry-After`.
- **Paginación.** `listarTitulos` acepta `relacion`, `estado`, `buscar` (deudor, RFC, folio o tu referencia), `referencia_externa`, `serie`, `cursor` y `limite` (1 a 200, 50 por omisión). Con `relacion=recibidos` lista los títulos que recibiste por endoso y todavía puedes consultar (ADR-035); con `relacion=boveda`, los que tienes hoy, emitidos o recibidos (ADR-121); un cursor sólo vale con la `relacion` con que se obtuvo.

## 5. Ciclo de vida de un pagaré

```
crearTitulo ─► borrador ──firmas completas──► vigente ──► pagado
                 │                              ├──► vencido   (calculado; no es un evento)
                 │                              └──► cancelado
                 └──anularTitulo o expira_en──► anulado
```

1. **Elegir plantilla.** `listarPlantillas`. En el sandbox, `pl_pagare_simple`. Para leer su texto antes de elegirla, `obtenerTextoPlantilla` (los datos del título van en corchetes; `hash_texto` es la misma huella que queda en cada título).
2. **Crear el título.** `crearTitulo` con `plantilla_id`, `importe`, `beneficiario`, `suscriptores`, `vencimiento` y `lugar_pago`. Opcionales: `avalistas`, `intereses`, `serie`, `domiciliatario`, `lugar_suscripcion`, `expira_en` (máximo 30 días), `referencia_externa` (tu id, hasta 128 caracteres) y `metadatos`. Estos dos no son parte del pagaré: no van en su PDF, sus eventos ni su expediente, y sólo se te devuelven a ti (ADR-086). No los busques en el aviso `titulo.creado`: lee el título; vienen junto a `titulo`, no dentro.
   - Un cuerpo completo, que se puede mandar tal cual en el sandbox (`spec/ejemplos/crear-titulo-ejemplo.json`):

     ```json
     {
       "plantilla_id": "pl_pagare_simple",
       "importe": { "monto": "150000.00", "moneda": "MXN" },
       "beneficiario": { "tipo": "moral", "nombre": "Acreedora de Ejemplo, S.A. de C.V., SOFOM, E.N.R.", "rfc": "EJE150101AB1" },
       "suscriptores": [
         {
           "persona": { "tipo": "moral", "nombre": "Deudora de Ejemplo, S.A. de C.V.", "rfc": "DEJ180505XY2" },
           "representante": {
             "persona": { "tipo": "fisica", "nombre": "Juana Pérez López", "curp": "PELJ800101MDFRPN09" },
             "poder": { "tipo": "escritura_publica", "numero": "12345", "fecha": "2023-05-10", "fedatario": "Notario Público 00 de la Ciudad de México" }
           },
           "nivel_firma": "A2",
           "contacto": { "correo": "juana@deudora.example" }
         }
       ],
       "avalistas": [
         {
           "firmante": { "persona": { "tipo": "fisica", "nombre": "Juana Pérez López", "curp": "PELJ800101MDFRPN09" }, "nivel_firma": "A2" },
           "avalado": "DEJ180505XY2"
         }
       ],
       "vencimiento": { "clase": "dia_fijo", "fecha": "2030-05-27" },
       "lugar_pago": { "municipio": "Miguel Hidalgo", "entidad": "Ciudad de México", "pais": "MX" },
       "intereses": {
         "ordinario": { "tipo": "fija", "valor": "24.00", "periodo": "anual", "base_dias": 360 },
         "moratorio": { "tipo": "fija", "valor": "3.00", "periodo": "mensual", "base_dias": 360 }
       },
       "referencia_externa": "CRED-000123"
     }
     ```

   - Una persona moral firma por medio de su representante, con su poder. Sube antes el instrumento del poder con `subirDocumento` (`tipo: poder`, PDF en base64) y cita su huella en `representante.poder.hash_documento`; opcionalmente, `poder.revision` con quién del emisor revisó las facultades y cuándo (ADR-038). Producción lo exige; el sandbox lo exigirá pronto.
   - **Datos sin errores de dedo (ADR-057).** Antes de crear el título, `leerConstancia` con la Constancia de Situación Fiscal (`tipo: csf`) o la constancia de la CURP (`tipo: constancia_curp`), en PDF original y base64: devuelve `persona` lista para el título y `advertencias` (constancia vieja, estatus en el padrón, dígito verificador). Usa esa persona tal cual (a la moral le puedes abreviar el régimen de capital) y cítala en `procedencias`: `[{"persona": "/suscriptores/0/persona", "lectura": "lc_…"}]`. Si no coincide en tipo, RFC, CURP o nombre, responde 422. Si tus datos vienen de tu propio expediente, decláralo: `{"persona": "/beneficiario", "expediente": {"documento": "csf", "hash": {…}, "referencia": "tu id"}}`. Las procedencias quedan en el evento `titulo.creado`. Para que la persona entregue ella misma su constancia, `crearSolicitudDatos` te da una liga para mandarle; cuando `obtenerSolicitudDatos` diga `entregada`, cita su `lectura` igual (ADR-058).
   - **Si firma una empresa: las facultades de quien firma (ADR-112).** Sube la escritura y su boleta de inscripción con `subirDocumento` (`tipo: poder`), juntas o en dos PDF, y pide `leerPoder` con las huellas, la empresa, el representante y su `calidad`. Contesta punto por punto, con su página: si puede suscribir títulos de crédito, si firma por sí mismo, si tiene límite y si está inscrito. Alguien de tu organización lo revisa y tu sistema lo manda con `confirmarLecturaPoder` y su nombre. Cita después la lectura en `representaciones`: `[{"firmante": "/suscriptores/0", "lectura": "…"}]`. El expediente lleva entonces una constancia de representación. Titula no califica las facultades. Vale 30 días y sirve para varios títulos: `listarLecturasPoder` te dice cuáles tienes de esa empresa. En un aval o un endoso posterior, cítala en `representacion`; en el endoso di también quién firma, en `representante` (ADR-114). Da a `leerPoder` al menos 120 segundos. Todavía no existe en producción.
   - **El folio de la empresa al día (ADR-116).** Opcional. La boleta prueba que el poder se inscribió, no qué pasó después. Una persona de tu organización consulta el folio en SIGER, guarda la lista de actos con «Guardar como PDF» y tu sistema la sube con `subirDocumento` (`tipo: folio_mercantil`). `revisarFolio` dice en `resultado` qué sigue: `sin_cambios`; `faltan_paginas`, con cuáles; `falta_abrir`, con los actos cuyo PDF hay que descargar de SIGER y mandar en `actos`; `revisar`, que decide una persona con `decidirRevisionFolio`; `afectado`, `liquidacion` o `cerrado`, con los que Titula ya no deja emitir con esa lectura. Manda cada vez todos los PDF que tengas, no sólo los nuevos. La consulta sirve 30 días y la constancia de representación la incluye sola. Para exigirlo desde un importe, una persona usa `cambiarFolioAlDia`. Todavía no existe en producción.
   - **Tu propio texto (ADR-074).** `listarPlantillasCliente` trae las plantillas de tu organización; usa una aceptada como `plantilla_id`. Crearlas y aceptarlas lo hace una persona.
   - `sustituye`: el folio de un pagaré que éste reemplaza por otro mayor (mismos suscriptores y tenedor). Al emitirse el nuevo, Titula cancela el anterior (ADR-040): por eso pide también el alcance `titulos:cancelar`, y no se puede si el anterior está en garantía (ADR-155). Para dividir, juntar o pasar del papel, usa `crearCambio`.
   - Responde con el `folio` (`TT-` y 26 caracteres) y el título en `borrador`.
   - **La fecha de suscripción es la del día en que firma el primero, en hora de la Ciudad de México (ADR-118).** Mientras nadie firme, el título trae `fecha_al_firmar: true`: su `fecha_suscripcion` es provisional. Si la liga se abre otro día, Titula actualiza la fecha, cambia `hash_titulo` y te avisa con `titulo.fechado`; el folio es el mismo. Con la primera firma, el texto queda fijo, y los demás suscriptores deben firmar ese mismo día. El borrador admite firma durante 30 días y hasta su vencimiento.
   - **Ponle plazo (ADR-119).** Con `expira_en` dices hasta cuándo se puede firmar (con zona horaria, máximo 30 días). Al llegar, nadie más firma y te avisa `titulo.anulado` con `motivo` `expirado`. Sin él, el borrador se queda hasta que lo anules.
   - **En producción, por ahora, no es así:** la fecha es la del día en que creas el título y el suscriptor debe firmar ese mismo día. Si no firmó, anúlalo y crea otro.
3. **Pedir la firma.** `crearSesionFirma` con `firmante_id` y `url_retorno` (su origen debe estar registrado).
   - De dónde sale `firmante_id`: para emitir, de `firmas` en el título. Para un aval, un endoso o una liberación, de `firmas_pendientes` en la respuesta de esa operación. Para un cambio, de `firmas` en `obtenerCambio`, sobre cualquiera de los nuevos.
   - Responde con una `url` de un solo uso, que expira en 24 horas. Llévala al firmante y no la guardes ni la escribas en bitácoras.
   - Con `verificar_identidad: true`, el firmante verifica su identidad antes de firmar: INE, CURP ante RENAPO, prueba de vida y comparación facial (ADR-019). La página le dice antes para qué se usan su INE y su rostro y quién los guarda, y no abre la cámara sin su autorización (ADR-176). Para eso, la persona física que firma debe tener CURP en el título.
     Titula deja una **constancia de verificación de identidad** (PDF/A-3b, con su constancia NOM-151) que dice qué se verificó, con qué resultado y para qué firma. Va en el expediente (ADR-025).
   - Con `enviar_por: correo` y `correo`, Titula se la manda a quien firma (ADR-174). Si `correo_enviado` llega en `false`, entrégasela tú. `enviar_por: sms` y `modo: insertado` aún no están disponibles: responden 422.
4. **El firmante firma en la página de Titula** con su e.firma. El suscriptor declara ahí que suscribe en el lugar que dice el título (ADR-042), y quien firma por una empresa, que sus facultades siguen vigentes (ADR-115; por ahora, sólo en el sandbox). La llave y la contraseña se usan sólo en su navegador: tu sistema y la API nunca las reciben (ADR-008, ADR-012). Al terminar, la página muestra «Regresar» hacia tu `url_retorno`, sin parámetros.
5. **Confirmar el resultado** por avisos (sección 6) o con `obtenerTitulo`, nunca por la URL de regreso. Con todas las firmas, Titula registra la constancia NOM-151 y `titulo.emitido`: el título queda `vigente`, con el beneficiario como tenedor.
6. **Circular y cobrar.**
   - `agregarAval`: avales posteriores.
   - `endosarTitulo`: endosos en propiedad, en procuración o en garantía. Se firman dentro del PDF del título (ADR-026). Titula encuentra la cuenta del endosatario por su RFC (ADR-120).
   - **Endosar es entregar (ADR-121; por ahora, sólo en el sandbox).** En propiedad y en garantía, quien recibe tiene que tener bóveda en Titula. Pregúntalo con `buscarBoveda`. Si no la tiene, `crearEntrega` lo invita a abrirla sin costo; cuando `listarEntregas` diga `lista`, endosa. `listarEntregasAbiertas` trae las de todos tus títulos y, con `relacion=recibidas`, lo que viene en camino a tu bóveda. Con la firma del endoso el pagaré pasa a su bóveda: el original, el expediente y las consultas de juzgado son suyos (`conserva_original`). Tú conservas la copia simple: `listarCopiasSimples` y `descargarCopiaSimple`.
   - **A quién le has endosado (ADR-122).** `listarEndosos` trae un renglón por endoso, con su `situacion` y su saldo al `corte` que pidas; `resumenEndosos`, cuánto queda por cobrar por cada fondeador o vehículo. Con `crearAccesoRelacion` le das a un fiduciario, un auditor o una calificadora la relación de un endosatario, de sólo lectura; `listarAccesosRelacion` dice quién la puede ver y cuándo la abrió, y `revocarAccesoRelacion` se lo quita al instante. Quien la recibe la lee con `obtenerRelacion` y la comprueba con `obtenerPruebasRelacion`. Con `relacion=recibidos` es al revés: los que te endosaron a ti, por quién (ADR-137). Compartirla existe, por ahora, sólo en el sandbox.
   - **Endosar muchos en un solo acto (ADR-123).** Manda los folios a `revisarLoteEndoso`: dice cuáles pueden ir juntos, por qué no los demás y los totales. Con `crearLoteEndoso` se arma el lote, de 1 a 200 pagarés para la misma persona; en propiedad hay que decir en `sin_responsabilidad` si respondes o no por el pago. `crearSesionFirmaLote` da la liga: quien firma abre su e.firma una vez y su navegador firma cada pagaré. Quedan endosados todos o ninguno. `listarLotesEndoso` y `obtenerLoteEndoso` dicen cómo va; `retirarLoteEndoso` lo cierra si no se ha firmado, y `descargarActaLote` trae el acta, que también recibe quien se quedó con los pagarés. Si después de entregarlos los vas a seguir cobrando, o los va a cobrar otra empresa, dilo en `cobranza`, con el contrato de administración si lo hay (`descargarContratoLote`): quien los recibe firma el encargo de todos con `encargarCobroLote` (ADR-136). Existe, por ahora, sólo en el sandbox.
   - **Cambiar quién los cobra (ADR-141).** El dueño de los pagarés manda a `cambiarQuienCobra` el RFC de quien los cobra hoy, en `de`, y a quién se los da, en `a`; con `a: null`, los cobra él. Sin `folios` van todos los que cobra esa persona, hasta 200. Queda como un lote por firmar: una firma quita y da, en todos o en ninguno. `revisarLoteEndoso` con `de` dice antes cuáles pueden ir. Si anotas `motivo` o `instruccion`, sólo los ves tú (`descargarInstruccionLote`). Existe, por ahora, sólo en el sandbox.
   - **Cómo va lo que te cobra otro (ADR-142).** `listarCarterasEncargadas` agrupa los pagarés que alguien cobra por encargo, sin darlos de alta: las que son tuyas, las que cobras, las que revisas y donde eres suplente. `listarPorDevolver` dice cuáles ya vencieron y no se han devuelto, cuáles pidió cancelar quien cobra porque ya se liquidaron, y cuáles sigue cobrando (él lo dice con `decirSigueEnCobro`). El dueño propone con `designarEnCartera` a un suplente o a quien revise, que aceptan con `responderDesignacion`. Lo que se ha cobrado lo lleva el sistema de cada quien (ADR-150). Quién cobra lo decide el dueño. Existe, por ahora, sólo en el sandbox.
   - **Qué pide un plan (ADR-143).** Todo lo de uno en uno, quitar el cobro y contestar lo que otro empezó se puede siempre. Cuántos pagarés caben en una firma lo dice `por_firma` en `revisarLoteEndoso`: si pueden ir más, arma varios lotes. La administración de cartera no pide plan (ADR-152): seguir a quien cobra, poner un suplente y pedir que alguien revise se puede siempre. Si recibiste un lote y sólo quieres encargar una parte, manda `cuantos` en `encargarCobroLote`: van los que vencen primero y los demás siguen por encargar.
   - **Terminar una garantía (ADR-124).** Quien tiene el pagaré en garantía la libera con `liberarGarantia`, o con `crearLoteLiberacion` si son varios del mismo dueño: ese lote se revisa con `revisarLoteEndoso` y `clase: "liberacion"`, y se firma, se consulta y se retira como los de endoso. Al firmar, el pagaré queda libre en la bóveda de su dueño, que lo puede volver a endosar. El dueño no la puede quitar por su cuenta: la pide con `pedirLiberacion`, y puede mandar el comprobante de que pagó. `listarPeticionesLiberacionAbiertas` trae las que te han hecho.
   - **Terminar un encargo de cobro, o pasarlo a otro (ADR-124).** Con `cancelarProcuracion`, quien lo dio o el tenedor firma encima del endoso y quien cobraba deja de poder hacerlo; `operacion_id` viene en `circulacion.endosos`. Con `revocar_consultas` se apagan, además, los códigos que dio a un juzgado. Quien cobra puede pasar su encargo con `endosarTitulo`, sólo en procuración; si a él se lo quitan, terminan también los que haya dado. Las dos existen, por ahora, sólo en el sandbox.
   - **Avisar a los deudores (ADR-125).** Mientras un deudor no sepa que su pagaré cambió de dueño, puede seguir pagándole al anterior. Primero, una persona de quien recibe los pagarés pone su cuenta con `ponerCuentaCobro`: un cambio espera 24 horas y se puede detener. Con `revisarAvisoDeudores` ves a quién hay que escribirle y qué correo falta; con `avisarDeudores` sale un correo a cada uno, con una liga. El correo nunca lleva la cuenta. El deudor la ve al abrirla (`obtenerAvisoDeudor`) y toca «Enterado» (`confirmarAvisoDeudor`): queda su acuse con constancia NOM-151 y el evento `aviso.recibido` en cada pagaré. Con la misma liga lo descarga (`descargarMiAcuse`) o avisa que ya le había pagado al anterior (`declararPagoPrevio`). `obtenerAvisoDeudores` dice cómo va cada quien, `recordarDeudor` y `cambiarCorreoDeudor` le vuelven a escribir, y `descargarDeudoresPorNotificar` trae a los que faltan, para un fedatario. Si el pagaré cambia otra vez de dueño o cambia la cuenta, el aviso deja de valer solo y se manda uno nuevo. Si quien lo tiene no ha puesto su cuenta, pídesela con `pedirCuentaCobro`. Y desde que se emite un pagaré, si ya pusiste la tuya, el deudor la ve al terminar de firmar y le llega su aviso (ADR-135). Existe, por ahora, sólo en el sandbox.
   - `listarOperaciones` y `listarOperacionesDelTitulo`: los avales y endosos que iniciaste y esperan firma, para volver a pedir su liga (ADR-041).
   - **Dividir, juntar o pasar del papel (ADR-151).** `crearCambio` cambia unos pagarés del mismo deudor por otros: uno por varios, varios por uno, o el que tienes en papel por uno electrónico. En `nuevos` va el importe de cada uno y, si sale a la orden de otra empresa con bóveda en Titula, su `beneficiario`; lo demás se copia del anterior. No pueden sumar más de lo que falta de los anteriores. Pide la firma con `crearSesionFirma` sobre cualquiera de los nuevos: la misma liga los firma todos. Si no se firma en 30 días, o en el `expira_en` que mandes, queda sin efecto y los anteriores vuelven a quedar libres. Cuando firma el último, nacen los nuevos y se cancelan los anteriores, todos o ninguno. `obtenerCambio` y `listarCambios` dicen cómo va; `retirarCambio` lo deja sin efecto. Como los anteriores se cancelan, hace falta también el alcance `titulos:cancelar`, y `titulos:endosar` si alguno sale a la orden de otro. Con la doble aprobación encendida, si los nuevos suman menos o alguno sale a la orden de otro, nace `por_aprobar` y otra persona llama a `aprobarCambio` antes de pedir las firmas (ADR-155). Si viene del papel, con todas las firmas puestas devuélveselo al deudor y llama a `devolverPapel`: el electrónico nace cuando él confirma, con esa liga, que ya lo tiene. Existe, por ahora, sólo en el sandbox.
   - **Cuando se liquida (ADR-150).** `cancelarTitulo` con `motivo: pago_total` y `pagado_el`, el día en que se liquidó. No hace falta haber anotado los pagos: cuánto se debe lo sabe tu sistema, no Titula. El pagaré se cancela y el deudor lo recupera, con su sello, en la liga con que lo firmó. Con la doble aprobación activa (lo está por omisión) responde 202 y lo aprueba otra persona (con el cliente oficial, que no enseña el código, mira si el título trae `cancelacion_pendiente`); si quieres que tu sistema los devuelva solo cuando el crédito llega a cero, una persona la apaga con `cambiarDobleAprobacion`. Quien lo cobra por encargo lo puede pedir con la misma operación, y lo resuelve el dueño: `cancelacion_pendiente.pidio` dice quién fue.
   - `registrarPago`: anota un abono en el pagaré. Es opcional; conviene antes de endosarlo, para que conste cuánto falta (arts. 8, 17 y 130 LGTOC). Lo anota quien puede cobrar: el tenedor, quien lo tiene en garantía o quien lo cobra en procuración (ADR-132). Si una parte fue a intereses, di en `a_capital` cuánto fue a capital; si el capital llega a cero en un pagaré que pacta intereses o ya vencido, manda `queda_pagado` (ADR-147).
   - **En desuso (ADR-150).** Buscar un SPEI (`medio: spei`, `listarBancos`), avisar de un pago que le llegó a otro (`avisarPago`, `listarAvisosPago`, `obtenerAvisoPago`, `pasarPago`, `responderAvisoPago`, `retirarAvisoPago`, `declararPagoPrevio`), los reportes de cobranza (`obtenerCobranza`, `declararDeposito`, `ponerLimitesCartera`, `listarReportesCartera`, `entregarReporteCartera`, `descargarReporteCartera`) y `obtenerAdeudo` siguen en el sandbox y no van a llegar a producción. No los uses en algo nuevo. Tampoco `listarComplementos` ni `cambiarComplemento` (ADR-152): ya no hay nada que agregar a un plan.
   - `descargarPaqueteDemanda`: el pagaré, el expediente, la ficha y la liquidación, para el abogado. La liquidación es la de tu sistema: súbela con `subirDocumento` (`tipo: liquidacion`) y manda su huella en `liquidacion` (ADR-147).
   - `cancelarTitulo` por otra causa. Por acuerdo de las partes, con el convenio en `soporte` (subido con `subirDocumento`); con la doble aprobación activa, otra persona la aprueba (ADR-070). Por resolución judicial, con `organo` y la resolución en `soporte`: queda como solicitud (202) hasta que otra persona con revisión jurídica la apruebe; mientras, el título no admite endosos (ADR-039).
7. **Evidencia.**
   - `descargarDocumento`: el PDF firmado (PAdES B-LTA). De un título cancelado, el mismo PDF con el sello de cierre encima (ADR-091).
   - `descargarConstanciaCierre`: de un título cancelado, con qué se cerró y sus huellas. Todavía no existe en producción.
   - `listarEventos`: la cadena de eventos, que se puede recalcular con JCS y SHA-256.
   - `obtenerPruebaInclusion`: la prueba de Merkle de un evento. Desde el segundo año trae `renovaciones`: los sellos de tiempo vencen y Titula los renueva cada año (ADR-169).
   - `descargarExpediente`: un ZIP con todo lo anterior, las constancias de verificación de identidad, la validación y las raíces de confianza, para verificar sin Titula. Titula lo arma en cada descarga, así que su huella cambia. Compara el PDF, no el ZIP.

## 6. Avisos (webhooks)

1. `registrarWebhook` con tu URL `https`. La respuesta trae el **secreto una sola vez**: guárdalo como secreto.
2. Cada aviso llega por POST con:
   - `Titula-Firma: t=<unix>,v1=<hex>`: HMAC-SHA256 de `"{t}.{cuerpo}"` con tu secreto;
   - `Titula-Aviso-Id`.
3. En tu destino:
   - valida la firma sobre los **bytes tal como llegaron** (no vuelvas a serializar el JSON) y rechaza marcas de tiempo de más de 5 minutos;
   - deduplica por `Titula-Aviso-Id`: el aviso llega al menos una vez y puede repetirse;
   - ordena por `evento.secuencia` y vuelve a leer el título con `obtenerTitulo` antes de cambiar nada en tu sistema;
   - responde 2xx en menos de 10 segundos, y sólo después de guardar el aviso.
4. Si fallas, Titula reintenta con espera creciente durante 4 días (ADR-017). Si algo se perdió, recupéralo con `listarAvisos`.
5. Si en 72 horas tu destino no acepta ningún aviso, Titula lo **pausa** y guarda los avisos. `listarWebhooks` te dice el `estado` de cada destino. Cuando lo arregles, llama a `reactivarWebhook` y salen todos, en orden.
6. Para **cambiar el secreto** sin perder avisos, llama a `cambiarSecretoWebhook`. Durante 24 horas cada aviso trae dos firmas `v1` y basta con que una coincida; `verificarAviso` ya revisa las dos. Si se filtró, manda `conservar_anterior_horas: 0`.

7. **Consumo (ADR-113).** Con los tipos `consumo.cerca` y `consumo.alcanzado` te avisamos al 80 % y al 100 % de los pagarés de tu plan y de tu tope de gasto. No son de un título: `evento` trae `datos` (mes, concepto, usado, límite), sin `folio` ni `secuencia`. Quienes administran reciben además un correo.
8. **Lo que cambia fuera de la cadena (ADR-134).** `entrega.cambio`: quien iba a recibir un pagaré ya abrió su bóveda o lo rechazó. `aviso_pago.cambio`: un pago avisado cambió de estado. Traen `folio` y `datos`, sin `secuencia`; no prueban nada, así que lee el detalle con `listarEntregas` u `obtenerAvisoPago`.

Titula no entrega avisos a direcciones internas ni sigue redirecciones.

## 7. Verificación pública

Sin credenciales, cualquiera puede comprobar un título:

- `verificarFolio`: estado e integridad, sin nombres ni montos.
- `verificarArchivo`: dice si un PDF es la versión vigente o una anterior registrada, y si sus firmas son válidas.

### Consulta judicial (ADR-027)

Para exhibir el título ante un juzgado, dale un código de consulta. En la oposición a una cancelación y en la reclamación de un título cancelado, el juez consulta el sistema en que se emitió (arts. 47 y 54 LGTOC). Para eso:

1. Quien demanda (tenedor o procurador) pide un código con `crearConsultaJudicial`, con `idempotencia` y, si quiere, el juzgado y el número de expediente. Se necesita el alcance `titulos:consulta-judicial` y que el título esté emitido.
2. El código (`TJ-XXXX-XXXX-XXXX-XXXX-XXXX`) y su `url` van en la demanda. Titula guarda sólo su huella: si se pierde, pide otro.
3. El juzgado abre la `url` sin cuenta: ve estado, saldo, firmas, endosos, pagos, tenedor e integridad, y descarga el PDF y el expediente.
4. Cada consulta queda registrada; las partes la ven con `listarConsultasJudiciales`, y la organización ve todos los códigos que habilitó, en todos sus títulos, con `listarConsultasJudicialesDeLaOrganizacion`. Quien habilitó el código lo revoca con `revocarConsultaJudicial`. Vence a los 365 días por omisión (máximo 730).

## 8. Plan, consumo y marca

- `obtenerPlan` y `obtenerConsumo`: qué incluye tu plan, cuánto llevas en el mes, qué se cobra aparte y tu tope. `obtenerDetalleConsumo` lo dice folio por folio, para conciliar tu factura. `listarPlanes` y `listarCompras`: lo que se vende y lo que compraste.
- **Qué se cobra (ADR-154).** Cada pagaré que creas y cada persona a la que le verificas su identidad al firmar. La verificación la paga quien pide la firma, cuenta cuando la persona firma y una vez por liga. Endosar, avalar, dar en garantía, encargar el cobro y cancelar viene incluido.
- **Pagar el año.** `comprar` con `concepto: plan` y `periodo: anio` cuesta diez meses y trae juntos los pagarés de doce. `periodo` de `obtenerConsumo` dice cuántos llevas y hasta cuándo.
- **Sin plan.** Quien sólo tiene su bóveda sin costo compra los pagarés que va a crear: `sueltos` de `obtenerPlan` dice cuántos le quedan y a cómo están, y `comprar` los vende desde uno: `{"concepto": "paquete", "titulos": 3, "verificaciones": 3, "metodo": "spei"}`. Responde con `url_pago`, a donde va la persona a pagar. Si quien firma se verifica con su INE y su rostro, compra también las `verificaciones`. Cuando algo no alcanza, la respuesta es 403 con `faltan`: cuántos pagarés y cuántas verificaciones. La primera vez, una persona que administra verifica su identidad con `verificarIdentidadOrganizacion`; `obtenerIdentidadOrganizacion` dice en qué va. Es para una persona en la consola: crear pagarés con un sistema pide el plan Profesional.
- Crear títulos por API está incluido desde el plan Profesional. Fuera del plan, o si el título pasaría tu tope de gasto, `crearTitulo` responde 403 con `type` terminado en `plan`: no lo reintentes.
- **Quién hizo qué (ADR-165).** `listarBitacora` trae cada operación que cambió algo y cada descarga, con la persona o el cliente de API que la hizo, y de qué pagaré se trata. También lo que una persona intentó sin permiso (`resultado` 403). La lee quien administra la organización, por API o en la consola.
- `obtenerMarca` y `descargarLogoMarca`: el nombre y el logotipo que ve quien firma.
- `cambiarPapel`: el papel con que se ve tu pagaré en pantalla, a escoger entre seis (ADR-117). Cada título trae el suyo en `papel`.

## 9. Probar en el sandbox

- **Firmar sin archivos (ADR-126).** En el sandbox, la página de firma trae «Firmar con una e.firma de prueba». Con ese botón firma cualquier firmante ficticio, con el nombre y el RFC que tú pongas en el título.
- **e.firmas de prueba en archivo** (contraseña pública `clave-prueba`), por si quieres probar tu propia pantalla. Sólo valen en el sandbox:
  - `efirma-deudora-moral`: Juana Pérez López (RFC PELJ800101AB1, CURP PELJ800101MDFRPN09) como representante de Deudora de Ejemplo, S.A. de C.V. (RFC DEJ180505XY2);
  - `efirma-aval-fisica`: la misma persona, como persona física.

  Pídelas a Titula.
- **Anclaje.** `cerrarLoteSandbox` cierra un lote de anclaje en el momento, para probar las pruebas de inclusión sin esperar.
- **Receptor de avisos de prueba (ADR-045).** Si todavía no tienes un servidor que reciba avisos:
  1. `prepararReceptorAvisos` te da la `url` del receptor de tu organización (siempre la misma).
  2. Dala de alta con `registrarWebhook` y provoca un evento (por ejemplo, emite un título).
  3. `listarAvisosRecibidos` muestra lo que llegó en los últimos 7 días y si la firma de cada aviso fue válida con el secreto de tu destino. El secreto no sale de Titula.

  Acepta hasta 500 avisos por día y sólo existe en el sandbox.

## 10. Antes de pasar a producción

- [ ] La llave del usuario de servicio está en tu gestor de secretos, y ningún log imprime tokens, llaves ni la `url` de firma.
- [ ] Cada operación que crea o mueve un título usa una `Idempotency-Key` derivada de tu registro y estable entre reintentos.
- [ ] Ningún monto viaja como número.
- [ ] Tu destino de avisos valida la firma sobre los bytes, deduplica por id, vuelve a leer el título y tolera repeticiones y desorden.
- [ ] Tienes un respaldo por si se pierde un aviso: una relectura periódica de los títulos en firma, o `listarAvisos`.
- [ ] En producción, tu flujo crea el título el mismo día en que el suscriptor firma (ADR-118).
- [ ] No guardas `fecha_suscripcion` ni `hash_titulo` de un borrador como definitivos: los lees otra vez al emitirse.
- [ ] Los orígenes de `url_retorno` que usas están registrados.
- [ ] Manejas 401 (token nuevo), 403 (falta un alcance), 409 (conflicto de idempotencia o de estado), 422 (validación) y 5xx (reintento).

## Referencias

- `CAMBIOS.md`: qué cambió en la API y qué te toca hacer.
- `spec/openapi.yaml`: operaciones, cuerpos y respuestas.
- `spec/eventos.md`: catálogo de eventos y reglas de la cadena.
- `spec/firma.md`: protocolo de firma en el navegador.
- `spec/decisiones.md`: las decisiones de arquitectura (ADR) y su porqué.
- `clientes/js/LEEME.md`: el cliente oficial en JavaScript.
