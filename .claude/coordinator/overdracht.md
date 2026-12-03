# Overdracht coördinator ASCEND

## Start (bijgewerkt 2 december, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Opdracht eigenaar 2 dec: werk de hele open backlog af (Inbox en Bouwrij), bouwmoment na bouwmoment, tot alles af is of alleen punten over zijn die de eigenaar zelf moet doen. Nooit stilstaan op een vraag: zonder antwoord geldt het advies, vastleggen en door.

Stand 3 dec (main na 456b10ce): ronde 1 t/m 9a live (9a: I-303, I-305) (ronde 8b: Doel afsluiten stap 0 en fase 1, back-up schema 7; open voor fase 2: planner, Fit blijven, Niets plannen, I-306 t/m I-308). Ronde 8: Forge slim stap 3 met Vast/Slim en doel van krachttraining; I-293, I-294, I-300, I-275, I-298. Ronde 7: Forge slim stap 2 schaduwmodus, Week per spier fase 1, I-250, I-299, deel I-253.

Volgorde: (1) Doel afsluiten fase 2 (planner, eigen bouwmoment met Warden; I-306, I-307, I-308, asBeforeClosing weg). (2) Forge slim stap 4 (wat als, focus) plus I-304. (3) Week per spier fase 2 met Scout-invoer (`docs/onderzoek/Forge doel lopen en bergen 2026-12-03.md`; I-302). (4) I-296, I-297, I-303, I-305 en overig Inbox. Ronde 9 gestart 3 dec ~07:20: bouwers op claude/doel-afsluiten-fase2 (opus, met I-306 t/m I-308), claude/forge-slim-stap4 (opus, alleen rekenkern plus I-304), claude/kleine-fixes-r9 (sonnet, I-303, I-305). Daarna: blad Krachtblok vervangen volgens `docs/beslissingen/2026-12-03-krachtblok-een-plek.md` en de bouwvolgorde in `docs/ontwerp/Kracht in de app inventaris 2026-12-03.md` (I-309; woord Krachtblok, niet Je krachtweek); visie `Forge zonder vast schema.md` deel 4A in bronnen.json op deels zetten.

Wacht op eigenaar (niet zelf doen): I-182 (telefoon en kabel). APK-installatie testen.

Hoofdchat (eigenaar 3 dec): de chat ASCEND, id in `hoofdchat.txt`, wordt nooit gearchiveerd en start de nieuwe coördinator (rol: `scheidsrechter.md`).

Werkwijze: beslisvolgorde skill `werkverdeling`; helpers nooit hoger model dan hun rol (sonnet), behalve planner/opslag/migraties/historie (opus). Roltypes niet geregistreerd: start Lookout/Warden als `claude` met het rolbestand. Logboekregel met tokens en duur. Wissel bij ~200k context: start je opvolger zelf met create_session.
Eigenaar via hoofdchat 3 dec 07:58: (1) deze coördinator maakt ronde 9 af, squasht, en wisselt dan met skill `coordinator-wissel`; geen ronde 10 in de oude chat. (2) Model per taak: kleine fixes, teksten en nagespeelde meldingen op sonnet; opus voor planner, opslag, migraties, historie en de rekenkern van Forge slim; Fable alleen ontwerp en UX-denkwerk. (3) Herstel na een rode Warden door een sonnet-bouwer, niet zelf door de coördinator.

Squash: worktree in scratchpad met node_modules-link; merge origin/main, `git checkout origin/main -- .claude`, `npm run kennisindex`; tsc, lint, volle vitest, build, kaart:vergelijk (apart, timeout 1 u); commit-tree HEAD^{tree} -p origin/main; push $C:refs/heads/main; hoofdmap pull --ff-only en backlog:bij. Let op: backlog:bij verplaatst ook stap-items (I-233, I-240): controleer en zet terug.

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU); f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; persoonsgegevens of echte getallen van de eigenaar in repo; MacroFactor-bevindingen in repo; meer dan drie bouwers of twee aan dezelfde bestanden; helper in de hoofdmap laten uitchecken; tester-takken mergen; Fable zonder vraag eigenaar; planning stil veranderen. Minder tekst in de app.
