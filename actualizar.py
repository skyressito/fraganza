"""PERFÚMETRO — junta los precios de hoy y abre la página.

Cómo usarlo (en la Terminal, dentro de la carpeta perfumetro):
    python3 actualizar.py                 → consulta todas las tiendas y abre la página
    python3 actualizar.py --solo-pagina   → no consulta nada; rearma la página
                                            (útil después de editar correcciones.txt)
    python3 actualizar.py --revisar       → muestra en pantalla cómo agrupó los perfumes
    python3 actualizar.py --sin-abrir     → actualiza pero no abre el navegador
    python3 actualizar.py --solo Rouge,Fiorani
                                          → consulta solo esas tiendas (útil para probar una)

O hacé doble clic en "Actualizar precios.command".
"""
from __future__ import annotations

import os
import sys
import time
import webbrowser

from programa import historial, magento, tiendanube, vtex
from programa.config import leer_correcciones, leer_marcas, leer_tiendas

# Qué lector usar para cada plataforma de tiendas.txt
LECTORES = {
    "vtex": vtex.obtener,
    "tiendanube": tiendanube.obtener,
    "magento": magento.obtener,
}


def consultar_tiendas(db, tiendas, marcas):
    fallaron = []
    for t in tiendas:
        lector = LECTORES.get(t.plataforma)
        if lector is None:
            print(f"  ⏭️  {t.nombre}: todavía no sé leer la plataforma '{t.plataforma}', la salteo")
            continue
        print(f"  🔎 {t.nombre} ...", end=" ", flush=True)
        inicio = time.time()
        try:
            pubs = lector(t, marcas)
            if not pubs:
                raise RuntimeError("no devolvió ningún producto (¿cambió algo en la web?)")
            historial.guardar(db, pubs)
            historial.anotar_corrida(db, t.nombre, True, len(pubs))
            print(f"✅ {len(pubs)} publicaciones ({time.time() - inicio:.0f} s)")
        except Exception as e:  # una tienda que falla NO frena a las demás
            historial.anotar_corrida(db, t.nombre, False, 0, str(e))
            print(f"❌ falló: {e}")
            fallaron.append(t.nombre)
    return fallaron


def revisar(datos):
    for p in datos["perfumes"]:
        tiendas = sorted({x["tienda"] for x in p["pubs"]})
        print(f"\n■ {p['marca']} — {p['nombre']}  [{p['genero'] or '¿género?'}]  · {', '.join(tiendas)}")
        for x in p["pubs"]:
            print(f"     {x['tienda']:<12} {x['presentacion']:<8} {x['ml']:>5} ml  ${x['final']:>11,.0f}   {x['titulo']}")


def main():
    args = set(sys.argv[1:])
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    marcas, tiendas, corr = leer_marcas(), leer_tiendas(), leer_correcciones()
    a_consultar = tiendas
    if "--solo" in sys.argv:
        pedidas = [x.strip().lower() for x in sys.argv[sys.argv.index("--solo") + 1].split(",")]
        a_consultar = [t for t in tiendas if t.nombre.lower() in pedidas]
        args.discard(sys.argv[sys.argv.index("--solo") + 1])
    print(f"\nPERFÚMETRO · marcas: {', '.join(m.nombre for m in marcas)}")
    db = historial.conectar()

    fallaron = []
    if "--solo-pagina" not in args and "--revisar" not in args:
        print(f"Consultando {len(a_consultar)} tienda(s)...\n")
        fallaron = consultar_tiendas(db, a_consultar, marcas)

    datos = historial.exportar(db, marcas, corr, [t.nombre for t in tiendas])
    total_pubs = sum(len(p["pubs"]) for p in datos["perfumes"])
    print(f"\n📦 {len(datos['perfumes'])} perfumes · {total_pubs} publicaciones en la página")
    if fallaron:
        print(f"⚠️  Tiendas que fallaron hoy: {', '.join(fallaron)} (se muestran sus últimos precios conocidos)")

    if "--revisar" in args:
        revisar(datos)
    elif "--sin-abrir" not in args:
        webbrowser.open("file://" + os.path.abspath("pagina/index.html"))


if __name__ == "__main__":
    main()
