#!/usr/bin/env bash
# SessionStart (matcher compact): after the summary, puts the fixed rules and the top state of
# the handover back into the context. At most 8000 characters of state.
d="${ASCEND_ADMIN_DIR:-/home/user/ascend-admin}/coordinator"
f="$d/handover.md"
echo "Fixed rules (owner, 3 December):"
echo "- If you are the coordinator: your chat has just been summarised, so it is full. Finish the running round, squash, and then hand over with the skill coordinator-handover. Do not start a new round in this chat."
echo "- Never archive: the main chat ASCEND (id in .claude/coordinator/main-chat.txt, role in referee.md). A hook blocks it too."
echo "- If you are the main chat ASCEND: you take on no work (no research, code, replaying or helpers), not even when the coordinator is full. See referee.md, What the main chat does not do."
echo "- Model per task: sonnet for small fixes, texts, replaying and screens; opus for planner, storage, migrations, history and the calculation core of Forge; Fable only for design. See way-of-working.md."
echo
if [ ! -f "$f" ]; then
  echo "Note: $f is missing. The administration is in the repository suromirp/ascend-admin: add it with add_repo and clone it to /home/user/ascend-admin. If you have no access to it, tell the owner."
  exit 0
fi
echo "After the summary: first update ascend-admin/coordinator/handover.md with what the summary names and is not there yet. The current state from the handover:"
echo
awk '/^## /{n++} n==1{print} n>1{exit}' "$f" | head -c 8000
