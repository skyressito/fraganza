"""Cómo Perfumetro se conecta a internet: despacio y con buenos modales.

- Se presenta con un nombre honesto (no se hace pasar por un navegador).
- Espera PAUSA_SEGUNDOS entre una consulta y otra, para no molestar a la tienda.
- Si algo falla, reintenta un par de veces antes de rendirse.
"""
from __future__ import annotations

import json
import time
import urllib.error
import urllib.request

PAUSA_SEGUNDOS = 1.5
REINTENTOS = 2
IDENTIDAD = "Perfumetro/1.0 (comparador personal de precios, 1-2 consultas por dia)"

_ultima_consulta = 0.0


def pedir_json(url: str):
    """Pide una dirección y devuelve (datos, encabezados)."""
    global _ultima_consulta
    ultimo_error = None
    for intento in range(REINTENTOS + 1):
        espera = PAUSA_SEGUNDOS - (time.time() - _ultima_consulta)
        if espera > 0:
            time.sleep(espera)
        _ultima_consulta = time.time()
        try:
            pedido = urllib.request.Request(url, headers={
                "User-Agent": IDENTIDAD,
                "Accept": "application/json",
            })
            with urllib.request.urlopen(pedido, timeout=30) as resp:
                return json.loads(resp.read().decode("utf-8")), dict(resp.headers)
        except urllib.error.HTTPError as e:
            ultimo_error = f"la tienda respondió con error {e.code}"
            if e.code in (403, 404):   # no tiene sentido reintentar
                break
        except urllib.error.URLError as e:
            ultimo_error = f"no se pudo conectar ({e.reason})"
        except (json.JSONDecodeError, UnicodeDecodeError):
            ultimo_error = "la respuesta no tenía el formato esperado"
        except Exception as e:  # timeout, etc.
            ultimo_error = str(e) or type(e).__name__
        time.sleep(3 * (intento + 1))
    raise RuntimeError(ultimo_error)
