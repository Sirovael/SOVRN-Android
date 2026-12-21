#!/usr/bin/env bash
# Start the SOVRN live preview and open it in the browser.
# The phone view reloads whenever app/src/main/assets changes.
# Usage: tools/preview.sh [port]   (default 8790)
set -euo pipefail
cd "$(dirname "$0")/.."
PORT="${1:-8790}"
URL="http://127.0.0.1:$PORT/"
if ! curl -fs "${URL}__state" -o /dev/null; then
  python3 tools/preview/server.py "$PORT" &
  sleep 1
fi
echo "SOVRN preview: $URL"
command -v xdg-open >/dev/null && xdg-open "$URL" >/dev/null 2>&1 || true
wait
