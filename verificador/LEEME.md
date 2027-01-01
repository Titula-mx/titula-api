# titula-verificar

Comprueba un expediente de Titula sin conectarse a Titula. Es el argumento de fondo del registro: no tienes que creernos.

## Qué comprueba

1. **La cadena de eventos.** Cada evento, canonicalizado con JCS (RFC 8785) sin su campo `hash`, da su SHA-256, y cada uno apunta al anterior. Si alguien alteró, quitó o reordenó un evento, falla.
2. **Las pruebas de inclusión.** El camino de Merkle de cada evento llega a la raíz de su lote, y el sello de tiempo RFC 3161 cubre la cabecera del lote y es de una autoridad de confianza. Cada prueba tiene que ser de un evento de esta cadena, y ningún evento se queda sin la suya: rehacer la cadena completa no sirve, porque el tercero nunca selló esa.
3. **El PDF vigente.** Su huella es la que el registro calcula a partir de los eventos, con la misma regla que usa Titula.
4. **Los documentos.** Cada constancia y cada documento que los eventos citan viene en el expediente con esa huella, y no viene ninguno que nadie cita.

## Qué no comprueba

- **Lo que pasó después.** Un expediente prueba hasta su último evento. Quien ya endosó puede enseñar el de antes, y nada en el archivo lo delata. El resultado dice hasta qué evento, de qué día y cuándo se selló; lo posterior sólo lo sabe el registro: consulta el folio en titula.mx/verificar.
- **Las firmas dentro del PDF.** Se validan aparte, con un validador PAdES, por ejemplo el validador DSS de la Comisión Europea, usando las raíces del archivo 5 del expediente.
- **El anclaje en cadena pública** (`.ots`): se revisa con un cliente de OpenTimestamps.

`canon.py`, `cadena.py`, `anclaje.py` y `estado.py` son copias exactas de los módulos del registro; su huella está en `MANIFIESTO.json`.

## Uso

```
pip install ./verificador
titula-verificar "expediente TT-....zip"
titula-verificar "expediente TT-....zip" --raices mis-raices.pem
```

Sin `--raices` usa las raíces del propio expediente y lo avisa. Para una verificación independiente, compara esas raíces con las que publica cada autoridad, o pásalas tú.

| Sale con | `resultado` | Qué quiere decir |
| --- | --- | --- |
| 0 | `integro` | Todo cuadra y todo tiene fecha de un tercero. |
| 2 | `incompleto` | Nada se contradice, pero falta algo: un evento que el tercero todavía no sella (se sellan cada pocos minutos), un documento que no viene, o uno que ningún evento cita. |
| 1 | `no_pasa` | Algo no cuadra. No confíes en él. |
