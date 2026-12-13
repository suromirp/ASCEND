# Hoogte stap 4, proef met één tegel per plek

Datum: 13 december 2026. Status: onderzoek, geen code. Gevraagd door de coördinator voor het backlogpunt Hoogtemeters met precisie, rest (eigenaar 13 december: ja, instelbaar uit, advies aan, optie alleen via wifi).

## Kort

- Het meeste van stap 4 staat al in de code en is live: I-216 (29 november) haalt per kandidaat één tegel op. De backlogregel noemt stap 4 nog open; dat klopt alleen voor drie dingen: de wifi-optie, een proef op een echt toestel, en het getal na een echte lus.
- De proef met Mapterhorn werkt: CORS staat open, het formaat is WebP zonder verlies, 512 bij 512, en Chromium ontcijfert hem. Wat hier niet kon: de Android-WebView zelf en de wifi-herkenning.
- De kosten zijn klein: hoogstens 12 tegels van ongeveer 50 tot 130 KB, en een week cache.

## 1. Wat stap 2 en I-216 al doen

Bestand `src/integrations/elevationTiles.ts`:

- `mapterhornUrl`, `decodeInBrowser` (createImageBitmap zonder kleurbeheer, canvas, getImageData) en `decodeTerrarium` in `src/engine/tileHeights.ts` (weigert tegels die niet vierkant, doorzichtig, onmogelijk hoog of te ruw zijn).
- `reliefOfPlaces(places, keyOf, opties)` is stap 4 al: per plek één tegel op zoom 13, plekken in dezelfde tegel delen hem, vier tegelijk, tijdsgrens `RELIEF_LIMIT_MS` van 10 s, bij een 404 de ouder op zoom 12, gooit nooit, een plek zonder tegel krijgt geen getal. Niets naar PDOK, geen route en geen naam.
- `reliefInGrid` in `src/engine/adventurePlaces.ts` rekent hoogste min laagste binnen 1500 m, afgerond op 10 m, onder 30 m heet het vlak. `src/storage/adventurePlaces.ts` bewaart het per start en bereik 30 dagen (hoogstens zes starten), alleen op dit toestel. `MAX_CANDIDATES` is 12.
- De instelling bestaat: `adventureRelief` (rij `hoogte-bij-plekken`, advies aan), gelezen in `useRouteSearch.ts`.

Bruikbaar voor één tegel per kandidaat: ja, zonder aanpassing. Drie kanttekeningen uit het lezen van de code:

- [Zeker] Het reliëf wordt binnen één tegel gemeten. Ligt een plek op 500 m van de tegelrand, dan telt het stuk buiten de tegel niet mee en valt het getal te laag uit. Een tegel is op 51 graden noorderbreedte ongeveer 3,1 km breed, de straal is 1,5 km, dus bijna elke plek binnen 1,5 km van een rand heeft dit. Het getal is dus een ondergrens; "ca." en de afronding op 10 m dekken dat deels.
- [Zeker] `reliefOfPlaces` heeft geen eigen geheugen; alleen de opslag per start (30 dagen) voorkomt een nieuwe aanvraag. Een tweede start in hetzelfde vak haalt dezelfde tegel opnieuw op, al helpt de cache van de browser.
- [Zeker] De opmerking in `engine/adventurePlaces.ts` zegt "ongeveer een halve MB" per tegel. Gemeten is dat 50 tot 130 KB over het netwerk (zie 3); uitgepakt is een tegel 1 MB, over het netwerk veel minder.

## 2. CORS en WebP

Gemeten op 13 december met curl via de proxy, met `Origin: https://localhost` (de herkomst van de Android-app) en op de eigen domeinen:

- Antwoord 200 op een bestaande tegel: `content-type: image/webp`, `access-control-allow-origin: *`, `cache-control: public, max-age=604800`, `vary: Origin`.
- Een 404 (zee, bijvoorbeeld zoom 13, x 4164, y 2610) heeft ook `access-control-allow-origin: *`, dus de code kan de 404 lezen en op zoom 12 terugvallen.
- Een ongeldige of niet bestaande tegel op zoom 12 gaf in een proef een 500 zonder CORS-koppen. In de browser is dat een netwerkfout (TypeError), geen status. De code vangt dat op en geeft geen getal; dat is goed, maar een terugval op zoom 12 gebeurt dan niet. Dit komt alleen voor bij tegels die niet bestaan, niet bij de ouder van een bestaande tegel (zoom 12, x 2113, y 1374 gaf gewoon 200).
- Een preflight (OPTIONS) is niet nodig: een GET zonder eigen koppen is een eenvoudige aanvraag. De proxy liet OPTIONS ook door met `access-control-allow-origin: *`.
- Formaat: RIFF/WebP met chunk `VP8L`, dus zonder verlies; 512 bij 512; RGB zonder doorzichtigheid. Terrarium: hoogte is R keer 256 plus G plus B gedeeld door 256 min 32768.

Gemeten tegels (zoom 13): Zuid-Limburg 83 KB, reliëf 75 m; Utrecht 52 KB, reliëf 8 m; Alpen 132 KB, reliëf ongeveer 1245 m. Zoom 12 in Zuid-Limburg: 70 KB.

Gemeten in Chromium (Playwright, bijgeleverde versie) vanaf een andere herkomst: fetch van de tegel werkt cross-origin, `createImageBitmap` met `colorSpaceConversion: 'none'` en `premultiplyAlpha: 'none'` geeft 512 bij 512, `getImageData` geeft de juiste hoogtes (Zuid-Limburg 77 tot 150,75 m, Alpen 1897 tot 3057 m; de Python-ontcijfering gaf 76 tot 150,8 en 1897 tot 3142 m op een fijner raster). De hele rit, ophalen plus ontcijferen, duurde 60 tot 320 ms.

Wat dit niet bewijst:

- [Zeker] De Android-WebView. Daar zou de aanvraag van herkomst `https://localhost` komen (`androidScheme: 'https'`, `hostname: 'localhost'` in `capacitor.config.ts`); `*` dekt dat. WebP zonder verlies ontcijferen kan WebView sinds Chromium 32, dus [Waarschijnlijk] werkt het. De app moet dit op een toestel doen, met de lus-proef van stap 2 als dezelfde route.
- Geen Capacitor-plugin raakt de aanvraag: de tegels gaan via gewone fetch, niet via de Capacitor-http-plugin. `allowMixedContent: false` is geen probleem, want alles is https.
- De PWA heeft geen service worker voor deze hosts (alleen luchtfoto en oefeningen staan in `runtimeCaching`), dus de cache van de browser (een week, `max-age` 604800) doet het werk. In de Android-app is er geen service worker en geldt de HTTP-cache van de WebView.
- Of Mapterhorn dit volume blijft toestaan: er zijn geen gebruiksregels gepubliceerd (zie het onderzoek Hoogtemeters met precisie). Het aantal aanvragen blijft daarom bewust klein.

## 3. Kosten

- Aantal: hoogstens 12 kandidaten (`MAX_CANDIDATES`), hoogstens 12 tegels, in de praktijk minder omdat plekken in een vak van 3 km een tegel delen. Een zoektocht met bereik van 20 tot 30 km raakt ongeveer 4 tot 12 vakken.
- Grootte over het netwerk: 50 tot 130 KB per tegel op zoom 13 (drie metingen), dus tussen 0,2 en 1,6 MB per zoektocht, met in de regel ruim minder dan 1 MB. Uitgepakt 1 MB per tegel, maar hij wordt per plek verwerkt en niet bewaard.
- Zoomniveau: 13 (ongeveer 6 m per pixel op 51 graden). Zoom 12 is een derde van de aanvragen per bereik maar met ongeveer 12 m per pixel; voor reliëf binnen 1,5 km zou dat nog volstaan, maar de rest van de app (stap 2 en 3) gebruikt 13 en deelt dan de browsercache. Advies: houd 13.
- Cache: bij Mapterhorn een week; in ASCEND de uitkomst (een getal per plek) 30 dagen per start en bereik. Elke zoektocht daarna kost niets. De eerste kost eenmalig tot 1,6 MB.
- Tijd: 10 s grens, 4 tegelijk. Bij 12 tegels van 90 KB over 4G (ongeveer 5 Mbit/s) is dat ruim onder de 2 s. De zoektocht zelf wacht er niet op.

## 4. Voorstel voor de opzet

Er is geen nieuw bouwwerk nodig voor de kern; dit zijn de stappen die blijven:

1. Engine-functie. Houd `reliefInGrid`. Voeg een versie toe die het reliëf over maximaal vier aangrenzende tegels meet (de buurtegels aan de rand), alleen als de plek binnen de straal van een tegelrand ligt; dat is twee tot drie extra tegels op een deel van de plekken. Zonder die versie: laat het getal een ondergrens zijn en zeg dat in de uitleg. Advies: eerst zonder, want het getal is toch afgerond op 10 m en het gaat om rangschikken, niet om meten.
2. Eén gedeeld geheugen voor tegels tussen `reliefOfPlaces` en `mapterhornHeights` (nu twee aparte), zodat een lus in hetzelfde vak geen tweede aanvraag kost. Dit is een intern verschil, geen gedrag voor de gebruiker.
3. Instelling alleen via wifi. Nieuwe keuze bij `adventureRelief` in `src/engine/settingsDefs`: Uit, Alleen via wifi, Altijd; advies Altijd (zo besloot de eigenaar in het besluit hoogte-per-plek). Uitleg in één zin: "Zo bepaalt ASCEND hoe heuvelachtig een plek is: één kaarttegel van Mapterhorn per plek, zonder route of naam." Let op: een boolean wordt dan een keuze; oude back-ups met `adventureRelief: true` of `false` moeten via een migratiestap in `src/storage/migrations.ts` naar de nieuwe vorm.
4. Wifi herkennen. [Waarschijnlijk] `navigator.connection.type === 'wifi'` werkt in Chromium op Android en dus in de PWA en in de WebView, maar niet in Safari of Firefox; er is geen Capacitor-netwerkplugin geïnstalleerd (`@capacitor/network` ontbreekt in `package.json`). Dit kon hier niet gemeten worden. Regel: is het type onbekend, dan telt het als geen wifi bij de keuze Alleen via wifi, en toont de plek zonder getal in plaats van het over mobiel te halen. Een plugin toevoegen is een eigen besluit.
5. Wanneer wordt een getal getoond. Het getal bij een plek ("ca. 80 m") is een schatting van het reliëf, geen stijging en geen belofte. Stap 4 toont het zo en dat blijft; het getal wordt pas als stijging van een lus genoemd nadat een echte lus is gerekend (stap 2 met de tegels en de controle). Concreet: de plekkaart zegt reliëf; het routeblad zegt stijging; ze delen nooit hetzelfde woord of dezelfde eenheid zonder dat verschil. Dat past bij wat het ontwerp al bedoelt met "pas na een echte lus".
6. Terugval. Geen tegel, te laat, offline of Uit: de plek staat er zonder getal en wordt gerangschikt op soort en afstand (zoals nu in `rankAdventurePlaces`). Er verandert niets aan de planning, dus geen voorstel met Akkoord.

Privacy blijft zoals besloten: alleen de tegel (een vak van ongeveer 3 km) gaat de deur uit; geen route, spoor, naam of PDOK.

## Niet gecontroleerd

- De Android-WebView en een echt toestel (CORS, ontcijferen, snelheid).
- `navigator.connection.type` in de WebView en in de PWA op de telefoon van de eigenaar.
- Grotere aantallen tegen Mapterhorn (dit onderzoek haalde vijf tegels op) en of Mapterhorn grenzen stelt; geen gebruiksregels gevonden.
- Vlakke en randgevallen: een plek op een tegelrand in het echt (de meting boven bewijst alleen het ophalen en ontcijferen).
- Of de bestaande uitleg achter de i bij `hoogte-bij-plekken` de privacyregel van het besluit al letterlijk bevat; niet gelezen.
