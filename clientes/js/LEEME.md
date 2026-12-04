# Cliente de Titula en JavaScript

`titula.mjs` es el cliente oficial (ADR-022). Es un solo archivo, sin dependencias. Corre en Cloudflare Workers (funciones de Base44), Deno, Node 20+ y navegadores modernos. Cópialo tal cual a tu proyecto y, para actualizarlo, reemplázalo completo.

La guía completa de integración (alcances, ciclo de vida del pagaré, avisos y la lista para pasar a producción) está en `clientes/GUIA.md`.

## Tipos

El archivo trae sus tipos en JSDoc. Si tu proyecto revisa tipos (TypeScript con `checkJs`, `deno check`, `// @ts-check`), el cliente no agrega avisos, el editor completa cada método y sus argumentos, y se marcan errores como un método mal escrito, un `secreto` o una `api` faltantes, o leer `contenidos` en lugar de `contenido`. Los tipos principales son `ClienteTitula`, `OpcionesCliente`, `ArgsOperacion`, `Descarga` y `Aviso`.

## Credenciales

- La llave es el JSON del usuario de servicio que crea Titula en Zitadel. Guárdala como secreto de tu plataforma (en Base44, `TITULA_SANDBOX_LLAVE`). Nunca la pongas en el código, en un chat ni en un repositorio.
- El cliente pide el token a Zitadel con esa llave y lo guarda en memoria hasta un minuto antes de que venza.
- La API nunca recibe la llave del firmante ni su contraseña: el firmante firma en la página de Titula (ADR-012).

```js
// Función de Base44 (Cloudflare Workers). En otro entorno, lee los secretos como acostumbres.
import { secrets } from "base44:runtime";
import { crearCliente } from "./titula.mjs";

const titula = crearCliente({
  api: "https://titula-api-921216405450.northamerica-south1.run.app",   // origen del sandbox (hoy, Cloud Run)
  llave: secrets.get("TITULA_SANDBOX_LLAVE"),
  zitadel: { dominio: "titula-sandbox-3ze23e.us1.zitadel.cloud", proyectoId: "401955729310774522" },
});
```

## Crear un pagaré y pedir la firma

Cada operación que crea o mueve un título exige `idempotencia`. Derívala de tu propio registro, para que un reintento repita la misma llave y no cree otro título:

```js
const titulo = await titula.crearTitulo({
  idempotencia: `portal-pagare-${registro.id}-v${registro.version}`,
  cuerpo: {
    plantilla_id: "pl_pagare_simple",
    importe: { monto: "150000.00", moneda: "MXN" },   // texto decimal, nunca número
    // beneficiario, suscriptores, vencimiento, lugar_pago, referencia_externa…
  },
});

const sesion = await titula.crearSesionFirma({
  folio: titulo.folio,
  idempotencia: `portal-firma-${registro.id}-${firmanteId}`,
  cuerpo: { firmante_id: firmanteId, url_retorno: "https://tu-portal.example/proveedor/pagare" },
});
// Manda al firmante a sesion.url. `url_retorno` debe estar en los orígenes registrados de tu cliente (ADR-021).
```

Un método por cada `operationId` de `spec/openapi.yaml`. Los parámetros de ruta van por nombre (`folio`, `evento_id`, `webhook_id`); además, `consulta`, `cuerpo` e `idempotencia`. Las descargas (`descargarDocumento`, `descargarExpediente`) devuelven `{ contenido, tipo }`.

## Errores

- `ErrorUso`: el cliente detectó un error antes de llamar. Ejemplos: falta la idempotencia, un monto como número, un folio con caracteres de ruta, una dirección sin `https`.
- `ErrorTitula`: la API respondió con error, o no respondió (`estado` 0). Trae `estado`, `titulo`, `detalle` y el `problema` completo (RFC 9457). Nunca trae el token.

Los reintentos son automáticos sólo en lecturas y en operaciones con idempotencia, ante fallas de red, 429, 502, 503 o 504. Un 401 se reintenta una vez con token nuevo.

## Avisos

Valida la firma sobre los bytes tal como llegaron. No vuelvas a serializar el JSON antes de validar.

```js
import { secrets } from "base44:runtime";
import { leerAviso } from "./titula.mjs";

export default async function (req) {
  const cuerpo = new Uint8Array(await req.arrayBuffer());
  let aviso;
  try {
    aviso = await leerAviso({
      secreto: secrets.get("TITULA_SANDBOX_AVISOS"),
      firma: req.headers.get("Titula-Firma"),
      avisoId: req.headers.get("Titula-Aviso-Id"),
      cuerpo,
    });
  } catch {
    return new Response("firma inválida", { status: 401 });
  }
  // 1. Ignora `aviso.id` si ya lo procesaste.
  // 2. Vuelve a leer el título con titula.obtenerTitulo({ folio: aviso.evento.folio }) antes de cambiar nada.
  return new Response(null, { status: 204 });
}
```

Responde 2xx sólo cuando ya guardaste el aviso. Titula reintenta durante 4 días. Si algo se perdió, recupéralo con `listarAvisos`.

## Pruebas

`tests/test_cliente_js.py` lo prueba en Node, Deno y workerd (el motor de Cloudflare Workers) contra el servidor real y un Zitadel de pruebas. También compara la lista de operaciones y el tipo `ClienteTitula` con la especificación, y revisa los tipos con TypeScript, en modo estricto y en el modo laxo que usa Base44.
