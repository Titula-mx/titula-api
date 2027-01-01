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
Quien pide la sesión de firma puede exigir verificar la identidad del firmante (`verificar_identidad`): INE, prueba de vida y cotejo contra Lista Nominal y RENAPO, con un proveedor especializado. Sin verificación aprobada no se puede firmar. Titula guarda el resultado y, cifrado, el reporte del proveedor, que puede traer la INE y el rostro (ADR-140).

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

## ADR-037 · El nombre del título y el del certificado
Al firmar como suscriptor o aval, el nombre de la persona en el título debe ser el de su e.firma del SAT, además de su RFC y su CURP. La comparación ignora mayúsculas, acentos, puntuación y la forma jurídica final (S.A. de C.V., SOFOM, E.N.R., etc.), porque el SAT escribe el nombre en mayúsculas y sin signos. Si no coincide, la firma se rechaza antes de firmar y el detalle dice los dos nombres. El endosante no se bloquea por el nombre, porque ya está en el título y no lo puede corregir: el nombre de su certificado queda en el evento de la firma.

## ADR-038 · Documentos de soporte y poder del representante
`POST /v1/documentos` recibe un PDF (poder, comprobante de pago, convenio, resolución judicial, constancia de firmeza u otro) y devuelve su huella. Un título o un acto sólo cita documentos de su propio cliente. Al crear un pagaré, el poder de cada representante cita su documento y puede decir quién lo revisó. La cancelación por acuerdo de las partes exige el convenio. Ninguna plantilla de pagaré usa la firma sin certificado.

## ADR-039 · Cancelación por resolución judicial en dos pasos
Pedir la cancelación por resolución judicial registra una solicitud con la resolución adjunta y detiene los endosos. Otra persona con el rol de revisión jurídica la aprueba o la rechaza.

## ADR-040 · Sustitución de un pagaré
Un pagaré nuevo puede declarar que sustituye a otro del mismo emisor, suscriptores y tenedor. Al emitirse el nuevo, Titula cancela el anterior con el motivo «sustitución».

## ADR-041 · Operaciones pendientes de firma
`GET /v1/titulos/{folio}/operaciones` y `GET /v1/operaciones` listan los avales y endosos que el cliente inició y que esperan firma.

## ADR-042 · Lugar declarado por el suscriptor
El suscriptor declara al firmar que suscribe en el lugar impreso en el título. Los datos técnicos de la sesión se guardan aparte y el evento sólo lleva su huella.

## ADR-043 · Depósito del registro para la continuidad (propuesta)
Cada día Titula entrega a un depositario lo nuevo del registro: lotes y eventos sellados, PDF, constancias y documentos de soporte. El contenido va cifrado para el depositario y el manifiesto, sin datos personales, se encadena y se sella. Si Titula deja de operar, un sucesor reconstruye el registro y prueba cada título sin Titula.

## ADR-044 · Revisión diaria de las constancias NOM-151
Cada día Titula vuelve a validar las constancias nuevas y la más reciente, y avisa si alguna falla o si al certificado del PSC o a su raíz les queda menos de un año.

## ADR-045 · Receptor de avisos de prueba en el sandbox
En el sandbox, cada organización tiene un receptor https propio de Titula para probar los avisos sin montar un servidor. Se da de alta como cualquier destino; Titula guarda lo que llega y dice si la firma fue válida con el secreto del destino, sin mostrarlo. Hasta 500 avisos por día; se consultan los de los últimos 7 días. En producción no existe.

## ADR-046 · Consola, ola 2
Lecturas para operar carteras grandes sin cargar todo en el navegador. Primera pieza: `GET /v1/consultas-judiciales` lista los códigos de consulta judicial que habilitó la organización, en todos sus títulos, sin el código (Titula sólo guarda su huella). Segunda: `GET /v1/lotes` muestra los lotes cerrados y si sus anclajes ya se confirmaron. Tercera: `GET /v1/cartera/resumen` agrupa la cartera vigente por quién la tiene (propiedad, garantía, procuración o propia) o, la recibida, por emisor, con saldos exactos; cada grupo se abre con `GET /v1/titulos?grupo=`.

## ADR-047 · Personas y roles desde la consola
Una persona con el rol `organizacion.administrar` ve a las personas de su organización, las invita y cambia sus roles en Titula desde la consola. Sólo con su propia cuenta: una cuenta de servicio no administra personas. Invitar, cambiar roles y quitar el acceso piden haber entrado hace poco con un factor fuerte. Quitar el acceso sólo quita roles: la cuenta sigue. Nadie se quita a sí mismo la administración y la organización no se queda sin administrador. La revisión jurídica no se da ni se quita desde la consola. Cada cambio queda en una bitácora de solo agregar.

## ADR-048 · Continuar la firma en una computadora
Si la liga de firma llegó al celular y la e.firma está en una computadora, la computadora abre `/continuar` y muestra un código de 8 dígitos. Para mostrarlo, su navegador crea un par de llaves y manda a Titula sólo la pública. El firmante escribe el código en el celular, Titula cifra la liga con esa llave y la computadora la abre. Titula nunca guarda la liga en claro, el código vence a los 10 minutos y sirve una vez, y la llave privada de la e.firma sigue sin salir del dispositivo donde se firma.

## ADR-049 · Huella visual del título
Cada documento de un título tiene un dibujo propio, un guilloché, que sale de su huella SHA-256: el mismo documento siempre dibuja lo mismo y un bit distinto dibuja otra cosa. Un título muestra dos: la huella del título, que sale de sus datos (los que el PDF lleva adjuntos), no cambia nunca y se puede recalcular con el puro archivo, y la huella de la versión vigente, que sale del PDF y cambia con cada firma. La verificación pública por folio sólo muestra la segunda, para que la primera no sirva para adivinar los datos de un título. El algoritmo es abierto, usa sólo enteros y tiene vectores de prueba, así que cualquiera puede volver a dibujarlo y comprobar que coincide. La versión 1 no cambia nunca. No es una firma ni un sello: hace visible la huella que ya usan la firma, la constancia NOM-151 y el anclaje.

## ADR-051 · Marca del emisor
El pagaré, la página de firma y los correos al firmante llevan al frente la marca de quien emite: su logotipo, su nombre comercial y un color de acento. Titula queda como sello de garantía: «Registrado en Titula» al pie del PDF, con el código de verificación y la huella visual, y «Firma protegida por Titula» en la página de firma. El verificador público, el código QR, la huella visual y las constancias son siempre de Titula: un emisor no puede ofrecer un verificador propio. La marca es de la organización, por versiones que no se editan, y Titula revisa que corresponda a la razón social verificada antes de aprobarla. Cada título guarda en `titulo.creado` la versión con que se emitió y la huella de su logotipo; si el emisor cambia su marca, los títulos ya creados no cambian. El logotipo es sólo PNG, sin metadatos. La página de firma y el sandbox ya la usan; en producción, el PDF la llevará cuando se apruebe la composición.

## ADR-052 · Firma de ejemplo del sandbox
En el sandbox, `titula.mx` puede enseñar la firma completa sin cuenta: `/demo` crea un pagaré de ejemplo con datos ficticios y lleva a su liga de firma. Ahí se verifica la identidad (con el simulador del sandbox), se recibe el certificado de la sesión, se firma y se termina en el verificador, con la constancia NOM-151 del documento firmado. Hay un tope diario de pagarés de ejemplo, porque cada constancia se pide al prestador de servicios de certificación. En producción no existe.

## ADR-053 · Constancia de verificación de identidad para quien firma
Al terminar de firmar, la persona puede descargar su constancia de verificación de identidad: qué se verificó (INE ante la Lista Nominal, CURP ante RENAPO, prueba de vida y comparación facial), con qué resultado y para qué documento. Es el mismo archivo que va en el expediente del título, con su constancia NOM-151. Sólo se descarga con la liga de firma y durante las 24 horas siguientes a la firma; después la tiene el emisor en el expediente. No contiene fotos ni datos biométricos.

## ADR-054 · La constancia NOM-151 en el verificador público
El verificador por folio dice si la versión vigente del título tiene su constancia de conservación NOM-151, quién la emitió y cuándo. No publica el folio de la constancia ni las de versiones anteriores, para no revelar cuántas veces se endosó o avaló el título.

## ADR-055 · Plantilla v3 del pagaré (sólo sandbox)
En el sandbox, los pagarés nuevos usan la plantilla v3: el texto cambiario va solo, seguido de la sección «Forma electrónica de este pagaré», que explica cómo existe, circula y se conserva el título sin condicionar el pago, e incluye una cláusula de jurisdicción. El PDF usa el diseño actual de Titula. En producción sigue la plantilla revisada hasta que el despacho apruebe la nueva.

## ADR-056 · Jurisdicción por foros, a elección del tenedor (sólo sandbox)
La cláusula de jurisdicción del pagaré nombra sólo los tribunales que permite el artículo 1093 del Código de Comercio, con los datos del propio título: el domicilio del suscriptor, el lugar de pago y, si consta, el domicilio del beneficiario. Quien cobra elige entre ellos al demandar. El domicilio del deudor siempre está en la lista.


## ADR-057 · Datos de las personas leídos de su constancia
Para evitar errores de dedo, quien emite puede subir la Constancia de Situación Fiscal o la constancia de la CURP de cada persona: Titula lee su texto, sin OCR ni terceros, y devuelve el nombre o la denominación, el RFC, la CURP y el domicilio fiscal listos para el pagaré. Guarda lo leído y la huella del archivo, no el archivo. Si el título cita esa lectura, la persona tiene que coincidir con ella; el evento de creación anota de dónde salieron los datos de cada persona, también cuando vienen del expediente del propio emisor. Una foto o un escaneo no se puede leer: se pide el PDF original.

## ADR-058 · La persona entrega su constancia por una liga
Quien emite puede mandar a la persona una liga para que suba ella misma su constancia. La página dice quién pide los datos, lee el PDF, le muestra lo leído y sólo lo entrega cuando ella lo confirma. Así el pagaré se arma con datos que la propia persona entregó, y el evento de creación lo anota. La liga vence y admite pocos intentos; Titula guarda sólo el hash de su token.

## ADR-059 · El texto de cada plantilla se puede leer
Quien emite puede leer el texto de una plantilla antes de elegirla. Titula lo arma con los datos del título en corchetes y lo entrega junto con la huella del archivo de la plantilla, la misma que queda en cada pagaré emitido con ella. El texto no se edita por API.

## ADR-060 · Resumen de endosos y avales
La consola muestra cuántos endosos y avales esperan firma, cuántos se registraron desde una fecha y el importe de los títulos endosados. Cada operación de la lista dice el importe del título y si su liga de firma sigue abierta, venció o ya se usó.

## ADR-061 · Conteo por estado en el resumen de cartera
El resumen de cartera dice cuántos títulos hay en cada estado y cuánto suman los vencidos. El aval por una parte del importe sigue disponible por API; la consola ofrece sólo el aval por el total. El endoso es siempre por el total, como manda la ley.

## ADR-062 · Diseño v5 del pagaré y de los recuadros de endoso y aval
El pagaré v5 tiene el mismo texto legal que la v4, con un recuadro de consulta con QR al verificador y el nivel de firma de cada firmante. Los recuadros de endoso y aval usan el mismo diseño, imprimen los datos del certificado con que se firman y nunca recortan su texto: si no cabe, el acto va en constancia aparte. Sólo en el sandbox, en revisión del despacho.

## ADR-063 · Seis espacios más altos para endosos y avales
La hoja «Endosos y avales» del pagaré v6 tiene 6 espacios de 82 × 66 mm en lugar de 8 de 82 × 44 mm, para que el aval o endoso más largo quepa completo con letra normal y los datos del certificado. Mismo texto legal que la v5. Sólo en el sandbox, en revisión del despacho.

## ADR-064 · Página 1 del pagaré sin repeticiones
El pagaré v7 identifica a cada parte una sola vez fuera del texto cambiario, en su recuadro de firma, con la fórmula del aval junto a la firma del avalista y sin la tabla de datos. Agrega el domicilio para todo lo relativo al pagaré, la forma de calcular los intereses y la ley aplicable. Sólo en el sandbox, en revisión del despacho.

## ADR-065 · Términos definidos y redacción jurídica mexicana en el pagaré
El pagaré v8 define cada término en su primer uso, en negritas y entre comillas dobles (Pagaré, Suscriptor, Beneficiario, Suma Principal, Fecha de Vencimiento, Lugar de Pago, Tenedor, Sistema, Folio y otros), lo usa con mayúscula en todo el documento y adopta la redacción jurídica de uso en México. Sólo en el sandbox, en revisión del despacho.

## ADR-066 · Cadena de suministro
Las acciones de integración continua van fijadas por huella, las dependencias se auditan contra vulnerabilidades conocidas en cada cambio y cada semana, y Dependabot propone las actualizaciones de seguridad como PR revisables.
## ADR-067 · PDF reales en el modo de ejemplo
El modo de ejemplo de la consola muestra el PDF del pagaré generado por el núcleo con la plantilla vigente del sandbox, con datos ficticios y marca de agua del sandbox.

## ADR-068 · Matriz de autorización
Cada ruta de la API está clasificada por quién puede usarla, y una prueba automática comprueba que un emisor no ve ni mueve objetos de otro, ni distingue un objeto ajeno de uno inexistente.

## ADR-069 · Despliegue por digest y revisión de la imagen
Titula despliega la imagen por su digest, no por una etiqueta, y revisa la imagen completa (Python y sistema operativo) en cada cambio y cada semana.

## ADR-070 · Doble aprobación de cancelaciones
Cancelar un pagaré por pago total o por acuerdo de las partes pide la aprobación de una segunda persona, también si lo manda una integración (ADR-150). La organización puede apagarla; el cambio queda registrado.

## ADR-071 · Bitácora de seguridad y alertas
Titula registra los eventos de seguridad (accesos rechazados, cancelaciones, endosos, cambios de personas, de políticas y de destinos de avisos) sin datos personales, y avisa cuando aparecen patrones fuera de lo normal.

## ADR-074 · Plantillas del cliente con revisión por IA
Una organización puede agregar sus propias estipulaciones al pagaré, en texto plano, dentro del esqueleto de Titula, que conserva todo lo que hace válido y circulable al título. Cada versión queda fija con su huella. Reglas fijas y una revisión por IA dan recomendaciones; una persona de la organización la acepta antes de emitir, y el texto exacto de las estipulaciones queda en el registro de cada título.

## ADR-079 · La cartera por fecha de vencimiento
El resumen de cartera dice cuánto vence en cada mes, y la lista de títulos puede ordenarse del que vence primero al último y filtrarse por varios estados a la vez. Un título a la vista o a cierto plazo no tiene fecha conocida hasta que se presenta: va aparte, sin inventarle una.

## ADR-080 · Fecha de registro de avales y endosos
La lista de operaciones dice cuándo quedó en la cadena del título cada aval o endoso ya firmado, además de cuándo se pidió.

## ADR-081 · Adeudo y paquete para demandar
De un título vencido, la API dice cuánto se debe a una fecha y cómo se aplicó cada pago (moratorios, ordinarios, comisiones y principal), y entrega el expediente con una ficha de hechos para el abogado. No cambia el título ni su saldo en el registro. La ficha está en revisión legal y sólo sale en el sandbox.

## ADR-082 · Respaldo de la constancia NOM-151 en el sandbox
Si el prestador de las constancias no responde, el sandbox usa una simulada y la marca como tal, para que las pruebas no se detengan. En producción no hay respaldo: sin constancia real, la firma no se registra y la API responde 503.

## ADR-086 · El pagaré no lleva datos del negocio que le dio origen
Tu referencia y tus metadatos se guardan aparte: no van en el PDF del pagaré, su huella, sus eventos ni su expediente, y la API sólo te los devuelve a ti. En las plantillas propias se bloquea lo que hace depender el pagaré de otro contrato, y se advierte cuando se menciona el negocio que le dio origen.

## ADR-088 · Pagaré v9 y actos sólo dentro del título
El Tenedor se define en la promesa de pago, el domicilio junto a la firma sirve también para requerir de pago y emplazar, y la fórmula del aval queda completa junto a la firma. Todo aval o endoso posterior se firma dentro del propio pagaré, en uno de sus 6 espacios: cuando se ocupan todos, la API responde 409 y el pagaré se sustituye por uno nuevo. Está en revisión legal y sólo sale en el sandbox.

## ADR-089 · Aviso de tasa alta
Cuando una tasa fija supera el referente que suelen usar los jueces para revisar la usura, la respuesta del título trae `advertencias`. Avisa sólo a quien lo creó, no impide emitir y no es parte del pagaré. Las tasas variables no se evalúan.

## ADR-090 · Liquidación del pagaré
El paquete para demandar trae, aparte de la ficha de trabajo del abogado, una liquidación con el cálculo de lo que se debe para que la parte actora la suscriba. El adeudo dice cada periodo de intereses, para que cualquiera repita la cuenta. Está en revisión legal y sólo sale en el sandbox.

## ADR-091 · Sello de cierre
Al cancelarse un pagaré, su PDF recibe un sello de Titula (pagado, sustituido o cancelado) dibujado con una huella que sale del propio título y del hecho que lo cerró. Las firmas de las partes siguen válidas debajo. Además se emite una constancia de cierre, y el suscriptor puede descargar su pagaré con la misma liga con que firmó. Lo que decide si un pagaré está cancelado es el registro, no el dibujo. Está en revisión legal y sólo sale en el sandbox.

## ADR-092 · Un pagaré cancelado sin pagarse no tiene saldo
Cuando un pagaré se cancela por sustitución, por acuerdo de las partes o por resolución judicial, su `saldo` es null: con ese título ya no se cobra. No significa que la deuda que le dio origen se haya extinguido. Un pagaré pagado por completo tiene saldo `0.00`.

## ADR-093 · Cambio de secreto y pausa de un destino de avisos
El secreto de un destino se cambia sin perder avisos: durante el plazo que elijas (24 horas por omisión) cada aviso lleva dos firmas `v1`, la nueva y la anterior, y basta con que una coincida. Si se filtró, pide `0` horas. Un destino que en 72 horas no acepta ningún aviso se pausa; sus avisos se guardan y salen en orden cuando lo reactivas.

## ADR-094 · Renovación de los sellos de tiempo
Las firmas de un pagaré se comprueban años después gracias a un sello de tiempo, y ese sello también lleva un certificado que vence. Un año antes de que venza, Titula agrega uno nuevo encima. Es una revisión más del mismo PDF: el archivo anterior queda completo adentro y no cambian el texto, las firmas ni el tenedor. Queda registrado con el evento `sello.renovado`. Los títulos cancelados se siguen renovando 10 años.

## ADR-095 · Consulta judicial por oficio
Si ninguna parte le entrega un código al juzgado, éste se lo puede pedir a Titula por oficio. Una persona de Titula comprueba que el oficio es auténtico y otra distinta lo aprueba; entonces nace un código normal de consulta judicial. Las partes lo ven en su lista como `titula_por_oficio`, salvo que el oficio pida reserva. Las rutas de oficios son sólo del equipo de Titula.

## ADR-096 · Planes, consumo y topes
Tu consumo se calcula de los mismos eventos que puedes leer: un título cuenta cuando se emite, no cuando lo creas. Pasar de los títulos incluidos no detiene nada, y puedes poner un tope de gasto al mes. Lo que tu plan no incluye responde 403 con `type` `https://docs.titula.mx/errores/plan`. Ningún plan ni falta de pago impide leer, cobrar, endosar o cancelar un título que ya existe. En el sandbox no hay topes.

## ADR-097 · Verificar la identidad de todos los firmantes
Una organización puede encender una política para que toda liga de firma verifique la identidad, sin pedirlo en cada llamada. Mientras esté encendida, `verificar_identidad: false` no la evita y crear un título exige la CURP de cada persona física que firma. Las ligas ya entregadas no cambian.

## ADR-098 · Contratar y comprar en línea
Titula se contrata sin hablar con ventas: eliges plan, subes tu constancia fiscal, firmas el contrato con la e.firma de tu empresa y pagas. Tu llave no sale de tu computadora y el pago ocurre en la página de la pasarela, así que Titula nunca ve tu tarjeta. Un cliente compra paquetes o sube de plan desde su cuenta. En el sandbox los pagos son simulados y sólo existe una empresa ficticia; en producción todavía no está abierto.

## ADR-099 · Cada firma se valida a la hora en que se firmó
El certificado de quien firma puede vencer después: el de una sesión dura una hora y una e.firma, cuatro años. Por eso `cadena_confiable` y `firmas_validas` se calculan a la hora que prueba el sello de tiempo de la firma, y no a la de tu consulta. Si ese sello falta o no es de una autoridad aceptada, se usa la hora de la consulta. Un certificado que ya estaba vencido al firmar se rechaza siempre.

## ADR-100 · IP fija de salida y reparto de avisos
En producción, los avisos y las llamadas de Titula a otros sistemas saldrán siempre desde la misma dirección IP, para que la puedas autorizar en tu red. Los avisos se siguen repartiendo cada minuto y su forma no cambia. El sandbox no tiene IP fija.

## ADR-101 · Alta automática de quien contrata
Al pagar, tu cuenta se crea sola y llega la invitación al correo que diste; `cuenta` dice en qué va. Si ese correo ya entra a otra organización, das otro con `cambiarCorreoContratacion`. Una empresa que ya es cliente no contrata otra vez: quien la administra invita a su gente. En el sandbox la cuenta es simulada.

## ADR-102 · Segundo factor obligatorio y restablecer el acceso
Todas las personas entran a la consola con segundo factor. Quien lo pierde pide a quien administra su organización que restablezca su acceso; con `obtenerMiAcceso` cada quien ve sus formas de entrar y sus sesiones. Quitar el acceso a una persona, restablecerlo o cambiar sus roles invalida en ese momento los tokens que ya tenía: vuelve a entrar. Las cuentas de servicio no cambian.

## ADR-103 · Si sólo una persona administra y pierde su acceso
Al contratar, quien va a administrar verifica su identidad. Si después pierde su segundo factor y nadie más administra la organización, pide ayuda desde la entrada, vuelve a verificar que es la misma persona y espera 24 horas. En ese tiempo se avisa a su correo y al del representante legal, y cualquiera de los dos puede detenerlo. Con dos personas que administren no hace falta: una le devuelve el acceso a la otra en minutos.

## ADR-104 · El nombre de quien administra es el de su identificación
Al contratar, el nombre que diste se compara con el de tu identificación oficial. Basta con un nombre y un apellido, sin diminutivos. Si no coincide, lo corriges con `nombre` en el siguiente intento de `verificarIdentidadContratacion`. Titula guarda si coincidió, no tu nombre oficial.

## ADR-105 · La vigencia de cada e.firma se pregunta al SAT
Antes y después de firmar, Titula pregunta al SAT si la e.firma está vigente. No le manda el certificado ni datos de la persona. Con una e.firma revocada no se puede firmar. La respuesta firmada del SAT queda en el PDF y en el expediente. Si el SAT no contesta, la firma queda y `vigencia_certificado` dice `por_confirmar`; el aviso `vigencia.confirmada` llega cuando contesta.

## ADR-106 · Los oficios de juzgado se atienden desde la consola
Sólo para el equipo de Titula. Nada cambia para quien integra: las partes siguen viendo en `listarConsultasJudiciales` cuándo se le dio acceso a un juzgado.

## ADR-107 · Cabeceras de seguridad en toda respuesta
La API responde siempre con HSTS, `nosniff`, `Referrer-Policy` y una política de contenido cerrada. Las respuestas de `/v1` llevan `Cache-Control: no-store`: no las guardes en un caché compartido. `/docs` sólo existe en el sandbox.

## ADR-108 · e.firmas de las dos autoridades vigentes del SAT
Titula acepta las e.firmas que emite la autoridad AC7 del SAT, además de las de AC5. Nada cambia en tu integración.

## ADR-109 · No se aceptan PDF con contenido activo
`subirDocumento` responde 422 si el PDF trae programas, archivos adentro o formularios que envían datos, o si está protegido de forma que no se puede revisar. El `detail` dice qué encontró. Imprime el documento como PDF y sube esa copia.

## ADR-110 · Los documentos pasan por un antivirus
`subirDocumento` revisa cada PDF con un antivirus antes de guardarlo. Responde 422 si encuentra algo peligroso o si no lo puede revisar completo, y 503 si el antivirus no contesta. Con 503, repite la solicitud un minuto después con la misma `Idempotency-Key`. Da a esta operación al menos 60 segundos de espera.

## ADR-111 · Los oficios se leen en una copia hecha de imágenes
`subirDocumento` responde también `revisado_en`: cuándo salió limpio el archivo del antivirus. El resto sólo cambia para el equipo de Titula, que lee los oficios de juzgado página por página, como imagen, sin abrir el PDF original.

## ADR-112 · Lectura de la escritura y la boleta de una empresa
`leerPoder` lee la escritura y la boleta de inscripción de quien firma por una empresa y contesta punto por punto, con su página: si puede suscribir títulos de crédito, si firma por sí mismo, si tiene límite y si está inscrito. Una persona de tu organización lo confirma con `confirmarLecturaPoder`. Después cita la lectura en `representaciones` al crear el título: el expediente lleva entonces una constancia de representación. Es opcional por API. Titula no califica las facultades. La escritura se manda a un proveedor de IA; `ia` dice cuál. Da a `leerPoder` al menos 120 segundos de espera.

## ADR-113 · Qué es sólo para personas, y avisos de consumo
Toda la consola funciona sobre esta API. Las operaciones con `x-solo-persona: true` exigen la cuenta de una persona: con la llave de un sistema responden 403 `Sólo personas`. Dos avisos nuevos, `consumo.cerca` y `consumo.alcanzado`, llegan al 80 % y al 100 % de los pagarés de tu plan o de tu tope de gasto. No son de un título: no traen `folio` ni `secuencia`. Sólo los recibe el destino que los pide en `tipos`.

## ADR-114 · Facultades en el aval posterior y en el endoso
`agregarAval` y `endosarTitulo` aceptan `representacion`, el id de una lectura confirmada con `confirmarLecturaPoder`. El endoso acepta además `representante`: quién firma por la empresa que endosa. Los dos son opcionales. `listarLecturasPoder` trae las lecturas de una empresa que todavía se pueden citar. Con ellos, el expediente lleva una constancia de representación de ese acto. Todavía no existe en producción.

## ADR-115 · Quien firma por una empresa declara que sus facultades siguen vigentes
En la página de firma, quien suscribe, avala o endosa por una persona moral declara que sus facultades no han sido revocadas ni limitadas. No tienes que pedirlo ni cambia tu integración. El evento `firma.registrada` lleva el texto aceptado en `declara_facultades`. Todavía no existe en producción.

## ADR-116 · Folio al día: qué se inscribió después del poder
Opcional. `revisarFolio` recibe la lista de actos que una persona de tu organización guardó de SIGER y dice si el poder aparece, qué actos posteriores hay que abrir y si alguno le quita el poder a quien firma. Lo que no se puede interpretar lo decide una persona con `decidirRevisionFolio`, con su motivo. Con `cambiarFolioAlDia` tu organización lo exige desde un importe en pesos, a quien suscribe y a los avales. Una revocación encontrada detiene la emisión aunque no lo exijas. `titulo.creado` lleva la revisión y su huella en `representaciones`, y la constancia de representación la incluye. No prueba que el poder siga vigente: inscribir una revocación es opcional. Todavía no existe en producción.

## ADR-117 · Cada organización elige el papel del pagaré en pantalla
Con `cambiarPapel` eliges uno de seis papeles de seguridad para ver tus pagarés en pantalla. Si no eliges, va tu logotipo al agua cuando tienes marca propia, o `cadena`, el de Titula. Cada título conserva en `papel` el suyo, y quien lo recibe por endoso ve el mismo. Es presentación: no cambia el pagaré, su PDF ni su huella.

## ADR-118 · La fecha de suscripción es la del día en que se firma
Mientras nadie firme, el pagaré toma la fecha del día en que se abre la liga para firmarlo. Sólo cambia la fecha; el folio es el mismo. El título trae `fecha_al_firmar: true` mientras su fecha es provisional, y cada cambio te llega con el aviso `titulo.fechado`: con él cambian `titulo.fecha_suscripcion`, `hash_titulo` y `hash_pdf_vigente`. Con la primera firma el texto queda fijo, y los demás suscriptores deben firmar ese mismo día. Un borrador admite firma durante 30 días y hasta su vencimiento. Todavía no existe en producción: ahí la fecha es la del día en que creas el título.

## ADR-119 · El borrador se anula solo cuando pasa su plazo para firmarse
Con `expira_en` al crear el título dices hasta cuándo se puede firmar: con zona horaria y a no más de 30 días. Al llegar la hora nadie más firma, y en unos minutos te llega `titulo.anulado` con `motivo` `expirado`, aunque alguien ya hubiera firmado. Sin `expira_en`, el borrador no se anula solo.

## ADR-120 · El pagaré endosado llega a una cuenta del endosatario, comprobada por su RFC
Al endosar ya no necesitas `endosatario_cliente_id`: Titula busca la cuenta del endosatario por su RFC. Si lo mandas, tiene que ser una cuenta activa suya; si no, responde 422. Hace falta sólo cuando esa persona tiene más de una cuenta. Se comprueba otra vez al firmar: si la cuenta se dio de baja, la firma responde 409 y se pide el endoso de nuevo. `listarOperaciones` dice en `endosatario_cliente_id` a qué cuenta va, o null si el endosatario no tiene.

## ADR-121 · Endosar es entregar: la bóveda, la invitación y la copia simple
Un endoso en propiedad o en garantía sólo va a quien ya tiene bóveda en Titula; si no la tiene, `endosarTitulo` responde 409. Con `buscarBoveda` lo sabes antes, por su RFC. Con `crearEntrega` lo invitas a abrirla: le llega un correo con una liga de 30 días, no le cuesta, y la abre con su e.firma. El pagaré sigue siendo tuyo hasta que firmes el endoso; `listarEntregas` dice `lista` cuando ya puedes; `listarEntregasAbiertas` trae las de todos tus títulos y las que vienen en camino a tu bóveda. Al firmar, el original pasa a su bóveda: el PDF, el expediente y las consultas de juzgado responden 403 a quien ya lo entregó. En cada título, `conserva_original` dice si es tu caso y `tu_papel`, con qué carácter lo ves hoy. Lo que conservas es una copia simple, sin efectos cambiarios: `listarCopiasSimples` y `descargarCopiaSimple`. `relacion=boveda` lista lo que tienes hoy, emitido o recibido. El endoso en procuración no cambia. Todavía no existe en producción.

## ADR-122 · La relación de pagarés endosados: a quién, cómo está cada uno y quién más la puede ver
`listarEndosos` trae un renglón por cada endoso que firmaste, con su `situacion`: `vigente`, `vencido`, `pagado`, `cancelado`, `regreso` si volvió a tu bóveda, `transferido` si quien lo recibió se lo pasó a otro, o `entregado` si tú también lo habías recibido y ya no ves qué pasó después. Filtra por `endosatario`, `clase` y `situacion`. Con `corte` responde lo que decía el registro al terminar ese día en la Ciudad de México; manda la fecha de registro, no la del hecho. Cada renglón trae sus fechas, así que con una consulta puedes armar cualquier corte. `resumenEndosos` da cuántos y cuánto queda por cobrar por endosatario, por moneda. Con `crearAccesoRelacion` le mandas la relación de un endosatario a un fiduciario, un auditor, una calificadora o un acreedor: sólo lectura, de 1 a 365 días, y la quitas al instante con `revocarAccesoRelacion`. Las personas físicas salen sin nombre, salvo que pidas lo contrario. Quien la recibe usa `obtenerRelacion` y `obtenerPruebasRelacion` con el secreto de la liga. En `resumenCartera`, `cerrados_por_pago` dice cuántos de los cancelados se cerraron por estar pagados. Compartir la relación todavía no existe en producción.

## ADR-123 · Endosar muchos pagarés en un solo acto
Con `crearLoteEndoso` armas un lote de 1 a 200 pagarés para la misma persona y con `crearSesionFirmaLote` obtienes una sola liga. Quien firma abre su e.firma una vez y su navegador firma el endoso de cada pagaré, como pide el art. 29 LGTOC, y además un acta con la lista. Quedan endosados todos o ninguno: si un pagaré cambió, no se registra ninguno y se dice cuál. `revisarLoteEndoso` dice antes cuáles pueden ir y por qué no los demás. En propiedad, `sin_responsabilidad` es obligatorio. Los vencidos sólo entran con `aceptar_vencidos`. Un pagaré que está en un lote por firmar no se endosa aparte; `retirarLoteEndoso` lo suelta, y a los siete días se suelta solo. `endoso.registrado` trae `lote`, con el renglón y la huella de la lista. Un endoso pedido antes del vencimiento que se intenta firmar después responde 409: hay que pedirlo de nuevo, para que su texto diga que es posterior al vencimiento. Los lotes todavía no existen en producción.

## ADR-124 · Terminar una garantía, y quitar o pasar un encargo de cobro
Quien tiene un pagaré en garantía lo suelta con `liberarGarantia`, o con `crearLoteLiberacion` si son varios de un mismo dueño, y dice si fue por pago o por acuerdo. La liberación se firma dentro del pagaré; el tenedor no cambia y el título vuelve a admitir endosos. El dueño no la puede quitar por su cuenta: la pide con `pedirLiberacion`, con el comprobante de que pagó si quiere mandarlo. Un encargo de cobro lo quita quien lo dio o el tenedor con `cancelarProcuracion`: su firma va encima de aquel endoso y desde ahí quien cobraba deja de poder ver, exhibir y cobrar el pagaré. Lo ya cobrado no cambia. Con `revocar_consultas` se apagan los códigos que haya dado a un juzgado. Quien cobra puede pasar su encargo con `endosarTitulo`, sólo en procuración; si a él se lo quitan, terminan también los que haya dado. Hay dos eventos nuevos, `garantia.liberada` y `procuracion.cancelada`, y en cada endoso, `termino` dice cómo acabó. En la relación de endosos su situación es `terminado`. Todavía no existe en producción.

## ADR-125 · Avisarle a cada deudor a quién pagarle, y la cuenta de cobro
Cuando un pagaré cambia de dueño, `avisarDeudores` le escribe a cada deudor. Lo manda quien lo endosó o quien lo tiene; `revisarAvisoDeudores` dice antes a quiénes, a qué correo y cuáles no pueden ir. La cuenta la pone quien cobra con `ponerCuentaCobro`: sólo una persona, y un cambio espera 24 horas. El correo nunca lleva la cuenta: el deudor la ve al abrir su liga, sin cuenta de Titula, y al tocar «Enterado» queda un acuse con constancia NOM-151 y el evento `aviso.recibido` en cada pagaré. Quien endosó sólo ve el banco y la terminación. Si el pagaré vuelve a cambiar de dueño o cambia la cuenta, el aviso deja de valer solo. A quien no confirme se le recuerda a los tres días, y `descargarDeudoresPorNotificar` trae a los que faltan para que un fedatario les notifique. Todavía no existe en producción.

## ADR-126 · Firmar en el sandbox con una e.firma de prueba
En el sandbox, la página de firma trae un segundo botón, «Firmar con una e.firma de prueba». Con él cualquier firmante ficticio puede firmar, sin archivos ni contraseña: tu navegador crea la llave, que no sale de él, y la autoridad de pruebas de Titula le pone un certificado de una hora a nombre de quien tiene que firmar en esa liga. Sirve para el pagaré, el aval, el endoso, la liberación y los lotes. En producción no existe.

## ADR-127 · El encargo de cobro de un pagaré vencido no dice que es una cesión
Al endosar en procuración un pagaré que ya venció, el texto que se firma ya no dice que el endoso surte efectos de cesión ordinaria: en procuración no se transmite el pagaré, sólo se encarga su cobro (art. 35 LGTOC). En propiedad y en garantía lo sigue diciendo (art. 37). El evento conserva `posterior_al_vencimiento`, y un endoso en procuración pedido antes del vencimiento se puede firmar después.

## ADR-128 · Un correo a quien recibe un endoso
Cuando se registra un endoso a nombre de una organización que tiene bóveda, Titula les escribe a las personas de esa cuenta que pueden endosar: quién lo endosó, en qué clase y cuántos son. Un lote genera un solo correo. No dice quién debe, y no sustituye a tus webhooks ni a `GET /v1/titulos?relacion=recibidos`.

## ADR-129 · Las empresas que endosan ya no verifican su identidad
Si el pagaré se emitió con una plantilla A1, el deudor y el aval verifican su identidad antes de firmar. A una empresa que lo endosa, libera su garantía o quita un encargo de cobro ya no se le pide: sólo puede firmar con su e.firma. Por eso esos pagarés ya van en `crearLoteEndoso` y `crearLoteLiberacion`. Una persona física sí la verifica, porque puede firmar sin e.firma. Para pedirla de todos modos, manda `verificar_identidad: true` en la liga o enciende la política de la organización.

## ADR-132 · Los pagos los registra quien puede cobrar, no quien ya endosó
`registrarPago` lo puede llamar el tenedor, quien tiene el pagaré en garantía o quien lo cobra en procuración. Quien ya lo endosó en propiedad recibe 403, aunque lo haya emitido, y tampoco puede pedir avales; sigue viendo el estado y los pagos. Si tu empresa va a seguir administrando el cobro después de endosar, por ejemplo en una bursatilización, el nuevo tenedor te lo encarga con `endosarTitulo` en procuración, uno por uno o en lote, y te lo quita con `cancelarProcuracion`. En `pago.registrado`, `actor.tipo` dice con qué carácter se registró: `tenedor`, `acreedor_prendario`, `procurador` o `emisor`. Antes decía siempre `emisor`.

## ADR-133 · Quién firmó por cada empresa
En un aval, un endoso, una liberación o una cancelación que firma una empresa, `firma.registrada` trae `representante.nombre` si al pedirlo dijiste quién firma por ella. La consulta judicial agrega `firmas`: todas las del título, también las de avales y endosos posteriores, con `quien_firmo`. En `registrarPago`, una `fecha_valor` anterior a la fecha de suscripción responde 422.

## ADR-134 · Un pago que le llegó a quien ya no tiene el pagaré
Si ya endosaste un pagaré y el deudor te pagó a ti, no lo registras: lo avisas con `avisarPago`, y dices si ya pasaste el dinero y con qué SPEI. Quien tiene el pagaré contesta con `responderAvisoPago`; hasta entonces el saldo no cambia. También funciona al revés: quien lo tiene te lo puede pedir. En `registrarPago` ya basta la clave de rastreo y el banco del que salió: Titula busca el SPEI en la cuenta de cobro de quien tiene el pagaré y, si llegó a la de alguien que ya lo endosó, responde 409 `otra-cuenta` y dice de quién es. Mandar la cuenta completa sigue funcionando. Cada pago dice ahora `cuenta`, `registrado_por`, `avisado_por` y `recibido_por`. Hay dos webhooks nuevos, `entrega.cambio` y `aviso_pago.cambio`: no son eventos de la cadena. En el sandbox, una clave de rastreo que empieza con `CTA` y cuatro cifras sólo existe en la cuenta que termina así. Los avisos de pago existen, por ahora, sólo en el sandbox.

## ADR-135 · Que el deudor sepa dónde pagar desde que firma
Si tu organización ya puso su cuenta de cobro con `ponerCuentaCobro`, el deudor la ve al terminar de firmar y le llega un correo con una liga para volver a verla. No va escrita en el pagaré: si lo endosas, la cuenta cambia y el pagaré no. En los avisos, `motivo` dice si es de una emisión o de un endoso. Si ya endosaste un pagaré y quien lo tiene no ha puesto su cuenta, pídesela con `pedirCuentaCobro`. Existe, por ahora, sólo en el sandbox.

## ADR-136 · Quién va a cobrar una cartera que se entrega
Al endosar una cartera en propiedad, `cobranza` dice quién la va a cobrar: tú, quien la recibe u otra empresa. Puede llevar el contrato de administración. Es una propuesta y no va escrita en el endoso, que es puro y simple. Quien la recibe firma el encargo de todos con `encargarCobroLote`; al firmarse, a cada deudor le llega un correo que dice quién lo atiende y dónde se paga. Existe, por ahora, sólo en el sandbox.

## ADR-137 · La relación de lo que te han endosado
`listarEndosos` y `resumenEndosos` aceptan `relacion=recibidos`: los pagarés que te endosaron, por quién lo hizo. Con `crearAccesoRelacion` también se la puedes compartir a un auditor o a quien te fondea, completa o, con `detalle: totales`, sólo las sumas. Compartirla existe, por ahora, sólo en el sandbox.

## ADR-138 · Quién firmó un endoso y si sus facultades se revisaron
Cada endoso en `circulacion.endosos` trae `firmo`: el nombre de quien firmó por la empresa que endosa, si se dijo, y si sus facultades se revisaron con `representacion`. Revisarlas es opcional al endosar; quien recibe puede pedirlas. `obtenerCuentaCobro` dice también el RFC de la organización.

## ADR-139 · El secreto de una liga no va en la dirección
Las ligas que entrega la API son ahora `https://…/firma/abrir#<secreto>`: mándalas completas, tal como vienen en `url`. Lo que va después del «#» no llega a ningún servidor hasta que la persona abre la página. En las rutas de `/v1` que se autorizan con el secreto de una liga, escribe `liga` en su lugar y manda el secreto en el encabezado `Titula-Liga`; también con el código de una consulta judicial. El cliente de JavaScript ya lo hace: sigue recibiendo `token` y `codigo`. En el sandbox, el secreto en la ruta se acepta hasta el 31 de enero de 2027; en producción, no.

## ADR-140 · El reporte de la verificación de identidad se guarda cifrado
Al aprobarse una verificación, Titula guarda el reporte del proveedor. Puede traer la imagen de la INE y del rostro: por eso va cifrado, no se incluye en el expediente y ninguna ruta de la API lo entrega. Quien firma lo lee antes de empezar. Lo que prueba la verificación es su constancia, que sí va en el expediente y no trae fotos.

## ADR-141 · Cambiar quién cobra, con una sola firma
Quien tiene los pagarés le da el cobro a quien quiera, se lo quita y se lo da a otro cuando quiera. `cambiarQuienCobra` lo hace con una firma para todos los que cobra una persona, o para los que digas: en cada pagaré termina el encargo de `de` y empieza el de `a`. Con `a: null` sólo se lo quitas. Queda como un lote de endosos por firmar, todos o ninguno; revísalo antes con `revisarLoteEndoso` y `de`. En la cadena de cada pagaré quedan `procuracion.cancelada` y `endoso.registrado`, con el mismo `operacion_id`. `motivo` e `instruccion` son opcionales y sólo los ve quien los puso: Titula no pide la causa ni la revisa. Al firmarse le llega a cada deudor un aviso con motivo `cobranza`, que dice quién lo atiende y que la cuenta en la que paga no cambia. Todavía no existe en producción.

## ADR-142 · Cómo va lo que cobra otro: límites, suplente y quien revisa
`listarCarterasEncargadas` trae los pagarés que alguien cobra por encargo de su dueño, agrupados por quién los cobra. No se dan de alta: salen de los endosos en procuración. Cada organización ve las suyas según su papel: `dueno`, `administrador`, `revisor` o `suplente`. `listarPorDevolver` dice cuáles ya vencieron y no se han devuelto, cuáles pidió cancelar quien cobra porque ya se liquidaron y cuáles sigue cobrando, que él lo dice con `decirSigueEnCobro` (ADR-150). En desuso: `obtenerCobranza` compara, pago por pago, lo que cobró el administrador en un mes con lo que llegó a la cuenta de cobro del dueño. El SPEI de un deudor a esa cuenta cuadra solo; lo demás se declara con `declararDeposito`, que busca el SPEI por la suma exacta. El dueño pone límites con `ponerLimitesCartera` y, si uno se pasa, le llega un correo; Titula no le quita el cobro a nadie. Con `designarEnCartera` propone a un suplente o a quien revise, que aceptan con `responderDesignacion`. El administrador y quien revisa entregan su reporte con `entregarReporteCartera`: un PDF con constancia NOM-151, sin e.firma. A quien revisa, las personas físicas le salen sin nombre salvo que el dueño diga otra cosa. Todavía no existe en producción.

## ADR-143 · Qué se puede siempre y cuántos caben en una firma
Endosar, dar el cobro, liberar una garantía o avisar a los deudores se puede con cualquier plan, y también con la bóveda sin costo, de uno en uno. Quitar el cobro se puede siempre, de uno o de todos. Lo que depende del plan es cuántos caben en una firma: 25 en Profesional y 200 en Institucional; `revisarLoteEndoso` lo dice en `por_firma`. La relación de lo que recibiste, la de una fecha anterior y compartirla piden Profesional; cada endoso por separado se ve siempre. Una organización del sandbox sin plan no tiene límites.

## ADR-145 · Titula anota los pagos; no calcula los intereses
Titula gestiona el pagaré: quién lo firmó, quién lo tiene, quién lo cobra, cuánto se le ha pagado y cómo se cancela o se exhibe. No es el sistema de tu cartera: no devenga intereses, no reparte los pagos entre conceptos y no lleva estados de cuenta. `saldo` es el importe del pagaré menos los pagos anotados, no lo que se debe con intereses; esa cifra la lleva tu sistema. `obtenerAdeudo` da una referencia para preparar una demanda y no cambia el registro.

## ADR-146 · Pagaré v10
En el sandbox, los títulos nuevos usan la v10 del pagaré simple (v9 en su versión A1). Dice quién está legitimado para cobrarlo, en qué orden se aplican los pagos parciales, que las reglas de cancelación no limitan el cobro, que quien opera Titula no es parte del pagaré y que su hoja tiene seis espacios para endosos y avales. Los títulos ya creados conservan su texto. Está en revisión legal; producción no cambia.

## ADR-147 · Cuánto fue a capital, y quién dice que ya no se debe nada
En `registrarPago` y en `responderAvisoPago`, `a_capital` dice cuánto del pago fue a la Suma Principal; el `saldo` baja sólo por eso. El importe puede ser mayor que el `saldo`: lo demás queda como intereses y accesorios, sin desglosar. Si no lo mandas, el `saldo` baja por todo el pago y `circulacion.pagos` trae `a_capital: null`. Cuando el capital llega a cero en un pagaré que pacta intereses o que ya había vencido, hay que mandar `queda_pagado`; sin él, 422. Con `false` el pagaré sigue vivo, `circulacion.reserva_intereses` es `true` y puedes anotar pagos con `a_capital` en cero. Si después decides no cobrar los intereses, cancélalo por `pago_total`. Para demandar, sube tu liquidación con `subirDocumento` (`tipo: liquidacion`) y manda su huella en `descargarPaqueteDemanda`: va en lugar de la cuenta de referencia de Titula.

## ADR-150 · Titula no lleva la cuenta de lo que se debe
Titula dice si un pagaré vale, quién lo tiene, quién lo cobra y cómo se exhibe. Cuánto se debe lo lleva tu sistema. Cuando el crédito se liquida, llama a `cancelarTitulo` con `motivo: pago_total` y `pagado_el`: ya no hace falta haber anotado los pagos. El pagaré se cancela y el deudor lo recupera con su sello. Con la doble aprobación encendida, responde 202 y lo aprueba otra persona; apágala con `cambiarDobleAprobacion` si quieres que tu sistema los devuelva solo. Quien cobra por encargo lo puede pedir con la misma operación, y lo resuelve el dueño. `registrarPago` se queda para anotar un abono, que es opcional y conviene antes de endosar: `medio` ya no es obligatorio. Buscar un SPEI, los avisos de pago, los depósitos, los límites, los reportes de cobranza y `obtenerAdeudo` quedan en desuso y no llegan a producción.

## ADR-151 · Cambiar unos pagarés por otros
`crearCambio` cambia de 1 a 25 pagarés del mismo deudor por entre 1 y 10 nuevos. Con uno que sale y varios que entran, lo divide; con varios y uno, los junta. Los nuevos copian al deudor, los avales, el lugar de pago, el vencimiento y los intereses del anterior, salvo que mandes otros, y no pueden sumar más de lo que falta de los anteriores. Cada uno puede salir a tu nombre o al de otra empresa que ya tenga bóveda. Pide la firma con `crearSesionFirma` sobre cualquiera de los nuevos: la misma liga los firma todos. Cuando firma el último, los nuevos nacen y los anteriores se cancelan, todos o ninguno; mientras tanto, los anteriores siguen valiendo. `papel` sirve para pasar a Titula un pagaré que tienes en papel: el electrónico empieza a valer cuando el deudor confirma, con la liga de `devolverPapel`, que ya recibió el suyo. `retirarCambio` lo deja sin efecto. Está en revisión legal; por ahora sólo existe en el sandbox.

## ADR-152 · La administración de cartera no cuesta
Ver cuáles de tus pagarés vencieron sin devolverse, poner un suplente, pedir que alguien revise y escribirse con quien cobra se puede siempre: con cualquier plan, con la bóveda sin costo y con el plan suspendido, sin límite de pagarés. En `listarCarterasEncargadas` y en los planes, `administracion` queda en desuso: `true` y `null`. Entre el 29 de diciembre de 2026 y esta versión se vendió aparte en el sandbox; `comprar` ya no la acepta, `listarComplementos` contesta una lista vacía y `cambiarComplemento`, 409.

## ADR-153 · Emitir sin plan, con pagarés sueltos
Quien sólo tiene su bóveda sin costo puede emitir, dividir, juntar o pasar del papel si compra los pagarés que va a crear, sin mensualidad. Con `comprar` y `concepto: paquete`, `titulos` es cuántos quiere, desde uno; valen 12 meses. `obtenerPlan` dice en `sueltos` cuántos le quedan y a cómo están. Uno se aparta al crearlo y se gasta cuando nace; si se anula, regresa. Con `concepto: plan` también puede contratar un plan desde su cuenta. Antes de la primera compra, una persona que administra verifica su identidad una sola vez con `verificarIdentidadOrganizacion`. Crear pagarés con un sistema sigue pidiendo Profesional.

## ADR-154 · Se cobran dos cosas: el pagaré que creas y la persona que verificas
La regla es la misma con cualquier plan y con la bóveda sin costo. Endosos, avales, garantías, encargos de cobro y cancelaciones vienen incluidos. Verificar a una persona con su INE y su rostro cuesta lo mismo para todos: la paga quien pide la firma, cuenta cuando firma y una sola vez por liga, aunque con ella firme varios pagarés. Con un plan se cobra con el consumo del mes. Sin plan se compra antes, en `comprar`, con `verificaciones`; `obtenerPlan` dice cuántas quedan en `sueltos.verificaciones`. Si algo falta, la respuesta es 403 con `faltan`: cuántos pagarés y cuántas verificaciones. Un plan se puede pagar por año con `periodo: anio`: diez meses por doce, con los pagarés del año juntos desde el primer día. Los paquetes de 25, 100 y 500 ya no se venden; los comprados valen hasta su fecha. En desuso: `endoso_o_aval` (siempre `0.00`), `paquetes` en `listarPlanes` (siempre vacío) y `costo` en `revisarLoteEndoso` (siempre null).

## ADR-155 · Extinguir un pagaré siempre pide poder cancelarlo
Un cambio (`crearCambio` con `anteriores`) y un pagaré que sustituye a otro (`crearTitulo` con `sustituye`) cancelan los anteriores: además de `titulos:emitir` piden `titulos:cancelar`, y `titulos:endosar` si alguno sale a la orden de otro. A una persona se le pide haber entrado hace poco con su segundo factor. Con la doble aprobación encendida, si los nuevos suman menos o alguno sale a la orden de otro, el cambio nace `por_aprobar` y otra persona llama a `aprobarCambio`. Uno en garantía no se sustituye. El abono que deja el capital en cero abre una solicitud de cancelación, en lugar de cerrar el pagaré, si lo anota quien cobra por encargo o si la doble aprobación está encendida.

## ADR-156 · Se firma con la e.firma, no con el sello digital de facturar
Titula rechaza con 422 el certificado de sello digital (CSD) del SAT, aunque sea de la misma empresa.

## ADR-157 · Que uno no detenga a los demás, y que lo caído se diga
Nadie espera un pagaré ocupado más de 15 segundos: `409` con `type` `ocupado` y `Retry-After`. Una operación con la misma `Idempotency-Key` que sigue en curso contesta `409` `en-curso`; si la primera se quedó a medias, a los 10 minutos se puede repetir, y si sí se había hecho contesta `ya-se-hizo` sin repetirla. Si el proveedor que verifica identidades o el que sella la hora no contesta, la respuesta es `503`, no se registró nada y se vuelve a intentar. Si tu destino de avisos no contesta, todos los avisos que lo esperan se posponen juntos.

## ADR-158 · Topes a lo que llega
El cuerpo es un objeto JSON en UTF-8, sin caracteres nulos y sin anidar de más. Los errores de forma dicen qué campo y qué corregir. Un `500` trae `rastreo`: mándanoslo y con eso lo encontramos. Las respuestas que se guardan para tus reintentos van cifradas con una clave que sale de tu propia `Idempotency-Key`, y se borran a los 30 días. Mientras el texto del pagaré no esté aprobado, emitir en producción contesta `503`.

## ADR-159 · Qué prueba un expediente y qué no
El verificador abierto da tres resultados: `integro` (sale con 0), `incompleto` (2: nada se contradice, pero falta algo) y `no_pasa` (1). Exige que cada prueba de inclusión sea de un evento de la cadena, que cada evento tenga la suya y que venga cada documento que los eventos citan. Dice hasta qué evento y qué día prueba el expediente: lo posterior sólo lo sabe el registro, así que siempre hay que consultar el folio.

## ADR-160 · Lo que leen el juez y el deudor dice todo lo que Titula sabe
La consulta judicial dice si ya se pidió cancelar el pagaré y qué día se dijo que se liquidó, cómo terminó, por cuáles se cambió y de cuál viene. En cada firma, `ante_el_sat` dice qué contestó el SAT sobre esa e.firma: `vigente`, `por_confirmar` o `revocada`. El estado del pagaré no cambia por eso.

## ADR-161 · Suspender no cambia lo comprado, y sólo se descuenta lo que se pagó
Al pagar un año se descuenta lo que te quedaba por usar, hasta donde lo hayas pagado. Lo que emitas entre pedir el cobro y pagarlo sale del año.

## ADR-163 · Lo que está en desuso no llega a producción
Quince operaciones marcadas como `x-solo-sandbox` sólo existen en el sandbox. No las uses en algo nuevo. Producción le pregunta al SAT, en cada firma, si la e.firma está revocada.

## ADR-164 · La liga usada, y las firmas que no llegaron a ser un pagaré
Después de firmar, la liga sólo dice que ya se firmó; quien firmó se queda con otra para seguir su pagaré, que Titula no conoce. Mientras un pagaré no nace, o si se anuló con firmas puestas, el PDF se entrega sin ellas y no hay expediente.

## ADR-165 · Quién lo hizo
Cada operación que cambia algo, y cada descarga de un PDF o de un expediente, queda anotada con la persona o el cliente de API que la hizo. El administrador la consulta con `listarBitacora`. No se puede borrar.

## ADR-167 · Testigos fuera del alcance de quien administra la base
La cabecera y el sello de cada lote se copian a un almacén aparte donde nada se puede borrar ni cambiar durante 20 años, y se comparan todos los días. Así, borrar un acto ya sellado se nota aunque lo haga alguien de Titula.

## ADR-169 · Los sellos de los lotes se renuevan cada año
El certificado de quien pone un sello de tiempo vence. Antes de eso, Titula sella otra vez los sellos anteriores. La prueba de inclusión trae `renovaciones`, y el verificador abierto comprueba la cadena completa sin preguntarle a Titula. Un expediente que bajaste antes de una renovación sigue siendo válido mientras valga su sello; si es de hace años, baja otro.

## ADR-173 · A dónde transferir, y quién no pudo
Un cobro por SPEI trae `transferencia`: CLABE, banco y referencia, para enseñarlos en tu propia pantalla. En el sandbox la CLABE son dieciocho ceros. `listarBitacora` dice de qué pagaré se trata cada renglón y anota también lo que una persona intentó sin tener permiso (`resultado` 403).

## ADR-174 · La liga de firma puede salir por correo
`crearSesionFirma` y `crearSesionFirmaLote` con `enviar_por: correo` y `correo` le mandan la liga a quien firma. `correo_enviado` dice si salió; la `url` se devuelve siempre. Titula no guarda la dirección. Hasta cinco veces en 24 horas a un mismo firmante y 200 por organización; después responde 429.

## ADR-175 · A quien mandó las ligas se le avisa cuando ya se firmó
Si una persona manda las ligas por correo desde la consola, recibe un correo cuando firma el último. A un cliente de API no se le escribe: se entera por webhook.

## ADR-176 · Permiso antes de ver la INE y el rostro
Antes de abrir la cámara, la persona lee para qué se usan su INE y su rostro, quién los guarda y qué pasa si no quiere, y lo autoriza. Titula guarda el texto y la hora. Si el paso lo pinta tu sistema, enseña `permiso` completo y manda su `huella`; en la liga de firma lo hace la página de Titula.
