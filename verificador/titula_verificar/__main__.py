"""Verifica un expediente de Titula (el ZIP que entrega la API o la consulta judicial) sin conectarse a Titula.

Comprueba:
1. la cadena de eventos (archivo 3): cada evento canonicalizado con JCS sin su hash da su SHA-256, y cada uno
   apunta al anterior;
2. la prueba de inclusión de cada evento anclado (archivo 6): el camino de Merkle llega a la raíz del lote y el sello
   de tiempo cubre la cabecera del lote;
3. que la huella del PDF vigente (archivo 1) sea la que el registro calcula a partir de los eventos, con la misma
   regla que usa Titula (estado.py).

Las firmas del PDF se validan aparte, con un validador de firmas PAdES (por ejemplo, el validador DSS de la Comisión
Europea), con las raíces del archivo 5.

Uso:
    titula-verificar expediente.zip [--raices raices.pem]

Sin --raices usa las del propio expediente (archivo 5) y lo advierte: para una verificación independiente, compara
esas raíces con las publicadas por cada autoridad o pásalas tú.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import logging
import sys
import zipfile
from pathlib import Path

from asn1crypto import pem, x509

from . import anclaje, estado
from .cadena import verificar_cadena


def _raices(datos: bytes) -> list:
    return [x509.Certificate.load(der) for _, _, der in pem.unarmor(datos, multiple=True)]


def _archivo(z: zipfile.ZipFile, prefijo: str) -> str | None:
    """El primer archivo del expediente cuyo nombre empieza con el número indicado (p. ej. «3 »)."""
    return next((n for n in sorted(z.namelist()) if n.startswith(prefijo)), None)


def verificar(ruta: Path, raices_ruta: Path | None = None) -> dict:
    with zipfile.ZipFile(ruta) as z:
        n_eventos, n_pruebas, n_raices = _archivo(z, "3 "), _archivo(z, "6 "), _archivo(z, "5 ")
        pdf = next((n for n in sorted(z.namelist()) if n.startswith("1 ") and n.endswith(".pdf")), None)
        if not n_eventos:
            return {"valido": False, "motivo": "el expediente no trae la cadena de eventos (archivo 3)"}
        eventos = json.loads(z.read(n_eventos))
        pruebas = json.loads(z.read(n_pruebas)) if n_pruebas else []
        raices_propias = raices_ruta is None
        raices = _raices(raices_ruta.read_bytes() if raices_ruta else (z.read(n_raices) if n_raices else b""))
        huella_pdf = hashlib.sha256(z.read(pdf)).hexdigest() if pdf else None

    integra, detalle = verificar_cadena(eventos)
    por_id = {e["id"]: e for e in eventos}
    resultados = [anclaje.verificar_prueba(p, por_id.get(p.get("evento_id")), raices) for p in pruebas]
    calc = estado.calcular(eventos) if integra else None
    vigente = calc["hash_pdf_vigente"]["valor"] if calc else None
    pdf_ok = None if huella_pdf is None or vigente is None else huella_pdf == vigente
    valido = integra and all(r["valida"] for r in resultados) and pdf_ok is not False
    return {
        "folio": eventos[0].get("folio") if eventos else None,
        "estado": calc["estado"] if calc else None,
        # ADR-091: recalculado con los eventos; debe ser la huella que dibuja el sello.
        "cierre": {k: calc["cierre"][k] for k in ("clase", "huella")} if calc and calc["cierre"] else None,
        "cadena": {"integra": integra, "detalle": detalle, "eventos": len(eventos)},
        "anclaje": {"eventos_anclados": len(pruebas), "eventos_sin_anclar": len(eventos) - len(pruebas),
                    "pruebas_validas": sum(r["valida"] for r in resultados),
                    "fallas": [{"evento_id": p.get("evento_id"), "motivo": r["motivo"]}
                               for p, r in zip(pruebas, resultados) if not r["valida"]]},
        "pdf_vigente": {"archivo": pdf, "sha256": huella_pdf, "coincide_con_el_registro": pdf_ok},
        "raices": "del propio expediente (compáralas con las publicadas)" if raices_propias else str(raices_ruta),
        "valido": valido,
    }


def main() -> int:
    logging.getLogger("pyhanko").setLevel(logging.CRITICAL)
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("expediente", type=Path)
    ap.add_argument("--raices", type=Path, help="raíces de confianza en PEM; por omisión, las del expediente")
    a = ap.parse_args()
    r = verificar(a.expediente, a.raices)
    print(json.dumps(r, ensure_ascii=False, indent=2))
    print("RESULTADO:", "expediente íntegro" if r["valido"] else "el expediente NO pasa la verificación")
    return 0 if r["valido"] else 1


if __name__ == "__main__":
    sys.exit(main())
