#!/usr/bin/env bash
# SessionStart (matcher compact): zet na het samenvatten de vaste regels en de bovenste stand
# van de overdracht terug in de context. Hoogstens 8000 tekens stand.
d="${CLAUDE_PROJECT_DIR:-.}/.claude/coordinator"
f="$d/overdracht.md"
echo "Vaste regels (eigenaar, 3 december):"
echo "- Ben je de coördinator: je chat is net samengevat, dus vol. Maak de lopende ronde af, squash, en wissel dan met de skill coordinator-wissel. Start geen nieuwe ronde in deze chat."
echo "- Nooit archiveren: de hoofdchat ASCEND (id in .claude/coordinator/hoofdchat.txt, rol in scheidsrechter.md). Een haak blokkeert het ook."
echo "- Ben je de hoofdchat ASCEND: je pakt geen werk op (geen onderzoek, code, naspelen of helpers), ook niet als de coördinator vol zit. Zie scheidsrechter.md, Wat de hoofdchat niet doet."
echo "- Model per taak: sonnet voor kleine fixes, teksten, naspelen en schermen; opus voor planner, opslag, migraties, historie en de rekenkern van Forge slim; Fable alleen voor ontwerp. Zie werkwijze.md."
echo
[ -f "$f" ] || exit 0
echo "Na het samenvatten: werk eerst .claude/coordinator/overdracht.md bij met wat de samenvatting noemt en daar nog niet staat. De huidige stand uit de overdracht:"
echo
awk '/^## /{n++} n==1{print} n>1{exit}' "$f" | head -c 8000
