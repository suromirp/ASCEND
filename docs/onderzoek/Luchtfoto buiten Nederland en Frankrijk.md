# Luchtfoto buiten Nederland en Frankrijk

Bronnencheck van 29 november 2026, op de melding uit de Inbox dat je buiten Nederland en Frankrijk niet echt kunt inzoomen. Bouwt voort op `Luchtfoto op de kaart.md` en het besluit `2026-11-11-luchtfoto.md`: daar staan PDOK, IGN en EOX, het waarom van de vlakken binnen de grens en de runtime-cache. Dat herhaal ik hier niet.

De vraag: welke landen hebben een open nationale luchtfoto die de browser rechtstreeks kan laden, zonder sleutel en zonder account, in de vorm die `src/integrations/aerialImagery.ts` verwacht (een tegeladres in EPSG:3857, een `maxzoom`, een vak, een naamsvermelding en een link).

Bij elke bewering staat hoe zeker ze is. Zeker betekent: vandaag zelf gezien in het officiële document, of met een echte tegel getest (opgehaald en bekeken). Waarschijnlijk betekent: volgt uit de bron maar niet letterlijk bevestigd. Onzeker betekent: niet gevonden, de bouwer moet het nalopen. CORS is nergens getest; dat doet de bouwer met curl en in de browser.

Ter vergelijking: EOX geeft ongeveer 10 meter per pixel en is bruikbaar tot zoom 13. Zoom 17 is ongeveer een meter per pixel, zoom 19 ongeveer 25 centimeter. Elke stap hoger is twee keer zo scherp.

## 1. Portugal: DGT ortofotomapas

Er is geen WMTS in EPSG:3857, wel een WMS die EPSG:3857 kent. Dat is genoeg voor MapLibre.

De WMTS van DGT (zeker, uit de GetCapabilities): `https://cartografia.dgterritorio.gov.pt/ortos2018/service` en `.../ortos2021/service`, lagen `Ortos2018-RGB` en `Ortos2021-RGB`, alleen in de set `PTTM_06` (EPSG:3763, het Portugese stelsel), niveaus 00 tot 19, alleen PNG, geen sleutel ("This service is public.", Fees "None"). Die set past niet op de webkaartprojectie, dus deze WMTS is voor ons niet bruikbaar.

Dezelfde dienst is ook een WMS (MapProxy) en die noemt EPSG:3857 als CRS (zeker, uit de WMS-GetCapabilities van ortos2021). MapLibre kan een WMS laden met het teken `{bbox-epsg-3857}` in het tegeladres: het vak van de tegel in meters, voor WMS-verzoeken (zeker, stijlspecificatie van MapLibre). Tegeladres voor MapLibre (zeker dat het werkt, getest op 29 november met een tegel van 612 m boven de Baixa in Lissabon: scherpe daken en straten):

`https://cartografia.dgterritorio.gov.pt/ortos2018/service?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=Ortos2018-RGB&STYLES=&SRS=EPSG:3857&BBOX={bbox-epsg-3857}&WIDTH=256&HEIGHT=256&FORMAT=image/png`

Formaat: alleen PNG (zeker; een verzoek om `image/jpeg` gaf de fout "unsupported image format", en in de capabilities staat `image/jpg'` met een losse apostrof erachter, wat een tikfout in de dienst lijkt). De PNG heeft een kleurenpalet; dat kan iets van de kleur kosten (afgeleid uit de bestandsopbouw, niet beoordeeld).

Welke jaargang: neem 2018. De opname van 2021 dekt alleen het noorden (zeker op twee manieren: de productfiche van DGT zet bij 2021 een sterretje met "Zona norte", en mijn tegel van heel Portugal uit ortos2021 was onder ongeveer Coimbra leeg). Ortos2018 dekt het hele vasteland (zeker, zelf gezien op een overzichtstegel). Een dienst `ortos2023` bestaat niet op deze host (404). Voor 2023 heeft DGT OrtoSat 30 cm, een satellietmozaïek van Pléiades Neo, en dat staat alleen in hun OGC API als kaartdienst (zeker uit de handleiding); die API gaf vandaag drie keer fout 503, dus het adres en de projectie zijn niet nagegaan (onzeker).

Scherpte: 25 cm tot 1 m per pixel (zeker, productfiche); de laag meldt zelf "disponível para visualização até à escala 1:2 000" (zeker). Voorstel `maxzoom` 18; 19 kan, want 25 cm hoort bij zoom 19, maar niet getest.

Grenzen van de laag: het vak in de capabilities is -10.19, 36.72, -5.95, 42.28 (zeker). Buiten het land en op zee geeft de dienst een lege PNG van 921 bytes (zeker dat hij leeg is; of hij doorzichtig of wit is kon ik niet zien, onzeker). Is hij doorzichtig, dan kan EOX eronder liggen en verdwijnt het probleem van de halve witte kaart voor Portugal; de bouwer kijkt dit na met één tegel en een PNG-lezer.

Licentie: CC BY 4.0 (zeker voor de data: de pagina Dados abertos van DGT zegt dat de gegevens van het Centro de Dados onder "licença de utilização CC-BY 4.0" vallen en dat de eigenaar de Direção-Geral do Território is). Dat dezelfde licentie voor de WMS geldt is waarschijnlijk, niet letterlijk gevonden; de pagina Condições de utilização heb ik niet kunnen lezen.

Naamsvermelding: geen letterlijke tekst gevonden (onzeker). Voorstel dat aan CC BY voldoet: `Ortofotos 2018: Direção-Geral do Território (DGT), CC BY 4.0`, kort `DGT Portugal`, link `https://www.dgterritorio.gov.pt/dados-abertos`.

Gebruiksgrenzen: geen getal, geen verbod op directe aanroep gevonden (onzeker). WMS rekent elke tegel opnieuw uit; dat is zwaarder voor de dienst dan een WMTS. Gewoon kijkgebruik met de bestaande cache, niets vooraf.

Sleutel: geen (zeker, AccessConstraints "none" en de test werkte zonder).

Bronnen: https://cartografia.dgterritorio.gov.pt/ortos2018/service?service=wmts&request=getcapabilities en https://cartografia.dgterritorio.gov.pt/ortos2021/service?service=wms&request=getcapabilities en https://www.dgterritorio.gov.pt/dados-abertos en https://smos.dgterritorio.gov.pt/sites/default/files/documents/Ficha_de_produto_Ortofotomapas_v-20-12-2022.pdf en https://dgterritorio.github.io/ogcapi-user/descricao/ en https://maplibre.org/maplibre-style-spec/sources/

## 2. Spanje: PNOA van IGN-ES

De beste kandidaat. WMTS met de set GoogleMapsCompatible, JPEG, geen sleutel.

Tegeladres voor MapLibre (zeker; getest op 29 november in Madrid op zoom 17 en 19, scherpe daken en een zwembad):

`https://www.ign.es/wmts/pnoa-ma?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=OI.OrthoimageCoverage&STYLE=default&FORMAT=image/jpeg&TILEMATRIXSET=GoogleMapsCompatible&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`

Het officiële voorbeeld van IGN zelf gebruikt dezelfde laag, dezelfde set en de volgorde TileCol is x, TileRow is y (zeker, IGN-handleiding voor de API van Google Maps; daar nog met http, de tegel komt ook over https).

Hoogste zoom: 19 (zeker). De capabilities zeggen dat de tegels als JPEG zijn voorgemaakt tot niveau 19, ongeveer 1:1000. Zoom 20 geeft nog een tegel, maar die is zichtbaar opgerekt uit 19 (zelf gezien). Voorstel `maxzoom` 19.

Wat er in de laag zit (zeker, uit de capabilities): vanaf ongeveer 1:70 000 (rond zoom 13) de nieuwste PNOA-orthofoto's van 25 of 50 cm, verder uit Sentinel-2 van 10 m. PNOA wordt meerdere keren per jaar bijgewerkt. De laag dekt heel Spanje, ook de Balearen (zelf gezien op Menorca) en volgens de beschrijving Melilla (met een Pléiades-opname van Airbus).

Buiten Spanje en op zee: geen witte tegel (zeker, getest). In Lissabon en bij Pau in Frankrijk kwam op zoom 15 een egale, grove vlek terug, zoals de achtergrond van MODIS die de beschrijving noemt (honderden meters per pixel). Op zee tussen Mallorca en het vasteland een egaal donkere tegel. Over de grens is het dus niet leeg, wel veel slechter dan EOX. De vlakken blijven daarom nodig, maar een fout van een paar honderd meter geeft wazig in plaats van wit.

Licentie: CC BY 4.0 (zeker). De licentie van IGN en CNIG zegt dat gebruik van hun producten en diensten "conlleva la aceptación por el usuario de una licencia CC-BY 4.0". De capabilities van deze dienst zetten in AccessConstraints letterlijk `CC BY 4.0 scne.es`, Fees "No se aplican condiciones".

Naamsvermelding (zeker, uit dezelfde licentie): voor een dienst die je ongewijzigd gebruikt geldt de formule uit de AccessConstraints van die dienst, en die moet "visible junto con los datos, de forma legible y a pie de mapa" staan, waar mogelijk als link. Dus letterlijk `CC BY 4.0 scne.es`, met scne.es als link naar `https://www.scne.es`. De volle vorm voor de app (eigen formulering bovenop de verplichte tekst, waarschijnlijk goed): `Luchtfoto: PNOA, Instituto Geográfico Nacional, CC BY 4.0 scne.es`, kort `PNOA, IGN España`. De OSM-wiki noemt de tekst "PNOA cedido por © Instituto Geográfico Nacional" uit een brief van IGN aan OSM (geen officiële bron voor ons, niet nodig).

Gebruiksgrenzen: geen getal en geen verbod op directe tegelaanroep gevonden (onzeker). IGN biedt het zelf aan als achtergrond in Google Maps en andere webkaarten (zeker, de handleiding). Downloaden in bulk gaat via het Centro de Descargas, niet via de dienst.

Sleutel: geen (zeker).

Bronnen: https://www.ign.es/wmts/pnoa-ma?request=GetCapabilities&service=WMTS en https://www.ign.es/web/ign/portal/ide-api-google (pdf met het voorbeeld) en https://www.ign.es/resources/licencia/Condiciones_licenciaUso_IGN.pdf en https://wiki.openstreetmap.org/wiki/PNOA

## 3. Zwitserland: swisstopo SWISSIMAGE

Tegeladres voor MapLibre (zeker; vorm uit de documentatie van geo.admin.ch, getest in Bern op zoom 19 en 20):

`https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg`

De documentatie geeft het sjabloon `https://wmts.geo.admin.ch/1.0.0/{LayerName}/{StyleName}/{Time}/3857/{z}/{x}/{y}.{FormatExtension}` en noemt swissimage als uitzondering met `jpeg` (zeker). Voor de tijd raadt ze de standaardwaarde uit de capabilities aan; `current` werkte (zeker uit de test).

Hoogste zoom: 20 (zeker uit de test: zoom 20 gaf een scherpe tegel, zoom 21 fout 400). Scherpte 10 cm in het laagland en de grote alpendalen, 20 tot 25 cm boven de Alpen, elke drie jaar nieuw (zeker, productpagina). Voorstel `maxzoom` 20, of 19 als de bouwer het verkeer wil beperken.

Buiten Zwitserland: geen witte tegel (zeker, getest). Bij Mulhouse en bij Dijon kwam een satellietbeeld terug dat op zoom 15 redelijk is en op zoom 18 duidelijk blokkerig (meters per pixel); wat dat beeld is, staat niet in wat ik las (onzeker). Op het Meer van Genève een egaal blauwe tegel. Ook hier dus wazig over de grens, nooit leeg.

Licentie en voorwaarden (zeker): de vrije geodata en geodiensten van swisstopo "may be used, distributed and made accessible" en "also used commercially"; "A reference to the source is mandatory". Gebruik vraagt geen registratie en is gratis. Gebruik in webtoepassingen met gemiddeld 20 000 gebruikers per dag geldt als fair use; wie meer verwacht meldt zich vooraf. Overmatige aantallen verzoeken kunnen worden beperkt. De richtlijnen voor ontwikkelaars zeggen: een herkenbare User-Agent met naam van de app en een contact, bij 429 wachten met oplopende pauze, bij 403 stoppen, en geen raster van vakken aflopen om een laag te exporteren ("We block clients that do this"). Een browser zet zelf de User-Agent; een eigen kop kan de app daar niet aan toevoegen (afgeleid).

Naamsvermelding (zeker, letterlijk een van de toegestane vormen): `©swisstopo` of `Federal Office of Topography swisstopo`. Bij een kaart in een app zo mogelijk naast de beelden, anders een centrale lijst met link. Voorstel volle vorm `Luchtfoto: SWISSIMAGE, Federal Office of Topography swisstopo`, kort `©swisstopo`, link `https://www.swisstopo.admin.ch/en/orthoimage-swissimage-10`.

Sleutel: geen (zeker).

Bronnen: https://docs.geo.admin.ch/visualize-data/xyz.html en https://docs.geo.admin.ch/llms.txt en https://www.geo.admin.ch/en/general-terms-of-use-fsdi en https://www.swisstopo.admin.ch/ogd-conditions en https://www.swisstopo.admin.ch/en/source-reference-ogd-swisstopo en https://www.swisstopo.admin.ch/en/orthoimage-swissimage-10

## 4. Oostenrijk: basemap.at Orthofoto

Tegeladres voor MapLibre (zeker uit de GetCapabilities, niet getest: de host `maps1.wien.gv.at` was vanuit mijn omgeving niet bereikbaar):

`https://maps1.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg`

Let op de volgorde: het sjabloon in de capabilities is `{TileMatrix}/{TileRow}/{TileCol}`, dus rij voor kolom, `{z}/{y}/{x}`, net als bij EOX (zeker). Er zijn vijf hosts: maps1 tot maps4 en maps (zeker). Stijl `normal`, set `google3857`, JPEG (zeker).

Hoogste zoom: de set loopt tot 20 (zeker). Scherpte 29 cm voor het hele land, 15 cm in sommige regio's (zeker, basemap.at). Van zoom 17 tot 20 staat het opnamejaar als watermerk in het beeld, en de kleuren lopen per vlucht uiteen (zeker). Voorstel `maxzoom` 19.

Vak van de laag: 8.78, 46.36, 17.5, 49.04 (zeker). Wat de laag daarbuiten of op het Bodenmeer teruggeeft: niet getest (onzeker).

Licentie: Open Government Data Österreich, CC BY 4.0, ook commercieel (zeker, basemap.at). Geen registratie en geen sleutel (zeker).

Naamsvermelding (zeker, letterlijk van basemap.at): `Datenquelle: basemap.at` of `Grundkarte: basemap.at`, met basemap.at als link naar `https://basemap.at/`. Voor een luchtfoto past `Datenquelle: basemap.at`.

Gebruiksgrenzen: geen getal en geen regel voor directe tegelaanroep gevonden (onzeker). De site noemt een dienst met zeer hoge beschikbaarheid op gedeelde infrastructuur en biedt voor offline gebruik eigen pakketten aan (MBTiles en andere).

Bronnen: https://basemap.at/wmts/1.0.0/WMTSCapabilities.xml en https://basemap.at/

## 5. Duitsland: geen open landelijke laag

BKG heeft wel een landelijke luchtfoto (DOP20, 20 cm, uit de foto's van alle deelstaten), maar die is niet open (zeker, Nutzungsbedingungen DOP20 van 12 januari 2026). Federale en deelstaatoverheden krijgen hem kosteloos; voor iedereen anders gaat de licentie "gegen Entgelt" via de Zentrale Stelle Geotopographie. Dus niet bruikbaar.

Per deelstaat is er wel open beeld. Ik heb alleen Beieren bekeken, omdat de Alpen daar liggen.

Beieren (zeker uit de GetCapabilities van `https://geoservices.bayern.de/od/wmts/geobasis/v1/1.0.0/WMTSCapabilities.xml`): laag `by_dop` (Luftbild Bayern), JPEG, set `smerc` in EPSG:3857 tot niveau 19, Fees "kostenfrei". Het sjabloon is `{TileMatrix}/{TileCol}/{TileRow}`, dus gewoon `{z}/{x}/{y}`:

`https://wmtsod1.bayernwolke.de/wmts/by_dop/smerc/{z}/{x}/{y}`

Er zijn negen hosts, wmtsod1 tot wmtsod9. Niet getest met een tegel (onzeker of hij werkt en wat hij buiten Beieren geeft; volgens de Nutzungshinweise zit er Sentinel-2 van 2018 in, waarschijnlijk voor de lage zooms en de rand).

Voorwaarden (zeker, Nutzungshinweise van 27 oktober 2023): de dienst mag commercieel en niet-commercieel gebruikt worden en "kann z. B. in Apps und Internetanwendungen eingebunden werden"; bij elke weergave een bronvermelding; geen garantie op beschikbaarheid; lagen kunnen zonder aankondiging verdwijnen. De verplichte bronvermelding voor de luchtfoto, letterlijk: `© Datenquellen: Bayerische Vermessungsverwaltung, Europäische Union, enthält Copernicus Sentinel-2 Daten 2018, verarbeitet durch das Bundesamt für Kartographie und Geodäsie (BKG)`. Een licentienaam (CC BY 4.0) staat niet in dit document (onzeker).

De andere deelstaten (Baden-Württemberg, Noordrijn-Westfalen en verder) hebben elk een eigen dienst, licentie en projectie. Niet onderzocht.

Bronnen: https://sg.geodatenzentrum.de/web_public/gdz/lizenz/deu/nutzungsbedingungen_dop.pdf en https://geoservices.bayern.de/od/wmts/geobasis/v1/1.0.0/WMTSCapabilities.xml en https://geodaten.bayern.de/odd/m/3/pdf/WMTS_Nutzungshinweise.pdf

## 6. Italië: geen bruikbare landelijke laag

De landelijke orthofoto's van het Geoportale Nazionale (PCN) staan alleen als WMS, de nieuwste zijn van 2012 (zeker volgens de OSM-wiki, die zegt dat ze te oud zijn voor gewoon karteerwerk). De host `wms.pcn.minambiente.it` stuurt https door naar http (zeker, zelf gezien: 301 naar een http-adres). Een app op https mag geen beeld over http laden, dus dit valt af, los van de licentie.

De licentie is ook niet open: volgens de OSM-wiki gaf het ministerie OSM in 2010 alleen toestemming om over te tekenen, beelden kopiëren mocht niet, en de server blokkeert na 75 verbindingen per tien minuten een IP-adres (waarschijnlijk, secundaire bron). Een oudere draad op de lijst van OSM Italië zegt dat de foto's van een bedrijf zijn en dat PCN ze niet mag doorgeven (onzeker, secundair).

AGEA (de landbouworthofoto's) heeft geen open landelijke dienst gevonden; per regio verschillen de voorwaarden van CC BY 4.0 (Zuid-Tirol) tot niet-commercieel zonder bewerkingen (Toscane) (waarschijnlijk, uit zoekresultaten van metadata, niet elk record zelf gelezen). Niet bruikbaar als één bron.

Bronnen: https://wiki.openstreetmap.org/wiki/Italy/PCN en https://lists.openstreetmap.org/pipermail/talk-it/2012-February/026640.html

## 7. Wat dit betekent voor de vlakken

Spanje en Zwitserland geven over de grens een grof beeld en geen wit; Portugal geeft een lege PNG (wit of doorzichtig, nog na te gaan); Oostenrijk en Beieren zijn niet getest. De regel uit het besluit blijft dus gelden: per land een vlak aan de binnenkant van de grens, uit Natural Earth, nagemeten met echte tegels zoals in `scripts/meten/luchtfoto/`. Voor Spanje en Zwitserland kan de meting "wit" dan niets vinden; ze moet daar zoeken naar een tegel die bijna egaal is (weinig verschil tussen de pixels), want zo ziet de grove achtergrond eruit (afgeleid uit de tests).

Voorstel voor ruwe vakken (eigen schatting, voor `bounds`): Portugal vasteland -9.6, 36.9, -6.1, 42.2; Spanje vasteland met Balearen -9.4, 35.9, 4.4, 43.8 (de Canarische Eilanden apart, als ze nodig zijn); Zwitserland 5.9, 45.8, 10.5, 47.85; Oostenrijk 9.5, 46.35, 17.2, 49.05.

Elke nieuwe host moet in `AERIAL_HOSTS` voor de runtime-cache, en de zin `PHOTO_SOURCES_LINE` noemt nu alleen PDOK, IGN en EOX; die zin gaat over waar je tegels heen gaan en moet dus mee (afgeleid uit de code).

## Advies voor de bouwer

Nu bouwen: Spanje (PNOA) en Zwitserland (SWISSIMAGE). Beide zijn WMTS in EPSG:3857, JPEG, zonder sleutel, met een open licentie en een letterlijke naamsvermelding, getest met echte tegels tot zoom 19 en 20, en ze geven over de grens wazig in plaats van wit. `maxzoom` 19 voor PNOA en 20 voor SWISSIMAGE. Naamsvermelding PNOA `CC BY 4.0 scne.es` (verplicht, met link) binnen een volle tekst als `Luchtfoto: PNOA, Instituto Geográfico Nacional, CC BY 4.0 scne.es`; swisstopo `©swisstopo`.

Daarna, na één controle: Portugal via de WMS van ortos2018 met `{bbox-epsg-3857}`, PNG, `maxzoom` 18. Eerst nakijken of de lege tegel doorzichtig is en of CORS klopt; WMS is trager en zwaarder dan een WMTS, en de naamsvermelding is eigen formulering. Oostenrijk (basemap.at) is op papier goed (CC BY 4.0, letterlijke vermelding, `google3857` tot 20, `{z}/{y}/{x}`), maar niet getest: eerst een tegel ophalen en kijken wat hij over de grens geeft.

Niet bouwen: Duitsland als land (de landelijke laag is betaald); hooguit later Beieren als eigen vlak voor de Duitse Alpen. Italië niet (alleen http, oud, geen open licentie).

Alle nieuwe bronnen blijven één bron per kaart, gekozen met hetzelfde vlak en dezelfde rand als NL en FR, met dezelfde terugval naar Kaart en dezelfde begrensde cache zonder precache. Dit is een voorstel; de keuze van landen en het nieuwe vlak horen in een besluit.

## Wat nog onzeker is

CORS voor elke nieuwe host (DGT, IGN-ES, geo.admin.ch, wien.gv.at, bayernwolke.de). Of de lege PNG van DGT doorzichtig of wit is. Of basemap.at en Beieren werken zoals de capabilities zeggen en wat ze buiten hun gebied geven. De letterlijke naamsvermelding van DGT en de vraag of de CC BY 4.0 van de data ook voor de WMS geldt. Een adres en projectie voor OrtoSat 2023 van DGT (de OGC API gaf 503). Of de rand van SWISSIMAGE Liechtenstein dekt en welk beeld buiten Zwitserland zit. Limieten per seconde bij IGN-ES, DGT en basemap.at (nergens een getal gevonden); bij swisstopo staat de tabel met aantallen niet in de tekst die ik kon lezen. Of de licentie van de Beierse luchtfoto CC BY 4.0 heet. De vakken in stuk 7 zijn ruwe schattingen; de vlakken zelf moeten uit grensdata komen en nagemeten worden.

## Nagemeten door de bouwer (29 november 2026)

CORS: met curl en een Origin-kop geven `www.ign.es`, `ortos.dgterritorio.gov.pt`, `wmts.geo.admin.ch` en `maps.wien.gv.at` alle vier `Access-Control-Allow-Origin: *` (zeker, gemeten). basemap.at is getest op `maps.wien.gv.at`, met dezelfde tegel als op `mapsneu.wien.gv.at`.

Portugal: naast Ortos 2018 bestaat een WMS voor OrtoSat 2023 op `https://ortos.dgterritorio.gov.pt/wms/ortosat2023`, laag `ortoSat2023-CorVerdadeira` (ware kleur), met EPSG:3857 en JPEG (zeker, uit de capabilities en een tegel boven Lissabon op zoom 17 en 19: scherpe daken). Fees "no conditions apply", AccessConstraints "None". De pagina Dados abertos van DGT noemt "OrtoSat 30 cm, Portugal Continental, 2023" bij de open collecties, op dezelfde pagina als de licentie CC-BY 4.0 met de vermelding van DGT als eigenaar. Een tegel duurt ongeveer een seconde. Buiten Portugal (Badajoz, Vigo) en op zee: een witte tegel (zeker, gemeten). De bouwer koos deze laag boven Ortos 2018.

Buiten het land (zeker, gemeten op zoom 17): PNOA geeft in Portugal en Frankrijk een effen bruin vlak en op zee een effen donker vlak, swisstopo heeft beeld tot enkele kilometers over de grens (Konstanz, Como, Annemasse), basemap.at geeft fout 404 buiten Oostenrijk (München, Bratislava, Bozen) en wit op het Bodenmeer. Het Meer van Genève is bij swisstopo een effen blauw vlak.

Vlakken en meting: zie `docs/beslissingen/2026-11-29-luchtfoto-buiten-nl-en-fr.md` en `scripts/meten/luchtfoto/README.md`.
