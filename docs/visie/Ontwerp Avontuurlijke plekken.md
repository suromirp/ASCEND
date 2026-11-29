# Ontwerp Avontuurlijke plekken

Status: gebouwd (I-216, 29 november), met het hoogteverschil per plek uit één tegel; zie besluit 2026-11-29-hoogte-per-plek.md.

Cartographer Plekken, 29 november 2026. Vooraf-ontwerp voor het open deel van "Zoeken op de kaart en avontuurlijke plekken". Bron: `docs/onderzoek/Avontuurlijke plekken uit OpenStreetMap.md`, deel 3 van `docs/visie/Ontwerp Hoogtemeters ijken en plekken.md` en `docs/beslissingen/2026-11-29-hoogte-ijken.md`.

## 1. Zinvol met deze grens?

Ja, maar anders dan de werkhypothese. Twee zwaktes.
- Het reliëf na de tik is te laat. De tik kiest de start en sluit het blad, dus het getal verschijnt als de keuze al gemaakt is. Reliëf dient om te kiezen. Daarom wordt de tik een kijkstand in hetzelfde blad: reliëf zien, dan "Start hier". Eén tik meer, maar de tegel wordt pas gehaald na een tik, binnen de grens.
- "Op soort en afstand" geeft in laagland drie toppen van 30 m. Op soort en dan afstand, met één per soort eerst, geeft variatie. Weet het blad dat de training heuvels vraagt (`placeNeed`), dan staan top, kam en uitkijkpunt voor natuurgebied; anders andersom. Geen schijnzekerheid: de lijst zegt niets over hoogte.

Overpass vraagt het blad bij het openen (een tik), met de afgeronde plek en na de eerste routevraag, zoals bij de heuvels. De straal is `placeReachKm`. Hoe zwaar 75 km is, is niet gemeten: bouw met een proef en val terug op 25 km als hij te traag is.

## 2. Ontwerp

Plek: het blad Andere plek (`NewPlaceSheet.tsx`). Geen nieuw scherm, geen nieuwe tab.

Opbouw van boven naar beneden, lijststand.
- Kop, zoekveld, privacyregel en bewaarde plekken blijven. Eigen plekken gaan altijd voor.
- Een rustige tussenregel "In de buurt" (`text-xs`, `--color-ink-dim`), niet aantikbaar.
- Hoogstens drie rijen, 44 px hoog: links een soortwoord in `text-xs` (Top, Kam, Uitkijkpunt, Natuurgebied, uit `PLACE_KIND_LABEL`, uitgebreid), de naam in `text-sm` met afkapping, rechts de afstand ("18 km"). Zelfde rijvorm als een zoekresultaat. Geen mint in de lijst.
- Bij typen verdwijnt de sectie; de treffers van het zoeken nemen over.

Kijkstand na een tik op een rij (het blad wisselt van inhoud, geen uitklap).
- Naam en soortwoord, daaronder één staafje voor het reliëf (`--color-action`, de enige mint van het blad) met "ca. 80 m". Vlak (onder ongeveer 30 m): geen staafje, "vlak" in `--color-warning`.
- Knop "Start hier" (primair, doet wat een zoekresultaat doet: start voor deze training, niets bewaard) en tekstknop "Terug".
- Achter de i: de uitleg dat het een schatting uit een hoogtekaart is en dat de app niet weet of het gebied open is.
- Tegel onderweg: staafje als `--color-track`, "Start hier" is al actief. Tegel mislukt: geen staafje, geen getal, "Start hier" blijft werken. Niets meldt zich.

Standen.
- Laden: de statusregel zegt "Zoeken in de buurt", rijen komen met 150 ms opacity. Het veld blijft bruikbaar; zoeken op naam wacht niet.
- Leeg: "Niets met een naam in de buurt." De sectie krimpt, de bewaarde plekken blijven.
- Fout of te lang (tijdgrens 20 s, één poging bij `OVERPASS_SPARE_URL`, geen lus): "Niet gelukt. Typ een plaats." Opnieuw proberen kan door het blad te heropenen.
- Geen netwerk: `PLACE_OFFLINE_LINE`. De bewaarde uitkomst van maximaal dertig dagen (per afgeronde plek en straal) wordt wel getoond.
- Geen toestemming (eerste routevraag niet met ja beantwoord, of de instelling uit): de sectie bestaat niet. Geen lege plek, geen vraag in het blad; de vraag hoort bij de routevraag.

Woordtelling (vaste woorden, zonder namen en getallen): "In de buurt", "Zoeken in de buurt", "Start hier", "Terug", "vlak", "ca." en de soortwoorden. Hoogstens één korte regel per onderdeel; de drie foutregels zijn de enige zinnen en tonen er nooit twee tegelijk. Alles wat legt hoe het werkt staat achter de i. Een rij heeft vier tot zes woorden.

Beweging: rijen 150 ms opacity, de wissel naar de kijkstand 250 ms met opacity, `ease-out`, geen lus; staafje met het bestaande `mx-chart-in`. In Rustig 150 ms zonder verschuiving, in Uit direct op de eindstand.

Hergebruik: `Card`, `SheetGrip`, `SheetHeader`, `useSheetClose`, de rijvorm en `PlaceSearchSession`-aanpak van het blad, `PLACE_KIND_LABEL`, `placeWhere`, `PLACE_OFFLINE_LINE`, de Overpass-servers en `OSM_COPYRIGHT` uit `integrations/overpass.ts`, de bestaande hoogtetegel van stap 2 en 3, `placeReachKm`. Alleen bestaande tokens. De naamsvermelding "© OpenStreetMap contributors" staat achter de i.

Bewust weggelaten
- Stap 4: geen tegel zonder tik, dus ook geen reliëf in de lijst en geen rangschikking op heuvels.
- Geen kaart, geen losse tab, geen uitklapblokjes, geen "heuvelrug" als woord dat de app zelf afleidt.
- Geen startpunt zoeken (trailhead, parkeerplaats) voor de tik; dat komt na "Start hier", in de routeplanner.
- Geen bos zonder naam, geen paden of routerelaties, geen opbrengst in hoogtemeters en geen planningswijziging: het blijft een keuze van de eigenaar.

## Vragen voor de eigenaar
- Mag de tik een kijkstand openen (advies: ja) of kiest hij meteen de start?
- Moet er een eigen instelling komen, of volstaat de eerste routevraag met één zin erbij (advies: de routevraag, en een rij onder de route-bundel om uit te zetten)?
- Mag het blad bij 75 km de straal terugvallen naar 25 km als de aanvraag te zwaar blijkt (advies: ja)?

## Bouwer, 29 november

Sherpa Plekken heeft dit niet gebouwd. Met de grens van nu (geen tegel per kandidaat zonder tik) is de lijst een naamlijst op soort en afstand: hij kan niet op heuvels rangschikken, en in laagland brengt een tik je vaak naar een vlak gebied, wat als een fout van de app voelt. Pathfinder kwam vooraf op hetzelfde uit ("tot dan is dit een naamlijst"). Een aanvraag over 25 of 75 km bij Overpass kon vanuit de bouwomgeving niet geprobeerd worden. Voorstel aan de eigenaar: stap 4 toestaan (één hoogteaanroep voor de twintig dichtstbijzijnde kandidaten, alleen bij een training die hoogtemeters vraagt, met een zin in de privacytekst); dan wordt dit ontwerp gebouwd met het staafje al in de lijst en vervalt de kijkstand. Zonder antwoord blijft het liggen.
