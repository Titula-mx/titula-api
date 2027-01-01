"""Verifica un expediente de Titula (el ZIP que entrega la API o la consulta judicial) sin conectarse a Titula.

Comprueba:
1. la cadena de eventos (archivo 3): cada evento canonicalizado con JCS sin su hash da su SHA-256, y cada uno
   apunta al anterior;
2. la prueba de inclusión de cada evento (archivo 6): el camino de Merkle llega a la raíz del lote y el sello de tiempo
   cubre la cabecera del lote. Cada prueba es de un evento de esta cadena, y ninguno se queda sin la suya;
3. que la huella del PDF vigente (archivo 1) sea la que el registro calcula a partir de los eventos, con la misma
   regla que usa Titula (estado.py);
4. que cada constancia y cada documento que los eventos citan venga en el expediente, con la huella que citan, y que no
   venga ninguno que nadie cita.

Lo que NO dice:
- si después pasó algo. Un expediente prueba hasta su último evento: un endoso o una cancelación posteriores sólo los
  sabe el registro. El resultado trae la fecha del último evento y la de su sello; consulta el folio en Titula;
- si las firmas del PDF son válidas: se revisan aparte, con un validador de firmas PAdES (por ejemplo, el validador DSS
  de la Comisión Europea), con las raíces del archivo 5.

Uso:
    titula-verificar expediente.zip [--raices raices.pem]

Sin --raices usa las del propio expediente (archivo 5) y lo advierte: para una verificación independiente, compara
esas raíces con las publicadas por cada autoridad o pásalas tú.

Sale con 0 si está íntegro, con 2 si nada se contradice pero falta algo (un evento sin fecha de un tercero, un documento
que no viene o uno que nadie cita) y con 1 si no pasa.
"""
from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import logging
import re
import sys
import zipfile
from pathlib import Path

from asn1crypto import pem, x509

from . import anclaje, estado
from .cadena import verificar_cadena

_HUELLA = re.compile(r"[0-9a-f]{64}")
_ACTOS = {"aval.registrado": "constancia de aval", "endoso.registrado": "constancia de endoso", "garantia.liberada": "constancia de liberación de garantía",
          "procuracion.cancelada": "constancia de cancelación de endoso"}


def _raices(datos: bytes) -> list:
    return [x509.Certificate.load(der) for _, _, der in pem.unarmor(datos, multiple=True)]


def _archivo(z: zipfile.ZipFile, prefijo: str) -> str | None:
    """El primer archivo del expediente cuyo nombre empieza con el número indicado (p. ej. «3 »)."""
    return next((n for n in sorted(z.namelist()) if n.startswith(prefijo)), None)


def _huellas(x) -> set[str]:
    """Todas las huellas SHA-256 que aparecen en los eventos, estén donde estén."""
    if isinstance(x, dict):
        return set().union(*(_huellas(v) for v in x.values())) if x else set()
    if isinstance(x, list):
        return set().union(*(_huellas(v) for v in x)) if x else set()
    return {x} if isinstance(x, str) and _HUELLA.fullmatch(x) else set()


def _citados(eventos: list[dict]) -> dict[str, str]:
    """{huella: qué es} de cada documento que un expediente completo trae."""
    c: dict[str, str] = {}
    firmantes = [(f, "poder") for f in eventos[0]["datos"]["titulo"]["suscriptores"]]
    firmantes += [(x["firmante"], "poder") for x in eventos[0]["datos"]["titulo"].get("avalistas") or []]
    for f, que in firmantes:
        if h := ((f.get("representante") or {}).get("poder") or {}).get("hash_documento"):
            c[h["valor"]] = que
    for r in eventos[0]["datos"].get("representaciones") or []:
        c |= {h["valor"]: "escritura o boleta de inscripción" for h in r["documentos"]}
    for e in eventos:
        d, t = e["datos"], e["tipo"]
        if t == "constancia.emitida" and d.get("hash_constancia"):
            c[d["hash_constancia"]["valor"]] = "constancia de conservación NOM-151"
            if d.get("objeto") == "verificacion_identidad":
                c[d["hash_objeto"]["valor"]] = "verificación de identidad"
        elif t in _ACTOS and not d.get("en_titulo"):
            c[d["hash_constancia"]["valor"]] = _ACTOS[t]
        elif t == "titulo.sellado":
            c[d["hash_constancia_cierre"]["valor"]] = "constancia de cierre"
        if h := (d.get("vigencia_certificado") or {}).get("hash_respuesta"):
            c[h["valor"]] = "respuesta del SAT sobre la vigencia de una e.firma"
        if r := d.get("representacion"):
            c[r["hash_constancia"]["valor"]] = "constancia de representación"
            c |= {h["valor"]: "escritura o boleta de inscripción" for h in r.get("documentos") or []}
        if t in ("cancelacion.solicitada", "titulo.cancelado"):
            c |= {x["hash"]["valor"]: x["tipo"].replace("_", " ") for x in d.get("soporte") or []}
    return c


def _dia(texto: str | None) -> dt.datetime | None:
    return None if not texto else dt.datetime.fromisoformat(texto.replace("Z", "+00:00"))


def _no_pasa(motivo: str) -> dict:
    return {"resultado": "no_pasa", "valido": False, "motivos": [motivo]}


def verificar(ruta: Path, raices_ruta: Path | None = None) -> dict:
    try:
        return _verificar(ruta, raices_ruta)
    except (zipfile.BadZipFile, ValueError, KeyError, TypeError, IndexError, AttributeError) as e:
        return _no_pasa(f"el expediente no tiene la forma de uno de Titula: {type(e).__name__}: {e}")


def _verificar(ruta: Path, raices_ruta: Path | None) -> dict:
    with zipfile.ZipFile(ruta) as z:
        nombres = z.namelist()
        if len(set(nombres)) != len(nombres):
            return _no_pasa("el expediente trae dos archivos con el mismo nombre")
        for n in "13456":  # «1.1 …» no cuenta: es otro archivo
            if len([x for x in nombres if x.startswith(f"{n} ")]) > 1:
                return _no_pasa(f"el expediente trae más de un archivo {n}")
        n_eventos, n_pruebas, n_raices = _archivo(z, "3 "), _archivo(z, "6 "), _archivo(z, "5 ")
        pdf = next((n for n in nombres if n.startswith("1 ") and n.endswith(".pdf")), None)
        if not n_eventos:
            return _no_pasa("el expediente no trae la cadena de eventos (archivo 3)")
        if not pdf:
            return _no_pasa("el expediente no trae el pagaré (archivo 1)")
        eventos = json.loads(z.read(n_eventos))
        pruebas = json.loads(z.read(n_pruebas)) if n_pruebas else []
        raices_propias = raices_ruta is None
        raices = _raices(raices_ruta.read_bytes() if raices_ruta else (z.read(n_raices) if n_raices else b""))
        huellas = {n: hashlib.sha256(z.read(n)).hexdigest() for n in nombres}

    if ajenos := sorted({str(e.get("tipo")) for e in eventos} - estado.TIPOS) + sorted({str(e.get("formato")) for e in eventos} - estado.FORMATOS):
        return _no_pasa(f"este verificador no conoce {', '.join(ajenos)}: baja el actual de github.com/Titula-mx/titula-api")
    integra, detalle = verificar_cadena(eventos)
    if not integra:
        return _no_pasa(f"la cadena de eventos no cuadra: {detalle}") | {"cadena": {"integra": False, "detalle": detalle, "eventos": len(eventos)}}

    motivos, faltas, avisos = [], [], []
    # Cada prueba es de un evento de esta cadena. Una ajena o repetida no se cuenta: se rechaza.
    por_id = {e["id"]: e for e in eventos}
    fallas, sellados = [], {}
    for p in pruebas:
        eid = p.get("evento_id")
        if eid not in por_id:
            fallas.append({"evento_id": eid, "motivo": "la prueba es de un evento que no está en esta cadena"})
        elif eid in sellados:
            fallas.append({"evento_id": eid, "motivo": "hay dos pruebas del mismo evento"})
        elif not (r := anclaje.verificar_prueba(p, por_id[eid], raices))["valida"]:
            fallas.append({"evento_id": eid, "motivo": r["motivo"]})
        else:
            sellados[eid] = min(a["fecha"] for a in r["anclajes"] if a["tipo"] == "sello_tiempo_psc")
    if fallas:
        motivos.append(f"{len(fallas)} pruebas de inclusión no son válidas")
    sin_sello = [e for e in eventos if e["id"] not in sellados]
    if sin_sello:
        faltas.append(f"{len(sin_sello)} de {len(eventos)} eventos no tienen fecha de un tercero: el registro los sella cada pocos minutos; baja otra "
                      "vez el expediente")
    tarde = [e["secuencia"] for e in eventos if e["id"] in sellados and
             _dia(sellados[e["id"]]) - _dia(e["registrado_en"]) > dt.timedelta(hours=24)]
    if tarde:
        avisos.append(f"los eventos {', '.join(map(str, tarde))} se sellaron más de 24 horas después de la fecha que dicen")

    calc = estado.calcular(eventos)
    vigente = calc["hash_pdf_vigente"]["valor"]
    pdf_ok = huellas[pdf] == vigente
    if not pdf_ok:
        motivos.append("el pagaré (archivo 1) no es el que dicen los eventos")

    citadas, traidas = _huellas(eventos), set(huellas.values())
    faltan = sorted(que for h, que in _citados(eventos).items() if h not in traidas)
    if faltan:
        faltas.append("falta, o fue cambiado: " + ", ".join(faltan))
    # 0: la ficha del abogado. 3 a 6 y el LEEME los arma el expediente: nadie los cita.
    sobran = sorted(n for n, h in huellas.items() if h not in citadas and h != vigente and not re.match(r"[03456][ .]|LEEME", n))
    sobran = [n for n in sobran if n != pdf]
    if sobran:
        faltas.append("ningún evento cita: " + ", ".join(sobran))
    if raices_propias:
        avisos.append("las raíces de confianza son las que trae el propio expediente: compáralas con las que publica cada autoridad, o pasa las tuyas")

    ultimo = eventos[-1]
    resultado = "no_pasa" if motivos else "incompleto" if faltas else "integro"
    return {
        "folio": eventos[0]["folio"],
        "resultado": resultado,
        "valido": resultado == "integro",
        "motivos": motivos, "faltas": faltas, "avisos": avisos,
        "estado": calc["estado"],
        "hasta": {"evento": ultimo["secuencia"], "tipo": ultimo["tipo"], "fecha": ultimo["registrado_en"], "sellado_en": sellados.get(ultimo["id"])},
        # ADR-091: recalculado con los eventos; debe ser la huella que dibuja el sello.
        "cierre": {k: calc["cierre"][k] for k in ("clase", "huella")} if calc["cierre"] else None,
        "cadena": {"integra": True, "detalle": detalle, "eventos": len(eventos)},
        "anclaje": {"eventos_anclados": len(sellados), "eventos_sin_anclar": len(sin_sello), "pruebas_validas": len(sellados), "fallas": fallas},
        "pdf_vigente": {"archivo": pdf, "sha256": huellas[pdf], "coincide_con_el_registro": pdf_ok,
                        "firmas": "no se revisaron aquí: usa un validador PAdES con las raíces del archivo 5"},
        "documentos": {"faltan": faltan, "nadie_los_cita": sobran},
        "raices": "del propio expediente (compáralas con las publicadas)" if raices_propias else str(raices_ruta),
    }


SALIDA = {"integro": 0, "no_pasa": 1, "incompleto": 2}


def _en_palabras(r: dict) -> list[str]:
    if r["resultado"] == "no_pasa":
        return ["RESULTADO: el expediente NO pasa la verificación", *(f"- {m}" for m in r["motivos"])]
    h = r["hasta"]
    sello = f", sellado el {h['sellado_en']}" if h["sellado_en"] else ", todavía sin sello de un tercero"
    lineas = ["RESULTADO: " + ("expediente íntegro" if r["resultado"] == "integro" else "nada se contradice, pero le falta algo")]
    lineas += [f"- {m}" for m in r["faltas"]]
    lineas += [f"Prueba hasta el evento {h['evento']}, del {h['fecha']}{sello}. Si después se endosó, se pagó o se canceló, sólo lo sabe el "
               f"registro: consulta el folio {r['folio']} en titula.mx/verificar.",
               "Las firmas del pagaré no se revisaron aquí: ábrelo en un validador de firmas PAdES."]
    return lineas + [f"Aviso: {a}." for a in r["avisos"]]


def main() -> int:
    logging.getLogger("pyhanko").setLevel(logging.CRITICAL)
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("expediente", type=Path)
    ap.add_argument("--raices", type=Path, help="raíces de confianza en PEM; por omisión, las del expediente")
    a = ap.parse_args()
    r = verificar(a.expediente, a.raices)
    print(json.dumps(r, ensure_ascii=False, indent=2))
    print("\n".join(_en_palabras(r)))
    return SALIDA[r["resultado"]]


if __name__ == "__main__":
    sys.exit(main())
