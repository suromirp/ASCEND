#!/usr/bin/env bash
# Makes android/app/libs/brouter-1.7.10.jar and the two rule files in the app from the release of BRouter (MIT licence),
# with only the parts that work out a route. Run it again for another version, together with the numbers below.
# Usage: scripts/phone-routes/brouter-jar.sh
set -euo pipefail
VERSION=1.7.10
SUM=023fec3ba997758e8cd7ab9e1bae52e962af3f00b57683e3de86b84ffad01532
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
curl -fsSL -o "$WORK/brouter.zip" "https://github.com/abrensch/brouter/releases/download/v$VERSION/brouter-$VERSION.zip"
echo "$SUM  $WORK/brouter.zip" | sha256sum -c -
unzip -q "$WORK/brouter.zip" -d "$WORK"
IN="$WORK/brouter-$VERSION"
mkdir "$WORK/classes"
unzip -q "$IN/brouter-$VERSION-all.jar" 'btools/router/*' 'btools/mapaccess/*' 'btools/codec/*' 'btools/util/*' 'btools/expressions/*' -d "$WORK/classes"
curl -fsSL -o "$WORK/classes/LICENSE-brouter" "https://raw.githubusercontent.com/abrensch/brouter/v$VERSION/LICENSE"
# The same bytes each time: a fixed date and a fixed order.
find "$WORK/classes" -exec touch -d 1980-01-02T00:00:00Z {} +
mkdir -p "$ROOT/android/app/libs" "$ROOT/android/app/src/main/assets/brouter"
OUT="$ROOT/android/app/libs/brouter-$VERSION.jar"
rm -f "$OUT"
(cd "$WORK/classes" && find . -type f | sort | sed 's#^\./##' | TZ=UTC zip -q -X -@ "$OUT")
cp "$IN/profiles2/hiking-mountain.brf" "$IN/profiles2/lookups.dat" "$ROOT/android/app/src/main/assets/brouter/"
