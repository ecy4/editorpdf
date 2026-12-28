#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo ""
echo "============================================================"
echo "  FolioPDF Studio - Lanzador Local (Bash / Unix / Git Bash)"
echo "============================================================"

if [[ ! -f "package.json" ]]; then
  echo "[ERROR] No se encontró package.json en: $SCRIPT_DIR"
  exit 1
fi

if [[ ! -f "backend-pdf/main.py" ]]; then
  echo "[ERROR] No se encontró backend-pdf/main.py en: $SCRIPT_DIR"
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[ERROR] Node.js no está instalado o no se encuentra en el PATH."
  exit 1
fi

if [[ ! -d "node_modules" ]]; then
  echo "[INFO] No se encontró node_modules. Ejecutando npm install..."
  npm install
fi

exec node scripts/dev-all.mjs
