#!/bin/bash
# Doble clic en este archivo = junta los precios de hoy y abre Perfumetro.
cd "$(dirname "$0")" || exit 1
if [ -x "$HOME/.local/bin/python3.12" ]; then PY="$HOME/.local/bin/python3.12"; else PY="python3"; fi
# Si el proyecto está en GitHub: primero trae lo último (lo que actualizó GitHub),
# y al terminar sube los precios nuevos para que GitHub Pages los publique.
EN_GITHUB=$(git remote 2>/dev/null)
if [ -n "$EN_GITHUB" ]; then git pull --quiet --no-rebase || echo "⚠️  No pude traer lo último de GitHub."; fi
"$PY" actualizar.py
if [ -n "$EN_GITHUB" ]; then
  git add datos/precios.db pagina/datos.js
  if ! git diff --cached --quiet; then
    git commit --quiet -m "Precios del $(date +%d/%m/%Y) (desde la Mac)" && git push --quiet && echo "☁️  Subido: la página de internet se actualiza en un minuto."
  fi
fi
echo
read -n 1 -s -r -p "Listo. Apretá cualquier tecla para cerrar esta ventana."
