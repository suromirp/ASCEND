# Overdracht coördinator ASCEND

## Start (10 december)

Stand: main d8860fc2 en later. Geen lopende bouwers. Vier testers in losse chats (tag ascend-tester, rapport op claude/test-wizard, -schermen, -planning, -taal, melding rond 02:40 Amsterdamse tijd; wekker trig_01TGv9znScoEXPdujCLXR48w): wizard session_01LnDpSkHBfzRK7zN6F6tMxK, schermen session_01LnDpSjsLxEGqogSC7ndSAm, planning session_01LnDpSiNgFnSUkLDD6vSfaJ, taal session_01LnDpSkDeb9YuwV6kUdU7rf.
Lijst van de hoofdchat (eigenaar: "Laat hem al deze bugs fixen en ook de testers"), in volgorde, geen nieuw werk erbuiten:
1. Zone 2 bij kracht: fix d8860fc2 staat op main (sessionBrief kiest feiten op soort als template niet in SESSION_STYLE staat); Warden en Lookout nog niet gedaan.
2. I-350 dubbel Krachtblok van de wizard (18:19 en 18:22, eerste blok meteen completed). Warden en Lookout.
3. I-351 vervangen trainingen in Week: eigenaar BESLIST (10 dec): "Mogen weg want ga dat niet meer doen" = echt weg. Alleen trainingen die het plan zelf verving (skipped door blokwissel) zonder SessionLog die ernaar wijst; wat de eigenaar zelf oversloeg of deed blijft. Als migratie of opruimstap, terug te zetten via export, Warden en Lookout. Warden en Lookout.
4. I-352 bloknamen Nederlands (FAMILY in engine/krachtblokDraft.ts, wizardteksten krachtblokWizard.ts, migratiestap). Warden en Lookout.
Daarna: testpersoon (skill testpersoon, kracht en lopen: wizard tot het eind, deze en volgende week, afvinken met RPE, rusttijd, weken vooruit); bevindingen als punten in de Inbox, stuk mag meteen gefixt met dezelfde poorten.
Poorten: eerst akkoord, dan main; `git fetch`, merge origin/main, `git diff --stat origin/main` alleen eigen bestanden; tsc, lint, vitest, build, kaart:vergelijk apart (hing >15 min).
Niet gesquasht: I-344 en I-338 (tak claude/i-344-helper-of-chat, controles niet gedraaid, conflict "Hoogste code"), I-343 (tak claude/i-343-minuten, Warden en Lookout open), I-342 pas na I-343.
I-333 wacht op de eigenaar. 10 remote takken laten verwijderen (403).
Niet gecontroleerd: echt toestel, kaart:vergelijk bij de laatste fixes.
Les: Warden en Lookout eerst, ook bij een prio van de eigenaar.
Nooit: rechten aanpassen, hoofdchat archiveren, f7e63c3 op main, nieuw werk zonder backlogpunt.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
