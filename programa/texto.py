"""Pequeñas herramientas para simplificar texto antes de compararlo."""
from __future__ import annotations

import html
import re
import unicodedata


def sin_acentos(s: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def reparar(s: str) -> str:
    """Arregla texto que llega 'roto' de algunas tiendas."""
    s = html.unescape(s or "").replace("<(>&<)>", "&")
    s = s.replace("â´", "'").replace("â'", "'").replace("ÿ", "")   # "Jâ´Adore" -> "J'Adore"
    if re.search(r"Ã|Â|â€", s):        # "ExtrÃªme" -> "Extrême",  "JÂ´Adore" -> "J´Adore"
        def arreglar(palabra):
            for cod in ("cp1252", "latin-1"):
                try:
                    return palabra.encode(cod).decode("utf-8")
                except (UnicodeEncodeError, UnicodeDecodeError):
                    pass
            return palabra
        s = " ".join(arreglar(w) for w in s.split(" "))
    return s


def minusculas(s: str) -> str:
    """Minúsculas y espacios prolijos, pero conserva acentos y apóstrofes
    (sirve para mostrar el nombre lindo: "Ombré Leather", "J'adore")."""
    s = reparar(s).replace("’", "'").replace("`", "'").replace("´", "'").lower()
    s = re.sub(r"\bn\s*[°º]\s*", "n", s)                 # N°5 / Nº 5 -> n5
    s = re.sub(r"\bno\.?\s*(\d{1,2})\b", r"n\1", s)       # No 5 -> n5
    s = re.sub(r"\bn\s+(\d{1,2})\b", r"n\1", s)           # N 5 -> n5
    s = re.sub(r"\b([a-z])'\s+(?=\w)", r"\1'", s)         # J' adore -> j'adore
    s = re.sub(r"\b([ldj])\s+(?=[aeiouhéè])", r"\1'", s)  # L Eau -> l'eau, J adore -> j'adore
    s = re.sub(r"[^\w'+.,]", " ", s)
    s = re.sub(r"(?<!\d)[.,]|[.,](?!\d)", " ", s)        # deja comas/puntos solo dentro de números
    return re.sub(r"\s+", " ", s).strip()


def comparable(s: str) -> str:
    """Versión 'pelada' para comparar: sin acentos, sin apóstrofes, sin símbolos."""
    s = sin_acentos(minusculas(s)).replace("'", "")
    s = re.sub(r"[^a-z0-9 ]", " ", s)
    return re.sub(r"\s+", " ", s).strip()
