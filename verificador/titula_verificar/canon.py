"""Canonicalización JCS (RFC 8785) y hashes con algoritmo declarado (ADR-005)."""
from __future__ import annotations

import hashlib
from typing import Any

import rfc8785

ALGORITMO_POR_DEFECTO = "sha-256"
_ALGORITMOS = {
    "sha-256": hashlib.sha256,
    "sha-384": hashlib.sha384,
    "sha-512": hashlib.sha512,
    "sha3-256": hashlib.sha3_256,
}


def jcs(obj: Any) -> bytes:
    """Bytes canónicos de un objeto JSON. El formato prohíbe flotantes: los montos van como texto."""
    _sin_flotantes(obj)
    return rfc8785.dumps(obj)


def _sin_flotantes(obj: Any) -> None:
    if isinstance(obj, float):
        raise ValueError("el formato de Titula no admite números de punto flotante")
    if isinstance(obj, dict):
        for v in obj.values():
            _sin_flotantes(v)
    elif isinstance(obj, list):
        for v in obj:
            _sin_flotantes(v)


def hash_bytes(datos: bytes, alg: str = ALGORITMO_POR_DEFECTO) -> dict:
    if alg not in _ALGORITMOS:
        raise ValueError(f"algoritmo no permitido: {alg}")
    return {"alg": alg, "valor": _ALGORITMOS[alg](datos).hexdigest()}


def hash_objeto(obj: Any, alg: str = ALGORITMO_POR_DEFECTO) -> dict:
    return hash_bytes(jcs(obj), alg)


def coincide(h: dict, datos: bytes) -> bool:
    return hash_bytes(datos, h["alg"])["valor"] == h["valor"]
