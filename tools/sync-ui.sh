#!/usr/bin/env bash
# Copies the SOVRN desktop UI (src/ of the desktop repo) into the Android assets
# and wires in the Android bridge (shim.js) and the phone layout (phone.css).
# Usage: tools/sync-ui.sh [path-to-desktop-src]   (default: ~/or-music/src)
set -euo pipefail
SRC="${1:-$HOME/or-music/src}"
DST="$(cd "$(dirname "$0")/.." && pwd)/app/src/main/assets"
[ -f "$SRC/index.html" ] || { echo "no index.html in $SRC" >&2; exit 1; }

for d in fonts brand credits sfx; do
  rm -rf "${DST:?}/$d"
  rsync -a --exclude '*.bak*' "$SRC/$d/" "$DST/$d/"
done
for f in sovrn.jpg sovrn-icon.png sovrn-icon.svg applemusic.png audius.webp deezer.png soundcloud.png ytmusic.webp; do
  cp "$SRC/$f" "$DST/$f"
done

# shim.js must run before any page script; phone.css must come after every style block.
python3 - "$SRC/index.html" "$DST/index.html" <<'PY'
import sys
html = open(sys.argv[1], encoding="utf-8").read()
head = '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover"><script src="shim.js"></script>'
i = html.index("<head>") + len("<head>")
html = html[:i] + head + html[i:]
j = html.rindex("</body>")
html = html[:j] + '<link rel="stylesheet" href="phone.css"><link rel="stylesheet" href="extras.css"><script src="phone.js"></script><script src="whatsnew.js"></script><script src="extras.js"></script>' + html[j:]
open(sys.argv[2], "w", encoding="utf-8").write(html)
PY
echo "UI synced from $SRC"
