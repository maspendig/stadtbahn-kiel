#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUTPUT="$ROOT_DIR/docs/stadtbahn-kiel-praesentation.pdf"
INPUT="$ROOT_DIR/presentation/index.html"

CHROME_BIN="${CHROME_BIN:-}"
if [[ -z "$CHROME_BIN" ]]; then
  for candidate in chromium chromium-browser google-chrome google-chrome-stable; do
    if command -v "$candidate" >/dev/null 2>&1; then
      CHROME_BIN="$(command -v "$candidate")"
      break
    fi
  done
fi

if [[ -z "$CHROME_BIN" ]]; then
  echo "No Chromium-based browser found. Set CHROME_BIN to use one." >&2
  exit 1
fi

"$CHROME_BIN" \
  --headless=new \
  --disable-gpu \
  --no-sandbox \
  --allow-file-access-from-files \
  --no-pdf-header-footer \
  --virtual-time-budget=3000 \
  --print-to-pdf="$OUTPUT" \
  "file://$INPUT"

echo "Wrote $OUTPUT"
