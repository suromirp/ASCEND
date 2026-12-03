#!/usr/bin/env bash
# PreToolUse op archive_session: de hoofdchat (id in .claude/coordinator/hoofdchat.txt) wordt
# nooit gearchiveerd (eigenaar, 3 december). Exit 2 blokkeert de aanroep.
f="${CLAUDE_PROJECT_DIR:-.}/.claude/coordinator/hoofdchat.txt"
[ -f "$f" ] || exit 0
id=$(tr -d '[:space:]' < "$f")
[ -n "$id" ] || exit 0
if cat | grep -q "$id"; then
  echo "Geblokkeerd: $id is de hoofdchat ASCEND (.claude/coordinator/hoofdchat.txt). Die wordt nooit gearchiveerd, ook niet bij een wissel of opruimronde (eigenaar, 3 december)." >&2
  exit 2
fi
exit 0
