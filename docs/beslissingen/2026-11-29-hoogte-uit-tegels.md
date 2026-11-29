# Hoogte uit tegels (hoogtemeters stap 2)

Datum: 2026-11-29
Status: aangenomen

## Besluit

Een lus die de routeplanner geeft, krijgt zijn hoogte uit de hoogtetegels van Mapterhorn. Waar die tegels op Lidar
of een fijn maaiveldmodel rusten, telt de lus met een drempel van 2 m; daarbuiten met de drempel van een model. In
Nederland worden het hoogste en het laagste punt van de lus nagemeten bij PDOK (AHN, 0,5 m). Lukt de hoogte niet
binnen de tijd, ontbreekt een tegel of klopt de controle niet, dan blijft de lus precies zoals de routeplanner hem
gaf. Er verandert niets aan de opgeslagen vorm en niets aan de planning.

Zo werkt het:

- de tegels: `https://tiles.mapterhorn.com/{z}/{x}/{y}.webp`, Terrarium, 512 px, zoom 13 (ongeveer 3 km per tegel)
  met terugval op zoom 12 per tegel (een lijn kan dus zoom 13 en 12 mengen; de bron blijft Mapterhorn), hoogstens
  16 tegels per lijn, geteld langs de lijn van 10 m, vier tegelijk, twaalf in het geheugen;
- de lijn: elke 10 m een punt, bilineair uit de tegel, glad over 30 m, en geteld met de bestaande teller met
  hysterese (`engine/elevation.ts`); nooit een lijn half uit tegels en half uit de routeplanner;
- de tijd: 6 s voor de tegels, 3 s voor PDOK, en nooit langer dan de zoektocht nog heeft (de grens min een halve
  seconde); de zoektocht zelf stopt dus nooit door de hoogte;
- een tegel wordt geweigerd als hij niet vierkant is, doorzichtig, buiten -450 tot 9000 m valt of te veel sprongen
  van 100 m tussen buren heeft (ruis tegen herkenning); zo'n tegel wordt niet onthouden;
- de controle bij PDOK: binnen 5 m is akkoord (de lus krijgt `checked: 'pdok'`), daarbuiten geldt de tegel niet,
  zonder antwoord geldt de tegel wel, niet gecontroleerd;
- in het routeblad staat "Hoogte van Mapterhorn." bij de bron met een link naar de vermelding van Mapterhorn, en de
  eerste vraag om de route op te halen noemt de tegels en PDOK.

De code: `src/engine/tileHeights.ts` (puur), `src/integrations/elevationTiles.ts` (de adapter, vorm `HeightFn` in
`models/route.ts` met een `source`-veld), `withTileHeights` om de routeplanner heen in `storage/routeProposal.ts`.

## Reden

Het onderzoek (`docs/onderzoek/Hoogtemeters met precisie.md`) laat zien dat de hoogte van de routeplanner op een
heuvellus de kleine ruggen mist en in bos de kruinen meetelt; tegels uit Lidar zitten dichter bij wat je loopt. In
de proef op een nagemaakte heuvellus (een bult van 60 m met ruggetjes van 6 m) telt de lijn uit de tegels 113 m
tegen 121 m echt, de hoogte van de routeplanner 75 m.

Zelf gemeten op 29 november: beide hosts staan open voor de browser (`access-control-allow-origin: *`), Mapterhorn
cachet een week, en op een proefpunt in Zuid-Limburg gaf de ontcijferde tegel in Chromium 266,25 m tegen 266,36 m
bij PDOK. Mapterhorn vraagt geen sleutel.

Lidar of niet volgt uit ruwe vakken (Benelux en Duitsland, Frankrijk, Zwitserland en Oostenrijk, Spanje en
Portugal, Groot-Brittannië), want de tegels zeggen niet welke bron eronder ligt. Aan de oostrand van Oostenrijk valt
een strook Hongarije binnen het vak; daar telt een lus met 2 m op een grover model. Dat is een kleine fout naar
boven die we accepteren.

## Alternatieven

- De hoogte van de routeplanner houden: eenvoudig, maar mist precies wat een heuveltraining nodig heeft.
- Alleen PDOK: fijn, maar alleen Nederland en per punt een vraag; als controle wel bruikbaar.
- Open-Elevation of een andere API per punt: trager, vaak een sleutel of een grens, geen Lidar.
- Een service worker die de tegels bewaart: niet nu, de cache van de browser (een week) volstaat en een lus vraagt
  één tot vier tegels.

## Bron

`docs/onderzoek/Hoogtemeters met precisie.md` (stap 2), de besluiten `2026-11-14-hoogtemeters-na-stap-1.md` en
`2026-11-23-hoogte-en-ziek-signalen.md`, de opdracht van de eigenaar van 29 november ("die hoogtemeters als
eerst"), en de metingen hierboven.

Niet gecontroleerd: een echte heuvellus naast het horloge (punt 8b van het onderzoek), de WebView op Android, de
gebruiksregels van Mapterhorn buiten de vermelding, en een bewaarde route of GPX die opnieuw wordt gelezen
(`engine/places.ts` telt die nog met de drempel van een model).

## Vervangt

Niets.

## Terugdraaien

Zet in `storage/routeProposal.ts#guardedRoute` de hoogte uit (`heights` op `null`); de routeplanner werkt dan zoals
voor dit besluit. Er is niets opgeslagen dat terug moet.
