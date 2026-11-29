# Opwarmset later na een ruil op hetzelfde patroon

Datum: 2026-11-29
Status: aangenomen

## Besluit

Ruil je de oefening die een patroon warm maakte voor een oefening op hetzelfde patroon (Barbell Back Squat voor Hack Squat), dan blijft de opwarmset later gedempt, en de zin noemt de oefening die je echt deed: "Je benen zijn warm van de Hack Squat." Een ruil naar een ander patroon (Walking Lunge) blijft een gewone opwarmset, net als een bron zonder afgevinkte set.

## Reden

Het besluit van 14 november dempt omdat het lichaamsdeel al warm is van hetzelfde patroon, en laat de zin lezen wat er echt is afgevinkt. Na een ruil op hetzelfde patroon is dat nog steeds zo; alleen de naam veranderde. Een gewone opwarmset gaf daar een set die de eigenaar overbodig vond, met een reden die er wel was. Dit is het advies uit dat besluit doorgetrokken; de eigenaar heeft de vraag niet apart beantwoord (I-30), de coördinator besliste volgens het advies.

## Alternatieven

Bij elke ruil een gewone opwarmset (de regel tot nu). Niet gekozen: het patroon is warm en de demping laat de keuze toch bij jou. De demping ook bij een ruil naar een ander patroon. Niet gekozen: een nieuw patroon voelen is juist waar een opwarmset voor is (besluit 14 november).

## Bron

Backlog I-30 (Samen 14 november, rest). `docs/beslissingen/2026-11-14-opwarmset-later.md`.

## Vervangt

Deels `docs/beslissingen/2026-11-14-opwarmset-later.md`: de zin "of ruilde je de squat, dan is het een gewone opwarmset" geldt nu alleen voor een ruil naar een ander patroon.

## Terugdraaien

Laat `src/engine/warmupLater.ts#warmSourceNow` alleen de bron met dezelfde naam teruggeven (haal de regel met `patternOf` weg). Er gaat niets in het log; geen migratie.
