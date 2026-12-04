"""Estado calculado de un título a partir de sus eventos. Nunca se guarda como dato editable."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal
from zoneinfo import ZoneInfo

CDMX = ZoneInfo("America/Mexico_City")


def firmantes_requeridos(titulo: dict) -> list[dict]:
    """Firmantes pactados en la emisión, con un identificador estable por posición."""
    salida = []
    for i, s in enumerate(titulo["suscriptores"], start=1):
        salida.append({"firmante_id": f"fi_s{i}", "rol": "suscriptor", "firmante": s})
    for i, a in enumerate(titulo.get("avalistas") or [], start=1):
        salida.append({"firmante_id": f"fi_a{i}", "rol": "aval", "firmante": a["firmante"]})
    return salida


def calcular(eventos: list[dict], hoy: dt.date | None = None) -> dict:
    if not eventos or eventos[0]["tipo"] != "titulo.creado":
        raise ValueError("cadena sin titulo.creado")
    hoy = hoy or dt.datetime.now(CDMX).date()
    creado = eventos[0]
    titulo = creado["datos"]["titulo"]
    emisor_id = titulo["emisor"]["id"]
    firmas = {
        f["firmante_id"]: {
            "firmante_id": f["firmante_id"], "rol": f["rol"], "estado": "pendiente", "firmada_en": None,
            "nombre": f["firmante"]["persona"]["nombre"], "nivel_firma": f["firmante"]["nivel_firma"],
        }
        for f in firmantes_requeridos(titulo)
    }
    estado = "borrador"
    tenedor = None
    tenedor_cliente = None
    emitido_en = None
    pagado = Decimal("0")
    ultimo_pdf = creado["datos"]["hash_pdf"]
    circulacion = {"en_garantia": False, "acreedor_prendario": None, "procuradores": [],
                   "endosos": [], "avales_posteriores": [], "pagos": []}
    procurador_clientes: set[str] = set()
    garantia_cliente = None
    claves_rastreo: set[str] = set()
    operaciones_registradas: set[str] = set()

    for e in eventos[1:]:
        t, d = e["tipo"], e["datos"]
        if t == "firma.registrada":
            if d["firmante_id"] in firmas:
                firmas[d["firmante_id"]].update(estado="firmada", firmada_en=e["ocurrido_en"],
                                                certificado_serie=d["certificado"]["serie"])
                ultimo_pdf = d["hash_documento_firmado"]
        elif t == "titulo.emitido":
            estado, tenedor, emitido_en = "vigente", d["tenedor"], e["ocurrido_en"]
            tenedor_cliente = emisor_id
        elif t == "titulo.anulado":
            estado = "anulado"
        elif t == "aval.registrado":
            if d.get("en_titulo"):
                ultimo_pdf = d["hash_documento"]  # ADR-026: el aval se firmó dentro del título
            operaciones_registradas.add(d["operacion_id"])
            circulacion["avales_posteriores"].append(
                {"avalista": d["avalista"], "avalado": d["avalado"], "fecha": e["ocurrido_en"]})
        elif t == "endoso.registrado":
            if d.get("en_titulo"):
                ultimo_pdf = d["hash_documento"]  # ADR-026: el endoso se firmó dentro del título
            operaciones_registradas.add(d["operacion_id"])
            circulacion["endosos"].append({
                "clase": d["clase"], "endosante": d["endosante"], "endosatario": d["endosatario"],
                "sin_responsabilidad": d["sin_responsabilidad"], "fecha": e["ocurrido_en"]})
            if d["clase"] == "propiedad":
                tenedor = d["endosatario"]
                tenedor_cliente = d.get("endosatario_cliente_id")
                procurador_clientes.clear()
                circulacion["procuradores"] = []
            elif d["clase"] == "procuracion":
                circulacion["procuradores"].append(d["endosatario"])
                if d.get("endosatario_cliente_id"):
                    procurador_clientes.add(d["endosatario_cliente_id"])
            elif d["clase"] == "garantia":
                circulacion["en_garantia"] = True
                circulacion["acreedor_prendario"] = d["endosatario"]
                garantia_cliente = d.get("endosatario_cliente_id")
        elif t == "pago.registrado":
            pagado += Decimal(d["importe"]["monto"])
            if d.get("clave_rastreo"):
                claves_rastreo.add(d["clave_rastreo"])
            circulacion["pagos"].append({
                "importe": d["importe"], "fecha_valor": d["fecha_valor"], "medio": d["medio"],
                "clave_rastreo": d.get("clave_rastreo"), "saldo_despues": d["saldo_despues"]})
        elif t == "titulo.pagado":
            estado = "pagado"
        elif t == "titulo.cancelado":
            estado = "cancelado"

    saldo = None
    if estado in ("vigente", "pagado", "cancelado"):
        saldo = {"monto": f"{Decimal(titulo['importe']['monto']) - pagado:.2f}",
                 "moneda": titulo["importe"]["moneda"]}
    if estado == "vigente":
        v = titulo["vencimiento"]
        if v["clase"] == "dia_fijo" and dt.date.fromisoformat(v["fecha"]) < hoy:
            estado = "vencido"
    return {
        "folio": titulo["folio"],
        "estado": estado,
        "titulo": titulo,
        "firmas": list(firmas.values()),
        "tenedor": tenedor,
        "saldo": saldo,
        "creado_en": creado["registrado_en"],
        "emitido_en": emitido_en,
        "hash_pdf_vigente": ultimo_pdf,
        "ultimo_evento": {"secuencia": eventos[-1]["secuencia"], "hash": eventos[-1]["hash"]},
        "circulacion": circulacion,
        # Control por API (spec/eventos.md §2 bis). No se publica tal cual en la respuesta.
        "_control": {
            "emisor": emisor_id,
            "tenedor": tenedor_cliente,
            "procuradores": procurador_clientes,
            "garantia": garantia_cliente,
            "claves_rastreo": claves_rastreo,
            "operaciones_registradas": operaciones_registradas,
        },
    }


def puede_ver(cliente_id: str, calc: dict) -> bool:
    c = calc["_control"]
    return cliente_id in {c["emisor"], c["tenedor"], c["garantia"], *c["procuradores"]} - {None}


def puede(accion: str, cliente_id: str, calc: dict) -> bool:
    c = calc["_control"]
    if accion in ("endosar", "cancelar"):
        return cliente_id == c["tenedor"]
    if accion == "avalar":
        return cliente_id in {c["tenedor"], c["emisor"]} - {None}
    if accion == "pagar":
        return cliente_id in ({c["tenedor"], c["emisor"]} | c["procuradores"]) - {None}
    raise ValueError(accion)
