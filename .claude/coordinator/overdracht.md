# Overdracht coördinator ASCEND

## Start (bijgewerkt 2 december, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Opdracht eigenaar 2 dec: werk de hele open backlog af (Inbox en Bouwrij), bouwmoment na bouwmoment, tot alles af is of alleen punten over zijn die de eigenaar zelf moet doen. Nooit stilstaan op een vraag: zonder antwoord geldt het advies, vastleggen en door.

Stand 3 dec (main na efa992d8): ronde 1 t/m 6 live. Ronde 6: Forge slim stap 1 (`src/engine/muscleBudget.ts`, rekenkern, nog onzichtbaar), I-245 (geen fout, test), I-249 (trage test vraagt Klopt dit?, alleen tests vanaf 4 dec 2026, Rustige loop altijd trager dan Tempoloop). Forge slim heeft voorrang op alles (eigenaar). Ontwerp: `docs/ontwerp/Forge slim ontwerp 2026-12-02.md` (paragraaf 13 en 14 gelden), keuzes eigenaar: `docs/beslissingen/2026-12-03-forge-slim-keuzes.md`, onderzoek: `docs/onderzoek/Forge hoofdoefeningen en andere sport 2026-12-03.md`. Programmapad: forgeSlotsFor (src/engine/forgeSlots.ts) -> programExercisesFor (macrofactorProgram.ts:294). Back-up eigenaar 3 dec in scratchpad backup-eigenaar/ (alleen lezen, nooit in repo); de eigenaar gebruikt een geïmporteerd programma zonder armen en zonder tijdgrens. Fable (model fable) voor elk ontwerp-, UI/UX- en denkwerk (eigenaar); bouwen op opus/sonnet. Ochtendupdate 07:30 staat gepland. Lopend (3 dec 02:10): Sherpa stap 2 (opus, tak claude/forge-slim-stap2, incl. I-299), ontwerp Week per spier op main (ecbb17ac; open vragen a tot f: advies geldt, (d) doel Lopen en bergen laat Scout toetsen voor fase 2), Sherpa Week per spier fase 1 (sonnet, tak claude/week-per-spier-fase1), Sherpa I-250 ziek (opus, tak claude/i250-ziek). Wissel via de vaste chat ASCEND kan niet meer: die is gearchiveerd (3 dec); deze coördinator blijft en leunt op samenvatten van de context.

Volgorde: (1) Forge slim stap 2 schaduwmodus (opus; fillByBudget; week via forgeSlotsFor; scheve 3-dagen-case; I-299 meenemen), dan scherm Week per spier (eerst Fable-ontwerp, dan sonnet), stap 3 tot 5. I-238, I-240 vervolg, I-257, I-259, I-278, I-295 gaan hierin op. (2) Planner, opus, een tegelijk: I-250, I-253, I-296, I-297. (3) Overig Inbox: I-248, I-275 t/m I-279, I-281 t/m I-283, I-285, I-293, I-294, I-298, I-300, I-301. (4) I-236, I-233 stap 2. (5) Bouwrij.

Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.

Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol (sonnet), behalve planner/opslag/migraties/historie (opus). Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context: start je opvolger zelf met create_session (de chat "ASCEND" is gearchiveerd).

Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
