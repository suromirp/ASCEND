# Overdracht coördinator ASCEND

## Start (bijgewerkt 2 december, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Opdracht eigenaar 2 dec: werk de hele open backlog af (Inbox en Bouwrij), bouwmoment na bouwmoment, tot alles af is of alleen punten over zijn die de eigenaar zelf moet doen. Nooit stilstaan op een vraag: zonder antwoord geldt het advies, vastleggen en door.

Stand 2 dec (main 1a76513b): ronde 1 loopt met drie Sherpa's op sonnet: claude/i271-i270-forge (I-271, I-270 stap 1), claude/i267-i269-ochtend (I-267 met besluit, I-268, I-269), claude/i231-i262-bediening (I-231, I-262, I-255). Daarna één Warden (sonnet, engine geraakt) en één Lookout over alles, squash. Live: I-237, I-233 stap 1, I-240 stap 1, I-242/243/244.

Volgorde: (1) I-271 knop "+ Oefening" duidelijker en in beide weergaven van ForgeWorkout. (2) I-268/I-269 ochtendkaart: "Klopt: ..." onduidelijk; slaapoordeel 'langer' bij <6 u maar boven gemiddelde klopt niet. (3) I-267 advies: de 60-minutenregel in hardLegsBefore (runComparison.ts) schrappen, Bontemps 2020 gaat alleen over bergaf. (4) I-270 stap 1 tekeningen voor de 18 opwarmoefeningen (strengthWarmup.ts), YouTube-links via Scout als stap 2. (5) Rest Inbox I-245 t/m I-266, I-238, I-236, I-231. (6) I-240 vervolg, I-233 stap 2 (native taak en widget in de volgende APK-ronde).

Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.

Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol (sonnet), behalve planner/opslag/migraties/historie (opus). Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context: start je opvolger zelf met create_session (de chat "ASCEND" is gearchiveerd).

Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
