# Overdracht coördinator ASCEND

## Start (bijgewerkt 30 november, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Werkwijze (eigenaar 30 nov, uitvoeren, niet alleen opschrijven): volg de beslisvolgorde bovenaan skill `werkverdeling` (besluit 2026-11-30-werkverdeling-per-taak.md). Helpers krijgen nooit een hoger model dan hun rol in `.claude/agents/` (sonnet), behalve planner/opslag/migraties/historie (opus). Elke logboekregel tokens en duur uit de melding, nooit n.b. Tussendoor bouwen alleen wat stuk is of de eigenaar nu vraagt, en dat benoemen. Eerste maandagcheck 7 dec. Voor een uitspraak over het platform eerst docs/beslissingen doorzoeken (er is een Android-app met widget, besluit 2026-11-01-android-app.md).

Eigenaar praat in de chat van de coördinator. De vaste chat "ASCEND" is gearchiveerd: bij de volgende wissel start de coördinator zijn opvolger zelf (create_session) of vraagt de eigenaar. Vragen aan hem als vraagkaart (AskUserQuestion).

Stand 1 dec 10:00 Amsterdam (main 04fc8e24): I-232, I-234, I-239 (geen inzoomen, eigenaar 1 dec) live. I-238 (variatie en volume, Scout dan voorstel) in de Inbox, bouwmoment. Coordinator draait op Sonnet (zuinige proef 23 nov); eigenaar vroeg waarom, antwoord gegeven.

Lopend (1 dec 13:40): I-242, I-243, I-244 live (main 26e33eaf, Warden Moet M1 tot M4 verwerkt, besluit 2026-12-01-loopdoel-geen-bergtocht, golden C beweegt alleen op acht zondagen). Lookout-punten naar Inbox I-262 tot I-265. I-240: concept en besluit voorgesteld op main (ea9db760); 130 spierkaart-keuzes volgens advies Scout (docs/onderzoek/Forge spierkaart open keuzes 2026-12.md op claude/i240-spierkaart-keuzes); Sherpa opus stap 1 session_01LnDpSiTHLBPQUh5HsP6M7G op claude/i240-stap1, daarna Warden opus en squash. I-261 echte lus bij Rondje (eigenaar, heen-en-weer): Fable op verzoek eigenaar session_01LnDpSkMBXNgVmVYkYWctk2, tak claude/route-echte-lus, alleen onderzoek, ontwerp en besluitvoorstel; daarna open keuzes aan eigenaar. Besluit coördinator Z4: het ingelezen programma loopt uit, geen omzetting naar een blok.

Eigenaar 1 dec: nooit stilstaan op een vraag; altijd doorgaan met het advies, pas stoppen als het proces breekt. Roltypes uit .claude/agents zijn in deze sessie niet geregistreerd: start Lookout en Warden als `claude` met het rolbestand als instructie.

Open vragen (zonder antwoord geldt het advies): bouwers in losse chats (nee, alleen opslag/migraties); meer dan twee bouwers (nee); woordtelling Ascend (zonder kop); punten 1 tot 5 van Scout (naar het bouwmoment).

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU) aanraken; f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; namen, plaatsen, getallen of foto's van de eigenaar in repo of coördinatorbestanden; meer dan drie bouwers of twee aan dezelfde bestanden; een helper in de hoofdmap laten uitchecken. Back-up van de eigenaar bestond alleen in de scratchpad van de vorige chat: vraag een verse als je hem nodig hebt.

Squash: worktree ../proef-X met node_modules-link; tsc, lint, volle vitest (hook draait niet in een worktree), build, kaart:vergelijk; git commit-tree HEAD^{tree} -p origin/main; fetch en merge-base-check; push HEAD:main; in hoofdmap pull en backlog:bij; Werkkaart (lees eerst de datasets-lijst).
Sherpa I-244/I-242 (tak claude/i244-loopplan): I-244 klaar op tak; plansHikes (mountainMuscles.ts) zet bergtochten alleen bij berg- of tochtdoel, zonder lopend doel blijft het oude plan (golden D stil). Golden C beweegt noodzakelijk (8 zondagen Bergtocht naar Lange duurloop), snapshot op tak bijgewerkt; vraag aan eigenaar of dat naar main mag, advies ja. De lange zondag alleen zichtbaar bij berg- of dagtochtdoel; extra training bij loopdoel is strides. I-242: beginnersvraag ook bij race en tocht zonder geschiedenis, nieuw veld calmStart (migratiestap), twee rustige weken.
Bouwer I-243 (Sherpa opus, tak claude/i243-pijn): pijn uit een log wordt een open klacht (vanaf 3, erger of op het bot; G13: 0 tot 2 blijft), nieuwe regel PAIN-SPOT geeft een voorstel met Akkoord (ernstig: 2 dagen rust voor die plek, kracht voor die plek vervalt; matig: harde loop wordt rustig, rest korter; kracht bij matig geen voorstel). fromLogId op InjuryNote zonder schemabump. Pijn Ja vraagt Waar, Schouder en meer plekken erbij. Andere bouwer op I-244 en I-242.
