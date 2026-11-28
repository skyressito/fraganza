#!/bin/bash
# Doble clic = abre la página sin consultar las tiendas (usa los últimos precios guardados).
cd "$(dirname "$0")" || exit 1
open "pagina/index.html"
