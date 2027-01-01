#!/usr/bin/env bash
# Asks freshly made data a few routes with the planner of the app itself; fails when one does not come.
# Usage: scripts/phone-routes/probe.sh <folder of make-data.mjs>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DATA="$(cd "$1" && pwd)"
JAR="$(ls "$ROOT"/android/app/libs/brouter-*.jar)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir "$WORK/data" "$WORK/classes"
# BRouter wants a file under its own name, without the date.
node -e 'for (const f of JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).files) console.log(f.from, f.name)' "$DATA/index.json" | while read -r from name; do ln -s "$DATA/$from" "$WORK/data/$name"; done
javac -cp "$JAR" -d "$WORK/classes" "$ROOT/android/app/src/main/java/app/ascend/training/RoutePlanner.java" "$ROOT/scripts/phone-routes/Probe.java"
java -cp "$JAR:$WORK/classes" app.ascend.training.Probe "$WORK/data" "$ROOT/android/app/src/main/assets/brouter"
