# titula-verificar

Comprueba un expediente de Titula sin conectarse a Titula. Es el argumento de fondo del registro: no tienes que creernos.

## Qué comprueba

1. **La cadena de eventos.** Cada evento, canonicalizado con JCS (RFC 8785) sin su campo `hash`, da su SHA-256, y cada uno apunta al anterior. Si alguien alteró, quitó o reordenó un evento, falla.
2. **Las pruebas de inclusión.** El camino de Merkle de cada evento anclado llega a la raíz de su lote, y el sello de tiempo RFC 3161 cubre la cabecera del lote y es de una autoridad de confianza.
3. **El PDF vigente.** Su huella es la que el registro calcula a partir de los eventos, con la misma regla que usa Titula.

Las firmas dentro del PDF se validan aparte, con un validador PAdES, por ejemplo el validador DSS de la Comisión Europea, usando las raíces del archivo 5 del expediente. El anclaje en cadena pública (`.ots`) se revisa con un cliente de OpenTimestamps.

`canon.py`, `cadena.py`, `anclaje.py` y `estado.py` son copias exactas de los módulos del registro; su huella está en `MANIFIESTO.json`.

## Uso

```
pip install ./verificador
titula-verificar "expediente TT-....zip"
titula-verificar "expediente TT-....zip" --raices mis-raices.pem
```

Sin `--raices` usa las raíces del propio expediente y lo dice en el resultado. Para una verificación independiente, compara esas raíces con las que publica cada autoridad, o pásalas tú.

Sale con 0 si el expediente pasa y con 1 si no.
