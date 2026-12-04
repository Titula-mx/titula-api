# Titula · Protocolo de firma en el dispositivo, v0.1

El firmante abre la liga de un solo uso (`/firma/{token}`) que entrega `POST /v1/titulos/{folio}/sesiones-firma`. Todo ocurre en esa página, servida por Titula.

| Paso | Dónde | Qué viaja |
|---|---|---|
| 0. Si la sesión pide verificar identidad (ADR-019): `POST /firma/{token}/identidad` abre la sesión del proveedor y el firmante va a su página (INE, prueba de vida); al volver, Titula consulta el resultado al proveedor | navegador ↔ proveedor; Titula ↔ proveedor | fotos y video sólo al proveedor; a Titula, el resultado |
| 1. El firmante elige su .cer y su .key y escribe la contraseña | navegador | nada |
| 2. Se descifra la llave (PKCS#8 cifrado) y se comprueba que corresponda al certificado | navegador | nada |
| 3. `POST /firma/{token}/preparar` con el .cer | navegador → Titula | certificado público |
| 4. Titula comprueba la identidad (RFC/CURP contra el título), prepara el PDF y calcula los atributos firmados de PAdES | Titula | — |
| 5. Respuesta: `{datos_a_firmar (base64, DER), algoritmo: "RSASSA-PKCS1-v1_5/SHA-256"}` | Titula → navegador | atributos a firmar |
| 6. El navegador firma SHA-256(datos_a_firmar) con la llave | navegador | nada |
| 7. `POST /firma/{token}/completar` con `{firma (base64), acepto: true}` | navegador → Titula | valor de la firma |
| 8. Titula verifica el valor, incrusta la firma con sello de tiempo, valida el PDF y registra `firma.registrada` (`firma_en_dispositivo: true`) | Titula | — |

## Reglas
- No existe una ruta del servidor que reciba una llave privada ni una contraseña.
- Con verificación de identidad pedida, `preparar` y `completar` responden 409 mientras no esté `verificada`. El aviso del proveedor no es fuente de verdad: sólo dispara la consulta del resultado.
- La preparación queda ligada a la versión del documento. Si cambió antes de completar, la respuesta es 409 y se vuelve a preparar.
- La liga es de un solo uso. Si dos solicitudes intentan completar a la vez, sólo una se registra.
- La página prohíbe scripts externos y `eval` (CSP), y carga sus dos scripts con integridad (SRI).
