#!/usr/bin/env bash
# Full build: download wiki data, build the graph, fetch icons, build the static site.
set -euo pipefail
PY=python3
$PY -m pip install --quiet --user mwparserfromhell requests 2>/dev/null || $PY -m pip install --quiet --break-system-packages mwparserfromhell requests
$PY scraper/fetch.py data/raw/pages.json
$PY scraper/build_graph.py data/raw/pages.json data/graph.json
$PY scraper/fetch_icons.py || true
$PY scraper/fetch_icons2.py || true
$PY scraper/export_site.py
$PY -m pip install --quiet --user pillow 2>/dev/null || $PY -m pip install --quiet --break-system-packages pillow
$PY scraper/make_sprite.py
cd site && npm run build
