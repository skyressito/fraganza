"""Lector de Edition Privée (tienda hecha con Magento).

Edition Privée tiene una página por marca:  /fragrances/by-brand/<marca>
(su robots.txt pide no recorrer el buscador ni los filtros, pero estas páginas sí
están permitidas). Perfumetro:
  1. lee /fragrances/by-brand para saber qué marcas vende,
  2. entra solo a las páginas de tus marcas,
  3. de cada producto saca nombre, precio, foto y si se puede comprar.

SI DEJA DE FUNCIONAR: lo más probable es que hayan cambiado el diseño de la página.
Las piezas que busca están en `_productos_de_la_pagina` (clases "product-item").
"""
from __future__ import annotations

import html as html_lib
import json
import re
from typing import List

from .config import Marca, Tienda
from .texto import comparable
from .tiendanube import _pedir_html   # misma forma respetuosa de pedir páginas


def _slug(texto: str) -> str:
    return comparable(texto).replace(" ", "-")


def _marcas_disponibles(tienda: Tienda) -> dict:
    pagina = _pedir_html(f"{tienda.url}/fragrances/by-brand")
    slugs = set(re.findall(r"/fragrances/by-brand/([a-z0-9\-]+)", pagina))
    return {s: s for s in slugs}


def _productos_de_la_pagina(pagina: str) -> List[dict]:
    productos = []
    for bloque in re.split(r'<li class="[^"]*product-item[^"]*"', pagina)[1:]:
        bloque = bloque.split("</li>", 1)[0]
        nombre = re.search(r'class="product-item-link"[^>]*>\s*([^<]+?)\s*</a>', bloque)
        marca = re.search(r'product-item-brand[^>]*>\s*<a[^>]*>\s*([^<]+?)\s*</a>', bloque)
        link = re.search(r'<a href="([^"]+)"\s+class="[^"]*product-item-photo', bloque)
        final = re.search(r'data-price-amount="([\d.]+)"[^>]*data-price-type="finalPrice"', bloque)
        anterior = re.search(r'data-price-amount="([\d.]+)"[^>]*data-price-type="oldPrice"', bloque)
        foto = re.search(r'class="product-image-photo"[^>]*src="([^"]+)"', bloque) or \
            re.search(r'src="([^"]+)"[^>]*class="product-image-photo"', bloque)
        if not (nombre and link and final):
            continue
        productos.append({
            "id": re.search(r'data-product-id="(\d+)"', bloque).group(1) if 'data-product-id="' in bloque else link.group(1),
            "nombre": html_lib.unescape(nombre.group(1)),
            "marca": html_lib.unescape(marca.group(1)) if marca else "",
            "link": link.group(1),
            "final": float(final.group(1)),
            "lista": float(anterior.group(1)) if anterior else float(final.group(1)),
            "imagen": foto.group(1) if foto else "",
            "disponible": "tocart" in bloque and "unavailable" not in bloque,
        })
    return productos


def _tamanos_del_producto(link: str) -> List[dict]:
    """Algunos productos ("Layton") tienen varios tamaños para elegir en su página.
    Cada tamaño viene con su precio en el bloque "jsonConfig"."""
    pagina = _pedir_html(link)
    i = pagina.find('"jsonConfig"')
    if i < 0:
        return []
    inicio = pagina.index("{", i)
    profundidad, k = 0, inicio
    while k < len(pagina):
        if pagina[k] == "{":
            profundidad += 1
        elif pagina[k] == "}":
            profundidad -= 1
            if profundidad == 0:
                break
        k += 1
    cfg = json.loads(pagina[inicio:k + 1])
    salida = []
    for atributo in cfg.get("attributes", {}).values():
        for opcion in atributo.get("options", []):
            for pid in opcion.get("products", []):
                precio = cfg.get("optionPrices", {}).get(str(pid))
                if not precio:
                    continue
                foto = (cfg.get("images", {}).get(str(pid)) or [{}])[0].get("img", "")
                salida.append({"id": pid, "tamano": opcion.get("label", ""),
                               "final": float(precio["finalPrice"]["amount"]),
                               "lista": float(precio["oldPrice"]["amount"]), "imagen": foto})
    return salida


def obtener(tienda: Tienda, marcas: List[Marca]) -> List[dict]:
    disponibles = _marcas_disponibles(tienda)
    publicaciones = []
    for marca in marcas:
        slug = next((_slug(v) for v in [marca.nombre] + marca.variantes if _slug(v) in disponibles), None)
        if not slug:
            continue   # esta tienda no vende esa marca
        vistos = set()
        for numero in range(1, 6):
            pagina = _pedir_html(f"{tienda.url}/fragrances/by-brand/{slug}" + (f"?p={numero}" if numero > 1 else ""))
            nuevos = [p for p in _productos_de_la_pagina(pagina)
                      if p["id"] not in vistos and marca.coincide(p["marca"])]
            if not nuevos:
                break
            for p in nuevos:
                vistos.add(p["id"])
                if not re.search(r"\d+\s*ml", p["nombre"], re.I):
                    # sin ml en el nombre: entra a su página y saca cada tamaño
                    for t in _tamanos_del_producto(p["link"]):
                        publicaciones.append({
                            "tienda": tienda.nombre, "sku": str(t["id"]), "marca": marca.nombre,
                            "titulo": f"{p['nombre']} {t['tamano']}", "pistas": "Fragancias", "link": p["link"],
                            "imagen": t["imagen"] or p["imagen"], "lista": max(t["lista"], t["final"]),
                            "final": t["final"], "disponible": p["disponible"], "cuotas": 0,
                        })
                    continue
                publicaciones.append({
                    "tienda": tienda.nombre, "sku": str(p["id"]), "marca": marca.nombre,
                    "titulo": p["nombre"], "pistas": "Fragancias", "link": p["link"],
                    "imagen": p["imagen"], "lista": max(p["lista"], p["final"]), "final": p["final"],
                    "disponible": p["disponible"], "cuotas": 0,
                })
    return publicaciones
