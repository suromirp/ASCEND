# Vervangen trainingen: de melding precies

Datum: 2026-12-13
Status: aangenomen

## Besluit

Twee zinnen in `2026-12-10-vervangen-trainingen-weg.md` waren te ruim en lezen nu zo:

- De melding "n vervangen trainingen weggehaald" komt bij de eerste opruiming op dit toestel, en alleen als er al minstens één training gelogd is. Op een toestel zonder enige log haalt de planningsronde de rijen wel weg (en bewaart de kopie), maar zegt het niets: er is nog niets van jou om recht te zetten.
- "Zonder tweede melding" geldt zolang de kopie `replacedRowsArchive` op dit toestel bestaat. Op een gewist toestel met een oude back-up, zonder die kopie, komen de rijen terug en komt de melding opnieuw, met Ongedaan maken.

De code verandert niet: dit is hoe `src/storage/databaseHorizon.ts` (`replacedLine`, alleen als de kopie nog niet bestaat) en `src/state/AppDataProvider.tsx` (de melding alleen met logs) al werken.

## Reden

Warden bij I-351 vond de twee zinnen te ruim. Een lezer die het besluit gebruikt om een melding te verwachten of te verklaren moet de randen kennen.

## Alternatieven

Het gedrag veranderen zodat de melding altijd komt of nooit herhaald wordt. Niet gekozen: bij de eigenaar speelt het niet, en een melding zonder iets van jou erin zegt niets.

## Bron

Review van Warden bij I-351, inbox I-372.

## Vervangt

Alleen de twee genoemde zinnen van `2026-12-10-vervangen-trainingen-weg.md`; de rest van dat besluit blijft.

## Terugdraaien

Dit bestand weghalen. Er verandert niets in de app.
