# Overdracht coördinator ASCEND

## Start (bijgewerkt 2 december, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Opdracht eigenaar 2 dec: werk de hele open backlog af (Inbox en Bouwrij), bouwmoment na bouwmoment, tot alles af is of alleen punten over zijn die de eigenaar zelf moet doen. Nooit stilstaan op een vraag: zonder antwoord geldt het advies, vastleggen en door.

Stand 3 dec (main 9518ad0): ronde 1 t/m 5 live (laatste: I-290, I-288, I-291, I-292, I-286, I-287, I-289). Nieuw: I-293 (TrainingGuideSheet telt template.exercises), I-294 (ProposalSheet krijgt pending.plan.input.program), I-295 (schema's kiezen en bladeren). Eigenaar 2 dec laat: Forge slim heeft nu voorrang op alles. Ontwerper (opus, tak claude/forge-slim-ontwerp) schrijft `docs/ontwerp/Forge slim ontwerp 2026-12-02.md` met kaders: één spierbudget (fractionele sets per spier per week) als munt voor inkorten/ruilen/focus/rustweek/lopen; leren per persoon per blok; focus als draaiknop (blok 6-8 weken); kracht kent het lopen; bladeren als 'wat als'; uitrol rekenkern -> schaduwmodus -> zichtbaar. Autonomie: tot akkoord eigenaar ALLES als voorstel met Akkoord. Bevinding: armoefeningen in standaardschema zijn 'optional' en vallen onder de tijdsgrens als eerste weg (forgeTimeCap.ts). 16 vragen staan open bij de eigenaar (chat 2 dec); zonder antwoord geldt het advies. Ochtendupdate eigenaar 3 dec 07:30 (geplande taak).

Volgorde: (1) Forge slim: ontwerp nalopen, dan stap 1 rekenkern spierbudget (opus, pure engine), dan volgende stappen uit het bouwplan; I-238, I-240 vervolg, I-257, I-259, I-278, I-295 gaan hierin op. (2) Planner, opus, een tegelijk: I-245, I-249, I-250, I-253. (3) Overig Inbox: I-248, I-275 t/m I-279, I-281 t/m I-283, I-285, I-293, I-294. (4) I-236, I-233 stap 2. (5) Bouwrij.

Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.

Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol (sonnet), behalve planner/opslag/migraties/historie (opus). Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context: start je opvolger zelf met create_session (de chat "ASCEND" is gearchiveerd).

Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
