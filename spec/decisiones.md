# Decisiones de diseño de la API de Titula

Resumen público de las decisiones (ADR) que cita la especificación. Cada una conserva su número interno.

## ADR-002 · El registro es de solo agregar
Un título no se edita. Cada acto es un evento encadenado al anterior por su huella, y el estado se calcula a partir de los eventos. Así se puede reconstruir cualquier momento pasado y probar que nadie alteró la historia.

## ADR-004 · Nombres en español
Rutas, campos y valores de la API están en español, como el derecho que implementan.

## ADR-005 · Canonicalización JCS y algoritmo declarado
Los eventos se canonicalizan con JCS (RFC 8785) y se resumen con SHA-256. Cada huella declara su algoritmo (`{"alg","valor"}`), para poder migrar a otro sin romper los títulos anteriores.

## ADR-008 · La API nunca firma por nadie
Ninguna operación firma en nombre de una persona. La API prepara el documento y registra la firma que la persona hizo con su propia llave.

## ADR-009 · Idempotencia obligatoria
Toda operación que crea o mueve un título exige `Idempotency-Key`. Repetir la llave con el mismo cuerpo devuelve la misma respuesta; con otro cuerpo, 409.

## ADR-012 · Firma diferida en el navegador
El firmante abre su e.firma (`.cer` y `.key`) en su navegador, en la página de firma de Titula. La llave privada y su contraseña nunca salen de su dispositivo: a Titula sólo llegan el certificado público y el valor de la firma. El código de esa página está fijado por huella.

## ADR-014 · Anclaje por lotes
Los eventos se agrupan en lotes, cada uno un árbol de Merkle (RFC 9162). La cabecera de cada lote lleva un sello de tiempo RFC 3161 y se ancla además en una cadena pública. Cualquier evento puede pedir su prueba de inclusión, que también viene en el expediente.

## ADR-015 · OAuth 2.0: Titula valida tokens, no los emite
Los clientes piden tokens de acceso (JWT, RFC 9068) al servidor de autorización de Titula con su llave de usuario de servicio (`private_key_jwt`). La API valida firma, emisor, audiencia, vigencia y alcances en cada petición.

## ADR-017 · Entrega de avisos
Cada aviso se entrega al menos una vez, en el orden en que se registraron los eventos, firmado con HMAC (`Titula-Firma`). El receptor deduplica por `Titula-Aviso-Id` y ordena por la secuencia del evento. Sólo un 2xx cuenta como entregado; los reintentos duran hasta 4 días y después el aviso se recupera con `GET /v1/avisos` durante 30 días.

## ADR-019 · Verificación de identidad del firmante
Quien pide la sesión de firma puede exigir verificar la identidad del firmante (`verificar_identidad`): INE, prueba de vida y cotejo contra Lista Nominal y RENAPO, con un proveedor especializado. Sin verificación aprobada no se puede firmar. Titula guarda el resultado, no las imágenes.

## ADR-020 · Constancia NOM-151 del título
Al emitirse, el PDF con todas las firmas recibe una constancia de conservación NOM-151 de un prestador de servicios de certificación acreditado. Al prestador sólo viaja la huella del documento, ningún dato personal.

## ADR-021 · Regreso del firmante al sistema del emisor
`url_retorno` sólo acepta orígenes `https` registrados para cada cliente de API. Sin esa lista, la página de firma sería una redirección abierta.

## ADR-022 · Cliente oficial en JavaScript
Un solo archivo sin dependencias (`clientes/js/titula.mjs`) que impone las reglas de la API antes de llamar: tokens, idempotencia, montos como texto, reintentos seguros y validación de avisos. Sus operaciones salen de la especificación, y una prueba falla si se separan.

## ADR-023 · Listar títulos
`GET /v1/titulos` lista los títulos que creó el emisor del token, en orden de creación y con cursor.

## ADR-024 · Dominios
- `api.titula.mx`: la API de producción.
- `sandbox.api.titula.mx`: la API del sandbox.
- `auth.titula.mx`: el servidor de autorización.

## ADR-025 · Constancia de verificación de identidad
Cada firma con identidad verificada produce un documento propio (PDF/A-3 con su JSON) que dice qué se verificó, con qué resultado y contra qué firma. Ese documento también recibe su constancia NOM-151.

## ADR-026 · Endosos y avales dentro del título
Los endosos y avales posteriores se firman dentro del propio PDF del título, en espacios reservados para ello, como pide el artículo 29 de la LGTOC. Cada nueva versión del título recibe su constancia NOM-151.

## ADR-027 · Consulta judicial
Una parte del título puede habilitar un código de consulta judicial (`TJ-XXXX-XXXX-XXXX-XXXX-XXXX`). Con él, un juzgado consulta sin cuenta la existencia, circulación e integridad del título y descarga su expediente (artículos 47 y 54 de la LGTOC). Cada acceso queda registrado.

## ADR-032 · Personas en la consola
Las personas entran a la consola de Titula con su propia cuenta. Actúan por la organización a la que pertenecen y sólo con los roles que esa organización les dio. Cada evento registra qué persona actuó. Anular, cancelar y administrar avisos exigen haber entrado hace poco con un factor fuerte (RFC 9470).

## ADR-033 · Verificación pública desde el navegador
Las rutas de verificación pública responden a sitios autorizados desde el navegador del visitante, sin credenciales: el PDF que se verifica va directo a Titula.

## ADR-034 · Este repositorio
Este repositorio se genera desde el repositorio interno de Titula y no se edita a mano. `MANIFIESTO.json` trae el commit de origen y la huella SHA-256 de cada archivo, y una comprobación automática falla si algo no coincide. Mientras la API sea 0.x puede cambiar sin aviso. El código se publica con licencia Apache 2.0 y la especificación y la documentación con CC BY 4.0.

## ADR-035 · Listar títulos recibidos
`GET /v1/titulos?relacion=recibidos` lista los títulos que el cliente del token recibió por endoso (en propiedad, procuración o garantía) y que todavía puede consultar, en el orden en que los recibió por primera vez. Sin `relacion`, la lista es la de los títulos emitidos.

## ADR-036 · Autenticación reciente con el ID token
Zitadel pone `auth_time` y `amr` sólo en el ID token. En las operaciones marcadas `x-autenticacion-reciente`, la consola manda además su ID token en `Titula-Token-Identidad`. Titula lo acepta sólo si es de la aplicación consola, de la misma persona y del mismo inicio de sesión que el token de acceso (`at_hash`), y de ahí lee cuándo y con qué método entró la persona. No se guarda. Los clientes de sistema no cambian.
