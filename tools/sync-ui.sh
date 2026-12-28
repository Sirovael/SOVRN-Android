#!/usr/bin/env bash
# Copies the SOVRN desktop UI (src/ of the desktop repo) into the Android assets
# and wires in the Android bridge (shim.js), the phone layout (phone.css, phone.js) and the parts of the desktop's
# src/desk and src/account that also run on the phone (assets/desk).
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

# Parts of the desktop's src/desk and src/account that the phone runs too. Most are copied as they are. serp.js and
# account.js get the small changes below; a change that no longer fits stops the script, so nothing breaks unseen.
python3 - "$SRC" "$DST" <<'PY'
import os, sys
src, dst = sys.argv[1:3]
os.makedirs(dst + "/desk", exist_ok=True)
NOTE = "// Copied from the desktop app by tools/sync-ui.sh. Do not edit here.\n"

def bring(path, changes=()):
    text = open(f"{src}/{path}", encoding="utf-8").read()
    for old, new in changes:
        if old not in text:
            sys.exit(f"{path}: this text is gone, look at the change in tools/sync-ui.sh again:\n  {old}")
        text = text.replace(old, new)
    css = path.endswith(".css")
    open(f"{dst}/desk/{os.path.basename(path)}", "w", encoding="utf-8").write((NOTE.replace("// ", "/* ").replace("\n", " */\n") if css else NOTE) + text)

for f in ("desk/core.js", "desk/shapes.js", "desk/shapes.css", "desk/sound.js", "desk/stats.js", "account/sync.js"):
    bring(f)

bring("desk/serp.js", [
    ("if (process.platform === 'android' || !window.Studio) return;", "if (!window.Studio) return;"),
    # colours of the phone's wallpaper instead of the desktop's theme files
    (".colours || {} : {}, b =", ".colours || {} : window.__sovrnPal || {}, b ="),
    # the morphing shapes sit behind the tabs at the bottom instead of the side buttons
    ("const side = $id('side'),", "const side = $id('mnav'),"),
    # phone.js holds the page's drawing while Now playing is open; this clock also draws Now playing
    ("window.Serp = { wake, intro, busy, palette, flow };", "tick.__mine = true; window.Serp = { wake, intro, busy, palette, flow, disc, letters, tint };"),
])

bring("desk/account.js", [
    ("if (process.platform === 'android' || !window.Studio || !window.SovrnSync) return;", "if (!window.Studio || !window.SovrnSync) return;"),
    # What is made for a computer (shortcuts, window, equalizer, lyrics layout) travels through the phone unchanged, under
    # another name, so it neither changes the phone nor gets lost.
    ("get = k => LS.getItem(k), put = (k, v) => set0.call(LS, k, v);",
     "PCS = new Set(['sovrnKeys', 'sovrnX', 'sovrnEq', 'sovrnCfg', 'sovrnLyr', 'sovrnVs', 'sovrnAurora']), at = k => PCS.has(k) ? 'pc.' + k : k, get = k => LS.getItem(at(k)), put = (k, v) => set0.call(LS, at(k), v);"),
    ("...Object.values(Y.FLAGS)]);", "...Object.values(Y.FLAGS)].filter(k => !PCS.has(k)));"),
    (".spnews'", ".xs.open'"),  # the phone's sheets take the place of the desktop's Updates window
    ("The library already on this PC could not be backed up, so nothing was changed. Check that the disk is not full and try again.", "The library already on this phone could not be backed up, so nothing was changed. Check that the phone is not full and try again."),
    ("Your playlists, likes, history and look are the same on every PC you log in on.", "Your playlists, likes and history are the same on your phone and every PC you log in on."),
    ("With an account your playlists, likes, history and look are the same on every PC you log in on.", "With an account your playlists, likes and history are the same on your phone and every PC you log in on."),
    ("Songs from this PC, pictures and videos for the background, window settings and size stay on this PC.", "The equalizer, the lyrics layout and the colours stay as they are on each device."),
    ("What is on this PC stays here.", "What is on this phone stays here."),
    ("keeps your library the same on every PC you log in on", "keeps your library the same on your phone and every PC you log in on"),
])
PY

# shim.js must run before any page script; phone.css must come after every style block.
python3 - "$SRC/index.html" "$DST/index.html" <<'PY'
import sys
html = open(sys.argv[1], encoding="utf-8").read()
head = '<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,viewport-fit=cover"><script src="shim.js"></script>'
i = html.index("<head>") + len("<head>")
html = html[:i] + head + html[i:]
# the desktop-only scripts at the end make room for the phone's own set
i, j = html.index('<link rel="stylesheet" href="desk/desk.css">'), html.rindex("</body>")
tags = [f'<link rel="stylesheet" href="{f}">' for f in ("phone.css", "extras.css", "desk/shapes.css", "serp.css")]
tags += [f'<script src="{f}"></script>' for f in ("desk/core.js", "desk/shapes.js", "studio.js", "phone.js", "whatsnew.js", "extras.js", "desk/serp.js", "desk/sound.js", "more.js", "downloads.js", "desk/stats.js", "desk/sync.js", "desk/account.js")]
html = html[:i] + "".join(tags) + html[j:]
html = html.replace('<script src="local-page.js"></script>', "", 1)  # songs from the computer
# The dotted visualiser is hidden in the Serpantinum design; without this it draws 13,860 dots a frame that nobody sees.
old = "dot:1,paint:null}"
if html.count(old) != 1: sys.exit("index.html: the visualiser's settings look different now, see tools/sync-ui.sh")
html = html.replace(old, "dot:1,paint:null,off:document.documentElement.classList.contains('serp')}")
# The video player is not on the phone. The desktop loads the video of every song ahead; here that would only cost data and time.
for old, new in (("\nload();vv.playbackRate=au.playbackRate;", "\nif(!V.on)return;load();vv.playbackRate=au.playbackRate;"), ("const x=cur();if(!isYT(x))return;const k=x.url+V.q+V.f;", "const x=cur();if(!V.on||!isYT(x))return;const k=x.url+V.q+V.f;")):
    if html.count(old) != 1: sys.exit("index.html: the video player looks different now, see tools/sync-ui.sh")
    html = html.replace(old, new)
open(sys.argv[2], "w", encoding="utf-8").write(html)
PY
echo "UI synced from $SRC"

"$(dirname "$0")/build-css.sh"
