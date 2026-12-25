#!/usr/bin/env bash
# PreCompact: Claude Code uses what is on stdout here as the instruction for the summary.
# A hook cannot make the model work first; so it asks the summary to keep everything that is
# not in the handover yet, and the hook after the summary does the rest.
cat <<'TXT'
Include in the summary literally, short and as points:
- every running builder or helper: role, topic, session id or agentId, branch, and what is still to do;
- every open question to the owner and what happens without an answer;
- every decision, wish and agreement of today with the reason;
- what is not in ascend-admin/coordinator/handover.md yet.
Put at the top of the summary: "First update ascend-admin/coordinator/handover.md with what is below and not in the handover yet."
TXT
