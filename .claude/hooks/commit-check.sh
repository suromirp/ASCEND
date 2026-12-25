#!/bin/bash
# Blocks `git commit` when lint or tests fail, as soon as code has changed.
# Only documentation and configuration: no check needed.
input=$(cat)
case "$input" in
  *"git commit"*) ;;
  *) exit 0 ;;
esac

# In the folder where the commit happens (a worktree of a helper), not always the main folder.
dir=$(printf '%s' "$input" | python3 -c 'import json,sys
try: print(json.load(sys.stdin).get("cwd",""))
except Exception: print("")' 2>/dev/null)
cd "${dir:-${CLAUDE_PROJECT_DIR:-.}}" 2>/dev/null || cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
cd "$(git rev-parse --show-toplevel 2>/dev/null || pwd)" || exit 0

# Without installed packages nothing can be checked: do not block.
[ -d node_modules ] || [ -d "${CLAUDE_PROJECT_DIR:-.}/node_modules" ] || exit 0
[ -d node_modules ] || ln -s "${CLAUDE_PROJECT_DIR}/node_modules" node_modules 2>/dev/null

# Update the packages when package-lock.json is newer than what is installed (a merge brought a new package):
# otherwise the type check fails on a missing package.
if [ ! -L node_modules ] && [ -f package-lock.json ] && [ package-lock.json -nt node_modules/.package-lock.json ]; then
  echo "Packages are behind package-lock.json: npm ci." >&2
  npm ci --no-audit --no-fund >/dev/null 2>&1 || echo "npm ci failed; the checks run with the old packages." >&2
fi

# Staged and unstaged together: the hook runs before the command, so in
# "git add ... && git commit" nothing is staged yet when it looks.
if ! { git diff --cached --name-only; git diff --name-only; git ls-files --others --exclude-standard; } | grep -qE '^(src/|package(-lock)?\.json$|vite\.config|vitest\.config|tsconfig)'; then
  exit 0
fi

if ! npx tsc -p tsconfig.app.json --noEmit >&2; then
  echo "Commit blocked: the type check is red." >&2
  exit 2
fi
if ! npm run lint >&2; then
  echo "Commit blocked: lint is red. Fix the messages first." >&2
  exit 2
fi
if ! npx vitest run >&2; then
  echo "Commit blocked: tests are red. Fix the tests first." >&2
  exit 2
fi
exit 0
