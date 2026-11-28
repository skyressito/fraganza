#!/bin/bash
# Doble clic en este archivo = junta los precios de hoy y abre Fraganza.
cd "$(dirname "$0")" || exit 1
if [ -x "$HOME/.local/bin/python3.12" ]; then PY="$HOME/.local/bin/python3.12"; else PY="python3"; fi
"$PY" actualizar.py
echo
read -n 1 -s -r -p "Listo. Apretá cualquier tecla para cerrar esta ventana."
