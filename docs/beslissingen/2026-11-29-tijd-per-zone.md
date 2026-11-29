# Tijd per zone uit de hartslagreeks

Datum: 2026-11-29
Status: aangenomen

## Besluit

Een log krijgt een nieuw afgeleid veld `SessionLog.hrTime`. Dat zijn de seconden per hartslag (bpm), één keer gelezen uit de volledige hartslagreeks van het horloge.

- Het veld is append-only, zoals `runDetail` en `zone2Pieces`. Het is gebonden aan de totalen waarvoor het gelezen is.
- De zones worden pas bij het lezen toegepast (`engine/hrTime.ts#zoneSeconds`). Een andere drempelhartslag vraagt dus geen nieuwe berekening.
- De Briefing van een training die al gedaan is, toont daarmee de zonebalk als uitslag (spoor 9 van `docs/visie/Ontwerp trainingsscherm minimaal.md`). Elke zone is zo breed als de tijd die je erin liep.

## Reden

- De eigenaar vroeg om spoor 9 op 29 november: een nieuw afgeleid veld met de tijd per zone uit de hartslagreeks, append-only zoals runDetail.
- Een log had tot nu toe geen tijd per zone. `runDetail` houdt per kilometer één gemiddelde hartslag bij, en daar valt de tijd in een zone niet uit te halen.
- Zones bewaren in plaats van hartslagen zou bij elke nieuwe drempel een verkeerde balk geven. Daarom kozen de stabiele stukken eerder voor hetzelfde (`2026-11-09-tempo-stabiele-stukken.md`).

## Regels

- Per meetpunt telt de tijd tot het volgende punt, met hoogstens 10 seconden. Een pauze waarin het horloge niets opnam telt dus niet mee. Punten zonder hartslag tellen niet.
- Het veld kent alleen hartslagen tussen 30 en 240 bpm, afgerond op hele slagen.
- Een ingekort log (`trim`) krijgt geen veld, want de reeks hoort bij het geheel.
- Het veld komt er op twee manieren:
  - tijdens het ophalen van de reeks;
  - voor oudere trainingen uit de bewaarde reeks, op de achtergrond bij het openen. Dat gaat over 12 weken, met hoogstens 20 logs en 3 seconden per opening.
- Een reeks zonder hartslag schrijft een vingerafdruk (`hrTimeTried`). Dan wordt het niet bij elke opening opnieuw geprobeerd.
- Opslag:
  - Het veld is optioneel en additief, en het schemanummer van de back-up verschuift niet.
  - Een oude back-up komt binnen zoals hij was.
  - Een beschadigd veld valt bij het importeren weg (`migrateLogHrTime`), en de rest van het log blijft heel.
- Een gemeten getal verandert nooit. Dit is geen uitzondering op de regel over historie.

## Alternatieven

- De tijd per zone van intervals.icu (`icu_hr_zone_times`). Niet gekozen, want dat zijn de zonegrenzen van een ander en een leveranciersveld. De reeks is er al.
- De seconden per zone bewaren. Niet gekozen, want dan klopt de balk niet meer na een nieuwe drempel.

## Bron

- De eigenaar, 29 november 2026, via de coördinator.
- `docs/visie/Ontwerp trainingsscherm minimaal.md`, hoofdstuk 5 en spoor 9.

## Vervangt

Niets.

## Terugdraaien

Zet de uitslag in de Briefing uit (`heart.result` niet meer vullen). Het veld mag op de logs blijven staan, want niets anders leest het.
