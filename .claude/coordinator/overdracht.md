# Overdracht coördinator ASCEND

## Start (12 december, ~20:35 Amsterdam, coördinator session_01LnDpSjiaMhhkJ74TzfdibU, context 180k: wissel vragen)

Eigenaar: snelheid; Forge en hardlopen eerst; grens VIJF bouwers; advies kiezen in plaats van vragen. Lange taken met run_in_background, nooit nohup. Scratchpad en worktrees gaan bij een wissel verloren.
Live op main: I-389, I-390, I-393, I-384, I-386, I-385, I-382 stap 0 en 1, I-383, I-394. Pushmelding voor die laatste drie is gestuurd.
Klaar en goedgekeurd, in gebundelde squash bij sessie session_01LnDpSjcmcGPd5WTYwqZbm2 (Squash I-392 en I-397, sonnet, doet ook backlog:bij): I-392 (Warden-herstel door coördinator gezien, Lookout GROEN) en I-397 (script npm run squash:botsingen).
In herstel bij Sherpa session_01LnDpSjuRDvh51Fy3wn92up (opus, tak claude/i382-uitvoering): I-382 stap 2 tot 5, Warden ROOD (M1 racecheck 48 uur, M2 inhalen en samenvoegen in een voorstel, M3 gastheer verplaatst, M4 forgeShown tijdsgrens) en Lookout ROOD (summary in MergeProposalSheet, 87 tegen 75 minuten, regel Samengevoegd in Forge). Daarna: de coördinator kijkt zelf naar de diff van het herstel (zuinige stand), Lookout opnieuw alleen voor het blad en de Forge-regel, dan Klaar zonder Klaar: I-382 (I-387 bijvullen blijft open), squash door de squash-sessie.
Daarna: I-387 bijvullen (na I-382 af), I-388 pas als geen bouwers meer lopen, I-391 wacht op modelnummer band en nRF Connect-test van de eigenaar. Mag-punten Wardens: I-395 (I-382 stap 1), I-396 (I-383), en die van I-382 stap 2 tot 5 staan in docs/onderzoek/i382-uitvoering-uitslag.md (nog naar backlog).
Niet gecontroleerd: echte band, klembord op Android, naspelen met zijn back-up, blad Eigen gewicht en laden (I-383) in een browser.

Regels van 12 december (besluit 2026-12-12-bundelen-squash-en-eerder-wisselen.md): squashes bundelen (een proefmerge en een kaart:vergelijk per twee of drie groene takken) en een losse Sonnet-sessie laten squashen; na elke squash get_session zonder argument lezen en bij 200k context zelf een wissel vragen via de hoofdchat met skill coordinator-wissel. Context stond om 20:00 op 157k.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan vijf bouwers (eigenaar 12 dec, was drie) of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
