# Plekken en routes: de route ook bij de plek, en de plek kiest zijn route

Datum: 2026-11-29
Status: aangenomen

## Besluit

Bewaar voor deze training bewaart de lus ook bij de plek waar hij begint (binnen `NEAR_PLACE_M`), zonder tweede knop. Ligt er al bijna dezelfde route, dan krijgt die alleen de training erbij; een plek houdt hoogstens tien routes en een volle plek krijgt er geen bij, niets verdwijnt vanzelf. Stelt de plekregel in de Briefing een eigen plek met een bewaarde route voor, dan staat die route eronder als één tikrij met zijn lijnvorm; een tik maakt hem de route van deze training. Je plekken toont per plek de routes als lijnvorm met de getallen, en een tik laat op dezelfde plek zien wanneer hij gelopen is, met Wissen na een vraag (lichter dan het blad met de grote kaart uit het ontwerp; de route groot zien volgt met de kaartcomponenten). Het voorbeeld van een import zegt wat er met je plekken gebeurt. Vult `2026-11-11-plekken-en-routes.md` en `2026-11-24-route-per-training.md` aan.

## Reden

De eigenaar wil weinig tekst en laten zien boven uitleggen (bouwronde 29 november). Twee knoppen voor twee soorten bewaren (per training en per plek) is uitleg die niemand leest; één knop die beide doet, met één regel als uitkomst ("Ook bewaard bij ...", "Bij ... lag hij al."), toont wat er gebeurde. De voorgestelde plek kiest de bewaarde route als route van de training (advies van Pathfinder, `docs/visie/Ontwerp Plekken rest.md`), zodat er geen derde stand naast de zoektocht en de bewaarde route komt.

Bijna dezelfde route (`engine/placeRoutes.ts#sameRoute`): lengte binnen 5 procent, hoogtemeters binnen 10 procent of 20 m, en 40 steekpunten van elke lijn binnen 30 m van de andere, beide kanten op, zodat een lus andersom dezelfde is en een heen-en-weer over een stuk ervan niet. Een NaN is nooit dezelfde.

Opslag: `SavedRoute` krijgt een optioneel veld `routeSource` (BRouter of Valhalla), nodig om een bewaarde route weer als route van een training te tonen. Zoals bij `places` en `warmupGear` is dat een optioneel veld zonder hogere schemaversie: `migrationsPlaces.readSavedRoute` leest het, een oude back-up zonder blijft geldig en een route zonder kan alleen niet als tikrij gekozen worden. Logs veranderen nooit; gelopen blijft afgeleid uit de logs (`routeRunDates`). Mislukt het bijschrijven van de training bij een gekozen bewaarde route, dan blijft dat stil: de route staat bij de training, alleen "Gelopen op" mist die ene keer.

De plekregel (`engine/placeAdvice.ts`) gebruikt de rijtijd uit Instellingen (`routeDriveMinutes`), niet de regel van 75 km en 25 km onder 90 minuten uit `2026-11-11-plekken-antwoorden.md`. Dat was al zo sinds I-173 en blijft zo: rijtijd zegt meer dan kilometers.

## Alternatieven

- Een tweede knop Bewaar bij de plek: dubbel en uitleg nodig.
- Een instelling "Route ook bij de plek bewaren" (Aan, advies), voorgesteld in het ontwerp: uitgesteld, omdat een andere bouwer in deze ronde aan `engine/settingsSummary.ts` en `components/settings/groups/` werkt. Hij volgt in een volgende ronde; tot dan gebeurt het altijd, en wissen kan op Je plekken.
- De oudste route weggooien als een plek vol is: niets bewaards verdwijnt zonder dat je het vraagt.

## Open

Nieuwe plek vooraf op Je plekken met een pin op de kaart wacht op de kaartcomponenten van bouwronde K. Een route uit een horlogeloop bij de plek, en het weer bij een gekozen bewaarde route, volgen later. Mislukt het bewaren bij de plek, dan zegt de Briefing nu niets (de route staat wel bij de training); een korte regel daarvoor volgt met de instelling.

## Bron

Opdracht van de coördinator namens de eigenaar (29 november, "die grote punten ook gwn oppakken"); ontwerp `docs/visie/Ontwerp Plekken rest.md`; Pathfinder vooraf.

## Vervangt

Niets.

## Terugdraaien

In `TrainingBriefing.tsx` de aanroep van `keepRouteAtPlace` en de tikrij `SavedRouteChoice` weghalen; de opgeslagen routes blijven geldig en staan op Je plekken, waar ze gewist kunnen worden. Het veld `routeSource` mag blijven staan.
