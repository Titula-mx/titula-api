# Cierre de un pagaré · versión 0.1

Un pagaré se cierra con el evento `titulo.cancelado` (ADR-091). Ese evento, no el dibujo, es lo que lo inutiliza: un PDF se puede copiar y siempre habrá copias sin sello. Lo de este documento hace visible el cierre y permite comprobarlo sin Titula.

## Clases

| Clase | Motivo | Sello | Se devuelve al suscriptor |
|---|---|---|---|
| `pagado` | `pago_total` | PAGADO, verde, con el día en que se liquidó, según quien lo tiene (ADR-150), y el importe | Sí |
| `sustituido` | `sustitucion` | SUSTITUIDO, azul tinta, con el folio nuevo abreviado o, si se cambió por varios (ADR-151), cuántos son | Sí |
| `cancelado` | `acuerdo_partes`, `resolucion_judicial` | CANCELADO, azul tinta, con el motivo | No |

Una resolución judicial puede cancelar un título extraviado sin extinguir la deuda. Por eso esa clase no dice que esté pagado ni se le entrega al suscriptor.

## Huella de cierre

Es el SHA-256, en JCS (RFC 8785), de este objeto:

```json
{
  "formato": "titula.cierre/0.1",
  "folio": "TT-…",
  "hash_titulo": { "alg": "sha-256", "valor": "…" },
  "evento_cancelacion": { "alg": "sha-256", "valor": "…" }
}
```

`evento_cancelacion` es el `hash` del evento `titulo.cancelado`. La huella del título no cambia nunca. La de cierre sale de ella y del hecho que lo cerró, y con ella se dibuja el sello (`huella-visual.md`, versión 1). Existe desde que el título se cancela, tenga o no PDF sellado.

Es pública por folio: el evento lleva un identificador al azar, así que no sirve para confirmar una suposición sobre los datos del título.

## PDF sellado

- Es una revisión nueva del PDF vigente. El archivo anterior queda completo al principio y sus firmas siguen válidas.
- La revisión agrega una firma visible en la primera página, en el campo `sello-de-cierre`, con un certificado del propio registro. No es la firma de una parte: al validar, viene marcada con `sello_de_cierre: true`.
- Cubre la página con blanco al 45 % para que se note que el pagaré ya no circula. El texto sigue legible y completo en la revisión anterior.
- Pasa a ser la versión vigente (`hash_pdf_vigente`) y lleva su constancia NOM-151, que en el sandbox siempre es simulada.
- No se agregan hojas: los lectores de PDF marcarían las firmas como alteradas. Por eso la constancia de cierre es otro archivo.

## Constancia de cierre

PDF/A-3b firmado con el mismo certificado. Trae los datos del cierre a la vista y adjuntos en `constancia.json`, con lo necesario para recalcular la huella de cierre.

## Cuándo se sella

Después de cancelar, en otra transacción. Si el sello falla, la cancelación queda en firme y el sello se reintenta al pedir el PDF y una vez al día. El evento `titulo.sellado` es el único que puede seguir a `titulo.cancelado`, junto con su `constancia.emitida`.
