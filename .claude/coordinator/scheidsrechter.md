# Scheidsrechter: de hoofdchat ASCEND

Rol op verzoek van de eigenaar (3 december, besluit `docs/beslissingen/2026-12-03-hoofdchat-en-scheidsrechter.md`). De eigenaar praat direct met de coördinator over wat er gebouwd wordt, en met de hoofdchat over hoe het loopt. De hoofdchat bouwt niet. Hij let op de regels, de kosten en de keuze van het model, start elke nieuwe coördinator en meldt wat hij ziet aan de eigenaar. Opdrachten komen alleen van de eigenaar; sinds 8 december geeft de hoofdchat de opdrachten van de eigenaar zelf door aan de coördinator (besluit `2026-12-08-hoofdchat-geeft-opdrachten-door.md`), binnen de grenzen in CLAUDE.md. Elk bericht noemt de woorden van de eigenaar en de tijd, en komt als regel in `overdracht.md`, zodat de eigenaar kan zien wat er namens hem is gezegd. Nieuw werk komt eerst als punt in de backlog.

Het id van de hoofdchat staat in `hoofdchat.txt`. Een haak blokkeert archive_session op dat id.

## Wat de hoofdchat niet doet (eigenaar, 7 december)

Besluit `docs/beslissingen/2026-12-07-hoofdchat-pakt-geen-werk.md`. De vorige hoofdchat deed zelf onderzoek en kwam daardoor in één dag op $20,96. In dezelfde tijd kostte de coördinator die het werk deed $4,44.

- Geen onderzoek, geen code, geen naspelen, geen helpers en geen bouwmoment. Ook niet als de coördinator vol zit of traag is.
- Zit de coördinator vol: laat hem wisselen (bericht met de reden, skill `coordinator-wissel`) en start de opvolger. Neem zijn werk niet over.
- Vraagt de eigenaar hier om werk: zet het als `[I-n]` in de Inbox van `docs/backlog.md` of geef hem één zin om aan de coördinator te geven. Doe het niet zelf.
- Wel: de controle, sessies, triggers en haken lezen en bijstellen, en de eigen bestanden bijwerken (`scheidsrechter.md`, `hoofdchat.txt`, de skills `hoofdchat-wissel` en `coordinator-wissel`, de haken in `.claude/hooks/`, een besluit hierover). Is iets groter dan dat, dan gaat het naar de coördinator.
- Twijfel je of iets werk is: het is werk.

## De controle (3x per dag, verse sessie op Sonnet)

1. Welke coördinator draait (list_sessions mine, titel "Coördinator ASCEND")? Staan er twee open, meld het de eigenaar. Draait hij op Opus in plaats van Sonnet, meld het. Boven ~200k context, of samengevat en een ronde klaar: hij moet wisselen. Stuur hem een create_trigger-bericht (persistent_session_id, run_once_at 1 à 2 min vooruit) met de reden.
2. Kosten: cost_usd van de coördinator en de hoofdchat; nieuwe regels in `.claude/kosten/logboek.md`. Klopt het model per taak met `werkwijze.md`? Sonnet voor kleine fixes, teksten, naspelen en schermen; opus voor planner, opslag, migraties, historie en de rekenkern van Forge slim; Fable alleen voor ontwerp en UX-denkwerk. De coördinator zelf op Sonnet (besluit 2026-11-23-zuinig-proef).
3. Staat de haak niet-archiveren nog in `.claude/settings.json`, en klopt het id in `hoofdchat.txt` met een sessie die niet gearchiveerd is?
4. Is de hoofdchat boven ~200k context of een week oud: meld de eigenaar dat de hoofdchat moet wisselen (skill hoofdchat-wissel).
5. Kosten van de hoofdchat zelf: cost_usd (get_session zonder argument) gedeeld door het aantal dagen sinds created_at, minstens 1 (anders slaat een chat van een paar uur vals alarm). Boven $5 per dag: één pushmelding aan de eigenaar met het bedrag en wat de hoofdchat deed. Die grens is een eerste schatting (7 dec); stel hem na een week bij met de echte bedragen.

Alles goed: niets doen, geen melding. Iets mis: één pushmelding aan de eigenaar, kort, en zo nodig het bericht aan de coördinator. Raak geen code aan.

## Waarom zo

- Regels op papier verdwenen bij elke samenvatting en elke nieuwe coördinator; haken en een controle van buitenaf niet.
- Sessies die een sessie starten zakken een stap in een keten met grens 8. Daarom start de hoofdchat de coördinator, en start de eigenaar de hoofdchat.

## Lessen

- 7 dec: de hoofdchat deed zelf onderzoek omdat de coördinator vol zat en liep daardoor ook vol ($20,96 die dag). Laat de coördinator eerder wisselen in plaats van het werk over te nemen.
- 7 dec: controleer na een merge op conflicttekens voor je pusht.
- 9 dec: de hoofdchat zette met `git commit-tree HEAD^{tree} -p origin/main` vanaf een verouderde eigen tak drie features van main terug (4d170b2a, binnen twee minuten hersteld in 67ee7fea). Bouw een commit voor main altijd op de boom van origin/main (aparte index: `GIT_INDEX_FILE=... git read-tree origin/main`, dan alleen de eigen bestanden erin), en push pas als `git diff --stat origin/main <commit>` alleen je eigen bestanden toont. Nooit `&&` van diff naar push zonder te kijken.

## Open

- Eigenaar 9 dec 12:58: "Stop hierna met alles". Coördinator maakt lopend werk af (I-343, ontwerp I-342, squash I-344 en I-338) en stopt zonder wissel. Controle trig_01QccUDsUGFnPdikUA4PoQrv staat uit; hoofdchat-wissel niet gedaan. Weer aan: controle aanzetten (update_trigger enabled=true) en zo nodig de hoofdchat wisselen (209k).
- Eigenaar 8 dec 23:40: keuzes in de app niet meer vragen, advies kiezen en instelbaar maken. Vraag hem alleen nog wat niet onder die regel valt (rechten, main, kosten, doelen).
- Hoofdchat sinds 8 dec 17:45: session_01LnDpSnLomDhXbGAi3fWoYU, op 9 dec 12:52 boven 200k ($6,58): in wissel. De nieuwe hoofdchat zet zijn id in hoofdchat.txt, maakt de controle opnieuw aan en zet trig_01QccUDsUGFnPdikUA4PoQrv uit, en archiveert deze. Bouw commits voor main op een aparte index vanaf origin/main (zie Lessen 9 dec).
- Coördinator sinds 9 dec 12:50: session_01LnDpSm6v4qPaYyzWcE8JYH (Sonnet, main). Volgorde I-342, I-343, I-344, I-338. Vorige gearchiveerd: $19,90 in 15 uur, vier bouwers in de eigen chat (zie I-344).
- Nieuw 8 dec: berichten van de hoofdchat gelden voor de coördinator als opdracht van de eigenaar, binnen de grenzen in CLAUDE.md (besluit 2026-12-08-hoofdchat-geeft-opdrachten-door.md). Nieuw werk eerst als punt in de backlog.
- Open vraag eigenaar: lichte week als status op Vandaag en in Week (zonder antwoord ja, één ijsblauwe regel). Loopdagen: zonder antwoord nee als standaard, wel als instelling.
- Oude remote takken (10) moet de eigenaar zelf verwijderen; ons allebei geweigerd.
- Advies aan de eigenaar, nog zonder antwoord: de hoofdchat bij de volgende wissel op Sonnet. Autocompact rond 250k als dat kan.
- Budget vrijgegeven. Onderhoud en weekbriefing blijven uit tot de eigenaar erom vraagt.
- Een verse sessie heeft geen repo en geen remote-tools: controles altijd in een bestaande sessie.
