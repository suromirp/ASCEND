# Overdracht coördinator ASCEND

## Start (bijgewerkt 2 december, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Opdracht eigenaar 2 dec: werk de hele open backlog af (Inbox en Bouwrij), bouwmoment na bouwmoment, tot alles af is of alleen punten over zijn die de eigenaar zelf moet doen. Nooit stilstaan op een vraag: zonder antwoord geldt het advies, vastleggen en door.

Stand 3 dec (main na ddb0912e): ronde 1 t/m 5 live. Forge slim heeft voorrang op alles (eigenaar). Ontwerp op main: `docs/ontwerp/Forge slim ontwerp 2026-12-02.md`. Antwoorden eigenaar vastgelegd in `docs/beslissingen/2026-12-03-forge-slim-keuzes.md`: alles instelbaar voor iedereen; schakelaar slim of vast; autonomie gestaffeld (deze week alleen voorstel, volgende week alleen kleine zekere wijzigingen met melding, daarna veel zelf met melding en terugdraaiknop; doel, focus en dagen blijven voorstel); hoofdoefeningen uit onderzoek; focusblok 6-8 weken; één tik na training; rustweek op signalen, instelbaar; plek en ervaring als profiel. Bevinding: armen en kuit staan 'optional' en vallen onder tijdsgrens weg. Lopend: Sherpa stap 1 rekenkern (opus, tak claude/forge-slim-stap1), Sherpa I-245 (opus, tak claude/i245-gevorderde-loper). Back-up eigenaar ontvangen (scratchpad/backup-eigenaar, chmod 600, alleen Python -I of een leesscript in de scratchpad, nooit in repo). Gecorrigeerd: de eigenaar traint niet op de standaardtemplates maar op een geïmporteerd programma in `strengthModel.program` (met cycli), zonder tijdsgrens; de armen ontbreken daar in het programma zelf, niet door inkorten. Gevolg voor de bouw: schaduwmodus (stap 2) en startdoelen moeten het programmapad en de echte logs dekken, niet alleen `template.exercises`. Lopend ook: Scout hoofdoefeningen en andere sport (sonnet, tak claude/scout-hoofdoefeningen). Ochtendupdate 3 dec 07:30 (geplande taak).

Volgorde: (1) Forge slim: stap 1 rekenkern -> Warden; Scout hoofdoefeningen en andere sport; ontwerp bijwerken met de keuzes (schakelaar slim/vast, doel als instelling, gestaffelde autonomie); dan stap 2 schaduwmodus, stap 3 tot 5. I-238, I-240 vervolg, I-257, I-259, I-278, I-295 gaan hierin op. (2) Planner, opus, een tegelijk: I-245 (loopt), I-249, I-250, I-253. (3) Overig Inbox: I-248, I-275 t/m I-279, I-281 t/m I-283, I-285, I-293, I-294. (4) I-236, I-233 stap 2. (5) Bouwrij.

Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.

Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol (sonnet), behalve planner/opslag/migraties/historie (opus). Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context: start je opvolger zelf met create_session (de chat "ASCEND" is gearchiveerd).

Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
