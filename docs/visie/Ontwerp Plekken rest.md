# Ontwerp: Plekken, de drie open stukken

Cartographer Plekken, 29 november. Vult `docs/visie/Ontwerp Plekken en routes.md` aan en volgt de besluiten van 11 november (`2026-11-11-plekken-en-routes.md`, `2026-11-11-plekken-antwoorden.md`) en 24 november (`2026-11-24-route-per-training.md`). Alleen een voorstel; `src/` blijft zoals het is. Wens van de eigenaar: logisch, weinig tekst, vernieuwend; laten zien boven uitleggen.

## Samenvatting

- Stuk 1: geen tweede knop. "Bewaar voor deze training" zet de lus ook bij de plek waar hij begint (binnen 300 m), zonder dubbele route. De uitkomst is één regel in plaats van de knop.
- Je plekken toont de routes van een plek als kleine lijnvormpjes, zonder kaarttegels en zonder netwerk. Een tik opent de route groot, met "Route wissen".
- Stuk 2: de adviesregel "Rijden waard" krijgt eronder één rij met het lijnvormpje en de getallen van je eigen route. Eén tik zet de route op de kaart, klaar voor Garmin Connect.
- Daarvoor krijgt `usePlaceAdvice` de echte bewaarde routes in plaats van `routes: []`, en weet de adviesplek welke route hij bedoelt.
- Stuk 3 (tweede deel, pas bouwen als de kaartbouwer klaar is): Nieuwe plek is één scherm met zoekveld, kaart en pin. Zoeken verplaatst de kaart, een tik op de kaart zet de pin, Bewaar plek.
- Nergens een nieuwe kleur, token of onderdeel van betekenis. Mint is per scherm één keer: de hoofdactie.
- Alles wat wacht heeft een tijdsgrens (4 seconden opslag, 8 seconden zoeken) en een zichtbare uitkomst.
- Eén nieuwe instelling: Route ook bij de plek bewaren (Aan is het advies).
- Wat bewust niet: tekenen, routes hernoemen, Garmin vanuit Je plekken, een kaart op Vandaag, een voorstel buiten de Briefing.

## Stuk 1. Route bewaren bij een plek

### In de Briefing

De knop blijft zoals hij is: "Bewaar voor deze training" (4 woorden, tekstknop). Er komt geen tweede knop bij. De tik doet twee dingen na elkaar:

- De lus wordt de route van deze training (bestaand, `sessionRouteFrom`).
- Begint het eerste punt binnen 300 m van een plek (`nearestPlace`), dan wordt de lus ook een `SavedRoute` bij die plek. Is die er al bijna, dan komt er geen tweede route; de training wordt dan toegevoegd aan `chosenFor` van de bestaande, zodat "Je liep hem 3 keer" blijft kloppen.

Bijna dezelfde route (nieuwe engine-functie `sameRoute`): zelfde plek, lengte binnen 5 procent, hoogtemeters binnen 10 procent, en elk punt van de ene ligt binnen 30 m van de lijn van de andere. Een route van A naar B telt mee.

De route krijgt vanzelf de naam "Rondje 8,2 km" of "Heen en weer 8,2 km" (de weergavenamen die er nu zijn).

De uitkomst staat in één regel op de plek van de knop, tot de lus verandert. Letterlijk:

- Nieuw bij een plek: "Bewaard, ook bij Thuis." (4 woorden plus de plek.)
- Lag er al zo een: "Bewaard. Bij Thuis lag hij al." (6 woorden plus de plek.)
- Begint niet bij een plek: "Bewaard voor deze training." (4 woorden.) Wil je het punt houden, dan bestaat Bewaar als plek al op de kaart.
- Training gelukt, plek niet (amber, `--color-warning`): "Bewaard voor deze training, niet bij Thuis." (7 woorden plus de plek.)
- Alles mislukt (bestaande tekst): "Bewaren lukte niet. Je lus staat er nog." De knop blijft.

Laden: de knop wordt uitgegrijsd tot de tijdsgrens van 4 seconden (zoals nu `saveState === 'busy'`). Leeg of geen plekken: de uitkomst is "Bewaard voor deze training.", de rest werkt zoals nu.

Uitleg achter de i, naast de knop (`InfoButton`): "Begint je lus bij een van je plekken, dan komt hij ook daar te staan, zodat je hem er later terugvindt. Ligt er daar al zo'n route, dan komt er geen tweede." De regel vermeldt het getal 300 m niet; het staat in de uitleg van de instelling.

Instelling (verplicht: elke keuze van de app is instelbaar): "Route ook bij de plek bewaren", Aan (advies) of Uit, één zin: "Een lus die bij een plek begint, komt ook bij die plek te staan." Op de pagina Je plekken, onder de lijst, als gewone `SettingsRow` met verklaring in `settingsDefs`.

Bewust niet: geen keuzeblad, geen naam vragen, geen vraag "ook bij de plek?". Een route die je niet wilt, wis je op Je plekken.

### Op Je plekken

De pagina `PlacesPage.tsx` houdt `SkyBand`, de kaart per plek (`Card`), de naam en de regel "Thuis · 2 routes". Nieuw: onder de regel staan de routes als tegels.

- Een tegel is 72 bij 56 px (tikdoel groot genoeg) en toont alleen de vorm van de lijn: een SVG-lijn in `--color-ink-dim`, 2 px, naar het vlak geschaald met behoud van verhouding, begin met een klein punt in `--color-ink`. Geen kaarttegels, geen netwerk, dus meteen zichtbaar en ook offline.
- Onder de vorm één getal in 12 px: "8,2 km". De hoogtemeters staan pas in het blad.
- Hoogstens vier tegels naast elkaar, daarna op een nieuwe rij. Nieuwste eerst. Geen horizontaal scrollen.
- Een plek zonder routes toont de bestaande regel "Nog geen routes" en geen tegels.

Een tik op een tegel opent een blad (`useSheetClose`, `ref={sheetRef}`, `SheetGrip`), hetzelfde als `SavedRouteMapSheet` in `SavedRouteBlock.tsx` maar dan voor een `SavedRoute` (de component krijgt punten en stijl in plaats van een `SessionRoute`):

- Boven: `SheetHeader` met de plek als eyebrow en de routenaam als titel.
- De kaart (`RouteMap`, `full`), zonder knoppen om te zoeken.
- Eén regel met de getallen: "8,2 km, 240 hoogtemeters" (`sessionRouteFacts`, uitleg bestaat al in de Briefing).
- Eén gedempte regel: "Gelopen op 2 november" of "Nog niet gelopen" (afgeleid met `routeRunDates`, nooit opgeslagen).
- Onderaan de tekstknop "Route wissen" (danger). Tik: "Route wissen? De plek blijft staan." met "Wissen" en "Annuleren". Daarna sluit het blad en staat op de pagina "Route gewist."
- Fout: "Wissen lukte niet. Je route staat er nog." (amber). Tijdsgrens 4 seconden, zoals de rest van de pagina.

Het blad heeft geen mint; op Je plekken is mint alleen "Nieuwe plek" (stuk 3).

Uitleg achter één i bij de kop van de pagina (vervangt de huidige lange hint): "Een lijntje is een route die bij deze plek begint. Tik erop om hem groot te zien." De huidige alinea over Bewaar als plek verdwijnt van het scherm en verhuist naar die i.

Standen van de pagina: laden, fout en leeg blijven zoals nu ("Je plekken worden gelezen.", de foutkaart met Opnieuw, "Nog geen plekken."). Een kapotte route valt al weg bij het lezen.

Wissen van een plek noemt het aantal routes al (`wipeQuestion`); dat blijft.

## Stuk 2. Een plek met bewaarde routes voorstellen

Wat er al is: `placeAdvice` geeft bij regel 0 een `drive`-advies met `spot.placeId` als `suggestPlace` een eigen plek vindt, en de regel "Rijden waard: {plek}, {N} minuten rijden." Wat ontbreekt: `usePlaceAdvice` geeft nu `routes: []` mee, dus een eigen plek wordt nooit gevonden, en het advies weet niet welke route erbij hoort.

Engine (klein): `PlaceAdviceSpot` krijgt `routeId` (de beste route van `suggestPlace`), en `usePlaceAdvice` leest de bewaarde routes uit `storage/places.ts` (met tijdsgrens). Geen nieuwe regel, geen nieuw recht om te plannen.

Scherm, van boven naar beneden onder de hartkaart, in de bestaande plek van `PlaceAdviceLine`:

- De hoofdzin blijft: "Rijden waard: {plek}, {N} minuten rijden." (bestaande woorden). Bij een heuvel dichterbij: "Een heuvel dichterbij: {plek}, {N} minuten lopen."
- Nieuw, alleen als de plek een eigen route heeft: één tikrij van 56 px hoog. Links het lijnvormpje (zelfde SVG als op Je plekken, 56 bij 44 px), rechts de getallen "8,1 km, 240 hoogtemeters" (`sessionRouteFacts`) en rechts een chevron (`verder`). Geen mint; de rij is gedempt gestyled als de andere tekstrijen. Toegankelijke naam: "Toon je route bij {plek}".
- Eronder blijft het gemis (gedempt) en de i. De uitleg achter de i is de zin van `rankSavedRoutes`: "Past: 8,1 km en 240 hoogtemeters. Je liep hem 3 keer."

Na een tik:

- De kaart in de Briefing toont de bewaarde route meteen (de vorm van `SavedRouteBlock`: kaart, stijlnaam, getallen). Geen zoektocht, geen netwerk nodig voor de lijn zelf.
- Start bij staat op Andere plek met de naam van de plek (bestaande chiptoestand). Het weer-vak volgt de bestaande regel: verder dan 10 km van Thuis toont het weer bij die plek.
- De hoofdknop onderaan is de bestaande "Route naar Garmin Connect" en stuurt deze route. Voor een training na vandaag geldt de bestaande verzendregel; de tekst uit het onderzoek (`Garmin koers vooraf klaarzetten.md`, hoofdstuk 4: opslaan als koers, laten synchroniseren, op het horloge onder Koersen controleren) hoort daar als gedempte regel, als hij er nog niet staat.
- De tik kiest alleen om te zien. Wil je hem houden, dan is er de bestaande tekstknop "Bewaar voor deze training". Die voegt dan geen nieuwe route toe maar de training aan `chosenFor` van de bestaande (stuk 1). Een andere keuze (Andere route, Annuleren) brengt de gewone lus terug. Er is geen Akkoord, want de planning verandert niet.

Standen:

- Laden: de zin en de rij hebben een vaste hoogte; de rij komt erbij zodra plekken en routes gelezen zijn, zonder dat de kaart verspringt. Na 1 seconde komt hij niet meer.
- Leeg (plek zonder passende route) of lezen mislukt: geen rij, het advies staat er zoals nu.
- Kaarttegels ontbreken: de lijn staat er zonder ondergrond (bestaand gedrag van `RouteMap`).

Bewust niet: geen tweede voorstel, geen automatisch kiezen, geen reistijd van de rit zelf buiten wat `placeAdvice` al rekent, geen route kiezen uit een lijst in de Briefing (bij meer routes staat de beste bovenaan; de rest ziet je op Je plekken).

## Stuk 3. Nieuwe plek vooraf (tweede deel)

Markering: dit deel wacht tot de andere bouwer klaar is met `RouteMap.tsx`, `routeMapView.ts` en `aerialImagery.ts`. Het ontwerp raakt die bestanden niet aan en hoeft er maar één ding van: `RouteMap` moet zonder lussen kunnen draaien met één pin en een tik-op-de-kaart. De tik-op-de-kaart bestaat al (`onMapTap`); wat nodig is, is een stand "alleen pin" (geen keuze van lus, geen Start hier, geen Garmin). Als dat niet past bij wat de kaartbouwer maakt, is de uitwijk een dunne `PlacePickMap` die dezelfde kaartfuncties aanroept.

Bereikbaar met één tik: op Je plekken, de enige mint-knop van het scherm: "Nieuwe plek" (`SecondaryButton`, 2 woorden). Het opent een scherm (blad: `useSheetClose`, `SheetGrip`) met van boven naar beneden:

- `SheetHeader`: eyebrow "Je plekken", titel "Nieuwe plek".
- Een zoekveld, placeholder "Plaatsnaam". De bestaande zoekdienst (`searchPlaces`), hoogstens 5 treffers als rijen onder het veld (naam, regio), over de kaart heen.
- De kaart, de rest van de hoogte. Hij opent bij Thuis, anders bij het beeld van de laatste kaart. Er wordt geen locatietoestemming gevraagd. De luchtfoto-schakelaar van de kaart blijft beschikbaar, handig om een parkeerplaats te zien.
- Een korte regel op de kaart: "Tik waar je begint." (4 woorden)
- Een treffer kiezen verplaatst de kaart naar die plaats en zet de pin op het midden. Tikken op de kaart verplaatst de pin. De pin is de ring van het startpunt zoals de kaart hem al tekent (geen nieuw teken, geen kleur).
- Onder de kaart een naamveld, vooraf ingevuld met de plaatsnaam (leeg als je alleen tikte; placeholder "Naam"), en `PrimaryButton` "Bewaar plek" (2 woorden). Mint staat hier alleen op deze knop.

Opslag: `savePlace` met `source` `'search'` als de pin op de treffer staat, `'map'` als je hem verplaatste. Geen kenmerken bij het maken; dat is een tik die niemand mist.

Uitkomst: het blad sluit, op Je plekken staat "Bewaard: {naam}." en de plek staat in de lijst met "Nog geen routes". Een route komt er later bij via stuk 1 of het voorstel uit stuk 2: kies in de Briefing de plek, zoek de lus, bewaar.

Standen:

- Zoeken laden: "Zoeken naar {naam}", grens 8 seconden. Leeg: "Geen plaats gevonden met die naam. Probeer een grotere plaats in de buurt." Fout of geen netwerk: "Geen netwerk, dus geen kaart. Probeer het straks nog eens." (de bestaande regel zonder netwerk blijft leidend als die er is.)
- Pin binnen 300 m van een bestaande plek: onder de kaart "Hier ligt al {naam}." in plaats van de knop, tot je de pin verplaatst. Dit voorkomt twee plekken waar `nearestPlace` niet kan kiezen.
- Opslaan mislukt: "Bewaren lukte niet. Je plek staat er nog niet." (amber) en de pin blijft staan.
- Geen pin of geen naam: de knop is uitgegrijsd.

Bewust niet: geen kenmerken kiezen, geen gids-keuzes, geen routes vooraf kiezen op dit scherm, geen locatietoestemming, geen "Andere plek" in de Briefing aanpassen (dat blad werkt al en blijft apart).

## Wat dit samen bewust niet doet

Geen vrij tekenen, geen eigen tab, geen kaart op Vandaag, geen route hernoemen, geen Garmin vanuit Je plekken, geen nieuwe kleur of token, geen voorstel buiten de Briefing. Een plek of route verandert nooit vanzelf een training of een doel.

## Bouwvolgorde en risico

- Eerst stuk 1 (opslag en Briefing, `sameRoute`, instelling), dan stuk 2 (hook en rij). Beide met Warden en Lookout, omdat er een engine-functie en opslag bij komen. `planGolden.test.ts` beweegt niet.
- Stuk 3 pas na de kaartbouwer. Lookout op 360 en 390 px, het zoekveld met toetsenbord erbij.
- Controles: `kaart:vergelijk` met elk verschil verklaard, `sheetDrag.scan.test.ts` groen.

## Vragen aan de eigenaar

1. Mag de bestaande tik "Bewaar voor deze training" de route stilletjes ook bij de plek zetten, met de uitkomst in één regel en een uit-schakelaar op Je plekken? Advies: ja. Zonder antwoord bouw ik dit zo.
2. Wat doet een tik op de rij met je route onder "Rijden waard"? Advies: alleen de route tonen op de kaart; bewaren blijft jouw eigen tik op "Bewaar voor deze training". Het alternatief is dat de tik hem meteen kiest en bewaart voor deze training. Zonder antwoord geldt het advies.
3. Bij Nieuwe plek: wachten met bouwen tot de kaartbouwer klaar is, en geen kenmerken (Heuvel, Trap en zo) bij het maken vragen? Advies: ja op allebei. Zonder antwoord blijft stuk 3 liggen.
