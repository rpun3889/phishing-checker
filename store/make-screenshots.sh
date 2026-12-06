#!/bin/bash
# Captures the Chrome Web Store screenshots (1280x800) from the stand-in pages.
# Start the dev server first:  node extension/dev/server.mjs
# Then run:                    bash store/make-screenshots.sh
set -euo pipefail
cd "$(dirname "$0")/.."
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
PROFILE="$(mktemp -d)"   # a throwaway profile, so your own Chrome profile is never touched
trap 'rm -rf "$PROFILE"' EXIT
for n in 1 2 3; do
  "$CHROME" --headless=new --disable-gpu --no-first-run --hide-scrollbars \
    --user-data-dir="$PROFILE" --window-size=1280,800 --virtual-time-budget=4000 \
    --screenshot="store/screenshots/screenshot-$n.png" "http://localhost:4319/shot/$n/" >/dev/null 2>&1
  echo "wrote store/screenshots/screenshot-$n.png"
done
