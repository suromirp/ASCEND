# Overdracht coördinator ASCEND

## Start (bijgewerkt 2 december, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Opdracht eigenaar 2 dec: werk de hele open backlog af (Inbox en Bouwrij), bouwmoment na bouwmoment, tot alles af is of alleen punten over zijn die de eigenaar zelf moet doen. Nooit stilstaan op een vraag: zonder antwoord geldt het advies, vastleggen en door.

Stand 3 dec (main na f27ac773): ronde 1 t/m 7 live. Ronde 7: Forge slim stap 2 schaduwmodus (budgetShadow.ts, fillByBudget; consoleregel alleen met localStorage ascend.debug), Week per spier fase 1 (blad, alleen lezen; rij op Week, kaart op Forge), I-250, I-299, deel I-253. Ronde 6: Forge slim stap 1 (`src/engine/muscleBudget.ts`, rekenkern, nog onzichtbaar), I-245 (geen fout, test), I-249 (trage test vraagt Klopt dit?, alleen tests vanaf 4 dec 2026, Rustige loop altijd trager dan Tempoloop). Forge slim heeft voorrang op alles (eigenaar). Ontwerp: `docs/ontwerp/Forge slim ontwerp 2026-12-02.md` (paragraaf 13 en 14 gelden), keuzes eigenaar: `docs/beslissingen/2026-12-03-forge-slim-keuzes.md`, onderzoek: `docs/onderzoek/Forge hoofdoefeningen en andere sport 2026-12-03.md`. Programmapad: forgeSlotsFor (src/engine/forgeSlots.ts) -> programExercisesFor (macrofactorProgram.ts:294). Back-up eigenaar 3 dec in scratchpad backup-eigenaar/ (alleen lezen, nooit in repo); de eigenaar gebruikt een geïmporteerd programma zonder armen en zonder tijdgrens. Fable (model fable) voor elk ontwerp-, UI/UX- en denkwerk (eigenaar); bouwen op opus/sonnet. Ochtendupdate 07:30 staat gepland. Er lopen geen bouwers. Wissel via de vaste chat ASCEND kan niet: die is gearchiveerd; deze coördinator blijft.

Volgorde: (1) Forge slim stap 3 (ontwerp paragraaf Stap 3: bouwer A trimByBudget in forgeTimeCap achter schakelaar, bouwer C opslag focus en budgetChanges, additief) en Week per spier fase 2 (na opslag; I-302 meenemen); Scout toetst doel Lopen en bergen (benen kracht, kuiten groei, boven onderhoud). (2) Doel afsluiten stap 0 plus fase 1 (opus; ontwerp `docs/ontwerp/Doel afsluiten 2026-12-03.md`; vijf vragen, zonder antwoord advies), daarna I-296, I-297. (3) Overig Inbox: I-248, I-275 t/m I-279, I-281 t/m I-283, I-285, I-293, I-294, I-298, I-300, I-301. (4) I-236, I-233 stap 2. (5) Bouwrij.

Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.

Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol (sonnet), behalve planner/opslag/migraties/historie (opus). Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context: start je opvolger zelf met create_session (de chat "ASCEND" is gearchiveerd).

Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
