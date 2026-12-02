# Plaatjes bij het blad Opwarmen (I-270 stap 1)

Datum: 2026-12-02
Status: aangenomen, vult `2026-10-28-plaatjes-bij-oefeningen.md` aan

## Besluit

Elke opwarmbeweging in `src/data/strengthWarmup.ts` heeft een kaartje van 44 bij 44 px links van de naam. Wijst de beweging naar een oefening uit de bibliotheek (`art`), dan is het kaartje `ExerciseArtButton` van die oefening: de tekening bij "Spierkaart en tekening", anders haar spierkaart, met een tik het blad van de oefening. Heeft de beweging geen passende oefening, dan geeft ze eigen spieren (`muscles`) en toont het kaartje die spierkaart. Een test (`engine/warmupArt.test.ts`) eist dat elke beweging een van de twee heeft.

Gekoppeld met tekening: Face pull (face-pull), Omgekeerde fly (rear-delt-fly) en Goblet squat met pauze (goblet-squat). De rest heeft een spierkaart, omdat de bibliotheek er geen oefening voor heeft. Geen nieuwe afbeeldingen van buiten.

## Reden

Een plaatje laat zien wat je doet zonder te lezen. Er is niets nieuws nodig: de tekeningen en de spierkaart bestaan al.

## Niet gedaan

Stap 2 (videolinks) blijft open. Het ruilblad toont de kaartjes nog niet.

## Terugdraaien

"Plaatjes bij oefeningen" op Uit haalt de kaartjes weg.
