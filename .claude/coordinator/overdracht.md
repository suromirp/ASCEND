# Overdracht coördinator ASCEND

## Start (bijgewerkt 30 november, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Werkwijze (eigenaar 30 nov, uitvoeren, niet alleen opschrijven): volg de beslisvolgorde bovenaan skill `werkverdeling` (besluit 2026-11-30-werkverdeling-per-taak.md). Helpers krijgen nooit een hoger model dan hun rol in `.claude/agents/` (sonnet), behalve planner/opslag/migraties/historie (opus). Elke logboekregel tokens en duur uit de melding, nooit n.b. Tussendoor bouwen alleen wat stuk is of de eigenaar nu vraagt, en dat benoemen. Eerste maandagcheck 7 dec. Voor een uitspraak over het platform eerst docs/beslissingen doorzoeken (er is een Android-app met widget, besluit 2026-11-01-android-app.md).

Eigenaar praat in de chat van de coördinator. De vaste chat "ASCEND" is gearchiveerd: bij de volgende wissel start de coördinator zijn opvolger zelf (create_session) of vraagt de eigenaar. Vragen aan hem als vraagkaart (AskUserQuestion).

Taken, in volgorde:
1. I-232 (lus lopen 3/8/12 procent): branch claude/i232-lus-lopen (7973fc3c), Warden akkoord, Lookout groen, volle vitest 13390 groen en build groen bij de vorige coördinator. Doen: worktree, kaart:vergelijk, squash naar main, backlog:bij, Werkkaart, pushmelding. Mag later: besluitregel voor 3/8/12; na een keuze geen terug naar geen keuze.
2. I-234 (twee oefeningen: Plate-Loaded Machine Chest Press en Plate-Loaded Vertical Chest Press, flat_press, tekening, uitleg, opwarmen): branch claude/i234-borstpers-schijven, stand in docs/onderhoud/i234-stand.md op die tak. Afmaken met een Sherpa op sonnet als er nog iets openstaat, dan Lookout op sonnet, squash.
3. I-235 (correctie "Dit was eigenlijk" plus blok "Ook op een ander toestel"): plan van Pathfinder staat in de git-geschiedenis van dit bestand (30 nov). Raakt opslag en historie: Sherpa op opus in een losse chat, plan eerst langs Warden op opus. Zesde uitzondering op append-only: CLAUDE.md alleen aanpassen na akkoord van de eigenaar (vraagkaart).
4. Bouwmoment woensdag: I-233 (weer van de dag: opdracht 1 strook DayWeatherStrip onder de missie met blad van uren en kleding; opdracht 2 melding, native achtergrondtaak in de Android-app plus service worker met terugval, weer kort op de widget; nieuwe APK) en I-237 (eenmalig oefening toevoegen in Forge, na Afronden "Vaker in deze training?", nieuw besluit). I-236 later, na I-235.

Open vragen (zonder antwoord geldt het advies): bouwers in losse chats (nee, alleen opslag/migraties); meer dan twee bouwers (nee); woordtelling Ascend (zonder kop); punten 1 tot 5 van Scout (naar het bouwmoment).

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU) aanraken; f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; namen, plaatsen, getallen of foto's van de eigenaar in repo of coördinatorbestanden; meer dan drie bouwers of twee aan dezelfde bestanden; een helper in de hoofdmap laten uitchecken. Back-up van de eigenaar bestond alleen in de scratchpad van de vorige chat: vraag een verse als je hem nodig hebt.

Squash: worktree ../proef-X met node_modules-link; tsc, lint, volle vitest (hook draait niet in een worktree), build, kaart:vergelijk; git commit-tree HEAD^{tree} -p origin/main; fetch en merge-base-check; push HEAD:main; in hoofdmap pull en backlog:bij; Werkkaart (lees eerst de datasets-lijst).

Test lopen gevorderd (tak claude/test-lopen-gevorderd, rapport docs/onderhoud/test-lopen-gevorderd.md, niets gerepareerd): top 5 is (1) vanaf Bergcapaciteit vervangt een Bergtocht met rugzak de lange duurloop van een halve-marathonloper (PATTERN_SWAPS, standaard longSundaySession hike), (2) doel heet altijd Marathon en kent geen doeltijd, (3) plan heeft 3 loopdagen en 11 tot 28 km per week bij een gevraagde 4 dagen en 40 tot 60 km, (4) slechte testinvoer wordt zonder waarschuwing geloofd, (5) pijn zonder plek wordt zonder waarschuwing opgeslagen. Niet gemeten: tikdoelen en lettergrootte (meting gaf lege lijsten), Stand-scherm. Eigenaar beslist of dit in de Inbox komt.
