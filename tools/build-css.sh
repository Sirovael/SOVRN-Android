#!/usr/bin/env bash
# Makes app/src/main/assets/serp.css from tools/serp.css (see the note at its top).
set -euo pipefail
cd "$(dirname "$0")/.."
node -e '
const fs = require("fs"), { important } = require("./app/src/main/assets/desk/core.js");
const [head, rules] = fs.readFileSync("tools/serp.css", "utf8").split("/* ==== RULES ==== */\n");
if (!rules) throw new Error("tools/serp.css: the RULES line is gone");
fs.writeFileSync("app/src/main/assets/serp.css", "/* Made from tools/serp.css by tools/build-css.sh. Do not edit here. */\n" + head + important(rules) + "\n");
'
echo "serp.css built"
