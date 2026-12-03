#!/usr/bin/env bash
# PreToolUse op archive_session: de chat ASCEND (hoofdchat, rol scheidsrechter) mag nooit
# gearchiveerd worden (eigenaar, 3 december). Exit 2 blokkeert de aanroep.
in=$(cat)
if printf '%s' "$in" | grep -q 'session_01LnDpSjkesdr3Yd8mZZV9XL'; then
  echo "Geblokkeerd: session_01LnDpSjkesdr3Yd8mZZV9XL is de chat ASCEND (hoofdchat). Die wordt nooit gearchiveerd, ook niet bij een wissel of opruimronde (eigenaar, 3 december)." >&2
  exit 2
fi
exit 0
