# Overdracht coördinator ASCEND

## Start (bijgewerkt 30 november, wissel op verzoek van de eigenaar)

Lees dit en CLAUDE.md, verder niets bij de start. `eigenaar.md` en `docs/backlog.md` alleen grep op I-nummer. Vaste regels: `werkwijze.md`. Oude standen: git-geschiedenis van dit bestand.

Werkwijze (eigenaar 30 nov, uitvoeren, niet alleen opschrijven): volg de beslisvolgorde bovenaan skill `werkverdeling` (besluit 2026-11-30-werkverdeling-per-taak.md). Helpers krijgen nooit een hoger model dan hun rol in `.claude/agents/` (sonnet), behalve planner/opslag/migraties/historie (opus). Elke logboekregel tokens en duur uit de melding, nooit n.b. Tussendoor bouwen alleen wat stuk is of de eigenaar nu vraagt, en dat benoemen. Eerste maandagcheck 7 dec. Voor een uitspraak over het platform eerst docs/beslissingen doorzoeken (er is een Android-app met widget, besluit 2026-11-01-android-app.md).

Eigenaar praat in de chat van de coördinator. De vaste chat "ASCEND" is gearchiveerd: bij de volgende wissel start de coördinator zijn opvolger zelf (create_session) of vraagt de eigenaar. Vragen aan hem als vraagkaart (AskUserQuestion).

Stand 1 dec 10:00 Amsterdam (main 04fc8e24): I-232, I-234, I-239 (geen inzoomen, eigenaar 1 dec) live. I-238 (variatie en volume, Scout dan voorstel) in de Inbox, bouwmoment. Coordinator draait op Sonnet (zuinige proef 23 nov); eigenaar vroeg waarom, antwoord gegeven.

Lopend: Sherpa I-235 (opus, losse chat session_01LnDpSmvG8Lwf8jn6eHxJq5, tak claude/i235-correctie, plan en Moet-punten in docs/onderhoud/i235-warden-plan.md; eigenaar gaf 1 dec akkoord op de zesde uitzondering: coördinator zet die bij de squash in CLAUDE.md en historie-en-logs.md). Daarna Warden opus en Lookout, dan squash. Zes testers (sonnet, tag ascend:tester, takken claude/test-lopen-beginner, -lopen-gevorderd, -lopen-terugkeer, -forge-beginner, -forge-gevorderd, -forge-calisthenics, rapport docs/onderhoud/test-<naam>.md): lees de rapporten, maak Inbox-punten, nooit de takken mergen; haal uit elk rapport wat de tester tijd kostte en werk de skill testpersoon bij (eigenaar 1 dec: testers moeten sneller aan de slag); nieuwe testers krijgen in hun opdracht 'volg skill testpersoon' en een Werkwijze-slot. I-235 live (8b492e2a), nazorg I-241. I-240 (Forge zonder vast schema): diepteonderzoek (16 docs, regels G1 tot G14, zeven keuzes) en weekindeling (keuzeboom, drie keuzes) op main (59eb339c). Concept door Cartographer op Fable (akkoord eigenaar) in losse chat session_01LnDpSiqtce98mirhrnGRuU, tak claude/i240-concept, met concept, besluitvoorstel en bouwstappen; tien keuzes aan de eigenaar voorgelegd, zonder antwoord geldt het advies. Daarna Warden opus op het concept, dan bouwen in stappen. Correcties Remmert, Bickel, Bosquet in Kracht loggen en progressie.md en strengthModel.ts meenemen bij de bouw. Testrapporten: vijf binnen, bundel door helper, forge-gevorderd loopt nog. Werkkaart en I-236 nog open; woensdag bouwmoment I-233 en I-237.

Eigenaar 1 dec: nooit stilstaan op een vraag; altijd doorgaan met het advies, pas stoppen als het proces breekt. Roltypes uit .claude/agents zijn in deze sessie niet geregistreerd: start Lookout en Warden als `claude` met het rolbestand als instructie.

Open vragen (zonder antwoord geldt het advies): bouwers in losse chats (nee, alleen opslag/migraties); meer dan twee bouwers (nee); woordtelling Ascend (zonder kop); punten 1 tot 5 van Scout (naar het bouwmoment).

Nooit: ECHO (session_01Rv5b9Y6aEmY862feKG72yU) aanraken; f7e63c3 op main; --no-verify; golden A en C laten bewegen; geschiedenis herschrijven; namen, plaatsen, getallen of foto's van de eigenaar in repo of coördinatorbestanden; meer dan drie bouwers of twee aan dezelfde bestanden; een helper in de hoofdmap laten uitchecken. Back-up van de eigenaar bestond alleen in de scratchpad van de vorige chat: vraag een verse als je hem nodig hebt.

Squash: worktree ../proef-X met node_modules-link; tsc, lint, volle vitest (hook draait niet in een worktree), build, kaart:vergelijk; git commit-tree HEAD^{tree} -p origin/main; fetch en merge-base-check; push HEAD:main; in hoofdmap pull en backlog:bij; Werkkaart (lees eerst de datasets-lijst).
