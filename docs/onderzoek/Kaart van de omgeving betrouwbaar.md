# Kaart van de omgeving betrouwbaar

Datum: 2026-11-29
Vraag: I-219. De eigenaar ziet vaak "Er is geen actuele kaart van de omgeving". De OSM-gegevens via Overpass komen niet binnen.
Status: voorstel, Scout Kaart. Geen code veranderd.

## Kort

- De oorzaak zit vooral in de opzet, niet in één server: de app haalt de kaart pas op als je een route zoekt, met hoogstens 10 seconden, bij openbare servers die onder last 504 en per IP 429 geven. Een telefoon op mobiel netwerk deelt zijn IP vaak met veel anderen (CGNAT), dus 429 kan komen zonder dat ASCEND zelf iets te veel vroeg (waarschijnlijk).
- De cache bestaat al (30 dagen, zes plekken) en een oude kaart wordt al gebruikt als de nieuwe niet komt. De regel "geen actuele kaart" verschijnt dus alleen bij een plek die nog nooit lukte. Met een eigen startpunt (`exact`, vier decimalen) is elke nieuwe startplek zo'n plek, zonder terugval op de afgeronde plek ernaast. Dat is het gat dat het vaakst raakt (waarschijnlijk).
- Advies in drie stappen: (1) terugval op een bewaarde kaart in de buurt en vaste tegels als sleutel, (2) vooraf ophalen bij een bewaarde plek, buiten de route-zoektocht, en de bewaartermijn naar 90 dagen, (3) als tweede bron de vectortegels van OpenFreeMap, die de app al gebruikt voor de zichtbare kaart.

## 1. Hoe vaak 504 en 429, en de gebruiksregels

[Zeker] De handleiding van Overpass (https://dev.overpass-api.de/overpass-doc/en/preface/commons.html): de grens geldt per IP-adres, een geweigerde vraag krijgt 429; elke server verwerkt ongeveer een miljoen vragen per dag en de servers houden hun grens los van elkaar bij. De hoofdserver vraagt hoogstens ongeveer 10.000 vragen en 1 GB per dag per gebruiker (al in `Avontuurlijke plekken uit OpenStreetMap.md`).

[Zeker] 504 betekent dat de server al zo veel last heeft dat hij de vraag niet aanneemt ("The server is probably too busy"), niet dat je geblokkeerd bent. In 2026 lopen er op het forum lange draden over trage en onbereikbare servers (https://community.openstreetmap.org/t/overpass-api-performance-issues/140598, https://community.openstreetmap.org/t/overpass-api-availability-issues/145456), in juni 2026 ook 406 bij sommige aanroepen (https://community.openstreetmap.org/t/overpass-api-error-406/143198).

[Waarschijnlijk] Volgens de beheerders (https://community.openstreetmap.org/t/blocked-ip-on-overpass-api/146883): na een 429 minstens 30 seconden wachten, en een IP dat 429 negeert wordt geblokkeerd. De status in maart 2026 toonde 2 plekken (slots) per IP op de hoofdserver.

[Gegist] Hoe vaak precies: geen openbare cijfers gevonden. De draden wijzen op uren tot dagen met veel 504 per maand, vooral op Europese avonden.

Meting vanuit de cloud, 29 november rond 18:42 Amsterdamse tijd, `/api/status`: overpass-api.de gaf geen antwoord (verbinding verbroken na 2,5 s), overpass.private.coffee niets binnen 15 s, overpass.osm.jp verbroken na 0,5 s, maps.mail.ru antwoordde met 200 na 14 s en 8 slots. Dat zegt vooral iets over het netwerk van de cloud; de meting op de telefoon is de reden die I-172 al in het blad zet. Vraag de coördinator om die zin van de eigenaar: staat er 429, 504 of "geen antwoord binnen de grens"?

## 2. Lokaal bewaren per plek

[Zeker] Dat gebeurt al: `src/storage/nearbyTerrain.ts` bewaart per plek in de meta-opslag, nooit in de back-up, 30 dagen vers, hoogstens zes plekken; bij een fout blijft de oude kaart staan (`refreshNearbyTerrain` geeft `have` terug).

Grootte [Waarschijnlijk, uit de code]: per plek hoogstens 12 heuvels plus 8 per andere soort, samen rond de 60 punten van elk ongeveer 60 tekens JSON: 4 tot 5 kB per plek. Vijftig plekken is minder dan 250 kB. Grootte is geen reden om er zes te houden.

Hoe lang [Waarschijnlijk]: heuvels, trappen, banen en velden veranderen zelden; een paadje krijgt soms een andere `surface`. 90 dagen vers en daarna nog bruikbaar als "oud" is verantwoord. Licentie: ODbL staat lokaal bewaren toe, met de naamsvermelding die er al is.

De echte winst: de sleutel. Nu is de sleutel de afgeronde plek (twee decimalen) of het exacte punt. Een nieuw startpunt dat 200 m naast een bewaarde plek ligt krijgt niets. Twee mogelijkheden: (a) bij een fout of bij wachten de dichtstbijzijnde bewaarde kaart nemen waarvan de cirkel het punt dekt (afstand tot het midden plus 1 km kleiner dan de straal), als "oud"; (b) vaste tegels van 0,05 graad als sleutel (ongeveer 5,5 bij 3,5 km), en een plek leest de tegels die zijn cirkel raakt. (a) is klein en lost het meeste op; (b) is beter op termijn.

## 3. Lichtere vragen

[Waarschijnlijk] Overpass neemt een vraag eerder aan als hij weinig tijd en geheugen vraagt: de server rekent vooraf met `timeout` en `maxsize`. De app geeft al `[timeout:10]`, maar geen `maxsize` (standaard 512 MiB). Voeg `[maxsize:33554432]` (32 MiB) toe; deze vraag heeft dat ruim genoeg.

[Waarschijnlijk] `around` op wegen is duurder dan een bbox; een bbox om de cirkel (of de vaste tegel uit punt 2) is lichter en past bij tegels als sleutel.

[Waarschijnlijk] Regels met een reguliere uitdrukking op een waarde (`~"^(pitch|sports_ground)$"`, `surface~...`) zijn trager dan een vaste waarde. Splits in losse regels met `=`. Velden (`leisure=pitch`) zijn in de stad het grootste deel van het antwoord en de lussen hebben er weinig aan; maak ze optioneel of vraag alleen `sports_ground`.

`out center tags 300` is al zuinig. Kleinere straal: 3 km naar 2 km halveert ongeveer het gebied, maar de lussen zoeken heuvels op afstand; alleen doen als 504 blijft.

## 4. Andere bronnen zonder sleutel

- [Zeker] maps.mail.ru Overpass: antwoordt, CORS open (I-172 gemeten). Nadeel blijft: een afgeronde plek naar een groot commercieel bedrijf. Als derde server alleen met een instelling, standaard uit.
- [Waarschijnlijk] OpenFreeMap vectortegels (OpenMapTiles-schema), al in gebruik in `src/components/routeMapView.ts`, geen sleutel, CORS open. Op zoom 14 staan `mountain_peak` (toppen en heuvels), `transportation` met `class=path|track`, `subclass=steps` en `surface=unpaved`, `landuse`/`landcover` (bos, gras, sportveld als `pitch`) en `water`. Wat ontbreekt: `incline` en de atletiekbaan als eigen soort. Tegels zijn statisch en worden via een CDN geleverd, dus geen 504 onder last. Een plek is vier tot negen tegels van zoom 14; MapLibre brengt de decoder (`@mapbox/vector-tile`, `pbf`) al mee. Dit is de beste tweede bron.
- [Gegist] Zelf de hoogteverschillen uit de Mapterhorn-tegels halen (de app doet dat al in `src/engine/tileHeights.ts`) kan een heuvel vinden zonder OSM-tag, maar dat is een eigen onderzoek.

## 5. Mapterhorn

[Zeker] Geen gepubliceerde gebruiksregels gevonden, ook niet in deze ronde. Het verkeer en de opslag zijn een gift van Cloudflare (https://mapterhorn.com/data-access/); de bronnen en hun licenties staan in https://download.mapterhorn.com/attribution.json en de app linkt naar https://mapterhorn.com/attribution.
[Waarschijnlijk] Behandel het zoals de OSM-tegelregels (https://operations.osmfoundation.org/policies/tiles/): geen bulk vooraf ophalen van grote gebieden, wel normale tegels per route, met naamsvermelding, en lokaal bewaren is redelijk. Zuinig blijven: geen tegels vooraf voor bewaarde plekken, alleen bij een echte route.
Advies: een kort bericht aan de makers (een issue op hun repository) dat een kleine app zonder backend tegels per route ophaalt. Dat doet de eigenaar of de coördinator; Scout plaatst niets.

## Advies voor de bouwer

1. Terugval op een bewaarde kaart in de buurt (`src/storage/nearbyTerrain.ts`): komt een plek (ook `exact`) niet binnen of nog niet binnen de 10 s, neem dan de dichtstbijzijnde bewaarde kaart die het punt dekt, met `map: 'old'`. Afstanden in `features` opnieuw rekenen vanaf het nieuwe punt (`distanceMeters`). Test: nieuw startpunt 300 m naast een bewaarde plek, Overpass faalt, het blad zegt geen "geen actuele kaart".
2. Bewaren: `TERRAIN_FETCH_DAYS` naar 90 en `TERRAIN_MAX_PLACES` naar 30, met een instelling volgens de regel Instelbaar (`src/engine/settingsDefs/`). Geen migratie nodig: het is een cache onder een eigen sleutel, niet in de back-up.
3. Vooraf ophalen: zodra een plek bewaard wordt of de app bij een bewaarde plek opent zonder verse kaart, de kaart op de achtergrond halen (alleen na de toestemming die er al is, alleen op netwerk, hoogstens eens per plek per dag bij een fout). De route-zoektocht vindt hem dan in de cache.
4. Lichtere vraag (`src/integrations/overpass.ts`): `[maxsize:33554432]` erbij, regex-regels splitsen in `=`-regels, velden alleen `sports_ground`. Test op de vorm van de vraag.
5. Bij 429: niet meteen de reserve plus de hoofdserver opnieuw; de reden bewaren met tijd en de volgende automatische poging pas na minstens 30 s (Opnieuw proberen door de gebruiker mag, maar binnen 30 s eerst alleen de reserve).
6. Later, als 1 tot 5 niet genoeg zijn: een adapter voor de OpenFreeMap-tegels als tweede bron achter dezelfde vorm (`source: 'osm'`, de bron in een eigen veld, geen leveranciersveld), eerst een proef op twee plekken naast elkaar met Overpass.

Elke stap verandert alleen hoe de kaart binnenkomt, niet de planning; geen voorstel met Akkoord nodig. Wel een besluit in `docs/beslissingen/` bij de bouw.

## Wat niet gecontroleerd is

- Hoe vaak 504 en 429 echt voorkomen: geen openbare cijfers; de cloudmeting is niet representatief.
- Of de telefoon van de eigenaar achter CGNAT zit en welke reden het blad toont.
- Of `maxsize` en `=` in plaats van regex de aanname onder last echt verbeteren: niet gemeten.
- Welke velden OpenFreeMap op zoom 14 precies meelevert voor `surface` en `steps`: uit het schema afgeleid, niet uitgelezen.
- Gebruiksregels van Mapterhorn: niet gevonden, dus niet bevestigd.
