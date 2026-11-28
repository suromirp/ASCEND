# Ontwerp: advies eerst in Briefing en routeblad

Cartographer, 28 november. Hoort bij I-173 (de plekregel) en I-174 (advies eerst), en bij I-175 (de Veldtest). Alleen een voorstel; er verandert niets in `src/`. Bouwt voort op `docs/visie/Ontwerp route per training.md`, `docs/visie/Plek route per training.md` en `docs/visie/Ontwerp Plekken en routes.md`. Het onderzoek `docs/onderzoek/Echte heuvels of thuis.md` was bij het schrijven nog niet aanwezig; de beslisregel hieronder is dus een voorlopige, en het ontwerp vraagt de engine alleen om een stand, een reden en een gemis.


## Bijgewerkt na de antwoorden van de eigenaar (28 november, avond)

- De Veldtest is afgewezen als omslachtig. I-175 is nu: de app één keer doorlopen op zijn echte telefoon met een kabel aan zijn computer, de coördinator kijkt mee. Waar hieronder Veldtest staat, lees: die doorloop. De standen voor een dienst die niet antwoordt blijven gelden.
- De routefunctie werkt wel en stelt meestal een goede lus voor. De ene keer dat hij hem echt wilde lopen was de lus niet logisch. De eerste stap is dus de kwaliteit van de lus, niet een kapotte functie.
- Namen Rondje en Heen en weer: akkoord. Groter en Start bij verhuizen naar Anders kiezen: akkoord.
- Hij heeft een loopband en een StairMaster.
- Rijadvies: bij de lange training mag de app zelf de rit adviseren. Bij korte heuveltrainingen adviseert de app dichtbij of binnen. Het onderzoek `docs/onderzoek/Echte heuvels of thuis.md` is er nu en geeft de beslisregel: rijden loont vanaf een training van drie keer de enkele rijtijd, korte herhalingen altijd thuis, en een buitenklok voor echte afdalingen naarmate de tocht nadert. Die regel vervangt de voorlopige hieronder.
- Een stuk heen en terug wordt gedempte tekst; amber blijft voor veiligheid en een niet gehaald doel (besluit coördinator met het advies).

## Aanleiding

De eigenaar (28 november): de app voelt als overload, "wat moet ik eigenlijk?". Bij een heuveltraining staan Heuvel, Loopband, StairMaster, Start bij, twee lussen, Groter en Andere lus naast elkaar. Echte heuvels zijn voor hem 40 minuten rijden heen en terug. Hij heeft de routefunctie nog nooit echt live gebruikt: elke keer was er iets mis. De tweede lus heeft hij nooit gekozen en de namen Simpel en Avontuurlijk zijn hem onduidelijk. Richting bevestigd: de app kiest zelf, zegt het in één regel, en hij wijkt af via één ingang.

## Voorop: eerst werkt het één keer echt

Dit ontwerp is pas iets waard als de route op zijn telefoon een keer van begin tot eind werkt. Bouwstap 1 is daarom geen ontwerp maar de Veldtest (I-175): echte aanroepen op de telefoon, een uitslag per onderdeel (plek, heuvels en paden, hoogte, routeplanner, kaarttegels, versturen naar Garmin Connect) en een verslag dat hij kan kopiëren. Wat daar mis blijkt te gaan wordt eerst gerepareerd. Opruimen en de nieuwe indeling komen daarna. Reden: een mooi advies bovenop een zoektocht die faalt is erger dan de overload van nu.

## Wat er nu is (uit de code gelezen, niet op een scherm gezien)

- Briefing bij een heuveltraining: ongeveer 15 tikdoelen. Terug, de i, het stappenprofiel, Waar train je? (3 chips), Start bij (3 chips), de kaart, Groter, Kies bij de andere lus, Andere lus, Bewaar bij deze training en de hoofdknop. Van deze 15 horen er 12 bij plek en route.
- Routeblad (Groter): 13 delen onder elkaar, 17 tot 20 tikdoelen, tot 4 amberregels. Twee ingangen voor "deze lus past niet": Hoogtemeters halen of Afstand houden, en Andere lus met Bijsturen.
- Alle keuzes staan even zwaar naast elkaar; niets zegt wat de app zelf zou kiezen.

## Namen: Rondje en Heen en weer

De namen Simpel en Avontuurlijk zeggen niet wat je loopt. De oorspronkelijke bedoeling was: een heel rondje, of een paar keer heen en weer over hetzelfde stuk. Voorstel:

- Rondje (nu Avontuurlijk): één lus die je rondloopt, begin en eind op dezelfde plek, langs verschillende hellingen en paden.
- Heen en weer (nu Simpel): hetzelfde stuk een paar keer op en neer, bijvoorbeeld 6 keer dezelfde helling. De titel noemt het aantal: "Heen en weer, 6 keer op en neer".

Het is alleen een weergavenaam. De waarden `simple` en `adventure` in de opgeslagen route (`PlannedSession.route`, de instelling Soort lus) blijven staan: geen migratie, oude back-ups blijven importeerbaar. De namen veranderen op één plek (`STYLE_NAME` en `STYLE_LINE`) en in de uitleg van de instelling Soort lus (`settingsDefs/vandaag.ts`, `uitleg/`). De tekst "Simpel gaat altijd over hetzelfde pad terug" wordt "Heen en weer loopt over hetzelfde pad terug".

### Welke vorm kiest de app bij welke training

De app toont één lus. De andere vorm zit achter Anders kiezen. De keuze volgt de soort training, uit gegevens die er al zijn (de sjabloon-id en het doel van de lus, `RouteTarget`):

- Heuvelherhalingen en heuvelintervallen (`tpl_hill_intervals`, `tpl_hills_descent`, `walking_hill_repeats`), of een doel van minstens `MIN_ASCENT_TARGET_M` met herhalingen: Heen en weer. Het doel is dezelfde helling vaak op en neer, en een rondje geeft verspreide hoogte in plaats van herhaling.
- Lange duurloop, lange wandeling, rugzakwandeling en bergtocht (`tpl_long_run`, `tpl_ruck_walk`, `tpl_mountain_hike`): Rondje. Je wilt tijd op de been zonder dat je halverwege omkeert.
- Alles anders (rustige duurloop, fartlek, herstelloop): Rondje.
- Valt de gekozen vorm weg (geen helling gevonden, of de lus mist het doel duidelijk, `missScore`), dan toont de app de andere vorm en zegt dat in de regel: "Heen en weer lukte niet, dit is een Rondje." Nooit stil.

Instelbaar: de bestaande instelling Soort lus houdt haar werking. Haar advies wordt "Naar de training" (de regel hierboven); de twee andere keuzes heten Rondje en Heen en weer. De bouwer controleert de huidige waarden in `settingsDefs/vandaag.ts` en laat de waarden zelf ongemoeid.

## Deel A. De plekregel (I-173)

### Wat de engine levert

Een pure functie (voorstel `engine/placeAdvice.ts#placeAdvice`), zonder React en zonder netwerk, twee keer dezelfde invoer geeft twee keer hetzelfde. De uitkomst:

- `stand`: `drive` (rijden waard), `here` (doe het hier) of `inside` (binnen).
- `reden`: één korte zin in woorden met de beslissende getallen, al opgemaakt.
- `gemis`: wat je laat liggen met deze keuze, één zin, of niets.
- Alleen bij `drive` ook `waar`: de naam van de plek en de rijtijd.
- Of geen advies, met de oorzaak (`terrain`, `routes`, `height`): als de dienst niet antwoordde, zegt de engine niets over heuvels. Zie Standen.

De regel zelf maakt een tekstfunctie in dezelfde module (zoals `routeSheet.ts`). De component rendert alleen.

### De voorlopige beslisregel (het onderzoek vervangt dit)

De invoer is al aanwezig: de lus buiten (`pickedOutcome`), de gevraagde hoogtemeters (`askedAscent`), de plekken uit de gids en je bewaarde plekken (`suggestPlace` in `engine/places.ts`, `TRAINING_SPOTS`), de rijtijd (`driveMinutes`, instelling Rijtijd naar heuvels) en de rol van de manieren (`PRIMARY`, `EQUIVALENT`, `FALLBACK` in `data/modalities.ts`).

- Haalt de lus vanaf je start minstens `SHORT_ASCENT` (75 procent) van de hoogtemeters, of vraagt de training er geen: `here`.
- Anders, en er ligt een echte helling of bewaarde plek binnen de rijtijd en het loont (de drempel komt uit het onderzoek): `drive`. Trappen tellen niet als rijden waard.
- Anders: `inside`, met de manier met de rol `EQUIVALENT` (loopband op helling) vóór `FALLBACK` (StairMaster). Het gemis komt uit `data/placeBrief.ts` per manier, een nieuw veld `miss` van één zin.
- De rijtijd gaat altijd vanaf het gekozen startpunt, nooit vanaf een stil aangenomen Thuis. Is het startpunt nog niet bekend (plek lezen, of de vraag), dan is er geen advies.

### Waar de regel staat

In de Briefing, op de plek van de rij Waar train je? en de rij Start bij, direct onder de hartkaart. Alleen bij een training waar een plek of route bij hoort. Van boven naar beneden:

- De hoofdzin: tekst van 16 px in `--color-ink`, hoogstens ongeveer 60 tekens per regel, hoogstens twee regels. Rechts de `InfoButton` (44 px).
- Eronder, gedempt (`--color-ink-dim`, 14 px): het gemis, alleen bij `drive` en `inside`.
- De i opent een blad "Waarom dit advies" (`useSheetClose`, `ref={sheetRef}`, `SheetGrip`, `data-sheet-from`): de reden met de getallen en hun uitleg, hoogstens ongeveer 40 woorden, en een tekstlink naar de instelling Rijtijd naar heuvels met de huidige waarde.
- Geen eigen kleur. Amber alleen als het doel niet gehaald wordt of het om veiligheid gaat (zie Deel B).

Gekozen manier of plek door jou: staat er een eigen keuze (de bewaarde Waar train je?), dan begint de regel met "Je koos zelf:" en volgt het advies niet meer. Staat er een bewaarde route bij deze training, dan staat de bestaande regel "Je route staat klaar" op die plek.

### Twee voorbeeldzinnen per stand

Verzonnen namen: Heuveltop Zandrug (een heuvel), Duinrand (een helling dichtbij).

Rijden waard:
- "Rijd naar Heuveltop Zandrug, 20 minuten. Daar haal je 280 van je 300 hoogtemeters, hier 40." Gemis: "Het kost je 40 minuten rijden heen en terug."
- "Het loont om te rijden: 8 keer op en neer bij Heuveltop Zandrug." Gemis: "Je rijdt 20 minuten heen en 20 terug, een schatting hemelsbreed."

Doe het hier:
- "Doe het hier: Heen en weer over de helling bij Duinrand, 6 keer op en neer, 5 minuten lopen vanaf je plek." Geen gemis.
- "Doe het hier: een Rondje van 9,8 km met 210 hoogtemeters, vanaf je plek."

Binnen:
- "Doe het binnen: loopband op helling. Buiten haal je hier 40 van je 300 hoogtemeters." Gemis: "Je mist de ondergrond en de afdaling."
- "Doe het binnen: StairMaster. Binnen 30 minuten rijden ligt geen heuvel." Gemis: "Het telt als wandelen, niet als hardlopen."

Elk getal heeft zijn uitleg in het blad achter de i, in de stem van het besluit `2026-11-09-stem-van-ascend.md`: het droge feit eerst, geen verwijt, geen gedachtestreepjes.

### Instelbaar

- Bestaat al: Rijtijd naar heuvels (Niet rijden, 15, 30 advies, 45, Geen grens), Wat gaat voor in een lus, Soort lus, Startpunt van je lus, Langer voor hoogte.
- Nieuw: Advies eerst (zie Deel B).
- Nieuw: Binnen kiest ASCEND, met Loopband op helling (advies) en StairMaster, voor wie maar een van de twee heeft. Eén zin uitleg.
- Komt erbij zodra het onderzoek een drempel noemt: Rijden loont vanaf, met het advies uit het onderzoek.

### Standen van de regel

- Laden: de regel staat er meteen met "Een lus zoeken vanaf je plek." op een vaste hoogte van twee regels, zodat niets verspringt als het advies er is. Het advies wacht op de zoektocht, want `here` of `drive` hangt af van wat de lus buiten haalt.
- Leeg: geen training met plek of route, geen regel.
- Fout of geen advies te berekenen: de regel ontbreekt en de Briefing valt terug op de stand Alle keuzes (zoals nu). Nooit een leeg scherm.
- Zonder netwerk en tijdgrens: zie Deel B.

### Wat de regel bewust niet doet

Hij verplaatst geen training naar een andere dag omdat de rit een halve dag kost. Dat is een voorstel met Akkoord van de planner, geen regel in de Briefing. Hij rekent geen echte reistijd, en kiest niet op weer. Hij bewaart niets en stuurt niets naar het horloge zonder je tik.

## Deel B. Advies eerst in Briefing en routeblad (I-174)

### De Briefing standaard

Van boven naar beneden, voor een heuveltraining met een route:

- De lucht, de kop en de hartkaart: ongewijzigd.
- De plekregel met de i (Deel A). Daarmee vervalt de rij Waar train je? en de rij Start bij; waar de lus begint staat in de regel, met naam ("vanaf je plek", "bij Thuis", "bij Heuveltop Zandrug").
- De stille kaart met één lus (`RouteMap` met `onOpen`, `BRIEFING_MAP_HEIGHT`). Een tik opent Groter. Bij `inside` staat de bestaande kaart van de manier (`MapPlace`) in plaats van de lus.
- Eén rij tekstknoppen: Anders kiezen (`TextButton`, gedempt, `data-sheet-from`) en, als er een geplande training is en een lus gekozen, Bewaar bij deze training.
- De rijen Weer, horloge en eten, de stopregels en de stand: ongewijzigd.
- De vaste hoofdknop onderaan, de enige mint knop: Naar Garmin Connect, of GPX downloaden zonder koppeling, of Gedaan zoals nu (`footerKind`).

Wat vervalt van de hoofdpagina: de chips Waar train je?, de chips Start bij, de regel van de gekozen lus met zijn kop, de knop Groter, de regel van de andere lus met Kies, en Andere lus.

### Het blad Anders kiezen

Eén blad (`useSheetClose`, `ref={sheetRef}`, `SheetGrip`, `SheetHeader` met de naam van de training en titel "Anders kiezen"). Rijen in vaste volgorde; een rij die niet past bij de training of de stand staat er niet. Een tik past meteen toe, het blad blijft open en de Briefing erachter volgt; sluiten gaat met de greep of het kruisje.

1. Waar train je?: de manieren als rijen met een vinkje bij de gekozen, het woord Advies bij de geadviseerde, en per rij één regel (rol en gemis). Alleen als de training meer dan één manier heeft. Een tik slaat jouw keuze op voor deze training, zoals nu.
2. Start bij, alleen buiten: Waar je nu bent, Thuis (alleen als die er is), Andere plek (opent het bestaande blad `NewPlaceSheet`), en bij een advies `drive` de plek uit de gids als eigen rij met naam en rijtijd. Vaste namen op een vaste plek (besluit 14 november).
3. Rondje of Heen en weer: de twee lussen als rijen (`LoopRow`), de gekozen met vinkje, elk met zijn feiten.
4. Hoogtemeters halen of Afstand houden (`RouteLoopChoice`), alleen als de twee verschillen, met het label Advies.
5. Buiten plus een trap of de loopband (`RouteOutdoorPlus`), alleen als de lus buiten tekortschiet en er geen eigen stand van is.
6. Andere lus (opent het bestaande blad `OtherLoopSheet`, negen keuzes).
7. Bijsturen (Andere kant op, Langer, Korter, Terug naar het voorstel) en Per stuk (de bestaande ingeklapte regel, waar de eigenaar om vroeg).
8. Versturen: GPX downloaden als tekstknop, alleen als er een koppeling is (anders is GPX de hoofdknop).
9. Onderaan: Terug naar het advies (alleen als je afwijkt; wist je eigen keuze van Waar train je?) en daaronder wat er op de kaart lag (`foundLines`, `mapLine`) in gedempte tekst.

Daarmee zijn er twee ingangen voor "deze lus past niet" gebundeld in één blad, in een vaste volgorde van groot naar klein: eerst waar, dan welke vorm, dan hoe lang, dan fijn bijsturen.

### Amberregels

Amber blijft voor veiligheid en voor een niet gehaald doel, en nooit weggestopt.

- Een stuk langs een grote weg (`BIG_ROAD_LEAD`) staat altijd op de hoofdpagina in amber, onder de plekregel, volledig.
- Een lus die het doel niet haalt (te kort, of de hoogtemeters niet gehaald, `notice`) staat in amber op de hoofdpagina. Zegt de plekregel dat al (bij `drive` en `inside` is dat de reden), dan staat het er niet nog eens.
- Hoogstens twee amberregels op de hoofdpagina, tegen vier nu.
- Een stuk heen en terug (`deadEndLine`) en een wandeling die langer duurt dan de training (`LONGER_WALK_LEAD`) worden gedempte tekst in het blad achter de rij van de lus. Dit is een keuze die de eigenaar moet bevestigen (vraag 4).
- De melding over wat de kaart wel en niet had ("Geen heuvels binnen 3 km") blijft inhoudelijk gelijk (besluit 11 november) en staat achter de i van de plekregel.

### Bewaar bij deze training

Blijft één tikdoel naast Anders kiezen, alleen zichtbaar als er een geplande training is en een lus. Geen automatisch bewaren (besluit 24 november): hij kiest. Bij een bewaarde route toont de Briefing de bestaande rij "Je route" en het advies zwijgt. Bij `inside` is er niets om te bewaren.

### Garmin en GPX

De hoofdknop en de GPX-tekstknop gedragen zich als nu (`ChosenLoop`, `routeSend`). In de Briefing staat de hoofdknop vast onderaan; GPX als tweede weg staat in Anders kiezen. Bij `drive` begint het bestand bij de plek, niet bij je deur; de plekregel zegt dat al.

### De eerste vraag (RouteFirstQuestion)

Blijft ongewijzigd, ook de tekst over wat de deur uitgaat. Zonder toestemming kan er niets gezocht worden. De plekregel staat dan niet (geen advies zonder lus); op de plek van de kaart staat de vraag, met Liever niet. Kiest hij een gids-heuvel bij `drive`, dan gaat het punt van die openbare plek naar dezelfde diensten; een zin in de eerste vraag en de uitleg bij Route voorstellen zegt dat.

### Het routeblad (Groter) in advies eerst

Titel Route. Van boven naar beneden: de plekregel, de kaart op volle hoogte met `RouteInfo`, de hoofdknop (Naar Garmin Connect of GPX downloaden), de tekstknop GPX downloaden bij een koppeling, Anders kiezen (hetzelfde blad), de bronvermelding en de licentielink. Weg uit het blad: de rijen met lussen, Hoogtemeters of Afstand, Buiten plus, Bijsturen en Andere lus; die staan in Anders kiezen. De delen komen uit `routeSheetParts` met een stand Advies eerst.

### Standen: een dienst antwoordt niet

Principe: het advies zegt nooit iets wat het niet kon lezen, en elke stand heeft een zichtbare uitkomst en een tijdgrens (de bestaande). De Veldtest (I-175) toont dezelfde diensten per onderdeel; de standen hieronder zijn de lezing in de Briefing van dezelfde uitslagen.

- Zoeken: de balk `RouteSearching` met zijn tijdgrens, de plekregel op vaste hoogte met "Een lus zoeken vanaf je plek." Anders kiezen staat aan, zodat een andere manier of plek een nieuwe zoektocht begint.
- Offline: de bestaande regel "Je hebt geen verbinding. Zonder netwerk is er geen route." met Opnieuw zoeken en Anders kiezen. Eronder gedempt: "Binnen kan wel zonder netwerk." Geen stille omschakeling naar binnen.
- Tijdgrens (routeplanner, heuvels en paden of lussen): de regel uit `searchFailLine` met Opnieuw zoeken en Anders kiezen, dat de rij Andere plek bevat. Geen advies `here`.
- Heuvels en paden (OpenStreetMap) ontbreken: de bestaande amberregel met Opnieuw proberen op de plek van de plekregel. Geen advies, want zonder kaart is "doe het hier" niet te zeggen. De lus eronder is blind gekozen en de tekst noemt geen steilste helling.
- Hoogte (Open-Meteo) ontbreekt: het advies noemt geen hoogtemeters van de lus ("Hoogte van de lus onbekend") en kiest geen `drive` op grond ervan. Anders kiezen blijft.
- Kaarttegels ontbreken: de bestaande regel dat de telefoon de kaart niet kan tekenen; het advies en de hoofdknop werken zonder tegels, de lus staat als tekst.
- Plek bepalen lukt niet: de bestaande vraag (Opnieuw, en de chips Thuis en Andere plek erboven). In deze stand staat de plekregel niet en komen de chips Start bij terug op de hoofdpagina, want de vraag gaat over het startpunt. Nooit een stille terugval op Thuis.
- Geen enkele lus: de lussen als tekst met reden, Opnieuw zoeken en Anders kiezen; staat er een spot in de gids, dan `drive`, anders `inside`.

## Tikdoelen, voor en na

- Briefing, heuveltraining: nu 15 (12 voor plek en route). Straks 8 met Bewaar, 7 zonder: Terug, de i bij de training, het stappenprofiel, de i van de plekregel, de kaart, Anders kiezen, Bewaar en de hoofdknop. Voor plek en route 5.
- Routeblad: nu 17 tot 20. Straks 6: sluiten, de kaart, de hoofdknop, GPX downloaden, Anders kiezen en de licentielink; 7 met Opnieuw proberen als de kaart ontbrak.
- Anders kiezen heeft zijn eigen tikdoelen, maar ze staan op een eigen blad in vaste volgorde en je opent ze alleen als je wilt afwijken.

## Besluiten die ik raak

- `2026-11-14-geen-stille-thuis.md`: blijft binnen. Stand `ask` blijft met Opnieuw, Thuis en Andere plek; de chips houden vaste namen op een vaste plek (nu in het blad). Het advies kiest nooit Thuis als terugval: het startpunt staat altijd met naam in de regel, en een gids-heuvel is een zichtbare keuze, geen terugval. Eén nuance: de Warden-eis dat Start bij als chips in elke stand staat wordt "waar de lus begint staat in elke stand", met de chips alleen in `ask`. Geen nieuw besluit nodig, wel een regel in het nieuwe besluit hieronder.
- `2026-11-12-route-blok.md`: vraagt een nieuw besluit. Het zegt dat het Route-blok drie dingen heeft: Start bij met chips, een stille kaart en de regel met de gekozen lus en Groter, en dat "de knop Groter naast de lus blijft". Dat verandert: Start bij verhuist naar Anders kiezen, de regel wordt de plekregel en de knop Groter vervalt (de kaart zelf opent Groter).
- `2026-11-24-route-per-training.md`: blijft binnen. De rijtijd is al een instelling met advies 30. Bewaren blijft een tik van de eigenaar, en een bewaarde route wint van het advies. Het advies plant niets om.
- `2026-11-11-route-verfijnen.md`: blijft binnen. De grenzen (10 procent, 75 procent, 50 m) en de tekst van de meldingen blijven; alleen de plaats van de melding verandert. Wel het nieuwe besluit noemen dat de melding verhuist.
- `docs/visie/Ontwerp route per training.md`: de keuze Hoogtemeters halen of Afstand houden zit nu in Anders kiezen, en Buiten plus een trap wordt deels een stand van het advies. Het is een ontwerp, geen besluit; het nieuwe besluit zegt dat dit het vervangt.
- `Plek route per training.md`: blijft binnen (Trainingsplekken als tik, geen blind gekozen heuvel).
- `Ontwerp Plekken en routes.md`: de voorgestelde plek (`suggestPlace`, de chip en de regel "Heuveltop haalt 240 van je 250...") valt samen met stand `drive`. De plekregel hergebruikt `suggestPlace` voor bewaarde plekken en voegt gids-plekken toe. Er komt geen tweede regel of chip; één plek voor dit voorstel. Nieuw besluit regelt dat.
- `2026-11-09-stem-van-ascend.md`: blijft binnen (reden achter de i, uitkomst op het scherm, droog feit eerst).

### Tekst van het voorgestelde nieuwe besluit

"Advies eerst in Briefing en routeblad. Bij een training met een plek of route toont de Briefing één plekregel in drie standen (rijden waard, doe het hier, binnen) uit de engine, met de kaart, één hoofdknop en één tekstknop Anders kiezen. De rijen Waar train je?, Start bij, de lussen, Hoogtemeters of Afstand, Andere lus en Bijsturen staan in het blad Anders kiezen, in die volgorde. Start bij staat nog als chips in de vraag bij een mislukte plek. De knop Groter naast de lus vervalt; de kaart opent Groter. Amber blijft voor veiligheid en een niet gehaald doel. De lussen heten Rondje en Heen en weer; de opgeslagen waarden blijven. De app plant niets om: een training verplaatsen omdat de rit lang duurt is een voorstel met Akkoord. Instelbaar via Advies eerst. Terugdraaien: de instelling op Alle keuzes zet de oude indeling terug."

## Instellingen

- Advies eerst (nieuw): Advies eerst (advies) of Alle keuzes. Eén zin: "De Briefing zegt zelf wat je vandaag doet; Alle keuzes laat alles zien zoals voorheen." Groep Vandaag en meldingen, `settingsDefs/vandaag.ts`, `settingsSummary.ts`, uitleg in `settingsDefs/uitleg/vandaag.ts`, bij Route voorstellen (`showWhen`). De foto `instellingen-foto.json` wordt bewust vernieuwd.
- Binnen kiest ASCEND (nieuw): Loopband op helling (advies) of StairMaster.
- Bestaand en hergebruikt: Rijtijd naar heuvels, Soort lus (nieuwe namen), Wat gaat voor in een lus, Startpunt van je lus, Langer voor hoogte, Route voorstellen.
- Later, volgens het onderzoek: Rijden loont vanaf.

## Bouwvolgorde

De eigenaar vroeg dat de eerste stap de functie één keer echt laat werken. Daarom gaat de kleinste stap niet voorop maar staat de voorwaarde eerst.

1. Veldtest en werkend maken (I-175). Echte aanroepen op de telefoon met uitslag per onderdeel en een kopieerbaar verslag; wat daaruit stuk blijkt wordt gerepareerd tot één echte route van plek tot Garmin Connect lukt. Geen nieuwe indeling. Bestanden: een nieuw scherm of blad voor de Veldtest, de adapters in `src/integrations/` en `src/storage/routeProposal.ts`, `src/components/useRouteSearch.ts` naargelang wat stuk blijkt. Poort: engine, opslag en UI, dus Warden en Lookout.
2. Namen en het blad met de plekregel als losse tekst. Rondje en Heen en weer in `STYLE_NAME`, `STYLE_LINE`, `engine/routeOtherLoop.ts`, `engine/routePlanner.ts` (de titels), `settingsDefs/vandaag.ts`; de keuze van de vorm per soort training in `engine/routeTarget.ts`. Klein, geen opgeslagen vorm, `planGolden.test.ts` beweegt niet.
3. De plekregel (I-173). `engine/placeAdvice.ts` met test, het veld `miss` in `data/placeBrief.ts`, `engine/places.ts#suggestPlace` hergebruiken, de component in `TrainingBriefing.tsx` en het blad Waarom dit advies; de instelling Binnen kiest ASCEND. De regel staat nog naast de huidige chips.
4. Advies eerst (I-174). Het blad Anders kiezen (nieuw in `components/`), `TrainingBriefing.tsx` (`LoopPlace`, `placeRow`), `RoutePanel.tsx` met `engine/routeSheet.ts#routeSheetParts` in de nieuwe stand, `RouteClimbRows.tsx`, `RouteAdjust.tsx`, `OtherLoop.tsx` verhuisd, de instelling Advies eerst en het nieuwe besluit. `kaart:vergelijk` met elk verschil verklaard, Lookout op 360 en 390 px.

## Bewust niet

Geen nieuwe kleur of token. Geen echte reistijd of routeplanner voor de auto. Geen advies op weer. Geen stille omschakeling naar binnen. Geen automatische keuze van een route voor een training. Geen verhuizing van een training omdat de rit lang duurt zonder voorstel en Akkoord. Geen nieuwe bewaarde vorm. Geen uitklapblokjes behalve Per stuk.

## Niet gezien

Niets hiervan is op een scherm gezien. Het onderzoek over echte heuvels was er nog niet; de drempel voor rijden waard is dus open. De huidige waarden van de instelling Soort lus en de exacte hoogte van de plekregel op 360 px moeten bij het bouwen gemeten worden.

## Samenvatting

De Briefing krijgt één plekregel in drie standen (rijden waard, doe het hier, binnen), de kaart met één lus, één hoofdknop en één tekstknop Anders kiezen. Alle andere keuzes staan in dat blad, in een vaste volgorde. De lussen heten Rondje en Heen en weer; de app kiest Heen en weer bij heuvelherhalingen en Rondje bij lange duurtrainingen. Tikdoelen: Briefing 15 naar 8, routeblad 17 tot 20 naar 6. De eerste bouwstap is de Veldtest, zodat de functie echt werkt.

## Vragen voor de eigenaar

1. Mogen de namen Rondje en Heen en weer, met Heen en weer voor heuvelherhalingen en Rondje voor de rest? Advies: ja. Zonder antwoord blijven Simpel en Avontuurlijk.
2. Mag de plekregel zeggen "Rijd naar ..." zonder dat jij erom vraagt, op grond van de rijtijd die je instelde (nu 30 minuten, hemelsbreed geschat)? Advies: ja. Zonder antwoord geldt de bestaande instelling.
3. Wat is voor jou rijden waard: hoeveel meer hoogtemeters moet het opleveren voor 40 minuten rijden heen en terug? Advies: wacht op het onderzoek; zonder antwoord stelt het advies alleen een rit voor als de lus hier minder dan 75 procent haalt.
4. Mag een stuk heen en terug en een wandeling die langer duurt dan de training uit het amber naar gedempte tekst in het blad? Veiligheid (grote weg) en een niet gehaald doel blijven amber. Advies: ja.
5. Heb je thuis zowel een loopband als een StairMaster? Dan kiest het advies de loopband op helling (het dichtst bij hardlopen) en de StairMaster alleen als dat in Binnen kiest ASCEND staat. Klopt dat?
6. Mag de knop Groter naast de lus vervallen, omdat een tik op de kaart al Groter opent?
