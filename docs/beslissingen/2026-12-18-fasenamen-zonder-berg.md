# Fasenamen voor een plan met een wedstrijd en zonder berg

Datum: 2026-12-18
Status: aangenomen

## Besluit

Een plan met een wedstrijd, zonder tochtdoel en zonder ladder (bijvoorbeeld één 10 km) toont zijn fasen als Basis, Aanloop, Wedstrijdblok, Afbouw en Onderhoud in plaats van Basisfase, Opbouw, Bergcapaciteit, Expeditieklaar en Onderhoud. Alleen de naam en de uitleg bij de fase veranderen; de indeling en de planning blijven exact gelijk. Een tochtdoel of een ladder houdt de oude namen. Aangenomen door de coördinator na ja van de eigenaar op 18 december.

## Reden

De namen komen uit een tochtprogramma. Wie alleen een 10 km traint, las Bergcapaciteit en Expeditieklaar bij een plan zonder berg (I-452). De planning de wedstrijd laten terugtellen beweegt de golden scenario's A tot en met G en is een apart besluit; eerst alleen eerlijk tonen (nalopen loopdoel als hoofddoel, punt 7).

## Alternatieven

- De planning vanaf de wedstrijd terugtellen: groter, raakt de golden scenario's, niet gekozen.
- De fasen opslaan met een nieuwe naam: vraagt een migratie en verandert opgeslagen vorm, niet nodig.
- Het label bij elk scherm apart aanpassen: verspreide ifs, niet gekozen.

## Bron

`src/engine/phaseNames.ts` (één functie, `displayProgram`), `docs/visie/Nalopen loopdoel als hoofddoel 2026-12-16.md` (gat A1, punt 7), backlog I-452 en I-465.

Een fase is een blok van vier weken en krijgt de naam van haar eerste week: het blok dat voor het wedstrijdblok begint en erin doorloopt heet nog Aanloop, het blok erna Wedstrijdblok, een blok dat na de wedstrijdweek begint Afbouw. De namen springen na de race niet terug. Het programma wordt alleen voor weergave vertaald in `AppDataProvider`; opslag en planner lezen het onvertaalde programma.

Bij hetzelfde punt (I-465): de uitleg bij een nieuwe wedstrijd zonder ladder zegt dat het plan doorloopt, dat het wedstrijdblok van acht weken begint op een datum uit `raceBlocks`, en waar de tests staan (`src/engine/raceGoalText.ts`). Het voorstel Aanloop naar je wedstrijd wordt genoemd zonder het te beloven.

## Vervangt

Niets.

## Terugdraaien

Haal de aanroep van `displayProgram` uit `src/state/AppDataProvider.tsx`; er is niets opgeslagen.
