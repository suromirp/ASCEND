# Overdracht coördinator ASCEND

## Start (12 december, ~22:00 Amsterdam, coördinator session_01LnDpSjoHsfi6vxzwB7Mj5K)

Eigenaar: snelheid; Forge en hardlopen eerst; grens VIJF bouwers; advies kiezen in plaats van vragen. Lange taken met run_in_background, nooit nohup. Scratchpad en worktrees gaan bij een wissel verloren.
Live op main: I-389, I-390, I-393, I-384, I-386, I-385, I-382 stap 0 en 1, I-383, I-394. Pushmelding voor die laatste drie is gestuurd.
Live: ook I-392 en I-397 (squash ebd4568, door de coördinator zelf gepusht: de squash-sessie wacht op een "ja" van de eigenaar en telt peer-berichten niet; vervolg-squashes dus zelf pushen). Eigenaar 12 dec: de coördinator is het gezag, alleen de hoofdchat staat erboven (besluit 2026-12-12-coordinator-is-gezag.md, CLAUDE.md aangepast); bouwers luisteren naar de coördinator. Fable mag nu als nodig (eigenaar 12 dec, zonder vraag).
I-382 stap 2 tot 5 (tak claude/i382-uitvoering, 159c9d9): Warden M1 tot M4 hersteld, diff door coördinator gezien, Lookout GROEN (blad, regel, 87 minuten). Open: tweede squash zonder Klaar: I-382 (squash-sessie session_01LnDpSjcmcGPd5WTYwqZbm2 meldt controles, coördinator pusht). Mag-punten: linkCandidates zonder openDraft, gastheer intussen gelogd bij Akkoord, gastheer houdt lengte na vervallen samenvoeging, bron van "150 minuten" in het blad (60+75=135 in Week).
Daarna: I-387 bijvullen (na I-382 af), I-388 pas als geen bouwers meer lopen, I-391 wacht op modelnummer band en nRF Connect-test van de eigenaar. Mag-punten Wardens: I-395 (I-382 stap 1), I-396 (I-383), en die van I-382 stap 2 tot 5 staan in docs/onderzoek/i382-uitvoering-uitslag.md (nog naar backlog).
Niet gecontroleerd: echte band, klembord op Android, naspelen met zijn back-up, blad Eigen gewicht en laden (I-383) in een browser.

Regels van 12 december (besluit 2026-12-12-bundelen-squash-en-eerder-wisselen.md): squashes bundelen (een proefmerge en een kaart:vergelijk per twee of drie groene takken) en een losse Sonnet-sessie laten squashen; na elke squash get_session zonder argument lezen en bij 200k context zelf een wissel vragen via de hoofdchat met skill coordinator-wissel. Context stond om 20:00 op 157k.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan vijf bouwers (eigenaar 12 dec, was drie) of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable alleen als nodig (eigenaar 12 dec: mag zelf beslissen, geen vraag meer nodig); planning stil veranderen. Minder tekst in de app.
