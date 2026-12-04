"""Verificación de la cadena de eventos de un título (spec/eventos.md §3).

Sólo depende de la canonicalización: el mismo archivo se publica en el verificador abierto (ADR-034), así que
cualquiera puede correr exactamente esta función sin Titula.
"""
from __future__ import annotations

from . import canon


def verificar_cadena(eventos: list[dict]) -> tuple[bool, str]:
    """Recalcula la cadena completa. Cualquier tercero puede correr exactamente esta función."""
    if not eventos:
        return False, "el título no tiene eventos"
    previo = None
    folio = eventos[0]["folio"]
    for i, e in enumerate(eventos, start=1):
        if e.get("folio") != folio:
            return False, f"evento {i}: pertenece a otro folio"
        if e.get("secuencia") != i:
            return False, f"evento {i}: secuencia {e.get('secuencia')} fuera de orden"
        if e.get("hash_anterior") != previo:
            return False, f"evento {i}: hash_anterior no coincide con el evento previo"
        if i == 1 and e.get("tipo") != "titulo.creado":
            return False, "el primer evento no es titulo.creado"
        sin_hash = {k: v for k, v in e.items() if k != "hash"}
        if canon.hash_objeto(sin_hash, e["hash"]["alg"]) != e["hash"]:
            return False, f"evento {i}: el contenido no corresponde a su hash"
        previo = e["hash"]
    return True, "íntegra"
