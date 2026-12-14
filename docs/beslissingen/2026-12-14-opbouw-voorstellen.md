# Opbouw starten, Vastzetten en het niveau bij een nieuw blok

Datum: 2026-12-14
Status: aangenomen

Grond: aangenomen door de coördinator met het advies van het ontwerp (keuze 4 in hoofdstuk 5), binnen de opdracht van de eigenaar van 14 december om de backlog op te pakken en de overige vragen met het advies te beslissen; geen apart antwoord van de eigenaar op deze keuze. Dit is I-430 stap 2 en 3.

## Besluit

Stap 2. Een lopend Krachtblok kan aansluiten op wat je doet, alleen als voorstel met Akkoord:

- Opbouw starten, in een blok zonder opbouw: drie weken met krachtlogs achter elkaar onder 70 procent van de geplande sets, en per training minder dan het blok vraagt. Akkoord geeft het blok een opbouw vanaf deze week, met de grens per training vanaf wat je deed. Tekst: "Je deed de laatste drie weken ongeveer 12 sets per training. Je blok vraagt 20. Opbouwen vanaf 12? Elke week komt er iets bij. Je doel blijft je doel."
- Vastzetten, tijdens een lopende opbouw: drie weken met krachtlogs onder 70 procent van het opbouwdoel, en per training minder dan gevraagd. Akkoord zet het doel per spier vast op de week van vastzetten en elke training op hooguit het aantal sets dat je deed. Tekst: "Je doet al drie weken ongeveer 12 sets per training. Vastzetten op 12? Het blok groeit dan niet verder tot je Opbouw hervatten tikt."
- Nooit tegelijk, en hoogstens één voorstel per vier weken per blok; Liever niet wordt per blok onthouden (`rampAsked`). Eén tik terug: Opbouw stoppen of Opbouw hervatten, als `undoneAt` op de rij.
- Uitval telt via de ene functie `weekLogs.ts#leftOutOfCount` (afspraak 2 van `2026-12-14-afspraken-ontwerpen-ronde-1.md`): wat het plan zelf weghaalde (een bodemweek, een nieuw blok, de oude rij van een verplaatsing, ziek, vakantie, de afbouw, een samengevoegde gast) is geen uitval. Een lichte week voor kracht, een rustweek van het loopprogramma en een week zonder krachtlog tellen niet mee. De telling per week staat in `engine/strengthDoneWeeks.ts`, voor I-426 en I-428 ook.
- Alleen trainingen overslaan en per training doen wat er staat is geen reden: vastzetten op dat aantal verandert niets, en het plan kleiner maken lost geen gemiste training op.
- Geen eigen schakelaar: de voorstellen vallen onder Rustig opbouwen bij een nieuw blok. Uit is geen opbouw en geen voorstel. De 70 procent, de drie weken en de vier weken zijn vaste getallen uit het ontwerp.
- Het voorstel staat als rij op Forge onder het Krachtblok, nooit naast het voorstel aan het blokeinde, de lichte week of Rustig terug.
- Een rij geldt alleen binnen het Akkoord waarin hij ontstond (Warden). Elk Akkoord op een blok legt zijn tijdstip vast (`acceptedAt`); een rij van daarvoor stuurt niets meer en blijft staan. Zo houdt Meteen vol na een gestarte opbouw, of een nieuwe opbouw na een vastzetting, zich aan het nieuwe Akkoord.
- Week per spier tijdens de opbouw (Lookout): de doelen per spier beginnen bij wat je de laatste vier weken deed, en dat kan nul zijn. Dan staat er "Opbouw, week 1. Je doelen beginnen bij wat je de laatste vier weken deed en groeien elke week." in plaats van "Je traint nu geen enkele spier op doel". De doelen zelf blijven zoals de opbouw ze rekent; een vloer van 1 set per spier zou Forge en de gouden scenario's laten bewegen.

Stap 3. Een nieuw blok leest je niveau: de wizard rekent met je niveau van vandaag (`strengthLevel.ts#levelsByPart`) en Akkoord legt het vast in `forgePlan[blok].level`. Forge en Week per spier lezen het alleen bij een blok met dat veld. Alleen Beginner verandert iets: rug, borst en benen krijgen een lager doel. Het blad Je niveau zegt nu: "Een nieuw blok rekent met je niveau bij Akkoord."

Opgeslagen vorm: in `forgePlan[blok]` de optionele velden `rampRows`, `rampAsked`, `level` en `acceptedAt`, alleen erbij, gelezen via `cleanForgePlan`. Een migratiestap is niet nodig: een oude back-up leest ongewijzigd in. `rampRows` en `rampAsked` zijn historie: Akkoord op een blok en samenvoegen nemen ze uit de opslag, nooit uit het concept.

## Reden

De opbouw van 12 december en de grens per training van stap 1 gelden alleen voor een nieuw blok. Een lopend blok dat te groot is had geen weg terug, behalve een nieuw blok. Het doel blijft het doel: de trainingen blijven op het volle volume opgeslagen; de opbouw en het vastzetten zijn markeringen die Forge en Week per spier lezen.

## Alternatieven

- Alleen bij een nieuw blok (keuze 4, anders). Laat het lopende blok van de eigenaar te groot.
- Een eigen schakelaar voor de voorstellen. Niet gekozen, zoals het ontwerp: het hoort bij Rustig opbouwen.
- Uitval tellen als gepland min gedaan zonder `leftOutOfCount`. Dan geeft een bodemweek een voorstel om het blok kleiner te maken (Pathfinder, punt 3 van `.claude/coordinator/samenhang-ontwerpen-14dec.md`).

## Bron

`docs/visie/Ontwerp Forge volume en eerlijkheid 2026-12-14.md` (2.3 punt 5 en 6, 2.4, 2.5 stap 2 en 3), `2026-12-14-opbouw-per-training.md`, `2026-12-12-opbouw-krachtblok.md`. De drempel van 70 procent is een gok uit *Sets per training en per week*.

## Vervangt

Niets. Het vult `2026-12-14-opbouw-per-training.md` aan.

## Terugdraaien

Stap 2: geen rij meer tonen of schrijven; een geschreven rij terugzetten gaat met Opbouw stoppen of Opbouw hervatten. Stap 3: `level` niet meer schrijven bij Akkoord; een blok met het veld rekent dan door tot zijn einde, of het veld wordt genegeerd in `forgeSlim.ts#aimTargets`.
