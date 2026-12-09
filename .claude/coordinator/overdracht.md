# Overdracht coördinator ASCEND

## Start (9 december)

- 9 dec, prio van de eigenaar (hief de stop op voor dit punt): nieuw Krachtblok veranderde deze en volgende week niet. Oorzaak: een nieuw blok geldt bewust pas vanaf over twee weken; de knop "Ook deze en volgende week" stond alleen op de laatste wizardstap en was daarna weg. Naspelen met zijn back-up (scratchpad `backup/b.json`, chmod 600, nooit in repo): toepassen werkt en blijft staan na drie openingen. Fix live op main e0e8cba7: `CommittedRangeOffer` in het blad Krachtblok (zelfde lijst, Akkoord, tijdsgrens). Gecontroleerd: tsc, lint, vitest 14707, build, Lookout 360 en 412. Niet gecontroleerd: `kaart:vergelijk`, echt toestel. Aangepaste back-up met toegepaste planning is aan de eigenaar gegeven. Warden vond planSettled en bumpPlanRevision ontbrak in applyStrengthPlacementToCommittedRange: hersteld, main de48bd2b (I-349 compleet). Het dubbele blok van de wizard (18:19 en 18:22) is I-350 in de Inbox (op main), nu niet bouwen. Les: Warden en Lookout eerst, ook bij een prio van de eigenaar. Eigenaar: stop na deze fix, geen nieuwe bouwers, geen wissel.
- Auto mode weigerde eerder mijn gecombineerde tsc/lint/build in de worktree `wt344`: de controles van I-344 en I-338 zijn niet gedraaid, tak `claude/i-344-helper-of-chat` is niet gesquasht.

Stand: main 2e80a70a. Live: I-335 rusttijd instelbaar, I-336 vinkje bevestigt het doel, I-340 strip volgt wissel, I-341 Verloop met tekens, I-332 (`Voor`, sluiten na telling eigenaar). Geen lopende bouwers of helpers.
Volgorde (hoofdchat geldt voor volgorde en voorrang): I-342, I-343, I-344, I-338; I-334 pas na afsluiten I-332. Geen nieuw werk buiten de backlog.
- I-342 (eigenaar akkoord): keuzehulp op de doelstap van de wizard en een accent los van het doel (bv. Meer voor borst bij Sterk voor de berg). Ontwerper eerst, dan bouwer; engine plus UI: Warden en Lookout.
- I-343 (eigenaar akkoord): meer minuten per training in de wizard (nu 45, 60, 75). Aanname: stap Tijd; advies 30 tot 120 in stappen van 15, stepper als zeven keuzes niet passen op 360 px.
- I-344 (hoofdchat): per taak kiezen tussen helper of losse chat. I-338: backlog opruimen, eigenaar "Ja"; `backlog:bij` niet blind.
- I-333 blijft open tot de eigenaar zegt welk hardloop-inzicht ontbreekt (of de back-up opnieuw plaatst). Zonder antwoord gebeurt er niets.
Regels: keuzes in de app op advies en instelbaar, niet vragen (besluit I-337; niet voor rechten, main, verwijderen, doelen, historie). Eigenaar 9 dec: stop na de lopende punten.
Squash: `git fetch`, merge origin/main, `git diff --stat origin/main` toont alleen eigen bestanden (les van 9 dec: commit-tree op een verouderde tak zette I-332, I-336, I-340 even terug). Gate-script `scratchpad/gates.sh <worktree> <prefix>`; tijdtests falen onder belasting: apart herhalen; na een containerherstart het kaartproces opnieuw starten.
Vragen eigenaar (zonder antwoord geldt het advies): minuten-opmerking betrof de wizard (I-343); Meer bij Sterk voor de berg blijft uit voor borst en bil tot I-342.
Opruiming: 10 remote takken (claude/krachtblok-fase4, -fase4b, -fase5 t/m -fase7, claude/overdracht-fase5 t/m -fase7, claude/oordeel-met-marge, claude/oude-lopen-import, claude/gym-termen): delete gaf 403, eigenaar verwijdert of geeft een permissieregel.
Niet gecontroleerd: echt toestel, schermlezer, naspelen met echte back-up, Rustig en Uit voor de eigen instelling bij I-335.
Nooit: rechten of instellingen aanpassen, hoofdchat archiveren, f7e63c3 op main, nieuw werk zonder backlogpunt.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
