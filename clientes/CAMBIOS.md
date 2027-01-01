# Titula · Cambios de la API

Lo más nuevo, arriba. Mientras la versión empiece con 0, algo puede cambiar sin convivir con lo anterior; aquí se dice siempre, con lo que te toca hacer. Lo que se deja de usar se marca primero como «en desuso» y sigue funcionando en el sandbox.

## Enero de 2027 · segunda parte

**Te toca hacer algo**

- **La liga de firma ya no sirve para consultar.** Después de firmar sólo dice «Ya firmaste este pagaré». La persona se queda con su propia liga, que Titula no conoce. Si tu sistema guardaba la primera para enseñarle el pagaré al deudor, mándale tú una copia (`descargarCopiaSimple` o `descargarDocumento`).
- **Un pagaré con firmas que aún no nace, o que se anuló así, se descarga sin ellas,** y su expediente responde 409. Antes se podía bajar un PDF firmado que nunca llegó a ser pagaré.
- **Antes de ver la INE y el rostro, la persona lo autoriza** (ADR-176). En la liga de firma lo pide la página: no cambia nada. Si tu sistema usa `verificarIdentidadContratacion`, `verificarIdentidadOrganizacion` o `verificarIdentidadRecuperacion`, enseña `permiso` y manda su `huella`; sin ella responden 422.
- **Seis verificaciones de identidad por firmante y pagaré en 24 horas.** Al llegar al tope, la página le dice a la persona cuándo volver.

**Nuevo**

- `listarBitacora`: quién hizo qué en tu organización, y quién no pudo.
- `crearSesionFirma` y `crearSesionFirmaLote` con `enviar_por: correo` le mandan la liga a quien firma. Si la manda una persona desde la consola, se le avisa cuando firman todos.
- `Cobro.transferencia`: la CLABE, el banco y la referencia de un pago por SPEI.
- `obtenerPruebaInclusion` trae `renovaciones`. Vacío hasta que se cumpla el primer año. Si verificas con el verificador abierto, baja el actual.
- `Cobro.estado` puede ser `por_devolver`: el SPEI llegó cuando la compra ya no procedía.

**En producción no va a existir** lo que ya estaba en desuso, salvo `obtenerAdeudo` y `declararPagoPrevio`. En la especificación lleva `x-solo-sandbox`.

## Enero de 2027 · primera parte

**Te toca hacer algo**

- **Para cancelar por liquidación basta el día en que se pagó** (ADR-150): `cancelarTitulo` con `motivo: pago_total` y `pagado_el`. Ya no se compara contra los pagos anotados.
- **La doble aprobación está encendida por omisión.** Una liquidación que mande tu sistema responde 202 y espera a otra persona. Si quieres que se cancele sola, una persona la apaga con `cambiarDobleAprobacion`.
- **Las verificaciones de identidad se cobran** (ADR-154): cuentan cuando la persona firma, una vez por liga, y las paga quien pide la firma.
- **`sustituye` pide también el alcance `titulos:cancelar`** (ADR-155). Lo mismo `crearCambio`.
- **Un campo que no existe responde 422** en todas las operaciones. Antes algunas lo ignoraban. Los booleanos tienen que ser booleanos: `"false"` ya no se acepta.
- **Con el sello digital de facturar (CSD) no se firma** (ADR-156). Sólo con la e.firma.

**Nuevo**

- `crearCambio` y lo que lo acompaña: dividir, juntar o pasar un pagaré del papel (ADR-151).
- `resultado: incompleto` en el verificador abierto: nada se contradice, pero falta algo (ADR-159).
- 409 con `type` propio cuando una operación sigue en curso o el pagaré está ocupado, con `Retry-After`.

**En desuso**

- Buscar un SPEI, los avisos de pago, los reportes de cobranza y los complementos. La guía trae la lista, en la sección 5.
