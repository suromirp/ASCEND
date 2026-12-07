---
name: hoofdchat-wissel
description: De hoofdchat ASCEND (scheidsrechter) draagt over aan een verse hoofdchat die de eigenaar zelf start, zodat de chat kort en goedkoop blijft. Gebruik bij ~200k context, na een week, of als de eigenaar erom vraagt.
---

# Wissel van de hoofdchat

Wanneer: bij ~200k context (get_session zonder argument, context_usage), na een week, of op verzoek van de eigenaar.

## Vertrekkende hoofdchat

1. Werk `.claude/coordinator/scheidsrechter.md` bij als er iets blijvends is geleerd, en zet wat openstaat (hoogstens tien regels) onder een kop `## Open` in dat bestand. Squash naar main.
2. Start de opvolger niet zelf: een sessie die een sessie start zakt een stap in de keten (grens 8). Geef de eigenaar deze openingszin om in een nieuwe chat op de repo te plakken, met Opus:
   "Je bent de hoofdchat ASCEND. Lees CLAUDE.md en .claude/coordinator/scheidsrechter.md, voer de stappen voor de nieuwe hoofdchat uit de skill hoofdchat-wissel uit."
3. Archiveer jezelf niet: de haak blokkeert het zolang je id in `hoofdchat.txt` staat. De nieuwe hoofdchat archiveert je (stap 4 hieronder).

## Nieuwe hoofdchat

1. Zet je eigen id (get_session zonder argument) in `.claude/coordinator/hoofdchat.txt` en squash naar main.
2. Noem de chat "ASCEND" (set_session_title) en zet tag ascend:root.
3. De controle draait in de hoofdchat zelf (een verse sessie heeft geen repo en geen remote-tools). Maak hem opnieuw aan met create_trigger, persistent_session_id = je eigen id, dezelfde opdracht en cron als de huidige (get_trigger, id onder `## Open` of in list_triggers), en zet de oude uit met update_trigger enabled=false.
4. Archiveer de vorige hoofdchat (id onder `## Open`) met archive_session, meteen na stap 1 tot en met 3, zonder het te vragen: de eigenaar wil dat (7 december). Lukt het niet, zeg dan waarom.
5. Lees `## Open` in scheidsrechter.md, haal het weg als het is opgepakt, en meld de eigenaar kort dat je er bent en dat de vorige gearchiveerd is. Hij zet je vast in zijn zijbalk.
