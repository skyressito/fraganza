"""Lector de tiendas hechas con Tiendanube (Ruiz y Roca, QPoint, ...).

Tiendanube no tiene una "puerta" pública de datos como VTEX, pero cada página de
búsqueda trae adentro un bloque ordenado con los productos completos (el que usa
la propia tienda para funcionar). Fraganza busca cada marca y lee ese bloque:

  /search/?q=<marca>&page=1, 2, 3...

Ese bloque es igual en todas las tiendas Tiendanube, aunque se vean distintas.

SI UNA TIENDA TIENDANUBE DEJA DE FUNCIONAR, lo más común es:
  - cambió su dirección web  → corregila en tiendas.txt
  - Tiendanube cambió el nombre del bloque → hay que ajustar `_productos_de_la_pagina`
"""
from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request
from typing import List
from urllib.parse import quote

from . import red
from .config import Marca, Tienda

MAX_PAGINAS = 30


def _pedir_html(url: str) -> str:
    """Igual de respetuoso que red.pedir_json, pero para páginas."""
    ultimo_error = None
    for intento in range(red.REINTENTOS + 1):
        espera = red.PAUSA_SEGUNDOS - (time.time() - red._ultima_consulta)
        if espera > 0:
            time.sleep(espera)
        red._ultima_consulta = time.time()
        try:
            pedido = urllib.request.Request(url, headers={"User-Agent": red.IDENTIDAD})
            with urllib.request.urlopen(pedido, timeout=30) as resp:
                return resp.read().decode("utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            ultimo_error = f"la tienda respondió con error {e.code}"
            if e.code in (403, 404):
                break
        except Exception as e:
            ultimo_error = str(e) or type(e).__name__
        time.sleep(3 * (intento + 1))
    raise RuntimeError(ultimo_error)


def _productos_de_la_pagina(html: str) -> list:
    """Saca la lista de productos del bloque 'initialState ... products: [ ... ]'."""
    inicio = html.find("initialState")
    i = html.find("products: [", inicio) if inicio >= 0 else -1
    if i < 0:
        return []
    j = html.index("[", i)
    profundidad, k, en_texto, escape = 0, j, False, False
    while k < len(html):
        c = html[k]
        if en_texto:
            if escape:
                escape = False
            elif c == "\\":
                escape = True
            elif c == '"':
                en_texto = False
        elif c == '"':
            en_texto = True
        elif c == "[":
            profundidad += 1
        elif c == "]":
            profundidad -= 1
            if profundidad == 0:
                break
        k += 1
    return json.loads(html[j:k + 1])


def _texto(valor) -> str:
    """Tiendanube guarda textos como {"es": "..."}."""
    if isinstance(valor, dict):
        return valor.get("es") or next(iter(valor.values()), "")
    return valor or ""


def obtener(tienda: Tienda, marcas: List[Marca]) -> List[dict]:
    publicaciones = []
    for marca in marcas:
        vistos = set()
        # Las siglas (YSL) se buscan por el nombre completo, que es como lo escriben las tiendas.
        busqueda = marca.variantes[0] if len(marca.nombre) <= 3 and marca.variantes else marca.nombre
        for pagina in range(1, MAX_PAGINAS + 1):
            html = _pedir_html(f"{tienda.url}/search/?q={quote(busqueda)}&page={pagina}")
            productos = _productos_de_la_pagina(html)
            nuevos = [p for p in productos if p.get("id") not in vistos]
            if not nuevos:
                break
            for p in nuevos:
                vistos.add(p.get("id"))
                nombre = _texto(p.get("name"))
                if not (marca.coincide(p.get("brand") or "") or any(nombre.lower().startswith(v + " ") or nombre.lower().startswith(v + " -") for v in marca.todas())):
                    continue
                publicaciones.extend(_publicaciones_de(tienda, marca, p, nombre))
    return publicaciones


def _publicaciones_de(tienda: Tienda, marca: Marca, p: dict, nombre: str) -> List[dict]:
    categorias = " ".join(_texto(c.get("name")) if isinstance(c, dict) else str(c) for c in p.get("categories") or [])
    imagen = ((p.get("images") or [{}])[0].get("src") or "").replace("-1024-1024", "-480-0")
    salida = []
    for v in p.get("variants") or []:
        final = float(v.get("price") or 0)
        if final <= 0:
            continue
        lista = float(v.get("compare_at_price") or 0)
        opciones = [o.get("value", "") for o in v.get("options") or [] if (o.get("name") or "").upper() != "MARCA"]
        hay_stock = (not v.get("stock_management")) or (v.get("stock") or 0) > 0
        salida.append({
            "tienda": tienda.nombre,
            "sku": str(v.get("id")),
            "marca": marca.nombre,
            "titulo": f"{nombre} {' '.join(opciones)}".strip(),
            "pistas": " | ".join(x for x in [categorias, " ".join(opciones)] if x),
            "link": p.get("canonical_url") or f"{tienda.url}/productos/{p.get('handle')}/",
            "imagen": imagen,
            "lista": max(lista, final),
            "final": final,
            "disponible": bool(hay_stock),
            "cuotas": 0,
        })
    return salida
