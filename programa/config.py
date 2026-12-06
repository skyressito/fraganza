"""Lee tus archivos de texto (marcas.txt, tiendas.txt, correcciones.txt).

Este archivo NO hace falta tocarlo: todo lo que querés cambiar está en los .txt
de la carpeta principal.
"""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from typing import List

from .texto import comparable

CARPETA = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def _renglones(nombre: str) -> List[str]:
    """Devuelve los renglones útiles de un .txt (sin vacíos ni comentarios #)."""
    ruta = os.path.join(CARPETA, nombre)
    if not os.path.exists(ruta):
        return []
    with open(ruta, encoding="utf-8") as f:
        return [r.strip() for r in f if r.strip() and not r.strip().startswith("#")]


@dataclass
class Marca:
    nombre: str                                  # como se muestra: "YSL"
    variantes: List[str] = field(default_factory=list)  # cómo la escriben las tiendas

    def todas(self) -> List[str]:
        """Todas las formas de escribirla, ya simplificadas para comparar."""
        return [comparable(x) for x in [self.nombre] + self.variantes]

    def coincide(self, texto: str) -> bool:
        return comparable(texto) in self.todas()


@dataclass
class Tienda:
    nombre: str
    plataforma: str
    url: str


@dataclass
class Correcciones:
    # [((marca, nombre), nombre correcto)]: una lista, porque el mismo nombre puede tener una corrección
    # para la versión de hombre y otra para la de mujer
    unir: list = field(default_factory=list)
    ignorar: List[str] = field(default_factory=list)


def leer_marcas() -> List[Marca]:
    marcas = []
    for r in _renglones("marcas.txt"):
        if ":" in r:
            nombre, resto = r.split(":", 1)
            variantes = [v.strip() for v in resto.split(",") if v.strip()]
        else:
            nombre, variantes = r, []
        marcas.append(Marca(nombre.strip(), variantes))
    return marcas


def leer_tiendas() -> List[Tienda]:
    tiendas = []
    for r in _renglones("tiendas.txt"):
        partes = [p.strip() for p in r.split("|")]
        if len(partes) != 3:
            print(f"  ⚠️  tiendas.txt: no entiendo este renglón, lo salteo → {r}")
            continue
        tiendas.append(Tienda(partes[0], partes[1].lower(), partes[2].rstrip("/")))
    return tiendas


def leer_correcciones() -> Correcciones:
    c = Correcciones()
    for r in _renglones("correcciones.txt"):
        if r.lower().startswith("ignorar:"):
            c.ignorar.append(comparable(r.split(":", 1)[1]))
        elif "=>" in r and "|" in r:
            izq, correcto = r.split("=>", 1)
            marca, nombre = izq.split("|", 1)
            c.unir.append(((comparable(marca), comparable(nombre)), correcto.strip()))
    return c
