# Titula · Registro de eventos, formato 0.1

El registro es la fuente de verdad. Un título no se edita: se le agregan eventos. Su estado actual (vigente, quién es el tenedor, cuánto se ha pagado) se calcula a partir de ellos.

## 1. Ciclo de vida

```
            titulo.creado
                 │
                 ▼
            ┌─────────┐   sin firmas a tiempo / el emisor lo retira
            │BORRADOR │ ─────────────────────────────► titulo.anulado (fin)
            └─────────┘ ◄── titulo.fechado (sólo antes de la primera firma)
                 │ firma.registrada (una por cada suscriptor y aval pactado)
                 ▼
          titulo.emitido  ◄── todas las firmas + constancia NOM-151 del PDF firmado
                 │
                 ▼
            ┌─────────┐ ◄── aval.registrado · endoso.registrado · pago.registrado (parcial)
            │ VIGENTE │       garantia.liberada · procuracion.cancelada · constancia.emitida · sello.renovado · vigencia.confirmada
            └─────────┘
                 │ pago.registrado que deja el capital en cero
                 ▼
           titulo.pagado
                 │ el tenedor cancela (o resolución judicial)
                 ▼
          titulo.cancelado (fin) ──▶ titulo.sellado
```

"Vencido" no es un evento: es un estado calculado (fecha de vencimiento pasada y saldo pendiente).

## 2. Tipos de evento y su campo `datos`

| Tipo | Quién lo provoca | `datos` mínimos | Notas |
|---|---|---|---|
| `titulo.creado` | emisor | `titulo` (objeto completo según `titulo-pagare.schema.json`), `hash_titulo`; si la organización tiene marca aprobada, `marca` (`version`, `nombre_comercial`, `color_acento`, `hash_logo`; ADR-051); `papel`, el que se enseña en pantalla (ADR-117); si se pidió, `expira_en`, hasta cuándo se puede firmar (ADR-119); si el cliente las mandó, `procedencias`: de dónde salieron los datos de cada persona (ruta, `fuente` `lectura` con su huella, su `origen` y, si llegó por liga, su `solicitud`, o `expediente_del_cliente`; ADR-057 y ADR-058); si las mandó, `representaciones`: la lectura confirmada de la escritura y la boleta de cada empresa que firma (ruta del `firmante`, `lectura`, `hash_lectura`, `documentos`, `confirmada_en`; ADR-112) y, si se revisó el folio de la empresa, `folio` (`revision`, `hash_revision`; ADR-116) | Secuencia 1. El hash del título fija su contenido antes de cualquier firma; si se firma otro día, lo sustituye el de `titulo.fechado`. La marca con que se emitió queda fija igual: si el emisor la cambia después, el título no cambia. |
| `titulo.fechado` | Titula | `titulo` (el objeto completo, igual al anterior salvo `fecha_suscripcion`), `hash_titulo`, `hash_pdf`, `fecha_anterior` | ADR-118. Quien va a firmar abrió su liga otro día y nadie ha firmado: el pagaré toma la fecha de ese día. Puede haber varios, uno por día como máximo, y ninguno después de una `firma.registrada`. Desde aquí valen este título, su huella y su PDF; el folio, la marca, el papel, las procedencias y las representaciones siguen siendo los de `titulo.creado`. Mientras el despacho no lo apruebe, no existe en producción. |
| `titulo.anulado` | emisor o Titula | `motivo` (`expirado`, `retirado_por_emisor`, `error_de_captura`; `cambio_sin_efecto`, si se retiró el cambio del que era parte, ADR-151) | `expirado` lo registra Titula cuando pasa el `expira_en` del borrador (ADR-119). Sólo en borrador. Un título emitido nunca se anula: se cancela. |
| `firma.registrada` | firmante | `rol` (`suscriptor`, `aval`, `endosante`, `acreedor_prendario`), `firmante_id`, `nivel_firma` (el nivel con que firmó: en una plantilla A1 puede ser `A1`, con el certificado emitido para la sesión, o `A2`, con su e.firma), `certificado` (número de serie, emisor, vigencia, identidad), con `A1` también `certificado_de_sesion` (proveedor, id de la emisión, política, si es simulado y la huella de la solicitud PKCS#10), `hash_documento_firmado`, `firma_en_dispositivo`, `nivel_pades` (`B-T`, o `B-LTA` cuando va incrustada la revocación de quien firma y la de quien sella el tiempo), `vigencia_certificado` (ADR-105: `estado` (`vigente`, `por_confirmar` o `no_aplica`), `fuente`, `consultada_en`, `producida_en`, `motivo` y `hash_respuesta`); en operaciones posteriores, también `operacion_id` y, si firma una empresa y se dijo quién lo hace por ella, `representante` con su `nombre` (ADR-133; en las firmas de la emisión ya está en el título); del suscriptor, `declara_lugar` (el lugar de suscripción que declaró al firmar, ADR-042) y `sesion_tecnica` (huella con sal del registro aparte de la dirección IP y el navegador de la sesión); si firma por una persona moral, `declara_facultades` (el texto con que declaró que sus facultades siguen vigentes, ADR-115) | Evidencias: `firma_pades`, `sello_tiempo`, `respuesta_ocsp` (la respuesta firmada del SAT, ADR-105), `verificacion_identidad`, `constancia_verificacion` y, con `A1`, `solicitud_certificado` (huella de la solicitud del certificado). En una plantilla A1 la verificación de identidad siempre se pide, firme con el certificado de la sesión o con su e.firma. Si la sesión pidió verificar la identidad (ADR-019), `datos.verificacion_identidad` resume el resultado: proveedor, id de la sesión del proveedor, resultado, coincidencia facial, umbrales, Lista Nominal, RENAPO, que la CURP confirmada es la del título, la huella del reporte del proveedor y la huella de la constancia de verificación (`hash_constancia_verificacion`, ADR-025). No lleva fotos, video ni datos personales que no estén ya en el título; la evidencia `verificacion_identidad` es la huella JCS de ese resumen y `constancia_verificacion` la del PDF de la constancia. Su `constancia.emitida` con `objeto: "verificacion_identidad"` va justo después en la emisión, y después del `aval.registrado` o `endoso.registrado` en operaciones posteriores. Si el título cita una lectura en `representaciones`, `representacion` (`lectura`, `hash_constancia`) y la evidencia `constancia_representacion`, la huella del PDF de esa constancia (ADR-112); en un aval o endoso posterior lleva también los `documentos` leídos (ADR-114). En emisión firma el PDF del título; en avales y endosos posteriores firma el espacio del acto dentro del PDF del título (ADR-026) o, si el título no tiene espacio, la constancia de la operación. |
| `titulo.emitido` | Titula | `tenedor` (= beneficiario), `hash_pdf`; si nació de un cambio a la orden de alguien más, `tenedor_cliente_id` (la bóveda en la que nace; ADR-151) | Sólo cuando están todas las firmas pactadas. En un cambio, cuando están las de todos los nuevos y, si viene del papel, cuando el deudor confirmó que ya lo tiene. Desde aquí el título circula. |
| `aval.registrado` | Titula | `operacion_id`, `avalista`, `avalado`, `importe` opcional; dentro del título (ADR-026): `en_titulo: true`, `espacio` y `hash_documento`; si no hay espacio: `hash_constancia` | Aval posterior a la emisión. Va justo después del `firma.registrada` (rol `aval`) del avalista. Dentro del título, ese `firma.registrada` firma el espacio del PDF del título y lo sigue la `constancia.emitida` NOM-151 de la nueva versión; sin espacio, firma la constancia de aval. |
| `endoso.registrado` | Titula | `operacion_id`, `clase` (`propiedad`, `procuracion`, `garantia`), `endosante`, `endosatario`, `sin_responsabilidad`, `lugar`, `endosatario_cliente_id` (o null), `posterior_al_vencimiento`; si lo dio quien cobra por encargo, `procuracion_de` (el `operacion_id` del endoso con que cobra, ADR-124); si se endosó con otros en un solo acto, `lote` (`id`, `numero`, `renglon`, `total`, `hash_lista`; ADR-123); dentro del título (ADR-026): `en_titulo: true`, `espacio` y `hash_documento`; si no hay espacio: `hash_constancia` | Va justo después del `firma.registrada` (rol `endosante`) o, si con la misma firma termina otro encargo de cobro, después de su `procuracion.cancelada` (ADR-141). Esa firma va en el espacio del PDF del título (y lo sigue la `constancia.emitida` NOM-151 de la nueva versión) o, sin espacio, la constancia de endoso. En propiedad cambia el tenedor y, si hay `endosatario_cliente_id`, el control por API. No se admite endoso en blanco ni al portador [por validar con el despacho]. |
| `garantia.liberada` | Titula | `operacion_id`, `endoso_operacion_id` (el endoso en garantía que termina), `acreedor`, `propietario`, `motivo` (`pago` o `acuerdo`), `lugar`; en un lote, `lote` como en `endoso.registrado`; dentro del título: `en_titulo: true`, `espacio` y `hash_documento`, y `tachado: true` si se firmó encima del endoso que termina; si no, `hash_constancia` | ADR-124. Va justo después del `firma.registrada` (rol `acreedor_prendario`). El tenedor no cambia; el pagaré deja la bóveda de quien lo tenía en garantía y vuelve a admitir endosos. Con `tachado` no ocupa un espacio nuevo. |
| `procuracion.cancelada` | Titula | `operacion_id`, `endoso_operacion_id` (el endoso en procuración que termina), `cancela` (quien lo dio o el tenedor), `endosatario`, `termina` (los `operacion_id` de las procuraciones que salieron de ésa y terminan con ella), `lugar`; dentro del título: `en_titulo: true`, `tachado: true`, `espacio` y `hash_documento`; si no, `hash_constancia` | ADR-124, arts. 35 y 41 LGTOC. Va justo después del `firma.registrada` (rol `endosante`), que firma encima del endoso. Si en el mismo acto el cobro se le dio a alguien más (ADR-141), la firma es del endoso nuevo y abarca los dos espacios: este evento y el `endoso.registrado` que lo sigue llevan el mismo `operacion_id` y el mismo `hash_documento`; `espacio` es el del endoso que termina o, si éste está en constancia aparte, el del nuevo, sin `tachado`. En un lote, `lote` como en `endoso.registrado`. Desde aquí quien cobraba no puede ver, exhibir ni cobrar el título. Lo ya cobrado no cambia. |
| `aviso.recibido` | Titula | `aviso_id`, `firmante_id` (qué suscriptor lo recibió), `endoso_id` (el evento del endoso que se le avisó o, si nunca se ha endosado, el de `titulo.emitido`; ADR-135), `cuenta` (`banco` y `terminacion`), `hash_acuse`, `constancia` (`hash`, `fecha`, `emitida_por`, `simulada`) | ADR-125, art. 427 LGTOC. El deudor confirmó que sabe a quién pagarle. No cambia el estado, al tenedor ni la deuda. El acuse no va en el expediente: puede listar otros pagarés del mismo deudor; lo bajan quien mandó el aviso, quien los tiene y el deudor. |
| `pago.registrado` | tenedor, procurador o acreedor prendario (ADR-132) | `importe`, `fecha_valor`, `medio` (`spei`, `otro`), `clave_rastreo`, `saldo_despues`, `cep` (resultado de la validación); desde ADR-147, si quien registra lo dice, `a_capital` (lo que fue a la Suma Principal) y `reserva_intereses: true` (el capital quedó en cero y se deben intereses); desde ADR-134, en un SPEI, `cuenta` (`titular`, `banco` y `terminacion` de aquella a la que llegó) y, si el dinero lo recibió antes quien ya había endosado, `recibido_por`, `avisado_por` y `aviso_id` | Evidencia `comprobante_pago_cep` cuando es SPEI. Los pagos parciales se anotan; el tenedor no puede rechazarlos (art. 130 LGTOC). `actor.tipo` dice con qué carácter lo registró; antes de ADR-132 decía siempre `emisor`, y quién fue lo dice `actor.id`. Un pago que lleva a capital más de lo que falta (sin `a_capital`, cuenta completo), con una clave de rastreo ya usada, con fecha futura o anterior a la de suscripción se rechaza. |
| `titulo.pagado` | Titula | `fecha`, `total_pagado` | Se genera cuando el capital llega a cero, salvo que quien registra se reserve los intereses (ADR-147). |
| `cancelacion.solicitada` | tenedor o, por `pago_total`, procurador (ADR-150) | `motivo` (`resolucion_judicial`, `pago_total` o `acuerdo_partes`), `referencia` (expediente o convenio), `organo` (sólo judicial), `soporte` (huella y tipo de cada documento), `pagado_el` (sólo por pago total) | ADR-039 y ADR-070. También la abre el abono que deja el capital en cero, si lo anota quien cobra por encargo o si está encendida la doble aprobación (ADR-155). No cambia el estado del título, pero mientras esté pendiente no se admiten endosos ni avales posteriores. La resuelve otra persona: con revisión jurídica si es judicial, con el rol de cancelar si es por pago total o por acuerdo. |
| `titulo.cancelado` | tenedor o Titula | `motivo` (`pago_total`, `resolucion_judicial`, `acuerdo_partes`, `sustitucion`), `referencia`, `soporte` (huella y tipo de cada documento, ADR-038); por resolución judicial, también `organo`; si hubo solicitud, `solicitud_evento_id` y `comentario` (el de la revisión, o null); quien aprobó es el `actor` del evento (ADR-039, ADR-070); por pago total, `pagado_el` (ADR-150: qué día se liquidó, según quien lo dice); por sustitución, `solicitado_por` (el actor que pidió el que toma su lugar, ADR-155) y, en un cambio, `cambio` (`id` y `nuevos`: `folio`, `importe` y `a_la_orden_de` de cada uno; ADR-151) y `aprobado_por` si lo aprobó otra persona | Fin del título. El verificador lo muestra como cancelado para siempre. Con `sustitucion` lo registra Titula al emitirse el título que lo sustituye (ADR-040) y `referencia` es el folio nuevo. |
| `cancelacion.rechazada` | tenedor | `solicitud_evento_id`, `comentario` | ADR-039. La solicitud queda resuelta sin cancelar; el título vuelve a admitir endosos y avales. |
| `constancia.emitida` | PSC | `tipo` (`nom151`), `objeto` (`titulo` o `verificacion_identidad`), `folio_psc`, `hash_objeto`, `hash_constancia`, `fecha_constancia`, `politica`, `emitida_por`, `proveedor`, `referencia_proveedor`, `simulada`; con `objeto: verificacion_identidad`, también `firmante_id` | Una por cada documento firmado o cambio de estado relevante: la del PDF firmado al emitir (ADR-020), la de cada versión del título con un aval o endoso firmado en su hoja (ADR-026) y la de cada constancia de verificación de identidad (ADR-025). Un evento sin `objeto` es del título. La constancia (ASN.1 de NOM-151 con un sello RFC 3161 dentro) se guarda como documento y va en el expediente. Evidencia: `constancia_nom151`. |
| `sello.renovado` | Titula | `hash_objeto` (el PDF que se renovó), `hash_documento` (el mismo PDF con el sello nuevo), `algoritmo_anterior`, `algoritmo_nuevo`, `vencia` y `vence` (hasta cuándo protegía el sello anterior y protege el nuevo) | ADR-094. Se agrega un sello de tiempo antes de que caduque el anterior. No cambia el texto, las firmas ni el estado; el PDF nuevo pasa a ser el vigente y contiene completo al anterior. Su `constancia.emitida` va justo antes. Puede haber varios, también después de `titulo.cancelado`. Evidencia: `sello_tiempo`. |
| `titulo.sellado` | Titula | `clase` (`pagado`, `sustituido`, `cancelado`), `huella_cierre`, `evento_cancelacion` (hash del evento `titulo.cancelado`), `hash_documento_anterior`, `hash_documento` (el PDF sellado), `hash_constancia_cierre`, `certificado` (serie, emisor, huella y vigencia), `simulado` | ADR-091 y `cierre.md`. Sólo después de `titulo.cancelado` y una sola vez. No cambia el estado: el título ya estaba cancelado. Su `constancia.emitida` va justo antes. Evidencias: `firma_pades` y `constancia_cierre`. |
| `vigencia.confirmada` | Titula | `firmante_id`, `rol`, `hash_documento_firmado` (la firma de la que habla), `al_firmar` (`vigente` o `revocada`), `vigencia_certificado` (como en `firma.registrada`; con `revocada_en` si hoy está revocada) | ADR-105. Una sola vez por cada firma que quedó `por_confirmar`, cuando el SAT contesta. No cambia el estado del título ni su PDF. Evidencia: `respuesta_ocsp`. |

## 2 bis. Constancias y control por API

- **Actos dentro del título.** Desde ADR-026, un aval o un endoso posterior se firma en un espacio reservado de la hoja «Endosos y avales» del propio PDF del título, como una firma incremental que no invalida las anteriores. Cada versión recibe su constancia NOM-151. Sólo en títulos anteriores a la plantilla v9 (ADR-088), si no hay espacio libre se firma una constancia aparte (PDF/A-3b) que identifica el folio y la huella del PDF vigente.
- **Documentos de soporte.** El poder de cada representante y la evidencia de una cancelación se suben con `POST /v1/documentos` y se citan por su huella (ADR-038). El expediente los incluye.
- **Control por API.** Cada título lo opera el cliente de Titula que representa a su tenedor. Al principio es el emisor. Con un endoso en propiedad, el control pasa al `endosatario_cliente_id`, o a nadie si el endosatario no es cliente. Esa cuenta tiene siempre el RFC del endosatario (ADR-120). Desde ADR-121 un endoso en propiedad o en garantía sólo se admite si el endosatario tiene cuenta, así que «nadie» queda para los endosos anteriores. El PDF firmado, el expediente y la consulta judicial son de quien controla el título; el emisor que ya lo endosó sigue viendo el estado y los pagos.
  - El emisor que ya lo endosó conserva la lectura. No registra pagos ni pide avales (ADR-132). Si va a seguir cobrando, quien tiene el título se lo encarga con un endoso en procuración.
  - Si el tenedor no tiene cuenta (endosos anteriores a ADR-121), el original lo conserva el emisor, y con él el registro de pagos y los avales: si no, no los podría anotar nadie.
  - El procurador puede registrar pagos y endosar otra vez en procuración (ADR-124). Deja de poder con `procuracion.cancelada`.
  - El acreedor prendario puede leer, registrar pagos (art. 36 LGTOC, ADR-132) y liberar la garantía. Al liberarla le queda una copia simple.

## 3. Cadena de hashes

1. Cada evento se serializa con **JCS (RFC 8785)** sin el campo `hash`.
2. `hash` = SHA-256 de esos bytes, en hexadecimal minúsculas, con el algoritmo declarado (`{"alg":"sha-256","valor":"…"}`).
3. `hash_anterior` del evento *n* es el `hash` del evento *n−1* del **mismo título**. El evento 1 lleva `null`.
4. La base de datos impide actualizar o borrar filas; sólo inserta. Una secuencia con huecos o un hash que no cuadra es un incidente de seguridad.

Cualquiera con la cadena completa de un título puede recalcularla sin depender de Titula.

## 4. Anclaje público

La cadena de hashes prueba que nadie alteró la historia de un título *después* de entregarla. El anclaje prueba además **cuándo** existía cada evento, con evidencia que no depende de Titula (ADR-014).

### 4.1 Lotes

- Periódicamente (por ejemplo cada 10 minutos [Suposición: se calibra con volumen]) Titula cierra un **lote** con todos los eventos registrados desde el lote anterior, en el orden en que se registraron.
- Los lotes forman su propia bitácora global, de solo agregar, aparte de los eventos de cada título. No se cierran lotes vacíos.
- Cada evento entra a exactamente un lote.

### 4.2 Árbol de Merkle (RFC 9162 §2.1)

Las hojas son los 32 bytes del `hash.valor` de cada evento, en el orden del lote.

- Hash de hoja: `SHA-256(0x00 ‖ hoja)`.
- Hash de nodo: `SHA-256(0x01 ‖ izquierda ‖ derecha)`.
- Con *n* > 1 hojas, *k* es la mayor potencia de 2 menor que *n*. La raíz es el nodo de la raíz de las primeras *k* hojas y la raíz de las restantes. No se duplican hojas.

Los prefijos 0x00 y 0x01 impiden presentar un nodo interno como si fuera un evento.

### 4.3 Cabecera y huella del lote

La cabecera del lote (`schemas/lote.schema.json`) lleva su secuencia, la fecha de cierre, el ambiente, cuántos eventos tiene, la raíz del árbol y la huella de la cabecera anterior. Así los lotes forman su propia cadena: no se puede quitar un lote sin romperla.

La **huella** del lote es el SHA-256 de la cabecera serializada con JCS. Eso es lo que se ancla.

### 4.4 Anclajes de cada huella

| tipo | qué es | cuándo queda |
|---|---|---|
| `sello_tiempo_psc` | Sello de tiempo RFC 3161 del PSC sobre la huella. Es la constancia con valor bajo NOM-151. | Al cerrar el lote. |
| `cadena_publica` | La huella registrada en Bitcoin por medio de OpenTimestamps. | Primero queda pendiente. Se confirma cuando entra a un bloque, en horas. La confirmación es un anclaje nuevo; el pendiente no se modifica. |

En el sandbox los dos son de prueba: el sello lo da la TSA de pruebas y la red se llama `sandbox`. **No prueban nada frente a terceros.**

### 4.5 Prueba de inclusión

`GET /v1/titulos/{folio}/eventos/{evento_id}/prueba-inclusion` entrega:

- el hash del evento;
- la cabecera del lote;
- el índice del evento en el lote;
- el camino: los hashes hermanos desde la hoja hasta la raíz, cada uno con su lado;
- los anclajes, con la prueba de cada uno en base64 (el sello RFC 3161 en DER; el archivo `.ots`).

Responde 409 mientras el evento no esté en un lote con al menos un anclaje.

### 4.6 Cómo verifica un tercero

1. Recalcula el hash del evento (§3) y comprueba que es `evento_hash`.
2. Comprueba que los lados del camino son los que corresponden a `indice` y `tamano` (los que da recorrer el árbol de §4.2 desde la raíz hasta esa hoja). Así nadie presenta el evento en otra posición del lote.
3. Parte del hash de hoja. Por cada paso del camino, si el hermano está a la `izquierda` calcula `nodo(hermano, actual)`; si está a la `derecha`, `nodo(actual, hermano)`. El resultado debe ser `lote.raiz`.
4. Calcula la huella de la cabecera con JCS y SHA-256.
5. Comprueba cada anclaje contra esa huella:
   - el sello RFC 3161 debe cubrir la huella y estar firmado por la TSA del PSC;
   - el `.ots` se verifica con cualquier cliente de OpenTimestamps y un nodo de Bitcoin.
6. La fecha probada es la del sello o la del bloque. El evento existía a más tardar en esa fecha.

El verificador abierto `titula-verificar` (carpeta `verificador/` del repositorio público, ADR-034) hace los pasos 1 a 5 sobre un expediente completo sin conectarse a Titula, salvo el `.ots`, que se revisa con el cliente de OpenTimestamps; también recalcula la cadena de eventos y comprueba la huella del PDF vigente. El expediente de cada título incluye las pruebas de sus eventos anclados.

### 4.7 Renovación de los sellos (ADR-169)

El certificado de quien pone un sello vence. Una vez al año, los sellos RFC 3161 de los lotes que no estén en ninguna renovación se juntan en un árbol como el de §4.2 y la raíz se sella otra vez. Cada hoja es el SHA-256 del sello en DER. La primera hoja de una renovación es el sello de la renovación anterior, si la hay; siguen los sellos de los lotes, por secuencia.

La cabecera (`titula.renovacion/0.1`) lleva `numero`, `creada_en`, `ambiente`, `cantidad`, `arbol`, `raiz` y `anterior` (la huella de la cabecera anterior, o `null`). Su huella es el SHA-256 de la cabecera serializada con JCS, y es lo que se sella.

La prueba de inclusión trae `renovaciones`, de la primera que contiene el sello del lote a la última. Un tercero comprueba, además de §4.6:

1. La cabecera de cada una da su huella.
2. El camino lleva de la hoja a la raíz. En la primera, la hoja es el sello del lote; en las demás, el sello de la renovación anterior, en el índice 0.
3. El sello de la última es válido hoy. Va hacia atrás: el sello de cada una tiene que ser válido en la fecha del sello de la que le sigue, y el del lote, en la fecha del sello de la primera.

Si el sello del lote todavía vale hoy, basta §4.6.

## 5. Lo que el verificador público muestra por folio

Estado (borrador, vigente, pagado, cancelado), fecha de emisión, si la cadena de eventos está íntegra y la fecha del último anclaje. **Nada más**: ni importe, ni nombres, ni tenedor. El detalle sólo lo ve quien tiene permiso del emisor o del tenedor.

## 6. Pendientes para la revisión legal

- Endoso en blanco y al portador: se proponen fuera del formato 0.1.
- Endosos y avales posteriores dentro del PDF del título (ADR-026, aceptada; plantilla v2 en el sandbox): texto de la hoja «Endosos y avales» y de cada recuadro, cuántos espacios reservar (hoy 8) y qué pasa cuando se agotan (hoy, constancia aparte).
- Cancelación por resolución judicial: qué documento la acredita y quién la registra.
- Series de pagarés con cláusula de vencimiento anticipado: texto de la plantilla.
- Lugar de suscripción en firma remota: si basta la declaración del suscriptor.
