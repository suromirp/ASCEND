---
name: bouwmoment
description: Het vaste bouwmoment van ASCEND (maandag, woensdag en vrijdag om 19:43, vanzelf gestart in de sessie Bouwmoment ASCEND): de Inbox van de backlog zelfstandig in één ronde bouwen. Ook te gebruiken als de eigenaar "bouwmoment" zegt.
---

# Bouwmoment

Tussen de bouwmomenten bouwt niemand wat de eigenaar meldt, op twee uitzonderingen na. Meteen, tussendoor: iets dat nu stuk is (de app werkt niet, verkeerde getallen in je training, data die verloren kan gaan) en kleine fixes die de coördinator zelf in een paar minuten doet, zonder helper (een tekst, een regel, een getal). De rest gaat in de Inbox. Al het andere gaat
in `## Inbox` bovenaan `docs/backlog.md`, met de datum en zijn woorden kort en het volgende nummer `[I-<n>]` (het hoogste staat bovenaan de Inbox; zet het getal mee op). Een tweede opmerking over hetzelfde
komt bij het eerste punt. Zo wordt er één keer gebouwd, met alle wensen erin.

1. Lees `docs/backlog.md` (Inbox eerst), `docs/onderhoud/2026-11-06-kosten-voor-maandag.md` en de skill `werkverdeling`. De backlog heeft twee lijsten: **Inbox** (wat de eigenaar vroeg en wat stuk is, dit bouw je eerst) en **Later (vondsten van helpers)**. Later bouw je alleen als de Inbox leeg is of het in dezelfde bestanden past. Sluit eerst de verlopen punten: een punt in Later met Niet nu of Mag dat drie weken (21 dagen) na zijn datum nog open staat gaat weg met één regel waarom in het commitbericht (`Backlog: I-<n> verlopen: <reden>`). Twijfel of een bouwer het nodig heeft: laten staan. Een punt van de eigenaar sluit nooit door ouderdom. Een verzamelpunt splits je in losse punten met een eigen code of sluit je; een les gaat hierheen of naar `.claude/coordinator/werkwijze.md`, niet in de lijst.
2. Groepeer de Inbox per onderwerp (werkbriefje) en bouw die eerst. Daarna de eerstvolgende open ronde uit "Rooster voor de bouwmomenten" in de backlog: tot drie sporen tegelijk, elk een helper in een eigen worktree (`isolation: worktree`, op de achtergrond), alleen sporen met verschillende werkbriefjes en nooit twee in Forge. Merge ze na elkaar en draai `npx tsc -p tsconfig.app.json --noEmit` op elke proefmerge voordat Lookout begint (les 14 november: twee takken die elk groen waren, gingen samen stuk zonder conflict, `question` weg in de ene en gelezen in de andere, en Vandaag crashte). Draai daarna één keer de volle controles en ga in één keer naar main. Een spoor dat niet af komt, staat er de volgende keer weer, met wat al gedaan is. Let op de weeklimiet van het abonnement: zegt een helper of de sessie dat de limiet dichtbij is, maak dan alleen af wat loopt.
3. Zelfstandig: de eigenaar start het bouwmoment niet en beantwoordt geen vragen. Kies bij elke keuze het advies,
   en zet elke keuze in de melding aan het eind. Een punt waar je echt niet zonder hem kunt (een doel dat zou
   veranderen, iets wat zijn woorden tegenspreekt) bouw je niet: het blijft in de Inbox met je vraag erbij, en die
   vraag staat bovenaan de melding.
4. Bouw per onderwerp: klein zelf, groter met één helper per onderwerp volgens het opdrachtsjabloon. Gerichte tests
   tijdens het werk, de volle set een keer voor main.
5. Eén keer naar main met alles van deze ronde, één pushmelding. Draai na de squash `npm run backlog:bij` en commit de
   backlog mee: dat zet elk punt met `Klaar: I-<n>` onder Pas live. De rest blijft met de reden. Voor elke start eerst
   `git log origin/main --grep "I-<n>"`; staat het er al, dan is het punt gebouwd.
6. Is de Inbox leeg: niets bouwen, alleen één regel "Bouwmoment: Inbox leeg". Kostenregel per helper in `.claude/kosten/logboek.md`. Korte melding aan de eigenaar: wat live is, wat bleef, wat
   hij moet doen (app twee keer openen, een APK).
