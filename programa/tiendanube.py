"""Lector de tiendas hechas con Tiendanube (Ruiz y Roca, QPoint, Raffe, Lymage, ...).

Tiendanube no tiene una "puerta" pública de datos como VTEX, pero cada página de
productos trae adentro un bloque ordenado con los productos completos (el que usa
la propia tienda para funcionar). Perfúmetro lee ese bloque.

IMPORTANTE: las tiendas Tiendanube prohíben en su robots.txt usar el buscador
(/search/), así que Perfúmetro NO lo usa. En su lugar:
  1. Lee la página de marcas (/marcas/) y entra a la página de cada marca que sigue:
       /marcas/dior/?page=1, 2, 3...
  2. Si la tienda no tiene página de marcas (o falta alguna marca), recorre su sección
     de perfumes (/perfumes/, o si no existe /productos/) y se queda con las marcas que sigue.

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
from urllib.parse import urljoin

from . import red
from .config import Marca, Tienda

MAX_PAGINAS = 30          # por marca
MAX_PAGINAS_SECCION = 120  # al recorrer toda la sección de perfumes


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


def _paginas(url_base: str, maximo: int):
    """Recorre url?page=1, 2, 3... y devuelve los productos de cada página hasta que no haya nuevos."""
    vistos = set()
    separador = "&" if "?" in url_base else "?"
    for pagina in range(1, maximo + 1):
        try:
            html = _pedir_html(f"{url_base}{separador}page={pagina}")
        except RuntimeError:
            if pagina == 1:
                return
            break
        nuevos = [p for p in _productos_de_la_pagina(html) if p.get("id") not in vistos]
        if not nuevos:
            break
        for p in nuevos:
            vistos.add(p.get("id"))
            yield p


def _paginas_de_marcas(tienda: Tienda, marcas: List[Marca]) -> dict:
    """Lee /marcas/ y devuelve {nombre de marca: dirección de su página} para las marcas que seguimos."""
    try:
        html = _pedir_html(f"{tienda.url}/marcas/")
    except RuntimeError:
        return {}
    encontradas = {}
    for href, texto in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>\s*([^<]{2,60}?)\s*<', html):
        for marca in marcas:
            if marca.nombre not in encontradas and marca.coincide(texto):
                url = urljoin(tienda.url + "/", href).split("?")[0].split("#")[0]
                if url.rstrip("/") != tienda.url.rstrip("/"):
                    encontradas[marca.nombre] = url
    return encontradas


def _es_de_la_marca(marca: Marca, p: dict, nombre: str) -> bool:
    return marca.coincide(p.get("brand") or "") or any(
        nombre.lower().startswith(v + " ") or nombre.lower().startswith(v + " -") for v in marca.todas())


def obtener(tienda: Tienda, marcas: List[Marca]) -> List[dict]:
    publicaciones = []
    # 1) La página de cada marca
    por_marca = _paginas_de_marcas(tienda, marcas)
    for marca in marcas:
        if marca.nombre not in por_marca:
            continue
        for p in _paginas(por_marca[marca.nombre], MAX_PAGINAS):
            nombre = _texto(p.get("name"))
            publicaciones.extend(_publicaciones_de(tienda, marca, p, nombre))
    # 2) Las marcas que no tienen página propia: se recorre la sección de perfumes una sola vez
    faltan = [m for m in marcas if m.nombre not in por_marca]
    if faltan:
        for seccion in ("/perfumes/", "/productos/"):
            hubo = False
            for p in _paginas(tienda.url + seccion, MAX_PAGINAS_SECCION):
                hubo = True
                nombre = _texto(p.get("name"))
                for marca in faltan:
                    if _es_de_la_marca(marca, p, nombre):
                        publicaciones.extend(_publicaciones_de(tienda, marca, p, nombre))
                        break
            if hubo:
                break
    return publicaciones


def _publicaciones_de(tienda: Tienda, marca: Marca, p: dict, nombre: str) -> List[dict]:
    categorias = " ".join(_texto(c.get("name")) if isinstance(c, dict) else str(c) for c in p.get("categories") or [])
    # Se saltean las fotos de promoción ("regalo por compra", neceser, caja) si hay otra del frasco solo
    fotos = [im for im in (p.get("images") or []) if im.get("src")]
    buena = next((im for im in fotos if not re.search(r"plantilla|regalo|promo|banner|kit|neceser|pouch|bolso|gift|navidad|holiday",
                                                     f"{im.get('alt') or ''} {im.get('src')}", re.I)), fotos[0] if fotos else {})
    imagen = (buena.get("src") or "").replace("-1024-1024", "-480-0")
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
