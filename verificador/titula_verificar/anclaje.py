"""Anclaje por lotes (spec/eventos.md §4, ADR-014).

Árbol de Merkle de RFC 9162 §2.1 sobre los hashes de los eventos, cabecera del lote encadenada a la anterior,
y verificación de una prueba de inclusión que cualquier tercero puede correr sin consultar a Titula.
"""
from __future__ import annotations

import asyncio
import base64
import datetime as dt
import hashlib

from asn1crypto import cms, tsp

from . import canon

ARBOL = "rfc9162-sha256"
FORMATO_LOTE = "titula.lote/0.1"
FORMATO_RENOVACION = "titula.renovacion/0.1"


def hoja(datos: bytes) -> bytes:
    return hashlib.sha256(b"\x00" + datos).digest()


def nodo(izquierda: bytes, derecha: bytes) -> bytes:
    return hashlib.sha256(b"\x01" + izquierda + derecha).digest()


def _corte(n: int) -> int:
    """Mayor potencia de 2 menor que n (n > 1)."""
    k = 1
    while k * 2 < n:
        k *= 2
    return k


def raiz(hojas: list[bytes]) -> bytes:
    if not hojas:
        raise ValueError("un lote no puede estar vacío")
    if len(hojas) == 1:
        return hoja(hojas[0])
    k = _corte(len(hojas))
    return nodo(raiz(hojas[:k]), raiz(hojas[k:]))


def camino(indice: int, hojas: list[bytes]) -> list[dict]:
    """Hermanos desde la hoja hasta la raíz, cada uno con el lado en que está."""
    if not 0 <= indice < len(hojas):
        raise IndexError("índice fuera del lote")
    if len(hojas) == 1:
        return []
    k = _corte(len(hojas))
    if indice < k:
        return camino(indice, hojas[:k]) + [{"lado": "derecha", "hash": raiz(hojas[k:]).hex()}]
    return camino(indice - k, hojas[k:]) + [{"lado": "izquierda", "hash": raiz(hojas[:k]).hex()}]


def recorrer(datos_hoja: bytes, pasos: list[dict]) -> bytes:
    actual = hoja(datos_hoja)
    for paso in pasos:
        hermano = bytes.fromhex(paso["hash"])
        if len(hermano) != 32 or paso["lado"] not in ("izquierda", "derecha"):
            raise ValueError("paso del camino mal formado")
        actual = nodo(hermano, actual) if paso["lado"] == "izquierda" else nodo(actual, hermano)
    return actual


def lados_esperados(indice: int, tamano: int) -> list[str]:
    """Lados de los hermanos (de la hoja a la raíz) que RFC 9162 deriva del índice y el tamaño del lote.

    Atar el camino al índice impide presentar el mismo evento en otra posición del lote.
    """
    if not 0 <= indice < tamano:
        raise ValueError("índice fuera del lote")
    lados = []
    while tamano > 1:
        k = _corte(tamano)
        if indice < k:
            lados.append("derecha")
            tamano = k
        else:
            lados.append("izquierda")
            indice, tamano = indice - k, tamano - k
    return list(reversed(lados))


# ---------- sello de tiempo RFC 3161 ----------

def datos_sello(token_der: bytes) -> dict:
    """Número de serie, fecha y huella sellada de un token RFC 3161."""
    ci = cms.ContentInfo.load(token_der)
    info = ci["content"]["encap_content_info"]["content"].parsed
    if not isinstance(info, tsp.TSTInfo):
        raise ValueError("el token no contiene un TSTInfo")
    imprint = info["message_imprint"]
    return {
        "referencia": str(info["serial_number"].native),
        "fecha": info["gen_time"].native.isoformat().replace("+00:00", "Z"),
        "alg": imprint["hash_algorithm"]["algorithm"].native,
        "huella": imprint["hashed_message"].native,
    }


def _validar_sello(token_der: bytes, huella: bytes, raices: list, momento=None) -> dict:
    """`momento`: cuándo se probó que ya existía. Sin él, el certificado del sello tiene que valer hoy."""
    from pyhanko.sign.validation.generic_cms import validate_tst_signed_data
    from pyhanko_certvalidator import ValidationContext

    d = datos_sello(token_der)
    if d["alg"] != "sha256" or d["huella"] != huella:
        return {"valido": False, "motivo": "el sello no cubre la huella de este lote"}
    firmado = cms.ContentInfo.load(token_der)["content"]

    async def _v():
        vc = ValidationContext(trust_roots=raices, **({"moment": momento} if momento else {})) if raices else None
        return await validate_tst_signed_data(firmado, vc, lambda _alg: huella)

    estado = asyncio.run(_v())
    valido = bool(estado["valid"] and estado["intact"])
    confiable = (estado.get("trust_problem_indic") is None and estado.get("validation_path") is not None) if raices else None
    return {"valido": valido, "confiable": confiable, "fecha": d["fecha"], "referencia": d["referencia"],
            "motivo": None if valido else "la firma del sello no es válida"}


def _renovado(sello: bytes, renovaciones: list, raices: list, momento=None) -> dict | None:
    """ADR-169: la cadena de renovaciones de un sello. Devuelve a más tardar cuándo existía, o por qué no se sostiene. None si no es de ese sello.

    Se arma hacia adelante (cada renovación contiene el sello anterior) y se comprueba hacia atrás: el último sello vale hoy, y cada uno de
    los otros valía en la fecha que prueba el que le sigue."""
    if not renovaciones:
        return None
    pasos, anterior = [], sello
    for i, r in enumerate(renovaciones):
        c = r["cabecera"]
        if c.get("formato") != FORMATO_RENOVACION or c.get("arbol") != ARBOL or canon.hash_objeto(c) != r["huella"]:
            return {"motivo": "una renovación no corresponde a su huella"}
        if [p["lado"] for p in r["camino"]] != lados_esperados(int(r["indice"]), c["cantidad"]) \
                or recorrer(hashlib.sha256(anterior).digest(), r["camino"]).hex() != c["raiz"]["valor"]:
            return None if i == 0 else {"motivo": "una renovación no contiene el sello de la anterior"}
        anterior = base64.b64decode(r["sello"])
        pasos.append((anterior, bytes.fromhex(r["huella"]["valor"])))
    for token, huella in reversed(pasos):
        v = _validar_sello(token, huella, raices, momento)
        if not v["valido"] or v["confiable"] is False:
            return {"motivo": "el sello de una renovación no es válido o no es de confianza"}
        momento = dt.datetime.fromisoformat(v["fecha"].replace("Z", "+00:00"))
    return {"momento": momento}


# ---------- verificación de una prueba ----------

def verificar_prueba(prueba: dict, evento: dict | None = None, raices_tsa: list | None = None, momento: dt.datetime | None = None) -> dict:
    """Comprueba una prueba de inclusión (eventos.md §4.6). No consulta a Titula.

    Si se da el evento, también recalcula su hash. Si se dan raíces, valida la firma del sello del PSC.
    `momento`: comprobarla como si fuera esa fecha; sin él, hoy.
    Un anclaje de cadena pública se reporta, pero su `.ots` se verifica con un cliente de OpenTimestamps.
    """
    r = {"evento": None, "camino": False, "huella": False, "anclajes": [], "valida": False, "motivo": None}
    try:
        lote = prueba["lote"]
        if lote.get("arbol") != ARBOL or lote.get("formato") != FORMATO_LOTE:
            r["motivo"] = "formato de lote desconocido"
            return r
        if evento is not None:
            sin_hash = {k: v for k, v in evento.items() if k != "hash"}
            r["evento"] = (canon.hash_objeto(sin_hash) == evento.get("hash") == prueba["evento_hash"]
                           and evento.get("id") == prueba["evento_id"])
            if not r["evento"]:
                r["motivo"] = "el evento no corresponde a la prueba"
                return r
        indice, tamano = int(prueba["indice"]), int(prueba["tamano"])
        if tamano != lote["cantidad"] or [p["lado"] for p in prueba["camino"]] != lados_esperados(indice, tamano):
            r["motivo"] = "el camino no corresponde al tamaño del lote"
            return r
        calculada = recorrer(bytes.fromhex(prueba["evento_hash"]["valor"]), prueba["camino"])
        r["camino"] = calculada.hex() == lote["raiz"]["valor"]
        if not r["camino"]:
            r["motivo"] = "el camino no lleva a la raíz del lote"
            return r
        huella = canon.hash_objeto(lote)
        r["huella"] = huella == prueba["huella_lote"]
        if not r["huella"]:
            r["motivo"] = "la huella no corresponde a la cabecera del lote"
            return r
        huella_bytes = bytes.fromhex(huella["valor"])
        for a in prueba["anclajes"]:
            if a["tipo"] == "sello_tiempo_psc":
                sello = base64.b64decode(a["prueba"])
                ren = _renovado(sello, prueba.get("renovaciones") or [], raices_tsa or [], momento)
                v = (_validar_sello(sello, huella_bytes, raices_tsa or [], (ren or {}).get("momento", momento)) if not (ren or {}).get("motivo")
                     else {"valido": False, "motivo": ren["motivo"]})
            else:
                v = {"valido": None, "motivo": "verificar el archivo .ots con un cliente de OpenTimestamps"}
            r["anclajes"].append({"tipo": a["tipo"], "red": a.get("red"), "fecha": a["fecha"], **v})
        sellos = [a for a in r["anclajes"] if a["tipo"] == "sello_tiempo_psc"]
        r["valida"] = bool(sellos) and all(a["valido"] and a.get("confiable") for a in sellos)
        if not r["valida"]:
            r["motivo"] = "ningún sello del PSC válido y de confianza cubre la huella"
    except (KeyError, TypeError, ValueError) as ex:
        r["motivo"] = f"prueba mal formada: {ex}"
    return r
