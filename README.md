# API de Titula

Titula es el registro donde nacen, circulan y se cobran los títulos de crédito electrónicos en México, empezando por el pagaré: emisión, firma con e.firma, aval, endosos dentro del título, pagos, cancelación, constancia NOM-151 y consulta judicial.

Este repositorio es el contrato público de la API: la especificación, la guía para integrar tu sistema y el cliente oficial. Se genera desde el repositorio interno de Titula; no se edita a mano. `MANIFIESTO.json` dice de qué versión salió y trae la huella SHA-256 de cada archivo.

> **Versión 0.x.** La API todavía puede cambiar sin aviso. A partir de la 1.0, los cambios incompatibles sólo llegarán en una versión mayor nueva, con aviso previo.

## Qué hay aquí

| Archivo | Qué es |
| --- | --- |
| `spec/openapi.yaml` | El contrato de la API (OpenAPI 3.1). Si algo de este repositorio no coincide con él, vale la especificación. |
| `spec/schemas/` | Esquemas JSON del pagaré, del evento del registro y del lote de anclaje. |
| `spec/eventos.md` | El registro de solo agregar: cada evento, la cadena de huellas, el anclaje y las pruebas de inclusión. |
| `spec/firma.md` | Cómo firma una persona: su llave nunca sale de su dispositivo. |
| `spec/ejemplos/` | Un pagaré, una cadena de eventos y una prueba de inclusión de ejemplo. |
| `spec/decisiones.md` | Las decisiones de diseño que la especificación cita (ADR). |
| `clientes/GUIA.md` | Guía para desarrolladores: autenticación, reglas, ciclo de vida del pagaré, avisos y paso a producción. |
| `clientes/js/` | Cliente oficial en JavaScript: un solo archivo sin dependencias, para Node, Deno, Cloudflare Workers y navegadores. |
| `verificador/` | `titula-verificar`: comprueba un expediente sin depender de Titula (cadena de eventos, pruebas de inclusión, sellos de tiempo y PDF vigente). Usa el mismo código que el registro. |

## Cómo empezar

1. Lee `clientes/GUIA.md`, sección 1.
2. Pide acceso al sandbox escribiendo a federico@titula.mx. El sandbox no tiene efecto legal y no admite datos reales.
3. Usa el cliente oficial o genera uno desde `spec/openapi.yaml`.

## Principios que no cambian

- **La API nunca firma por nadie.** El firmante firma con su e.firma en su propio dispositivo; ninguna ruta recibe una llave privada ni una contraseña.
- **El registro es de solo agregar.** Un título no se edita: cada acto es un evento nuevo, encadenado por huellas y anclado con sello de tiempo.
- **Toda operación que crea o mueve un título exige `Idempotency-Key`.**
- **Montos como texto decimal**, fechas ISO 8601 y nombres de campos en español.
- **Verificable sin Titula.** El expediente de cada título trae lo necesario para comprobarlo de forma independiente.

## Licencias

- **Código** (`clientes/js/titula.mjs`, `herramientas/`, `verificador/`, `.github/`): Apache 2.0, archivo `LICENSE`.
- **Especificación y documentación** (`spec/`, la guía, los `LEEME` y este README): CC BY 4.0, archivo `LICENSE-especificacion`. Puedes usarlas, copiarlas y construir sobre ellas citando a Titula.
- Ninguna licencia otorga derechos sobre la marca «Titula».
