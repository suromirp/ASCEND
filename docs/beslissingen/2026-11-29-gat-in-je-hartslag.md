# Gat in je hartslag: hoe lang een meetpunt telt in de tijd per zone

Datum: 2026-11-29
Status: aangenomen

## Besluit

De grens van 10 seconden per meetpunt uit `2026-11-29-tijd-per-zone.md` wordt instelbaar: Lichaam, blad Hartslag, rij Gat in je hartslag. Keuzes 5, 10 (advies) en 30 seconden (`AppSettings.hrTimeMaxGapSec`, `engine/hrTime.ts#resolveHrGapSec`).

- Een veld `hrTime` dat met een ander gat gelezen is, krijgt `maxStepSec`. Met de standaard staat het er niet, zodat elk veld van voor dit besluit gelijk blijft aan een nieuw.
- Kies je een ander gat, dan geldt het veld als oud, net als bij andere totalen. De achtergrondstap bij het openen leest het opnieuw uit de bewaarde reeks, met dezelfde grenzen (12 weken, hoogstens 20 logs, 3 seconden). Oudere trainingen of trainingen zonder bewaarde reeks houden hun uitslag.
- Alleen het afgeleide veld wordt opnieuw gelezen. Een gemeten getal verandert nooit; de rest van het log blijft zoals het was.

Daarbij, uit de Mag-punten van ronde Q op spoor 9:
- De kerngetallen in de Briefing van een gedane training met uitslag tonen wat je deed: de tijd, de afstand en je gemiddelde hartslag uit het log (`engine/briefing.ts#doneFacts`), niet het plan.
- Een zone met minder dan een minuut staat wel op de balk en de zin noemt hem apart: "Minder dan een minuut in zone 4."
- Tussen getal en woord in de zin staat een harde spatie, zodat "zone 3." op 360 en 390 px niet over twee regels breekt.

## Reden

Elke keuze die de app maakt is instelbaar (CLAUDE.md). Een horloge dat zuinig opneemt meet om de paar seconden; met 10 seconden mist het dan echte tijd, met 30 seconden telt een korte stop mee.

## Alternatieven

Het gat afleiden uit de meetfrequentie van de reeks: slimmer, maar onzichtbaar en niet uit te leggen in één zin. De keuze alleen voor nieuwe trainingen laten gelden: dan zijn twee uitslagen naast elkaar niet te vergelijken.

## Bron

Mag-punten van Warden en Pathfinder bij spoor 9 (ronde Q, 29 november), opdracht van de coördinator.

## Vervangt

De vaste 10 seconden in `2026-11-29-tijd-per-zone.md`, regel "met hoogstens 10 seconden"; het advies blijft 10.

## Terugdraaien

De rij uit het blad Hartslag halen en `resolveHrGapSec` vast op 10 zetten. Velden met `maxStepSec` worden dan bij het openen opnieuw gelezen met 10 seconden.
