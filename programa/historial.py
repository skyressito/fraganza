"""El historial de precios: un archivo en tu compu (datos/precios.db).

Es una base de datos SQLite: un único archivo, sin instalar nada.
Tiene tres tablas, que son como tres hojas de cálculo:
  publicaciones → qué vende cada tienda (título, link, foto)
  precios       → cuánto costó cada publicación cada día
  corridas      → cada vez que corriste el programa, qué tiendas anduvieron

Si lo corrés dos veces el mismo día, queda el precio de la última vez.
"""
from __future__ import annotations

import json
import os
import sqlite3
from datetime import date, datetime, timedelta
from typing import List

from .config import CARPETA, Correcciones, Marca
from .unificador import agrupar

RUTA_DB = os.path.join(CARPETA, "datos", "precios.db")
RUTA_PAGINA_DATOS = os.path.join(CARPETA, "pagina", "datos.js")
DIAS_DE_HISTORIAL = 183  # ~6 meses, como Perfumetto


def conectar() -> sqlite3.Connection:
    os.makedirs(os.path.dirname(RUTA_DB), exist_ok=True)
    db = sqlite3.connect(RUTA_DB)
    db.executescript("""
        CREATE TABLE IF NOT EXISTS publicaciones (
            id TEXT PRIMARY KEY, tienda TEXT, sku TEXT, marca TEXT, titulo TEXT,
            pistas TEXT, link TEXT, imagen TEXT, visto_primero TEXT, visto_ultimo TEXT);
        CREATE TABLE IF NOT EXISTS precios (
            fecha TEXT, pub_id TEXT, lista REAL, final REAL, disponible INTEGER,
            PRIMARY KEY (fecha, pub_id));
        CREATE TABLE IF NOT EXISTS corridas (
            momento TEXT, tienda TEXT, ok INTEGER, cantidad INTEGER, error TEXT);
    """)
    # Columnas que se agregaron después (si la base es vieja, se suman solas).
    columnas = {c[1] for c in db.execute("PRAGMA table_info(publicaciones)")}
    if "cuotas" not in columnas:
        db.execute("ALTER TABLE publicaciones ADD COLUMN cuotas INTEGER DEFAULT 0")
    return db


def guardar(db: sqlite3.Connection, pubs: List[dict]) -> None:
    hoy = date.today().isoformat()
    for p in pubs:
        pid = f"{p['tienda']}:{p['sku']}"
        db.execute("""
            INSERT INTO publicaciones (id, tienda, sku, marca, titulo, pistas, link, imagen,
                                       visto_primero, visto_ultimo, cuotas)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)
            ON CONFLICT(id) DO UPDATE SET titulo=excluded.titulo, pistas=excluded.pistas,
                link=excluded.link, imagen=excluded.imagen, marca=excluded.marca,
                visto_ultimo=excluded.visto_ultimo, cuotas=excluded.cuotas""",
            (pid, p["tienda"], p["sku"], p["marca"], p["titulo"], p["pistas"], p["link"],
             p["imagen"], hoy, hoy, p.get("cuotas", 0)))
        db.execute("INSERT OR REPLACE INTO precios VALUES (?,?,?,?,?)",
                   (hoy, pid, p["lista"], p["final"], int(p["disponible"])))
    db.commit()


def anotar_corrida(db, tienda: str, ok: bool, cantidad: int, error: str = "") -> None:
    db.execute("INSERT INTO corridas VALUES (?,?,?,?,?)",
               (datetime.now().isoformat(timespec="seconds"), tienda, int(ok), cantidad, error))
    db.commit()


def exportar(db: sqlite3.Connection, marcas: List[Marca], corr: Correcciones,
             tiendas_activas: List[str]) -> dict:
    """Arma pagina/datos.js, que es lo que lee la página web."""
    desde = (date.today() - timedelta(days=DIAS_DE_HISTORIAL)).isoformat()
    ultima_fecha = db.execute("SELECT MAX(fecha) FROM precios").fetchone()[0]

    # Las publicaciones vistas en la última fecha de su tienda son las "vigentes".
    filas = db.execute("""
        SELECT p.id, p.tienda, p.marca, p.titulo, p.pistas, p.link, p.imagen,
               pr.lista, pr.final, pr.disponible, pr.fecha, COALESCE(p.cuotas, 0)
        FROM publicaciones p
        JOIN precios pr ON pr.pub_id = p.id
        WHERE pr.fecha = (SELECT MAX(fecha) FROM precios x
                          JOIN publicaciones y ON y.id = x.pub_id WHERE y.tienda = p.tienda)
    """).fetchall()
    pubs = [dict(id=f[0], tienda=f[1], marca=f[2], titulo=f[3], pistas=f[4], link=f[5],
                 imagen=f[6], lista=f[7], final=f[8], disponible=bool(f[9]), fecha=f[10], cuotas=f[11])
            for f in filas if f[1] in tiendas_activas]

    historia = {}
    for pid, fecha, final, disp in db.execute(
            "SELECT pub_id, fecha, final, disponible FROM precios WHERE fecha >= ? ORDER BY fecha",
            (desde,)):
        historia.setdefault(pid, []).append([fecha, final if disp else None])

    perfumes = agrupar(pubs, marcas, corr)
    salida = []
    for i, (clave, p) in enumerate(sorted(perfumes.items(), key=lambda kv: (kv[1]["marca"], kv[1]["nombre"]))):
        pubs_p = sorted(p["pubs"], key=lambda x: (x["tienda"], x["ml"], x["final"]))
        imagen = next((x["imagen"] for x in pubs_p if x["imagen"] and x["presentacion"] == "Botella"),
                      next((x["imagen"] for x in pubs_p if x["imagen"]), ""))
        salida.append({
            "id": i + 1,
            "clave": clave,
            "marca": p["marca"],
            "nombre": p["nombre"],
            "concentracion": p["concentracion"],
            "genero": p["genero"],
            "imagen": imagen,
            "pubs": [{
                "id": x["id"], "tienda": x["tienda"], "titulo": x["titulo"], "link": x["link"],
                "imagen": x["imagen"], "ml": x["ml"], "presentacion": x["presentacion"],
                "lista": x["lista"], "final": x["final"], "disponible": x["disponible"],
                "cuotas": x["cuotas"],
                "historia": historia.get(x["id"], []),
            } for x in pubs_p],
        })

    corridas = {}
    for momento, tienda, ok, cant, err in db.execute("SELECT * FROM corridas ORDER BY momento"):
        if tienda in tiendas_activas:
            corridas[tienda] = {"momento": momento, "ok": bool(ok), "cantidad": cant, "error": err}

    datos = {
        # Cuándo se trajeron los precios por última vez (no cuándo se rearmó la página)
        "actualizado": max((c["momento"] for c in corridas.values()), default=datetime.now().isoformat(timespec="minutes"))[:16],
        "ultimaFecha": ultima_fecha,
        "marcas": [m.nombre for m in marcas],
        "tiendas": corridas,
        "perfumes": salida,
    }
    with open(RUTA_PAGINA_DATOS, "w", encoding="utf-8") as f:
        f.write("// Archivo generado por actualizar.py — no lo edites a mano.\n")
        f.write("window.DATOS = ")
        json.dump(datos, f, ensure_ascii=False, separators=(",", ":"))
        f.write(";\n")
    return datos
