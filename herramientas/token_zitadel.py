"""Pide un token de acceso a Zitadel con la llave de un usuario de servicio (JWT profile, RFC 7523).

Lo corre quien integra, en su propia computadora: la llave privada nunca sale de ahí. Por omisión NO imprime
el token, sólo su cabecera y sus claims, que no son secretos y bastan para revisar que Titula lo aceptará.

Uso:
    pip install "pyjwt[crypto]"
    python token_zitadel.py llave-banco-sandbox.json
    python token_zitadel.py llave-banco-sandbox.json --mostrar-token     # para usarlo con curl

Toma el dominio y el proyecto de zitadel-sandbox.json (junto a este archivo) o de --dominio y --proyecto.
"""
from __future__ import annotations

import argparse
import base64
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import jwt

CONFIG = Path(__file__).resolve().parent / "zitadel-sandbox.json"


def armar_asercion(llave: dict, emisor: str, ahora: float | None = None) -> str:
    """JWT firmado con la llave del usuario de servicio. Vive 5 minutos y sólo sirve para pedir el token."""
    ahora = int(ahora if ahora is not None else time.time())
    claims = {"iss": llave["userId"], "sub": llave["userId"], "aud": emisor, "iat": ahora, "exp": ahora + 300}
    return jwt.encode(claims, llave["key"], algorithm="RS256", headers={"kid": llave["keyId"]})


def alcances(proyecto_id: str) -> str:
    return " ".join(["openid", f"urn:zitadel:iam:org:project:id:{proyecto_id}:aud", "urn:zitadel:iam:org:projects:roles"])


def pedir_token(llave: dict, dominio: str, proyecto_id: str) -> str:
    emisor = f"https://{dominio}"
    datos = urllib.parse.urlencode({
        "grant_type": "urn:ietf:params:oauth:grant-type:jwt-bearer",
        "assertion": armar_asercion(llave, emisor),
        "scope": alcances(proyecto_id),
    }).encode()
    req = urllib.request.Request(f"{emisor}/oauth/v2/token", data=datos,
                                 headers={"Content-Type": "application/x-www-form-urlencoded"})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read())["access_token"]
    except urllib.error.HTTPError as ex:
        sys.exit(f"Zitadel respondió {ex.code}: {ex.read().decode(errors='replace')[:500]}")


def resumir(token: str) -> dict:
    """Cabecera y claims sin verificar la firma (sólo para revisar el formato)."""
    partes = token.split(".")
    if len(partes) != 3:
        return {"formato": "no es un JWT: revisa que el usuario de servicio tenga Access Token Type = JWT"}

    def leer(p):
        return json.loads(base64.urlsafe_b64decode(p + "=" * (-len(p) % 4)))
    return {"cabecera": leer(partes[0]), "claims": leer(partes[1])}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("llave", type=Path, help="archivo JSON de la llave del usuario de servicio")
    ap.add_argument("--dominio")
    ap.add_argument("--proyecto")
    ap.add_argument("--mostrar-token", action="store_true", help="imprime el token (es una credencial: no lo compartas)")
    a = ap.parse_args()
    config = json.loads(CONFIG.read_text(encoding="utf-8")) if CONFIG.exists() else {}
    dominio = a.dominio or config.get("dominio")
    proyecto = a.proyecto or config.get("proyecto_id")
    if not dominio or not proyecto:
        sys.exit("falta --dominio o --proyecto")
    llave = json.loads(a.llave.read_text(encoding="utf-8"))
    token = pedir_token(llave, dominio, proyecto)
    print(json.dumps(resumir(token), ensure_ascii=False, indent=2))
    if a.mostrar_token:
        print("\nTOKEN (credencial, no lo compartas):\n" + token)
    return 0


if __name__ == "__main__":
    sys.exit(main())
