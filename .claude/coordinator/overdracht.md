# Overdracht coördinator ASCEND

## Start (12 december, ~15:00)

Stand: main 522335c7 (docs en backlog; geen code geraakt sinds 3bca16e). Backlog I-382 tot I-393 staat op main; rapporten Scouts in docs/onderzoek (Kaart Krachtblok en planner, Kaart Forge en apparaten), Cartographer-voorstel alleen in sessie session_01LnDpSnBYdvcUibiS51bFJ1 (had geen repotoegang, feiten ongecontroleerd), Setrendement en Technogym-notities op main. Geen lopende bouwers. Niet gecontroleerd: tsc, lint, vitest, build, kaart:vergelijk na de laatste docs-wijzigingen (geen code geraakt).
Seintje eigenaar 12 dec ~14:00 via hoofdchat: "Okee let's goo, we gaan vlammen vandaag, tot 7 uur voor de reset." Dit is "we gaan dit goed doen". Volgorde, Forge en hardlopen/loopband eerst:
1. I-393 opruimen (voorwaarde voor I-384 en I-385), opus, Warden.
2. I-384 Forge stelt ook zwaarder voor (nieuw besluit A uit het Cartographer-voorstel: voorstel voor alle open sets, grens 20 afkappen, stille stap omhoog vervalt, instelling), opus, Warden en Lookout.
3. Parallel, sonnet, losse chats: I-389 loopbandkaartje, I-390 negatieve helling (Lookout; I-390 ook Warden, raakt opslag).
4. I-386 namen doelen (sonnet, Warden voor de migratie; lees beide id's, schrijf nieuwe).
5. Daarna I-383 apparaten, dan I-385 en I-392 volume, dan I-387 dynamische Forge. I-382, I-388 en I-391 later.
Antwoorden eigenaar (alle "Ja" op advies): dagen adviseren op echte opkomst, opbouw ook bij Vast, zwaarder als voorstel, grens 20 laten, apparaat is oefening per sportschool, samengevoegde sessie met stand.
Poorten: Warden eerst, dan main via squash (commit-tree HEAD^{tree} -p origin/main), tsc, lint, vitest, build, kaart:vergelijk apart. Helpers in losse chats met send_later-wekkers. Antwoord van helpers hoogstens tien regels. Eigen gewicht en getallen van de eigenaar nooit in repo; back-up staat in scratchpad (own/c.json, alleen python3 -I).
Open: takken claude/coordinator-11dec en claude/scout-forge-kaart staan nog op GitHub (verwijderen alleen met toestemming). Technogym: modelnummer band en nRF Connect-test door eigenaar (I-391). Scout-sessies Krachtblok (session_01LnDpSjzU6JAtsZtK5FEPfd) en Forge (session_01LnDpSiXsuHXyPsbLFDm999) zijn klaar en mogen weg.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan vijf bouwers (eigenaar 12 dec, was drie) of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
