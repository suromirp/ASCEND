# Overdracht coördinator ASCEND

## Start (bijgewerkt 2 december, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Opdracht eigenaar 2 dec: werk de hele open backlog af (Inbox en Bouwrij), bouwmoment na bouwmoment, tot alles af is of alleen punten over zijn die de eigenaar zelf moet doen. Nooit stilstaan op een vraag: zonder antwoord geldt het advies, vastleggen en door.

Stand 2 dec (main cd3c34d): ronde 1 t/m 3 live (laatste: I-270 stap 2, I-272, I-273, I-274, I-260, I-263, I-251). Inbox nieuw: I-272 t/m I-283 (Mag-punten; I-280 advies niet doen; I-281 teller onbekend scherm). Ronde 4 start: planner opus I-264 + I-252; I-246 doel en tijd; I-254 + I-241 Forge beginner.

Volgorde: (1) Ronde 4 zoals hierboven. (2) Planner, opus, een tegelijk: I-245, I-249, I-250, I-253, I-257, I-259. (3) Overig Inbox: I-248, I-275 t/m I-279, I-281 t/m I-283. (4) I-238/I-240 vervolg, I-236, I-233 stap 2 (native taak en widget, volgende APK-ronde). (5) Bouwrij.

Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.

Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol (sonnet), behalve planner/opslag/migraties/historie (opus). Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context: start je opvolger zelf met create_session (de chat "ASCEND" is gearchiveerd).

Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
