# Overdracht coördinator ASCEND

## Start (12 december, ~19:10 Amsterdam, coördinator session_01LnDpSjiaMhhkJ74TzfdibU)

Eigenaar: snelheid, "vlammen tot 19:00"; Forge en hardlopen eerst; grens VIJF bouwers; advies kiezen in plaats van vragen. Squashpoort is de bottleneck (kaart:vergelijk ongeveer 16 minuten per ronde; elke squash maakt de volgende conflicterend, dus: main erin, README en bronnen.json regenereren met `npm run kennisindex`, snapshot met `npx vitest run src/engine/settingsFoto.test.ts -u`). Lange taken met run_in_background, nooit nohup. Scratchpad en worktrees gaan bij een wissel verloren.
Live op main: I-389, I-390, I-393, I-384, I-386, I-385, I-382 stap 0 en 1 (9c2bb98), I-383 (d2d0026), I-394 (cbd5a55). Backlog bij, kostenlogboek bijgewerkt. Pushmelding voor I-382 stap 1, I-383, I-394 nog te sturen.
Lopend: Sherpa I-382 stap 2 tot 5 (opus, tak claude/i382-uitvoering, session_01LnDpSjuRDvh51Fy3wn92up; neemt Warden-punten M1, M3, M4 mee); Sherpa I-392 volumeprofiel (opus, tak claude/i392-volumeprofiel, session_01LnDpSm5YCvPikuerQNohHc). Elke bouwer meldt zich hier; daarna Warden opus (engine), Lookout bij UI, dan squash.
Daarna: I-387 (bijvullen, deelt tekortberekening met I-382, pas na I-382 stap 2), I-388 pas als geen bouwers meer lopen, I-391 wacht op modelnummer band en nRF Connect-test van de eigenaar. Mag-punten van Wardens staan als I-395 en I-396.
Niet gecontroleerd: echte band, klembord op Android, naspelen met zijn back-up, blad Eigen gewicht en laden (I-383) in een browser, I-394 build en kaart op de allerlaatste main (wel groen op de vorige).

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan vijf bouwers (eigenaar 12 dec, was drie) of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
