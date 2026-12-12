# I-394 Loopbandkaartje vindbaar: uitslag

## Wat er is
- Staat de plek op een band (Intervallen met blokken, Heuvelintervallen), dan staat het kaartje Voor de band met Kopieer direct onder de intervalgrafiek in de hartkaart van de Briefing, zonder blad. De stap-lijst blijft in het blad Zo doe je het; het kaartje staat daar niet meer dubbel.
- De grafiek heeft onder zich de rij De stappen met een pijltje; de hele grafiek met die rij is één tikvlak (44 px hoog).
- Is de plek buiten of onbepaald, kan Anders kiezen en heeft de training herhalingen, dan staat er één regel: Op de band? Kies de band voor het kaartje. Een tik opent Anders kiezen. De regel staat niet bij een gekozen band, niet bij een binnenplek zonder band (trap), niet zonder Anders kiezen en niet terwijl je een andere route kiest (`changing`).
- Engine: `treadmillHint` in `src/engine/treadmillCard.ts` (tests in `treadmillCard.test.ts`). Component: `TreadmillCardView` kreeg `flat` (zonder bovenmarge in de kaart). `placeAdvice.ts` en de planner zijn niet aangeraakt.

## Keuzes om na te kijken
- De regel staat boven Anders kiezen, dus op de heuvelstand naast Anders kiezen: twee rijen onder elkaar met een pijltje.

## Controles
- tsc, lint (één bestaande waarschuwing in LegFatigueCard), build en `kennisindex:vergelijk`: groen.
- Lookout op 360, 390 en 412 px (Chromium, touch, 4x vertraagd), stand `heuvel`, Heuvelintervallen op 1 november: buiten (regel en De stappen zichtbaar) en band op helling gekozen (kaartje en Kopieer onder de grafiek, regel weg): geen overloop, geen tikdoel onder 44 px, geen tekst onder 12 px, geen console-fouten.
- `npm run kaart:vergelijk`: 116 schermen gelijk op één na, geen schendingen. Verschil verklaard: `briefing-stairmaster`, de knop rond de grafiek heeft nu de tekst De stappen erbij (bedoeld).
- vitest: 1011 bestanden, 14797 tests groen.
- Niet gecontroleerd: Kopieer op een echte telefoon (zelfde knop als in I-389).
