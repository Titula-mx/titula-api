# Huella visual · versión 1

La huella visual es un dibujo (un guilloché) que sale de la huella SHA-256 de un documento. El mismo documento siempre dibuja el mismo patrón. Un documento con un solo bit distinto dibuja otro. Titula lo muestra igual en la página de firma, en el PDF, en la consola y en el verificador. Cualquiera puede volver a dibujarlo con este documento y comprobar que coincide (ADR-049).

**No es una firma ni un sello.** No prueba quién firmó ni cuándo; eso lo prueban la firma, la constancia NOM-151 y el registro. Hace visible a simple vista la huella criptográfica que esas pruebas ya usan.

**La versión 1 no cambia nunca.** Cualquier cambio, aunque sea de un redondeo, sería otra versión con sus propios vectores de prueba. Si no fuera así, los títulos ya emitidos dibujarían otra cosa y el verificador diría que no coinciden.

## Entrada

`H`: 32 bytes de un SHA-256. Un título muestra dos:

- **La huella del título** (`hash_titulo`): el SHA-256 de los datos del título en JCS (RFC 8785), los mismos que el PDF lleva adjuntos como `titulo.json`. Desde la primera firma no cambia nunca (antes, sólo si se firma otro día: ADR-118) y se puede recalcular con el puro archivo.
- **La huella de la versión** (`hash_pdf_vigente`): el SHA-256 del PDF vigente. Cambia con cada firma o acto firmado dentro del título (ADR-026).

La huella del título no se publica junto al folio en la verificación pública: los datos de un título se pueden adivinar en parte, y su huella serviría para confirmar una suposición (ADR-049).

## Constantes

| Nombre | Valor |
|---|---|
| `N` | 2048 pasos de ángulo por vuelta |
| `Q` | 14 (en la tabla, 1.0 vale 16384) |
| `DOMINIO` | los bytes UTF-8 de `titula.huella-visual.v1` seguidos de un byte 0x00 |
| `RADIO_MAX` | 960 |

## Tabla de senos

`SENO[k] = redondear(sen(2πk/N) · 16384)` para `k = 0 … 2047`, al entero más cercano. Ningún valor queda a menos de 0.0003 de un medio, así que cualquier función seno de doble precisión produce la misma tabla. Las implementaciones deben comprobarla contra estos valores:

- SHA-256 de la tabla escrita en enteros de 16 bits con signo, big-endian y en orden: `e21ea852f8b7553a2fb1b2a673bbd2178425270e53925760ef74277616b98f2e`;
- `Σ SENO[k] = 0`, `Σ k·SENO[k] = −10937063424`, `Σ SENO[k]² = 274879168324`.

`COS(k) = SENO[(k + 512) mod N]`.

## Flujo de números

Bloque `i` (con `i = 0, 1, 2, …`): `SHA-256(DOMINIO ‖ H ‖ i)`, donde `i` va en 4 bytes big-endian. Los bloques se concatenan. `U()` lee los siguientes 2 bytes como entero sin signo big-endian.

## Parámetros

```
n = 5 + U() mod 4                       # de 5 a 8 curvas
para j = 0 … n−1:
    R = 16 + U() mod 20                 # 16 … 35
    r = 3 + U() mod (R − 6)             # 3 … R−4
    mientras mcd(R, r) > 1:             # primos entre sí: la curva se recorre una sola vez
        r = 3 + (r − 2) mod (R − 6)
    d = 1 + U() mod (2r)                # 1 … 2r
    giro = U() mod N
    radio = RADIO_MAX − piso(560 · j / n)
```

Los valores de `U()` se consumen en ese orden exacto.

## Puntos

Cada curva es una hipotrocoide girada y escalada, calculada sólo con enteros. Con `A = R − r`, `cg = COS(giro)`, `sg = SENO(giro)` y `D = (A + d) · 2^28`, para `m = 0 … N−1`:

```
a = (r · m) mod N
b = (A · m) mod N
X = A · COS(a) + d · COS(b)
Y = A · SENO(a) − d · SENO(b)
x = redondeo((X·cg − Y·sg) · radio, D)
y = redondeo((X·sg + Y·cg) · radio, D)
```

`redondeo(p, D) = piso((2p + D) / (2D))`: al entero más cercano y los medios hacia arriba, también con `p` negativo. Un punto igual al anterior se omite. Los puntos quedan en coordenadas SVG, entre −1000 y 1000.

Los productos intermedios no pasan de 2^47. Caben exactos en un número de doble precisión, como los de JavaScript, pero la división debe calcularse como piso exacto. La implementación de referencia corrige el cociente con el residuo.

## Forma canónica

Cada curva se escribe como `Mx y Lx y … Lx y Z`. Los números van en decimal, con signo menos cuando son negativos. Cada punto es `x`, un espacio e `y`. `M` y `L` van pegadas a la `x`, y entre un punto y la `L` siguiente hay un espacio, igual que antes de la `Z`. Ejemplo: `M960 0 L959 12 Z`. Las curvas van en orden y separadas por un salto de línea (`\n`), sin salto final. El SHA-256 de ese texto en UTF-8 identifica el dibujo. Los vectores de prueba lo usan.

## Cómo se dibuja

En un lienzo `viewBox="-1000 -1000 2000 2000"`: cada curva sin relleno, con trazo de 3 unidades y uniones redondeadas, y un anillo de radio 985. El color y el tamaño en pantalla cambian según el lugar (verde sello sobre papel, verde claro sobre azul tinta). El color no forma parte de la huella; los puntos sí.

## Vectores de prueba

`vectores/huella-visual-v1.json` trae entradas fijas con sus parámetros, el número de puntos de cada curva, los primeros puntos de la primera curva y el SHA-256 de la forma canónica. Dos de ellas difieren en un solo bit y dibujan patrones distintos.

Titula recalcula estos vectores con una implementación independiente en el validador de la especificación. Además, prueba contra ellos sus dos implementaciones, la del servidor (que dibuja el PDF) y la del navegador, y exige los mismos puntos. La del navegador se prueba en Node y en Chromium.
