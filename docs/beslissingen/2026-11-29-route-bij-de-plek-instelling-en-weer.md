# Route bij de plek als instelling, en het weer bij een bewaarde route

Datum: 2026-11-29
Status: aangenomen

## Besluit

De instelling Route ook bij de plek bewaren (`routeAtPlace`, standaard aan) bepaalt of Bewaar voor deze training een lus ook bij de plek zet waar hij begint (binnen 300 m, nooit dubbel, hoogstens tien per plek). Uit: de lus staat alleen bij de training en de regel onder de knop blijft weg.

Staat er een bewaarde route bij de training, dan komt het weer van de Briefing van waar die route begint (`engine/placeWeather.ts#savedRouteWeatherPlace`): ligt de start bij een van je plekken, dan heet het weer naar die plek, anders "je plek". De regel van 10 km van huis blijft gelden. Zolang je plekken nog laden heet het weer even "je plek"; het weer zelf verspringt niet.

Een route uit een horlogeloop bij de plek is niet gebouwd. Het spoor van een loop wordt nooit bewaard (`models/activityStreams.ts`); een route eruit maken is een uitzondering op die regel en wacht op de eigenaar.

## Reden

Wie zijn plekken niet wil laten vollopen, zet het uit; het advies blijft aan omdat een goede lus anders opnieuw gezocht moet worden. Met een bewaarde route was het weer van de plek van Start bij, ook als de route ergens anders begint.

De rij staat in het blad Weer en kleding naast Gekozen plek onthouden, waar alle route-instellingen staan, en niet op Je plekken zoals het ontwerp voorstelde: een keuze van de app hoort bij de instellingen, Je plekken is een lijst.

## Alternatieven

De rij op Je plekken (ontwerp): niet gedaan, zie Reden. Het weer van het midden van de route: niet gedaan, je staat aan het begin als je vertrekt.

## Bron

`docs/visie/Ontwerp Plekken rest.md`. Opdracht van de coördinator van 29 november voor bouwronde N, deel 3.

## Vervangt

Niets. Vult aan: `docs/beslissingen/2026-11-29-plekken-routes-bij-de-plek.md` en `docs/beslissingen/2026-11-12-weer-op-de-plek.md`.

## Terugdraaien

Haal de instelling en de regel `routeAtPlace === false` in `TrainingBriefing.tsx` weg; het veld blijft onschadelijk in oude back-ups. Voor het weer: geef weer `model.placeStart` door aan `placeWeatherTarget`.
