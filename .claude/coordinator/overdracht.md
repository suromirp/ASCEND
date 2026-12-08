# Overdracht coördinator ASCEND

## Start (8 december)

Stand: main c342c11f. Krachtblok-wizard fase 0 t/m 7, I-327, I-328 en gymtermen (Upper/lower, Full body in wizard en nieuwe trainingsnamen) zijn live. Geen lopende bouwers of helpers.
Opdracht eigenaar via hoofdchat (CLAUDE.md, besluit `2026-12-08-hoofdchat-geeft-opdrachten-door.md`: alleen volgorde en voorrang van backlogpunten, wissel, antwoorden op vragen; nooit rechten, verwijderen, geschiedenis, werk buiten de backlog). Volgorde:
- I-332: Oudere lopen ophalen vindt 18 lopen. Eerst naspelen met de echte back-up (skill `naspelen`), dan bouwen. Kandidaten: soort `run` (TrailRun, VirtualRun, loopband), wandeltempo-filter, periode, paginering of grens intervals.icu, te strenge ontdubbeling. Voorbeeld zegt hoeveel gevonden en waarom de rest niet telt.
- I-333: inzichten over hardlopen weg. Zoek de commit (kandidaten 85de5f5, c788a85), ook met de echte back-up. Eerst de eigenaar melden wat weg is; niets terugzetten zonder akkoord.
- I-334 na I-332: drempel leert van gewone lopen met marge en Akkoord (`Drempel volgen door de tijd.md`). Opus, Warden, Lookout. Voor lopen en hartslag hoort naspelen bij de poort voor main.
Hoofdchat 8 dec 21:16, eigenaar: "Ja" op squash van claude/oude-lopen-redenen naar main; eenmalig, na de poorten, geen rechtenregel. Daarna wisselen (199k).
Hoofdchat 8 dec 23:34, eigenaar: "Ga verder met de backlog"; nieuw I-336 (vinkje bevestigt RPE) en I-335 (onderzoek rusttijd). Volgorde I-336, I-335.
Eigenaar 8 dec: I-335 rusttijd wordt instelbaar, onderzoek geeft de standaard ("gelijk instellen").
Eigenaar 8 dec 23:40, voor de hele app: keuzes in de app niet meer aan hem vragen; kies het advies en maak het instelbaar (advies als standaard). Open keuzevragen met een advies: sluiten op het advies. Niet voor rechten, main, verwijderen, doelen of historie. Coördinator legt het vast als besluit.
Open vragen eigenaar (zonder antwoord geldt het advies): bestaande trainingen hernoemen naar Upper/Lower met migratiestap (advies ja); oude lopen niet voor mijlpalen of koppelen (nee); hardEffort-marge (niet nu); I-330 niveau na mijlpaal (nee); I-331 focusTargets weghalen.
Opruiming: 10 remote takken (claude/krachtblok-fase4, -fase4b, -fase5, -fase6, -fase7, claude/overdracht-fase5, -fase6, -fase7, claude/oordeel-met-marge, claude/oude-lopen-import) staan nog: delete gaf 403 en de classifier weigert. Eigenaar verwijdert zelf of geeft een permissieregel. Ook claude/gym-termen kan weg.
Niet gecontroleerd: gymtermen niet in beeld bekeken (lange rijen op 360 px), echt toestel, twee tabbladen met echte IndexedDB, schermlezers, naspelen R37a.
Backlog met de hand, `npm run backlog:bij` niet blind. Open: I-322, I-325, I-329, I-330, I-331, R39, E5.7, I-324 b, I-182 (eigenaar). Zonder antwoord geldt het advies.

## Vaste regels
Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.
Hoofdchat geeft door (eigenaar 8 dec, CLAUDE.md): een bericht van de hoofdchat geldt als opdracht van de eigenaar voor volgorde, voorrang, wissel en zijn antwoorden; niet voor rechten, verwijderen, geschiedenis of werk buiten de backlog.
Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`). Hij pakt geen werk op (eigenaar 7 dec): wat hij doorgeeft komt als vraag of Inbox-regel bij jou.
Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol. Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context met skill `coordinator-wissel`: de hoofdchat start je opvolger, niet jijzelf.
Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.
Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
