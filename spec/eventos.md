# Titula · Registro de eventos, formato 0.1

El registro es la fuente de verdad. Un título no se edita: se le agregan eventos. Su estado actual (vigente, quién es el tenedor, cuánto se ha pagado) se calcula a partir de ellos.

## 1. Ciclo de vida

```
            titulo.creado
                 │
                 ▼
            ┌─────────┐   sin firmas a tiempo / el emisor lo retira
            │BORRADOR │ ─────────────────────────────► titulo.anulado (fin)
            └─────────┘
                 │ firma.registrada (una por cada suscriptor y aval pactado)
                 ▼
          titulo.emitido  ◄── todas las firmas + constancia NOM-151 del PDF firmado
                 │
                 ▼
            ┌─────────┐ ◄── aval.registrado · endoso.registrado · pago.registrado (parcial)
            │ VIGENTE │       constancia.emitida · sello.renovado
            └─────────┘
                 │ pago.registrado que cubre el total
                 ▼
           titulo.pagado
                 │ el tenedor cancela (o resolución judicial)
                 ▼
          titulo.cancelado (fin)
```

"Vencido" no es un evento: es un estado calculado (fecha de vencimiento pasada y saldo pendiente).

## 2. Tipos de evento y su campo `datos`

| Tipo | Quién lo provoca | `datos` mínimos | Notas |
|---|---|---|---|
| `titulo.creado` | emisor | `titulo` (objeto completo según `titulo-pagare.schema.json`), `hash_titulo` | Secuencia 1. El hash del título fija su contenido antes de cualquier firma. |
| `titulo.anulado` | emisor o Titula | `motivo` (`expirado`, `retirado_por_emisor`, `error_de_captura`) | Sólo en borrador. Un título emitido nunca se anula: se cancela. |
| `firma.registrada` | firmante | `rol` (`suscriptor`, `aval`, `endosante`), `firmante_id`, `nivel_firma`, `certificado` (número de serie, emisor, vigencia, identidad), `hash_documento_firmado`, `firma_en_dispositivo`, `nivel_pades` (`B-T`, o `B-LTA` cuando hay datos de revocación incrustados y sello de documento); en operaciones posteriores, también `operacion_id` | Evidencias: `firma_pades`, `sello_tiempo`, `verificacion_identidad`, `constancia_verificacion`. Si la sesión pidió verificar la identidad (ADR-019), `datos.verificacion_identidad` resume el resultado: proveedor, id de la sesión del proveedor, resultado, coincidencia facial, umbrales, Lista Nominal, RENAPO, que la CURP confirmada es la del título, la huella del reporte del proveedor y la huella de la constancia de verificación (`hash_constancia_verificacion`, ADR-025). No lleva fotos, video ni datos personales que no estén ya en el título; la evidencia `verificacion_identidad` es la huella JCS de ese resumen y `constancia_verificacion` la del PDF de la constancia. Su `constancia.emitida` con `objeto: "verificacion_identidad"` va justo después en la emisión, y después del `aval.registrado` o `endoso.registrado` en operaciones posteriores. En emisión firma el PDF del título; en avales y endosos posteriores firma el espacio del acto dentro del PDF del título (ADR-026) o, si el título no tiene espacio, la constancia de la operación. |
| `titulo.emitido` | Titula | `tenedor` (= beneficiario), `hash_pdf` | Sólo cuando están todas las firmas pactadas. Desde aquí el título circula. |
| `aval.registrado` | Titula | `operacion_id`, `avalista`, `avalado`, `importe` opcional; dentro del título (ADR-026): `en_titulo: true`, `espacio` y `hash_documento`; si no hay espacio: `hash_constancia` | Aval posterior a la emisión. Va justo después del `firma.registrada` (rol `aval`) del avalista. Dentro del título, ese `firma.registrada` firma el espacio del PDF del título y lo sigue la `constancia.emitida` NOM-151 de la nueva versión; sin espacio, firma la constancia de aval. |
| `endoso.registrado` | Titula | `operacion_id`, `clase` (`propiedad`, `procuracion`, `garantia`), `endosante`, `endosatario`, `sin_responsabilidad`, `lugar`, `endosatario_cliente_id` (o null), `posterior_al_vencimiento`; dentro del título (ADR-026): `en_titulo: true`, `espacio` y `hash_documento`; si no hay espacio: `hash_constancia` | Va justo después del `firma.registrada` (rol `endosante`), que firma el espacio del PDF del título (y lo sigue la `constancia.emitida` NOM-151 de la nueva versión) o, sin espacio, la constancia de endoso. En propiedad cambia el tenedor y, si hay `endosatario_cliente_id`, el control por API. No se admite endoso en blanco ni al portador [por validar con el despacho]. |
| `pago.registrado` | tenedor, procurador o emisor original | `importe`, `fecha_valor`, `medio` (`spei`, `otro`), `clave_rastreo`, `saldo_despues`, `cep` (resultado de la validación) | Evidencia `comprobante_pago_cep` cuando es SPEI. Los pagos parciales se anotan; el tenedor no puede rechazarlos. Un pago mayor al saldo o con una clave de rastreo ya usada se rechaza. |
| `titulo.pagado` | Titula | `fecha`, `total_pagado` | Se genera solo cuando el saldo llega a cero. |
| `titulo.cancelado` | tenedor o Titula | `motivo` (`pago_total`, `resolucion_judicial`, `acuerdo_partes`), `referencia` | Fin del título. El verificador lo muestra como cancelado para siempre. |
| `constancia.emitida` | PSC | `tipo` (`nom151`), `objeto` (`titulo` o `verificacion_identidad`), `folio_psc`, `hash_objeto`, `hash_constancia`, `fecha_constancia`, `politica`, `emitida_por`, `proveedor`, `referencia_proveedor`, `simulada`; con `objeto: verificacion_identidad`, también `firmante_id` | Una por cada documento firmado o cambio de estado relevante: la del PDF firmado al emitir (ADR-020), la de cada versión del título con un aval o endoso firmado en su hoja (ADR-026) y la de cada constancia de verificación de identidad (ADR-025). Un evento sin `objeto` es del título. La constancia (ASN.1 de NOM-151 con un sello RFC 3161 dentro) se guarda como documento y va en el expediente. Evidencia: `constancia_nom151`. |
| `sello.renovado` | Titula | `algoritmo_anterior`, `algoritmo_nuevo`, `hash_objeto` | Resellado de largo plazo antes de que caduquen certificados o algoritmos. |

## 2 bis. Constancias y control por API

- **Constancias.** Un aval o un endoso posterior a la emisión no modifica el PDF del título, porque eso invalidaría las firmas que ya tiene. Se firma una constancia propia (PDF/A-3b) que identifica el folio y la huella del PDF vigente del título. El expediente reúne el título y todas sus constancias.
- **Control por API.** Cada título lo opera el cliente de Titula que representa a su tenedor. Al principio es el emisor. Con un endoso en propiedad, el control pasa al `endosatario_cliente_id`, o a nadie si el endosatario no es cliente.
  - El emisor original conserva la lectura y el registro de pagos, como administrador del crédito.
  - El procurador puede registrar pagos.
  - El acreedor prendario puede leer.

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

## 5. Lo que el verificador público muestra por folio

Estado (borrador, vigente, pagado, cancelado), fecha de emisión, si la cadena de eventos está íntegra y la fecha del último anclaje. **Nada más**: ni importe, ni nombres, ni tenedor. El detalle sólo lo ve quien tiene permiso del emisor o del tenedor.

## 6. Pendientes para la revisión legal

- Endoso en blanco y al portador: se proponen fuera del formato 0.1.
- Endosos y avales posteriores dentro del PDF del título (ADR-026, aceptada; plantilla v2 en el sandbox): texto de la hoja «Endosos y avales» y de cada recuadro, cuántos espacios reservar (hoy 8) y qué pasa cuando se agotan (hoy, constancia aparte).
- Cancelación por resolución judicial: qué documento la acredita y quién la registra.
- Series de pagarés con cláusula de vencimiento anticipado: texto de la plantilla.
- Lugar de suscripción en firma remota: si basta la declaración del suscriptor.
