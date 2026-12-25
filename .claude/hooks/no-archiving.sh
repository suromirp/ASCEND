#!/usr/bin/env bash
# PreToolUse on archive_session: the main chat (id in .claude/coordinator/main-chat.txt) is
# never archived (owner, 3 December). Exit 2 blocks the call.
f="${CLAUDE_PROJECT_DIR:-.}/.claude/coordinator/main-chat.txt"
[ -f "$f" ] || exit 0
id=$(tr -d '[:space:]' < "$f")
[ -n "$id" ] || exit 0
if cat | grep -q "$id"; then
  echo "Blocked: $id is the main chat ASCEND (.claude/coordinator/main-chat.txt). It is never archived, not at a handover or a clean-up round either (owner, 3 December)." >&2
  exit 2
fi
exit 0
