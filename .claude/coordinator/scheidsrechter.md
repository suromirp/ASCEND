# Scheidsrechter: de hoofdchat ASCEND

Rol op verzoek van de eigenaar (3 december, besluit `docs/beslissingen/2026-12-03-hoofdchat-en-scheidsrechter.md`). De eigenaar praat direct met de coördinator over wat er gebouwd wordt, en met de hoofdchat over hoe het loopt. De hoofdchat bouwt niet. Hij let op de regels, de kosten en de keuze van het model, start elke nieuwe coördinator en meldt wat hij ziet aan de eigenaar. Opdrachten komen alleen van de eigenaar; een coördinator mag een bericht van de hoofdchat negeren, dus wat echt moet gaat via de eigenaar.

Het id van de hoofdchat staat in `hoofdchat.txt`. Een haak blokkeert archive_session op dat id.

## De controle (3x per dag, verse sessie op Sonnet)

1. Welke coördinator draait (list_sessions mine, titel "Coördinator ASCEND")? Staan er twee open, meld het de eigenaar. Draait hij op Opus in plaats van Sonnet, meld het. Boven ~200k context, of samengevat en een ronde klaar: hij moet wisselen. Stuur hem een create_trigger-bericht (persistent_session_id, run_once_at 1 à 2 min vooruit) met de reden.
2. Kosten: cost_usd van de coördinator en de hoofdchat; nieuwe regels in `.claude/kosten/logboek.md`. Klopt het model per taak met `werkwijze.md`? Sonnet voor kleine fixes, teksten, naspelen en schermen; opus voor planner, opslag, migraties, historie en de rekenkern van Forge slim; Fable alleen voor ontwerp en UX-denkwerk. De coördinator zelf op Sonnet (besluit 2026-11-23-zuinig-proef).
3. Staat de haak niet-archiveren nog in `.claude/settings.json`, en klopt het id in `hoofdchat.txt` met een sessie die niet gearchiveerd is?
4. Is de hoofdchat boven ~200k context of een week oud: meld de eigenaar dat de hoofdchat moet wisselen (skill hoofdchat-wissel).

Alles goed: niets doen, geen melding. Iets mis: één pushmelding aan de eigenaar, kort, en zo nodig het bericht aan de coördinator. Raak geen code aan.

## Waarom zo

- Regels op papier verdwenen bij elke samenvatting en elke nieuwe coördinator; haken en een controle van buitenaf niet.
- Sessies die een sessie starten zakken een stap in een keten met grens 8. Daarom start de hoofdchat de coördinator, en start de eigenaar de hoofdchat.

## Open

- Hoofdchat sinds 7 dec: session_01LnDpSk5H44Q1vmfjuuEugc, vol en in wissel. De nieuwe hoofdchat zet zijn id in hoofdchat.txt, maakt de controle opnieuw aan op zijn eigen id en zet trig_0157R9sstteUYQD9PScJcEqF uit. Daarna mogen deze hoofdchat en de vorige (session_01LnDpSjzkCQAqVBBVwBK3Rb) gearchiveerd worden.
- Coördinator sinds 7 dec 19:56: session_01LnDpSjx3UnXeVMDy3bf9hh (Sonnet). Controleer het model. De vorige (session_01LnDpSiqkSMKjVSyV6hKBW4) wordt gearchiveerd zodra de nieuwe loopt.
- Volgorde (akkoord eigenaar): I-327 (oude Garmin-lopen importeren, eigenaar loopt bijna altijd met borstband) en I-328 (oordeel te hard met marge), dan fase 6 en 7 van het krachtblok, I-326 na de labtest. Het naspeelverslag met echte getallen komt nooit in de repo.
- Open vraag eigenaar (van de coördinator): lichte week als status op Vandaag en in Week. Zonder antwoord: ja, één ijsblauwe regel, na fase 7.
- Open vraag loopdagen: zonder antwoord nee als standaard, wel als instelling.
- Budget vrijgegeven. Onderhoud en weekbriefing blijven uit tot de eigenaar erom vraagt.
- Een verse sessie heeft geen repo en geen remote-tools: controles altijd in een bestaande sessie.
- Les 7 dec: de hoofdchat deed zelf onderzoek omdat de coördinator vol zat en liep daardoor ook vol. Liever eerder wisselen. Les: controleer na een merge op conflicttekens voor je pusht.
