"""Estado calculado de un título a partir de sus eventos. Nunca se guarda como dato editable."""
from __future__ import annotations

import datetime as dt
from decimal import Decimal
from zoneinfo import ZoneInfo

from . import canon

CDMX = ZoneInfo("America/Mexico_City")
# Todo lo que puede haber en una cadena. El verificador abierto rechaza lo que no conoce: un evento nuevo podría cambiar quién tiene el pagaré.
FORMATOS = frozenset({"titula.evento/0.1"})
TIPOS = frozenset({
    "titulo.creado", "titulo.fechado", "titulo.emitido", "titulo.anulado", "titulo.pagado", "titulo.cancelado", "titulo.sellado", "firma.registrada",
    "vigencia.confirmada", "constancia.emitida", "aval.registrado", "endoso.registrado", "garantia.liberada", "procuracion.cancelada", "pago.registrado",
    "cancelacion.solicitada", "cancelacion.rechazada", "sello.renovado", "aviso.recibido"})

# ADR-091, spec/cierre.md
FORMATO_CIERRE = "titula.cierre/0.1"
CLASE_DE_MOTIVO = {"pago_total": "pagado", "sustitucion": "sustituido", "acuerdo_partes": "cancelado",
                   "resolucion_judicial": "cancelado"}


def huella_de_cierre(folio: str, hash_titulo: dict, hash_evento: dict) -> dict:
    """La huella del título más el hecho que lo cerró. Cualquiera con el expediente la puede recalcular."""
    return canon.hash_objeto({"formato": FORMATO_CIERRE, "folio": folio, "hash_titulo": hash_titulo,
                              "evento_cancelacion": hash_evento})


def a_capital(pago: dict) -> Decimal:
    """Cuánto bajó la Suma Principal: lo que dijo quien lo registró o, si no lo dijo, todo el pago (ADR-147)."""
    return Decimal((pago.get("a_capital") or pago["importe"])["monto"])


def pago_con_reserva(circulacion: dict) -> dict | None:
    """El pago con el que el capital llegó a cero y el tenedor se reservó los intereses, si la reserva sigue viva (ADR-147)."""
    if not circulacion.get("reserva_intereses"):
        return None
    return next(p for p in circulacion["pagos"] if Decimal(p["saldo_despues"]["monto"]) == 0)


def por_cobrar(t: dict) -> bool:
    """Todavía se le cobra a quien lo debe. Con el capital en cero y la cancelación pedida (ADR-155) sigue vigente, pero ya no se le pide pagar."""
    return t["estado"] in ("vigente", "vencido") and t["saldo"] is not None and Decimal(t["saldo"]["monto"]) > 0


def puede_deber_intereses(titulo: dict, dia: dt.date) -> bool:
    """El pagaré los pacta, o ya había vencido ese día: sin tasa pactada corre la legal (art. 174 LGTOC)."""
    v = titulo["vencimiento"]
    return bool(titulo.get("intereses")) or (v["clase"] == "dia_fijo" and dt.date.fromisoformat(v["fecha"]) < dia)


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
    emisor_id = emisor_control = titulo["emisor"]["id"]
    firmas = {
        f["firmante_id"]: {
            "firmante_id": f["firmante_id"], "rol": f["rol"], "estado": "pendiente", "firmada_en": None,
            "nombre": f["firmante"]["persona"]["nombre"], "nivel_firma": f["firmante"]["nivel_firma"],
            "vigencia_certificado": None,
        }
        for f in firmantes_requeridos(titulo)
    }
    estado = "borrador"
    tenedor = None
    tenedor_cliente = None
    primer_tenedor = emisor_id
    emitido_en = None
    pagado = Decimal("0")
    ultimo_pdf, hash_titulo = creado["datos"]["hash_pdf"], creado["datos"]["hash_titulo"]
    espacios_ocupados = 0  # ADR-062: espacios de la hoja «Endosos y avales» ya firmados
    circulacion = {"en_garantia": False, "acreedor_prendario": None, "procuradores": [],
                   "endosos": [], "avales_posteriores": [], "pagos": [], "reserva_intereses": False}
    procuraciones: list[dict] = []  # las que siguen vivas, con la cuenta de quien cobra (ADR-124)
    garantia_cliente = None
    claves_rastreo: set[str] = set()
    operaciones_registradas: set[str] = set()
    # ADR-039: solicitud de cancelación por resolución judicial que espera revisión jurídica.
    cancelacion_pendiente = None
    pagado_el = None
    firmo: dict[str, dict] = {}  # ADR-138: la firma de cada acto posterior, por su operación
    entregas: list[dict] = []  # ADR-121: qué cuenta lo entregó y en qué evento

    def terminar(endosos: list[dict], clase: str, e: dict, **mas) -> None:
        """ADR-124: un endoso que ya no surte efectos, con el hecho que lo terminó."""
        for x in endosos:
            x["termino"] = {"clase": clase, "fecha": e["ocurrido_en"], "motivo": None, "por": None, "operacion_id": None, **mas}
    cierre = None  # ADR-091: con qué se cerró, su huella y, cuando exista, el sello

    for e in eventos[1:]:
        t, d = e["tipo"], e["datos"]
        if t == "firma.registrada":
            if d.get("operacion_id"):
                firmo[d["operacion_id"]] = d
            if d["firmante_id"] in firmas:
                # En una plantilla A1 cada quien firma con el certificado de la sesión (A1) o con su e.firma (A2).
                firmas[d["firmante_id"]].update(estado="firmada", firmada_en=e["ocurrido_en"],
                                                certificado_serie=d["certificado"]["serie"],
                                                nivel_firma=d.get("nivel_firma") or firmas[d["firmante_id"]]["nivel_firma"],
                                                vigencia_certificado=(d.get("vigencia_certificado") or {}).get("estado"))
                ultimo_pdf = d["hash_documento_firmado"]
        elif t == "vigencia.confirmada":  # ADR-105: no cambia el estado del título
            if d["firmante_id"] in firmas:
                firmas[d["firmante_id"]]["vigencia_certificado"] = d["al_firmar"]
        elif t == "titulo.emitido":
            estado, tenedor, emitido_en = "vigente", d["tenedor"], e["ocurrido_en"]
            tenedor_cliente = primer_tenedor = d.get("tenedor_cliente_id") or emisor_id
            if tenedor_cliente != emisor_id:  # ADR-151: nació a la orden de otro; quien pidió el cambio nunca lo tuvo
                emisor_control = None
        elif t == "titulo.fechado":  # ADR-118: sólo antes de la primera firma; no cambia nada más que la fecha
            titulo, hash_titulo, ultimo_pdf = d["titulo"], d["hash_titulo"], d["hash_pdf"]
        elif t == "titulo.anulado":
            estado = "anulado"
        elif t == "aval.registrado":
            if d.get("en_titulo"):
                ultimo_pdf = d["hash_documento"]  # ADR-026: el aval se firmó dentro del título
                espacios_ocupados += 1
            operaciones_registradas.add(d["operacion_id"])
            circulacion["avales_posteriores"].append(
                {"avalista": d["avalista"], "avalado": d["avalado"], "fecha": e["ocurrido_en"]})
        elif t == "endoso.registrado":
            if d.get("en_titulo"):
                ultimo_pdf = d["hash_documento"]  # ADR-026: el endoso se firmó dentro del título
                espacios_ocupados += 1
            operaciones_registradas.add(d["operacion_id"])
            endoso = {
                "numero": len(circulacion["endosos"]) + 1, "operacion_id": d["operacion_id"],
                "clase": d["clase"], "endosante": d["endosante"], "endosatario": d["endosatario"],
                "sin_responsabilidad": d["sin_responsabilidad"], "fecha": e["ocurrido_en"],
                "espacio": d["espacio"] if d.get("en_titulo") else None, "procuracion_de": d.get("procuracion_de"),
                "firmo": _quien_firmo(d["endosante"], firmo.get(d["operacion_id"])), "termino": None}
            circulacion["endosos"].append(endoso)
            if d["clase"] == "propiedad":
                entregas.append({"cliente": tenedor_cliente, "secuencia": e["secuencia"], "operacion_id": d["operacion_id"], "persona": d["endosante"]})
                tenedor = d["endosatario"]
                tenedor_cliente = d.get("endosatario_cliente_id")
                terminar([x["endoso"] for x in procuraciones], "endoso_en_propiedad", e, por=d["endosante"], operacion_id=d["operacion_id"])
                procuraciones = []
            elif d["clase"] == "procuracion":
                procuraciones.append({"endoso": endoso, "cliente": d.get("endosatario_cliente_id")})
            elif d["clase"] == "garantia":
                circulacion["en_garantia"] = True
                circulacion["acreedor_prendario"] = d["endosatario"]
                garantia_cliente = d.get("endosatario_cliente_id")
        elif t == "garantia.liberada":  # ADR-124
            if d.get("en_titulo"):
                ultimo_pdf = d["hash_documento"]
                espacios_ocupados += not d.get("tachado")
            operaciones_registradas.add(d["operacion_id"])
            terminar([x for x in circulacion["endosos"] if x["operacion_id"] == d["endoso_operacion_id"]], "liberado", e,
                     motivo=d["motivo"], por=d["acreedor"], operacion_id=d["operacion_id"])
            entregas.append({"cliente": garantia_cliente, "secuencia": e["secuencia"], "operacion_id": d["operacion_id"], "persona": d["acreedor"]})
            circulacion["en_garantia"], circulacion["acreedor_prendario"], garantia_cliente = False, None, None
        elif t == "procuracion.cancelada":  # ADR-124: con ella terminan las que salieron de esa
            if d.get("en_titulo"):
                ultimo_pdf = d["hash_documento"]
            operaciones_registradas.add(d["operacion_id"])
            ids_ = {d["endoso_operacion_id"], *d["termina"]}
            terminar([x["endoso"] for x in procuraciones if x["endoso"]["operacion_id"] in ids_], "cancelado", e,
                     por=d["cancela"], operacion_id=d["operacion_id"])
            procuraciones = [x for x in procuraciones if x["endoso"]["operacion_id"] not in ids_]
        elif t == "pago.registrado":
            pagado += a_capital(d)
            circulacion["reserva_intereses"] = bool(d.get("reserva_intereses"))  # ADR-147
            if d.get("clave_rastreo"):
                claves_rastreo.add(d["clave_rastreo"])
            circulacion["pagos"].append({
                "importe": d["importe"], "fecha_valor": d["fecha_valor"], "medio": d["medio"],
                "clave_rastreo": d.get("clave_rastreo"), "a_capital": d.get("a_capital"), "saldo_despues": d["saldo_despues"],
                # ADR-134: a qué cuenta llegó, quién lo registró y, si otro lo avisó, quién. Los de antes no lo dicen todo.
                "cuenta": d.get("cuenta"), "avisado_por": d.get("avisado_por"), "recibido_por": d.get("recibido_por"),
                "registrado_por": _quien_registro(e["actor"], tenedor, circulacion["acreedor_prendario"], procuraciones)})
        elif t == "titulo.pagado":
            estado, pagado_el, circulacion["reserva_intereses"] = "pagado", d.get("fecha"), False
        elif t == "cancelacion.solicitada":
            cancelacion_pendiente = {
                "evento_id": e["id"], "solicitada_en": e["registrado_en"], "motivo": d["motivo"],
                "referencia": d.get("referencia"), "organo": d.get("organo"), "soporte": d.get("soporte", []),
                "pagado_el": d.get("pagado_el"), "caracter": e["actor"]["tipo"],
                "pidio": _quien_registro(e["actor"], tenedor, circulacion["acreedor_prendario"], procuraciones),
                "persona": e["actor"].get("persona"), "cliente_api": e["actor"].get("cliente_api")}
        elif t == "cancelacion.rechazada":
            cancelacion_pendiente = None
        elif t == "titulo.cancelado":
            estado = "cancelado"
            cancelacion_pendiente = None
            clase = CLASE_DE_MOTIVO[d["motivo"]]
            if clase == "pagado" and (d.get("pagado_el") or pagado_el is None):  # ADR-150: qué día se liquidó, según quien lo tiene
                pagado_el = d.get("pagado_el") or (circulacion["pagos"][-1]["fecha_valor"] if circulacion["pagos"] else
                                                      dt.datetime.fromisoformat(e["ocurrido_en"].replace("Z", "+00:00")).astimezone(CDMX).date().isoformat())
            circulacion["reserva_intereses"] = False
            cierre = {"clase": clase, "motivo": d["motivo"], "fecha": e["ocurrido_en"],
                      "pagado_el": pagado_el if clase == "pagado" else None, "referencia": d.get("referencia"),
                      "cambio": d.get("cambio"),  # ADR-151: por cuáles se cambió
                      "huella": huella_de_cierre(titulo["folio"], hash_titulo, e["hash"]),
                      "sello": None}
        elif t == "sello.renovado":  # ADR-094: el mismo PDF con un sello de tiempo nuevo
            ultimo_pdf = d["hash_documento"]
        elif t == "titulo.sellado":
            ultimo_pdf = d["hash_documento"]
            cierre["sello"] = {"hash_documento": d["hash_documento"], "hash_constancia": d["hash_constancia_cierre"],
                               "sellado_en": e["ocurrido_en"], "simulado": d["simulado"]}

    circulacion["procuradores"] = [x["endoso"]["endosatario"] for x in procuraciones]
    saldo = None
    if estado in ("vigente", "pagado", "cancelado"):
        saldo = {"monto": f"{Decimal(titulo['importe']['monto']) - pagado:.2f}",
                 "moneda": titulo["importe"]["moneda"]}
    if estado == "cancelado" and cierre["clase"] == "pagado":
        saldo["monto"] = "0.00"  # ADR-150: se liquidó, aunque no se anotara ningún pago
    elif estado == "cancelado" and Decimal(saldo["monto"]) > 0:
        saldo = None  # ADR-092: con un título cancelado ya no se cobra; lo pagado queda en `circulacion`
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
        # ADR-049: la huella del título, de sus datos. Desde la primera firma no cambia nunca (ADR-118).
        "hash_titulo": hash_titulo,
        "hash_pdf_vigente": ultimo_pdf,
        "ultimo_evento": {"secuencia": eventos[-1]["secuencia"], "hash": eventos[-1]["hash"]},
        "circulacion": circulacion,
        "cierre": cierre,
        "papel": creado["datos"].get("papel"),  # ADR-117
        "expira_en": creado["datos"].get("expira_en"),  # ADR-119: hasta cuándo se puede firmar el borrador
        "marca": creado["datos"].get("marca"),  # ADR-051: con la que se emitió; no cambia
        # Pública: sin la persona ni el cliente que la pidió (ésos quedan en _control).
        "cancelacion_pendiente": None if cancelacion_pendiente is None else {
            **{k: cancelacion_pendiente[k] for k in ("solicitada_en", "motivo", "referencia", "organo", "soporte", "pagado_el", "pidio")},
            "solicitada_por": cancelacion_pendiente["persona"]},
        # Control por API (spec/eventos.md §2 bis). No se publica tal cual en la respuesta.
        "_control": {
            "emisor": emisor_control,
            "creador": emisor_id,  # de quién son la marca y los datos con que se armó; no da permiso de nada
            "tenedor": tenedor_cliente,
            "primer_tenedor": primer_tenedor,
            "procuradores": {x["cliente"] for x in procuraciones} - {None},
            "procuraciones": [{"operacion_id": x["endoso"]["operacion_id"], "cliente": x["cliente"]} for x in procuraciones],
            "garantia": garantia_cliente,
            "claves_rastreo": claves_rastreo,
            "operaciones_registradas": operaciones_registradas,
            "cancelacion": cancelacion_pendiente,
            "espacios_ocupados": espacios_ocupados,
            "entregas": entregas,
        },
    }


def _quien_firmo(endosante: dict, firma: dict | None) -> dict | None:
    """ADR-138: la persona que firmó por la empresa que endosa y si sus facultades se revisaron. Una persona física firma por sí misma."""
    if endosante.get("tipo") != "moral" or firma is None:
        return None
    return {"nombre": (firma.get("representante") or {}).get("nombre"), "facultades_revisadas": "representacion" in firma}


def _quien_registro(actor: dict, tenedor: dict | None, acreedor: dict | None, procuraciones: list[dict]) -> dict | None:
    """Con qué carácter registró el pago o pidió la cancelación, y a nombre de quién, como estaban las cosas ese día."""
    persona = {"tenedor": tenedor, "acreedor_prendario": acreedor}.get(actor["tipo"])
    if actor["tipo"] == "procurador":
        persona = next((x["endoso"]["endosatario"] for x in reversed(procuraciones) if x["cliente"] == actor["id"]), None)
    return None if persona is None else {"caracter": actor["tipo"], "nombre": persona["nombre"]}


def puede_ver(cliente_id: str, calc: dict) -> bool:
    c = calc["_control"]
    return cliente_id in {c["emisor"], c["tenedor"], c["garantia"], *c["procuradores"]} - {None}


def en_boveda(cliente_id: str, calc: dict) -> bool:
    """Quien lo tiene en la mano, visto como en papel: el tenedor, o quien lo recibió en garantía (ADR-121)."""
    c = calc["_control"]
    return cliente_id in {c["tenedor"], c["garantia"]} - {None}


def papel_de(cliente_id: str, calc: dict) -> str | None:
    """Con qué carácter lo ve hoy, del más fuerte al más débil: así ninguna pantalla tiene que adivinarlo por el nombre."""
    c = calc["_control"]
    return ("tenedor" if cliente_id == c["tenedor"] else "acreedor_prendario" if cliente_id == c["garantia"]
            else "procurador" if cliente_id in c["procuradores"] else "emisor" if cliente_id == c["emisor"] else None)


def conserva_original(cliente_id: str, calc: dict) -> bool:
    """Quién puede sacar el PDF firmado y el expediente (ADR-121). El emisor, mientras es borrador, o si el tenedor no tiene
    cuenta (endosos anteriores a ADR-121): si no, no lo tendría nadie."""
    c = calc["_control"]
    return en_boveda(cliente_id, calc) or cliente_id in c["procuradores"] or (
        c["tenedor"] is None and cliente_id == c["emisor"])


def puede(accion: str, cliente_id: str, calc: dict) -> bool:
    c = calc["_control"]
    if accion in ("endosar", "cancelar"):
        return cliente_id == c["tenedor"]
    # ADR-132: quien ya lo endosó no dispone de él, aunque lo haya emitido. El emisor sólo cuenta si el tenedor no tiene cuenta.
    if accion == "avalar":
        return cliente_id == (c["tenedor"] or c["emisor"])
    if accion == "pagar":  # quien lo puede exhibir para cobrarlo (arts. 17, 35 y 36 LGTOC)
        return conserva_original(cliente_id, calc)
    raise ValueError(accion)
