# Overdracht coördinator ASCEND

## Start (bijgewerkt 30 november, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Werkwijze (eigenaar 30 nov, uitvoeren, niet alleen opschrijven): volg de beslisvolgorde bovenaan skill `werkverdeling` (besluit 2026-11-30-werkverdeling-per-taak.md). Helpers krijgen nooit een hoger model dan hun rol in `.claude/agents/` (sonnet), behalve planner/opslag/migraties/historie (opus). Elke logboekregel tokens en duur uit de melding, nooit n.b. Tussendoor bouwen alleen wat stuk is of de eigenaar nu vraagt, en dat benoemen. Eerste maandagcheck 7 dec. Voor een uitspraak over het platform eerst docs/beslissingen doorzoeken (er is een Android-app met widget, besluit 2026-11-01-android-app.md).

Eigenaar praat in de chat van de coördinator. De vaste chat "ASCEND" is gearchiveerd: bij de volgende wissel start de coördinator zijn opvolger zelf (create_session) of vraagt de eigenaar. Vragen aan hem als vraagkaart (AskUserQuestion).

Stand 1 dec 10:00 Amsterdam (main 04fc8e24): I-232, I-234, I-239 (geen inzoomen, eigenaar 1 dec) live. I-238 (variatie en volume, Scout dan voorstel) in de Inbox, bouwmoment. Coordinator draait op Sonnet (zuinige proef 23 nov); eigenaar vroeg waarom, antwoord gegeven.

Lopend (1 dec 11:30): proefmerge claude/proef-i243-i244 (I-244, I-242 op claude/i244-loopplan, I-243 op claude/i243-pijn) groen op tsc, lint, vitest 13459. Golden C beweegt bewust door I-244 (acht zondagen Bergtocht naar Lange duurloop, precies de gemelde fout); coördinator: toegestaan, regel 'C beweegt niet' komt uit het besluit zonder doel, A, B, D, E stil; gemeld aan eigenaar. Warden opus session_01LnDpSkPbdDLb1XcuKhFSPB (tak claude/warden-i242-i244) en Lookout sonnet session_01LnDpSmcyKQh2zQxT97X87S (tak claude/lookout-i242-i244) op de proefmerge; daarna squash, build, kaart:vergelijk, backlog:bij. I-240: Warden concept zei eerst herzien (M1 tot M7: bouw voort op StrengthProgramStrategy, één naad met withProgramExercises, afgeleide dagslots, één bron spiergewichten). Cartographer opus session_01LnDpSjwheauQ4EtvyNU4TR herziet op claude/i240-concept met de vier keuzes van de eigenaar. Besluit coördinator over Z4: het ingelezen programma loopt uit, geen omzetting naar een blok; looptijd geldt voor elk blok. Testrapporten alle zes verwerkt (I-242 tot I-260); testers gearchiveerd.

Eigenaar 1 dec: nooit stilstaan op een vraag; altijd doorgaan met het advies, pas stoppen als het proces breekt. Roltypes uit .claude/agents zijn in deze sessie niet geregistreerd: start Lookout en Warden als `claude` met het rolbestand als instructie.

Rondje echte lus (1 dec, tak claude/route-echte-lus, alleen documenten, niets in src): eigenaar wil een echt rondje zonder heen en weer; lengte mag iets afwijken met een korte melding als getal; minder tekst in de app (cijfer of pictogram boven tekstblok). Oorzaak gemeten: tussenpunten op doodlopende paden en de reparatie die punten laat vallen. Voorstel `docs/beslissingen/2026-12-01-echte-lus.md` (voorgesteld), ontwerp met zes bouwstappen in `docs/visie/Echte lus bij Rondje.md`, onderzoek in `docs/onderzoek/`. Zes open keuzes onder Vraag aan u in het besluit; zonder antwoord geldt het advies en gaat het mee op het bouwmoment. Nog te doen door de coördinator: Inbox-code geven in docs/backlog.md, tak naar main via squash. Niet gecontroleerd: met kaart maar één plek (Overpass onbereikbaar vanuit de werkomgeving).

Open vragen (zonder antwoord geldt het advies): bouwers in losse chats (nee, alleen opslag/migraties); meer dan twee bouwers (nee); woordtelling Ascend (zonder kop); punten 1 tot 5 van Scout (naar het bouwmoment).

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU) aanraken; f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; namen, plaatsen, getallen of foto's van de eigenaar in repo of coördinatorbestanden; meer dan drie bouwers of twee aan dezelfde bestanden; een helper in de hoofdmap laten uitchecken. Back-up van de eigenaar bestond alleen in de scratchpad van de vorige chat: vraag een verse als je hem nodig hebt.

Squash: worktree ../proef-X met node_modules-link; tsc, lint, volle vitest (hook draait niet in een worktree), build, kaart:vergelijk; git commit-tree HEAD^{tree} -p origin/main; fetch en merge-base-check; push HEAD:main; in hoofdmap pull en backlog:bij; Werkkaart (lees eerst de datasets-lijst).
