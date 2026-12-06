"""Lector de tiendas hechas con VTEX (Juleriaque, Rouge, Beauty24, Fiorani, ...).

VTEX es la plataforma de e-commerce que usan muchas perfumerías. Todas tienen una
"puerta" pública con la lista de productos en formato ordenado (JSON), así que no
hace falta leer la página visual. Las direcciones que usamos son:

  /api/catalog_system/pub/brand/list            → lista de marcas de la tienda
  /api/catalog_system/pub/products/search?fq=B:<id>&_from=0&_to=49
                                                 → productos de una marca, de a 50

SI UNA TIENDA VTEX DEJA DE FUNCIONAR, lo más común es:
  - cambió su dirección web  → corregila en tiendas.txt
  - escribe la marca distinto → agregá la variante en marcas.txt
"""
from __future__ import annotations

import re
from typing import Iterable, List
from urllib.parse import quote

from .config import Marca, Tienda
from .red import pedir_json

POR_PAGINA = 50
MAXIMO = 2500  # VTEX no deja pedir más allá de este número


_marcas_de_tienda: dict = {}


def _ids_de_marcas(tienda: Tienda, marca: Marca) -> List[int]:
    if tienda.url not in _marcas_de_tienda:   # se pide una sola vez por tienda
        _marcas_de_tienda[tienda.url], _ = pedir_json(f"{tienda.url}/api/catalog_system/pub/brand/list")
    lista = _marcas_de_tienda[tienda.url]
    return [m["id"] for m in lista if marca.coincide(m.get("name", "")) and m.get("isActive", True)]


def _paginas(tienda: Tienda, filtro: str) -> Iterable[dict]:
    desde = 0
    while desde < MAXIMO:
        hasta = desde + POR_PAGINA - 1
        url = f"{tienda.url}/api/catalog_system/pub/products/search?{filtro}&_from={desde}&_to={hasta}"
        productos, enc = pedir_json(url)
        if not productos:
            return
        yield from productos
        total = re.search(r"/(\d+)$", enc.get("resources", "") or enc.get("Resources", ""))
        desde += POR_PAGINA
        if (total and desde >= int(total.group(1))) or len(productos) < POR_PAGINA:
            return


# Algunas tiendas ponen primero una "plantilla" de promoción (el regalo por compra, el neceser, la caja):
# se saltea y se usa la primera foto que es solo el frasco.
_FOTO_PROMO = re.compile(r"plantilla|regalo|promo|banner|kit|neceser|necesser|pouch|bolso|gift|navidad|holiday", re.I)


def _mejor_imagen(imagenes: list) -> str:
    for im in imagenes:
        texto = f"{im.get('imageText') or ''} {im.get('imageLabel') or ''} {im.get('imageUrl') or ''}"
        if im.get("imageUrl") and not _FOTO_PROMO.search(texto):
            return im["imageUrl"]
    return (imagenes[0].get("imageUrl", "") if imagenes else "")


def _imagen_chica(url: str) -> str:
    # VTEX deja pedir la foto ya achicada: /ids/123/ -> /ids/123-400-400/
    return re.sub(r"/ids/(\d+)/", r"/ids/\1-400-400/", url or "")


def obtener(tienda: Tienda, marcas: List[Marca]) -> List[dict]:
    """Devuelve todas las publicaciones de esas marcas en esa tienda."""
    publicaciones = []
    for marca in marcas:
        try:
            ids = _ids_de_marcas(tienda, marca)
            filtros = [f"fq=B:{i}" for i in ids]
        except RuntimeError:
            filtros = []
        if not filtros:  # plan B: buscar por texto y quedarse con los de esa marca
            filtros = [f"ft={quote(marca.nombre)}"]

        vistos = set()
        for filtro in filtros:
            for p in _paginas(tienda, filtro):
                if not marca.coincide(p.get("brand", "")) or p["productId"] in vistos:
                    continue
                vistos.add(p["productId"])
                publicaciones.extend(_publicaciones_de(tienda, marca, p))
    return publicaciones


def _publicaciones_de(tienda: Tienda, marca: Marca, p: dict) -> List[dict]:
    categoria = (p.get("categories") or [""])[0]
    salida = []
    for it in p.get("items", []):
        vendedores = it.get("sellers") or []
        if not vendedores:
            continue
        # el primer vendedor con stock (o el primero, si ninguno tiene)
        v = next((s for s in vendedores if s["commertialOffer"].get("IsAvailable")), vendedores[0])
        oferta = v["commertialOffer"]
        final = float(oferta.get("Price") or 0)
        lista = float(oferta.get("ListPrice") or 0)
        if final <= 0:
            continue
        # pistas extra para reconocer concentración y ml
        pistas = [categoria, it.get("complementName") or ""]
        for nombre_var in it.get("variations") or []:
            pistas += [str(x) for x in it.get(nombre_var) or []]
        salida.append({
            "tienda": tienda.nombre,
            "sku": str(it.get("itemId")),
            "marca": marca.nombre,
            "titulo": it.get("nameComplete") or it.get("name") or p.get("productName"),
            "pistas": " | ".join(x for x in pistas if x),
            "link": p.get("link") or f"{tienda.url}/{p.get('linkText')}/p",
            "imagen": _imagen_chica(_mejor_imagen(it.get("images") or [])),
            "lista": max(lista, final),
            "final": final,
            "disponible": bool(oferta.get("IsAvailable")),
            # la mayor cantidad de cuotas sin interés que ofrece la tienda (0 = ninguna)
            "cuotas": max((c.get("NumberOfInstallments", 0) for c in oferta.get("Installments") or []
                           if c.get("InterestRate") == 0 and c.get("NumberOfInstallments", 0) > 1), default=0),
        })
    return salida
