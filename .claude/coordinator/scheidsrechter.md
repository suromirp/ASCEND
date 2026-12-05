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

- Wissel hoofdchat (5 dec 22:00): de oude hoofdchat session_01LnDpSjzkCQAqVBBVwBK3Rb stond op 250k.
- Maak de controle opnieuw aan in de nieuwe hoofdchat: create_trigger met persistent_session_id = je eigen id, cron `CRON_TZ=Europe/Amsterdam 47 11,16,21 * * *`, de opdracht gelijk aan trig_01EXqYstoACH1VgpQDejjNsL (get_trigger), en zet die oude daarna uit.
- Coördinator session_01LnDpSnGkveQsBU3jUTjFxU (Sonnet) is samengevat en maakt fase 3 van de Krachtblok-wizard af (Warden, Lookout, Pathfinder, squash). Daarna meldt hij de wissel: de hoofdchat start de opvolger met de skill coordinator-wissel.
- Budget vrijgegeven ("alles op maken"); de weeklimiet staat op waarschuwing.
- Onderhoud ASCEND en de weekbriefing blijven uit tot de eigenaar erom vraagt.
- Open vraag aan de eigenaar: loopdagen (zonder antwoord geldt het advies: nee als standaard, wel als instelling).
- Een verse sessie heeft geen repo en geen remote-tools: controles altijd in een bestaande sessie.
