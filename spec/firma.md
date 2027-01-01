# Titula · Protocolo de firma en el dispositivo, v0.1

El firmante abre la liga de un solo uso (`/firma/abrir#<secreto>`) que entrega `POST /v1/titulos/{folio}/sesiones-firma`. Esa página manda el secreto una vez, en el cuerpo, y recibe una galleta que sólo sirve para esa sesión; de ahí en adelante la dirección es `/firma/{id}`, con el id de la sesión, que no abre nada por sí solo (ADR-139). Donde aquí dice `{token}` va ese id. Todo ocurre en esa página, servida por Titula.

| Paso | Dónde | Qué viaja |
|---|---|---|
| 0. Si la sesión pide verificar identidad (ADR-019), la persona lee para qué se usan su INE y su rostro y lo autoriza (ADR-176). `POST /firma/{token}/identidad` lleva la huella de ese texto y abre la sesión del proveedor y el firmante va a su página (INE, prueba de vida); al volver, Titula consulta el resultado al proveedor | navegador ↔ proveedor; Titula ↔ proveedor | fotos y video sólo al proveedor; a Titula, el resultado y el reporte del proveedor, que puede traer la imagen de la INE y del rostro y se guarda cifrado (ADR-140) |
| 1. El firmante elige su .cer y su .key y escribe la contraseña | navegador | nada |
| 2. Se descifra la llave (PKCS#8 cifrado) y se comprueba que corresponda al certificado | navegador | nada |
| 3. `POST /firma/{token}/preparar` con el .cer | navegador → Titula | certificado público |
| 4. Titula comprueba la identidad (RFC/CURP contra el título), prepara el PDF y calcula los atributos firmados de PAdES | Titula | — |
| 5. Respuesta: `{datos_a_firmar (base64, DER), algoritmo: "RSASSA-PKCS1-v1_5/SHA-256"}` | Titula → navegador | atributos a firmar |
| 6. El navegador firma SHA-256(datos_a_firmar) con la llave | navegador | nada |
| 7. `POST /firma/{token}/completar` con `{firma (base64), acepto: true}` | navegador → Titula | valor de la firma |
| 8. Titula verifica el valor, incrusta la firma con sello de tiempo, valida el PDF y registra `firma.registrada` (`firma_en_dispositivo: true`) | Titula | — |
| 9. Respuesta: `{folio, estado, firmas_pendientes, hash_pdf_vigente, por_firmar, cambio}`. Si la liga firma varios pagarés (un cambio, ADR-151), `por_firmar` dice cuántos le faltan y el navegador repite los pasos 3 a 8 con la misma llave ya abierta, uno por uno; la liga se da por usada con el último. Con `hash_pdf_vigente`, la página dibuja en el navegador la huella visual de la versión que acaba de crear la firma (ADR-049) | Titula → navegador | — |
| 10. Si la sesión pidió verificar identidad, `GET /firma/{token}/constancia-identidad` entrega la constancia de verificación de esa firma, durante 24 horas (ADR-053) | Titula → navegador | la constancia en PDF |

## Reglas
- No existe una ruta del servidor que reciba una llave privada ni una contraseña.
- Con verificación de identidad pedida, `preparar` y `completar` responden 409 mientras no esté `verificada`. El aviso del proveedor no es fuente de verdad: sólo dispara la consulta del resultado.
- La preparación queda ligada a la versión del documento. Si cambió antes de completar, la respuesta es 409 y se vuelve a preparar.
- La liga es de un solo uso. Si dos solicitudes intentan completar a la vez, sólo una se registra.
- La página prohíbe scripts externos y `eval` (CSP), y carga sus scripts con integridad (SRI).
- La página revisa el .cer en el navegador sólo para avisar (titular, RFC o CURP, vigencia). La comprobación que vale es la del servidor en el paso 4.

## Continuar en una computadora (ADR-048)
| Paso | Dónde | Qué viaja |
|---|---|---|
| 1. La computadora abre `/continuar` y crea un par RSA-OAEP en la pestaña | navegador de la computadora | nada |
| 2. `POST /continuar` con la llave pública | computadora → Titula | llave pública |
| 3. Respuesta: `{id, codigo (8 dígitos), secreto, expira_en}`; la computadora muestra el código | Titula → computadora | — |
| 4. En el celular, `POST /firma/{token}/continuar` con `{codigo}` | celular → Titula | el código |
| 5. Titula cifra la liga con la llave pública y guarda sólo el cifrado | Titula | — |
| 6. `POST /continuar/{id}` con `{secreto}` devuelve una vez `{estado: "confirmada", cifrado}` | Titula → computadora | la liga cifrada |
| 7. La pestaña descifra la liga y la abre | navegador de la computadora | nada |

- Titula no guarda la liga en claro. El código vence a los 10 minutos y sirve una vez; el cifrado se borra al recogerlo.

## Un lote de endosos (ADR-123)
La liga `/firma-lote/abrir#<secreto>` la entrega `POST /v1/endosos-por-lote/{lote_id}/sesiones-firma`. La llave se abre una vez y se usa en el navegador para cada pagaré.

| Paso | Dónde | Qué viaja |
|---|---|---|
| 1. El firmante lee la lista, elige su .cer y su .key y escribe la contraseña | navegador | nada |
| 2. `GET /firma-lote/{token}/avance` dice qué renglones ya están firmados, por si la página se cerró | Titula → navegador | números de renglón |
| 3. `POST /firma-lote/{token}/preparar` con el .cer y hasta 10 renglones | navegador → Titula | certificado público |
| 4. Titula comprueba cada título y a quien firma, prepara cada PDF con su recuadro y devuelve `{datos: [{renglon, datos_a_firmar}]}` | Titula → navegador | atributos a firmar |
| 5. El navegador firma cada uno con la llave | navegador | nada |
| 6. `POST /firma-lote/{token}/completar` con `{firmas: [{renglon, firma}], acepto: true}`. Titula verifica, sella y pide la constancia de cada uno, y lo deja en la mesa de trabajo. Ningún título cambia | navegador → Titula | valores de firma |
| 7. Con todos los renglones, lo mismo con el renglón 0, que es el acta del lote | ambos | — |
| 8. `POST /firma-lote/{token}/cerrar` registra todos los endosos en una sola transacción, o ninguno | navegador → Titula | — |

- El navegador puede mandar varios grupos a la vez. Si uno falla, los demás no se pierden.
- Todas las piezas las firma el mismo certificado y el mismo día. Si cambia el día, se vuelve a firmar.
- `GET /firma-lote/{token}/documento/{renglon}` entrega el pagaré que se va a endosar.

## Con una e.firma de prueba, sólo en el sandbox (ADR-126)
Cambian los pasos 1 y 2, en `/firma/{token}` y en `/firma-lote/{token}`. Lo demás es igual.

| Paso | Dónde | Qué viaja |
|---|---|---|
| 1. El firmante toca «Firmar con una e.firma de prueba» y la página crea un par RSA de 2048 bits que no se puede exportar | navegador | nada |
| 2. `POST /firma/{token}/certificado-prueba` con `{llave_publica (base64, SPKI)}` | navegador → Titula | llave pública |
| 3. Respuesta: `{certificado (base64, DER)}`, de una hora y a nombre del firmante de esa liga | Titula → navegador | certificado público |

- En producción la ruta responde 404 y la página no trae el botón.
