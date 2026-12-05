# Krachtblok samenstellen: ontwerp en bouwplan

Datum: 5 december 2026, vierde versie. Rol: Cartographer. Status: voorstel, er is niets gebouwd en niets in de repo gewijzigd.

Achter elke bewering staat hoe zeker ik ben: (zeker) is in de code of een besluit gelezen of in een proef gedraaid, (waarschijnlijk) is afgeleid uit wat gelezen is of uit één goede bron, (gok) is een praktijkregel of aanname die de bouwer eerst controleert of die met echte logs nagespeeld moet worden.

Wat er vastligt na de antwoorden van de eigenaar op 5 december:

- Vier doelen. Alleen het aantal trainingen, geen weekdagen. De app mag trainingen zelf samenstellen. Herhalingen bewegen mee met het doel, als instelling. Bloklengte 4, 6 of 8 weken met 8 als advies. De namen "Sterk voor de berg" en "Je trainingen" blijven.
- Sterk voor de berg krijgt nieuwe waarden, met de romp als doelspier erbij (5.1).
- Nadruk in plaats van punten: plekken en drie niveaus per spiergroep (hoofdstuk 3).
- Je niveau: een vraag bij de start, en het groeit mee met wat je bereikt via een voorstel. De eigenaar vroeg op 5 december uitdrukkelijk of een niveau per spiergroep kan en hoe dat eruitziet. Het is uitgewerkt als de stand "Per onderdeel", bouwbaar: de motor rekent vanaf fase 4 per onderdeel, de schermen komen in de fase direct erna (4.7 en 4.8).
- Voor de mijlpaaltreden geldt man of vrouw, zonder derde keuze. De app hergebruikt de bestaande instelling Figuur en stelt geen nieuwe vraag, behalve als die instelling niets weet (4.4).
- Na een pauze geen lager niveau, wel een tijdelijke herstartregel als voorstel (hoofdstuk 8).
- Toestellen tellen niet voor de tilmijlpalen, wel voor volhouden en met een eigen zin over vooruitgang (4.4).
- De lichte week komt eerst alleen aan het blokeinde, met een maximum van 8 weken. De signalen zijn een later bouwmoment, na naspelen met echte logs (hoofdstuk 7).

Wat versie 4 verandert ten opzichte van versie 3: de mijlpaaltreden, de grenzen van het niveau, het aantal plekken en de woorden bij 6 tot 9 sets komen nu uit onderzoek in plaats van uit mijn hoofd; de romp, de herhalingen per doel en de omvallende tests zijn in de code nagelopen; er zijn drie fases bij (herstart na een pauze, signalen, Per onderdeel). Hoofdstuk 14 zegt per onderwerp wat nu onderbouwd is en wat gok blijft.

## 0. Waar dit op antwoordt

De eigenaar gaf op 4 en 5 december vier punten kritiek op het blad Krachtblok:

1. Je moet meerdere focusspieren kunnen hebben.
2. Trainingssoort en dagen los instellen slaat nergens op, het moet één keuze zijn.
3. De doelen Uiterlijk en Kracht zijn niet duidelijk en niet in gymtaal.
4. Het moet professioneler: een echt scherm met losse schermen achter elkaar, dat een blok maakt dat echt goed werkt.

Het antwoord in één alinea: het Krachtblok krijgt een eigen pagina met vijf schermen achter elkaar (doel, dagen en trainingen, tijd en lengte, nadruk, overzicht). Het doel bepaalt sets per spier per week, de herhalingen en welke trainingen je krijgt, ook als Forge op Vast staat. Nadruk leg je met een paar plekken: elke spiergroep staat op Meer, Normaal of Onderhouden en je ziet per groep in gymtaal wat dat oplevert. Je niveau komt uit een vraag bij de start en groeit mee met wat je tilt, altijd via een voorstel. Aan het eind van een blok van 6 of 8 weken stelt de app een lichte week voor, en na een pauze van vier weken een rustig begin. Er wordt niets opgeslagen en niets gepland tot Akkoord.

Wat nu feitelijk waar is en waarom de kritiek klopt:

- Doel en focus worden nu alleen bij Slim gelezen; bij Vast geeft `slimBudgetFor` niets terug (zeker). Bij de eigenaar doen doel en focus nu dus waarschijnlijk niets zichtbaars (waarschijnlijk).
- Er zijn vier sportschooltrainingen (Bovenlichaam A en B, Benen A en B) plus Eigen gewicht (zeker). Een training voor het hele lichaam bestaat niet als sjabloon (zeker).
- Er ligt al een rekenregel klaar die uit dagen, minuten, doel en focus een hele krachtweek maakt: `src/engine/weekFromRules.ts`. Die is nog nergens aangesloten (zeker). Dit ontwerp sluit hem aan.

## 1. Woorden en doelen

### 1.1 Woorden

Het besluit van 3 december staat op het scherm alleen het woord Krachtblok toe en verbant onder meer schema, split, indeling en prioriteit (zeker). De keuze bij stap 2 heet **Je trainingen**. De keuze bij stap 4 heet **nadruk**; "focus" blijft het woord in de feitregel ("focus rug en armen"), zodat die niet verandert. In de code blijven `splitType` en `focus` bestaan.

Het woord Beginner bestaat in de app al voor iets anders: de vraag in de start of je (weer) begint met sporten, met de rustige eerste weken die daarbij horen (`beginnerStart`, zeker). Het krachtniveau Beginner is een andere zaak. In tekst heet het nieuwe altijd "je niveau met gewichten" of "krachttraining ervaring"; in code krijgt het een eigen naam (`strengthExperience`, `levelHistory`) en nooit `beginner` als veldnaam.

### 1.2 De doelen

Vier doelen (besloten), elk met één regel die zegt wat er verandert:

- **Spiermassa.** "Meer sets per spier, 6 tot 15 herhalingen." Het advies.
- **Maximale kracht.** "Zwaarder en minder herhalingen op de grote oefeningen, elke spier twee keer per week."
- **Sterk voor de berg.** "Benen, kuiten en romp voorop, de rest op peil. Past naast veel lopen."
- **Algemene fitheid.** "Alles een beetje, korte trainingen voor het hele lichaam."

Kracht vasthouden is geen doel maar het niveau Onderhouden per spiergroep. Onder de lijst staat: "Wil je allebei? Kies Spiermassa. De zware grote oefeningen zitten er al in."

## 2. De pagina (onderdeel a)

### 2.1 Vorm

- Een eigen pagina, geen blad: `/forge/krachtblok/:stap`, met `stap` gelijk aan `doel`, `trainingen`, `tijd`, `nadruk`, `overzicht` en `klaar`. Zonder stap ga je naar `doel`. De app gebruikt `HashRouter` en de terugknop van Android gaat zo vanzelf één scherm terug (zeker voor de router; dat elke stap een eigen adres krijgt is de keuze).
- Eén kolom, `max-w-md`, ontworpen op 360 px breed. Niets kleiner dan 12 px, elk tikdoel minstens 44 bij 44.
- Bovenaan elke stap `PageHeader` (de lage lucht met bergen uit `SkyBand`, terugknop linksboven) met `eyebrow` "Krachtblok, stap 2 van 5" in de kleur van Forge en als `title` de vraag van het scherm. `fallback` is de vorige stap, bij de eerste stap `/forge` (zeker dat `PageHeader` deze velden heeft).
- Direct onder de kop een voortgangsbalk: `Meter` over de volle breedte, vijf gelijke delen, in de tabkleur van Forge en niet in mint. Of `Meter` een toon aanneemt is niet gelezen (gok); kan het niet, dan vijf streepjes van `var(--color-track)` met de gedane in de tabkleur, zonder nieuw token. Voor schermlezers: `role="progressbar"` met "Stap 2 van 5".
- Onderaan, vast boven de tabbalk: één `PrimaryButton` "Verder" (52 hoog). Dat is het ene mint accent van het scherm. Alles wat je kiest gebruikt de stille gekozen stand (rand `control-border`, vet, een vinkje), nooit mint. `Chip` heeft daarvoor `tone="quiet"` (zeker); `Segmented` is uit zichzelf niet mint (waarschijnlijk, de bouwer controleert het met `oneMintPerLayer.scan.test.ts`).
- Terug is altijd de terugknop in de kop en de terugknop van het toestel. Geen tweede knop Terug onderaan.
- Wat je invult is een concept. Het staat in het geheugen van de pagina en in `sessionStorage`, zodat terug, vooruit en een herlaad niets kwijtmaken. Er wordt niets in de database geschreven tot Akkoord. Verlaat je de pagina, dan staat op het blad Krachtblok de regel "Je was bezig met een nieuw blok." met `TextButton` "Verder gaan" en `TextButton` "Weggooien" (waarschijnlijk dat `sessionStorage` hier past; de bouwer kiest de bestaande manier als die er is).
- Beweging: een stap schuift 200 ms in, ease-out, geen lus. In Rustig en Uit staat het scherm er meteen.
- Laden: tot de gegevens er zijn staat de kop er al, met de voortgangsbalk en drie grijze rijen op de plek van de keuzes; Verder is uit. Nooit een leeg scherm.
- Fout bij laden: "Je Krachtblok kon niet geladen worden." met `SecondaryButton` "Opnieuw proberen" en `TextButton` "Terug naar Forge".

Ingangen: het blad Krachtblok (knop "Krachtblok aanpassen", of "Krachtblok maken" zonder blok), het voorstel aan het blokeinde (`TextButton` "Zelf samenstellen") en de rij in Instellingen onder Forge. De rij Kracht op Ascend blijft het blad openen, niet de pagina.

### 2.2 Stap 1, doel

Missie: kies waar je kracht voor traint.

1. `PageHeader`: eyebrow "Krachtblok, stap 1 van 5", titel "Waar train je voor?".
2. Voortgangsbalk.
3. Loopt er een blok: één regel in `ink-dim` met de feitregel van nu, bijvoorbeeld "Nu: 3 keer per week, focus rug, blok tot 29 januari 2027." Uit `strengthBlockView.factLine` (zeker).
4. Vier rijen in `SheetRows`, elk een `SheetRow` met de naam (16 px, vet als gekozen), de regel uit 1.2 (14 px, `ink-dim`) en rechts een vinkje als hij gekozen is. Bij Spiermassa staat "Het advies" voor de regel.
5. Kleine regel: "Wil je allebei? Kies Spiermassa. De zware grote oefeningen zitten er al in."
6. De regel over je niveau (hoofdstuk 4): "Je niveau: gevorderd. 84 krachttrainingen in het afgelopen jaar. Klopt dit?" met `TextButton` "Aanpassen". Die opent het blad Je niveau (4.5).
7. Vast onderin: `PrimaryButton` "Verder".

Standen: bij een bestaand blok is het huidige doel gekozen; zonder blok het advies. Verder is nooit uit. Is er nog geen niveau gekozen en zijn er geen logs: "Je niveau: gevorderd. Klopt dit?"

Bewust niet: geen plaatjes van lichamen, geen rangen, geen aparte vraag naar ervaring als eigen scherm in de wizard.

### 2.3 Stap 2, dagen en trainingen

Missie: hoe vaak, en wat doe je dan. Eén scherm, één keuze die de tweede stuurt. Dit beantwoordt kritiek 2.

1. `PageHeader`: eyebrow "Krachtblok, stap 2 van 5", titel "Hoe vaak train je kracht?".
2. Voortgangsbalk.
3. `Segmented` met `tall`, label "Keer per week", opties 2, 3, 4 en 5. Eronder: "3 keer per week. De app kiest de dagen, je schuift ze in Week."
4. Bij 5 een regel in amber: "Vijf keer kracht naast je lopen is veel. Vier is het advies." Het advies hangt af van hoeveel beenzware loop- of tochtdagen de week heeft (`legHeavyRunDays`, zeker dat die bestaat).
5. `Eyebrow` "Je trainingen". Daaronder rijen in `SheetRows`, alleen wat bij het aantal past:
   - "Automatisch" met "Het advies. Nu: heel lichaam, 3 keer." De tweede zin komt uit de rekenregel.
   - Bij 2: "Heel lichaam, 2 keer". Bij 3: "Heel lichaam, 3 keer" en "Boven, onder, boven". Bij 4: "Boven en onder, 2 keer". Bij 5: "Boven en onder, 2 keer, plus een dag zonder benen". Dit zijn precies de uitkomsten van `dayKindsFor` (zeker).
   - Loopt er een blok met je eigen trainingen: "Je huidige trainingen houden" met de namen eronder. Past het aantal niet, dan staat de rij uit met de reden: "Je hebt er 3 en kiest 4 keer."
6. Onder de gekozen rij, als gewone tekst: de week als voorbeeld, één regel per training. De namen komen uit `DAY_LABEL` (zeker).
7. Heeft de week twee of meer beenzware loopdagen: een regel in ijsblauw: "Je loopt 3 keer zwaar. Eén beentraining wordt daarom licht."
8. `PrimaryButton` "Verder".

Standen: Verder is altijd aan, want Automatisch is voorgekozen. Bestaat de gekozen rij niet meer na een ander aantal, dan springt de keuze terug met één regel: "Bij 4 keer past Heel lichaam niet. Automatisch gekozen."

Bewust niet: geen weekdagen (besloten), geen 1 keer en geen 6 keer, geen losse vinkjes per training.

### 2.4 Stap 3, tijd en lengte

Missie: hoe lang duurt een training en hoe lang loopt het blok.

1. `PageHeader`: eyebrow "Krachtblok, stap 3 van 5", titel "Hoeveel tijd heb je?".
2. Voortgangsbalk.
3. `Segmented` met `tall`, label "Minuten per training": 45, 60, 75. Het advies is 60. Uitleg: "Met warming-up. In 60 minuten doe je 5 tot 7 oefeningen." De regel rekent met 8 minuten warming-up, 3 minuten per set op een grote oefening en 2 op een kleine (zeker, `MIN_PER_SET`).
4. `Segmented` met `tall`, label "Lengte van het blok": 4, 6, 8 weken. Het advies is 8 (`BLOCK_WEEKS`, zeker). Uitleg met de datum: "Tot vrijdag 29 januari 2027. Daarna stelt de app een nieuw blok voor."
5. Bij 6 of 8 weken: "Aan het eind stelt de app een lichte week voor." Bij 4: "Bij 4 weken komt er geen lichte week."
6. `PrimaryButton` "Verder".

Kiest de eigenaar bij stap 2 "Je huidige trainingen houden", dan staat de tijd uit met de regel: "Je eigen trainingen houden hun lengte."

Bewust niet: geen materiaalkeuze hier (de regel leest wat de sportschool heeft via `allowed`), geen vrije invoer van minuten, geen aantal sets op dit scherm.

### 2.5 Stap 4, nadruk

Missie: waar wil je de komende weken het meeste uit halen. Dit beantwoordt kritiek 1. Waarom deze vorm en hoe de motor erachter rekent staat in hoofdstuk 3.

1. `PageHeader`: eyebrow "Krachtblok, stap 4 van 5", titel "Waar leg je de nadruk?".
2. Voortgangsbalk.
3. De plekken, vast onder de kop zodat ze bij het scrollen in beeld blijven: één tot drie rondjes naast elkaar (24 px, rand `control-border`; een gebruikte plek is gevuld in de tabkleur van Forge), met ernaast in tekst "1 van 2 plekken gebruikt". Eronder één regel: "Met 3 trainingen van 75 minuten is er ruimte voor nadruk op 2 spiergroepen." De rondjes zijn geen knoppen. Voor schermlezers is het één zin.
4. Zeven blokken onder elkaar, in de volgorde van `FOCUS_ORDER`: rug, borst, schouders, armen, benen, bil, kuit. Per blok:
   - de naam (16 px);
   - een `Segmented` met `tall`, label "Rug", opties "Onderhouden", "Normaal", "Meer". Alleen woorden, geen getallen op de knoppen;
   - eronder wat het oplevert, in gymtaal met het getal als onderbouwing: "15 sets per week. Ruim, hier ligt je nadruk." of "10 sets per week. Genoeg om te groeien." of "8 sets per week. Genoeg om vooruit te gaan." of "4 sets per week. Je houdt vast wat je hebt." Het getal staat in `Num`, het oordeel in `ink-dim`. Verandert een getal door een keuze elders, dan staat er klein "was 10" achter.
5. Onder de blokken twee regels uitleg: "Meer zet die oefeningen vooraan en geeft ze anderhalf keer zoveel sets. Onderhouden maakt ruimte voor nadruk ergens anders. Er komt geen training bij." en "Dit is een gangbare verdeling, geen bewezen drempel."
6. Bij het doel Spiermassa, zodra een groep op 6 tot 9 uitkomt, één eerlijke regel: "6 sets houdt je spieren vast en laat ze langzaam groeien. Vanaf 10 sets groeien ze beter."
7. Een regel tekst: "Liever exact per spier? Dat doe je na Akkoord in Week per spier." Geen navigatie midden in de wizard.
8. `PrimaryButton` "Verder".

Wat je ziet gebeuren:

- Elke tik op Meer vult een plek, in 150 ms, zonder lus. De regel onder het blok verandert mee.
- Zijn de plekken op, dan is Meer bij de andere groepen uit, met onder de rondjes: "Geen plek meer. Zet een groep op Onderhouden of train een keer vaker." Daarbij `TextButton` "Naar 4 keer per week", die het aantal in het concept ophoogt en op dit scherm blijft.
- Zet je een grote groep op Onderhouden, dan kan er een plek bijkomen. Het rondje verschijnt en de regel zegt: "Borst op Onderhouden maakt ruimte: je hebt nu 2 plekken." Nooit meer dan drie.
- Vul je bij 4 trainingen de derde plek, dan staat er rustig in `ink-dim`: "Drie groepen op Meer is veel. De meeste mensen kiezen er twee." Het blokkeert niet.
- Krijgt de rest minder door je nadruk, dan zegt het scherm dat bij die groepen ("8 sets per week, was 10. Genoeg om vooruit te gaan."). Amber alleen als een groep onder 6 komt: "Benen krijgt nu 5 sets. Dat is vasthouden, niet groeien."
- Is er geen enkele plek (2 keer 45 of 60 minuten, 3 keer 45): geen rondjes, wel de regel "Bij 2 trainingen van 60 minuten is er geen ruimte voor extra nadruk. Train langer of vaker, of zet een groep op Onderhouden." De segmenten Meer zijn uit, Onderhouden en Normaal werken.
- Benen bevat bil. Staat benen op Meer, dan staat bil vast op Meer met "Zit in benen" en kost hij geen eigen plek.
- Benen en bil op Meer zijn uit bij twee of meer beenzware loopdagen ("Je loopt 2 keer zwaar. Je benen krijgen daar al genoeg van.") en in een fase waarin `focusAllowed` nee zegt ("Niet in deze fase van je bergdoel."; zeker dat die functie dat regelt).
- Kuit heeft geen Onderhouden: Normaal is daar al het minimum. Het segment is uit met "Kuit staat al op het minimum."
- Bij Sterk voor de berg staan de beginwaarden anders en zegt een regel in ijsblauw: "Je doel is Sterk voor de berg. Rug en schouders mogen op Meer: die dragen je rugzak." Borst op Meer is bij dit doel uit met "Bij dit doel blijft borst op peil."

Standen: zonder keuze staat alles op Normaal; nadruk is niet verplicht en Verder is altijd aan, want het scherm laat geen keuze toe die niet past. Bij een lopend blok staan de niveaus van nu ingevuld. Geen laadstand: alles is al geladen bij stap 1 en het rekenen is direct.

Bewust niet: geen punten, geen budget in sets, geen plus en min per set, geen keuze per losse spier, geen lichaamsfiguur, geen afkortingen uit de trainingsleer.

### 2.6 Stap 5, overzicht en Akkoord

Missie: dit is je blok, klopt het? Het patroon is het voorstelscherm dat de eigenaar het beste scherm noemde: het voorstel, de week eronder, Akkoord en Liever niet vast onderin.

1. `PageHeader`: eyebrow "Krachtblok, stap 5 van 5", titel "Zo ziet je blok eruit".
2. Voortgangsbalk, vol.
3. De feitregel zoals hij wordt, uit dezelfde functie als overal: "3 keer per week, focus rug en armen, blok tot 29 januari 2027." Daaronder: "Doel: spiermassa. Niveau: gevorderd."
4. `Eyebrow` "Je week". Per training een rij: naam, minuten in `Num` ("58 min"), en de eerste drie oefeningen als één regel. Tik opent een blad (`ForgeSheet`, met `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`, de rij krijgt `data-sheet-from`) met de hele training: oefening, sets, herhalingen. Alleen lezen.
5. `Eyebrow` "Sets per spier per week". Hier staan de exacte getallen. Een rij per doelspier: naam, `Meter` van gepland tegen doel, rechts "15 van 15" in `Num`, en een oordeel in woorden:
   - "ruim" bij 13 tot 20,
   - "genoeg om te groeien" bij 10 tot 12,
   - "genoeg om vooruit te gaan" bij 6 tot 9,
   - "vasthouden" bij 4 of 5,
   - "te weinig" in amber onder 4,
   - "meer past niet" in amber als de week het doel niet haalt (`short` uit de regel).
   Uitleg eronder: "Sets van grote oefeningen tellen half mee voor de spieren die helpen. Vanaf 10 sets per week groeit een spier beter; onder 4 houd je hem niet vast."
6. `Eyebrow` "Wat verandert in je planning". Uit `blockEffect` (zeker dat die bestaat en puur is): de kop ("Vanaf ma 14 december: ..."), waar ("31 weken veranderen. Deze en volgende week blijven staan."), de eerste week in hoogstens drie regels, en in amber de waarschuwing als het ergens niet past. Verandert er niets: "Je planning klopt hier al mee."
7. Loopt er een blok: een `Segmented`, label "Wat doe je met je blok van nu": "Dit blok aanpassen" en "Nieuw blok starten". Voorgekozen wat `daysChange` nu al beslist (zeker dat die `newBlock` teruggeeft). Uitleg: "Aanpassen houdt de einddatum. Een nieuw blok begint vandaag en het oude gaat naar je geschiedenis."
8. Vast onderin de bestaande `AskButtons`: "Liever niet" links, "Akkoord" rechts.

Standen:

- Niets veranderd ten opzichte van het lopende blok: Akkoord is uit en er staat "Dit is je blok van nu. Er verandert niets." (zeker dat dit de les van 4 december is).
- Bezig: Akkoord toont "Bezig…", beide knoppen uit, tijdsgrens 15 seconden via `withTimeout` en `saveBlock` (zeker).
- Fout of te laat: "Opslaan lukte niet. Er is niets veranderd." in amber, met Akkoord weer aan. Het concept blijft staan.
- Liever niet: terug naar Forge, het concept blijft tot de sessie eindigt.

### 2.7 Klaar

1. `PageHeader` zonder stap: titel "Je Krachtblok staat".
2. De feitregel.
3. Wat er gebeurde: "31 weken bijgewerkt. Deze en volgende week zijn niet veranderd."
4. Zijn deze en volgende week anders dan het nieuwe blok: `SecondaryButton` "Ook deze en volgende week", zoals het blad nu doet via `applyStrengthPlacementToCommittedRange` (zeker). Met eigen bezig- en foutstand.
5. `PrimaryButton` "Naar Forge". `TextButton` "Bekijk je week".

## 3. Nadruk: de laag voor de eigenaar en de regels erachter

### 3.1 Waarom geen punten die sets zijn

De tweede versie maakte van elke set per week één punt, met de trainingstijd als pot. De eigenaar twijfelde daaraan, terecht:

- **Het is rekenen, geen kiezen.** De vraag is "wat wil ik uit dit blok halen", niet "waar zet ik mijn 48 sets".
- **Een set is geen vaste munt.** Een set roeien traint ook de biceps voor de helft. Dat klopt in de motor, maar op een scherm ziet het eruit als willekeur.
- **Het suggereert een precisie die er niet is.** Of 11 sets beter is dan 12 weet niemand.
- **Het nodigt uit om de pot leeg te maken**, terwijl ruimte overhouden juist goed is naast lopen.
- **Het ruikt naar een spel.** Punten verdelen is de uitstraling die ASCEND niet wil.

Wat wel goed was en blijft: je ziet meteen wat een keuze kost en oplevert, Onderhouden maakt ruimte, en de app zegt hardop wat er zakt.

### 3.2 De laag: plekken en drie niveaus

- Elke spiergroep staat op **Onderhouden**, **Normaal** of **Meer**.
- Je hebt een klein aantal **plekken** voor Meer: nul tot drie, afhankelijk van hoe vaak en hoe lang je traint.
- Bij elke groep staat wat het oplevert, in woorden, met het aantal sets als onderbouwing en niet als munt.
- De maat in gymtaal heeft vijf treden: **te weinig** (onder 4, amber), **vasthouden** (4 of 5), **genoeg om vooruit te gaan** (6 tot 9), **genoeg om te groeien** (10 tot 12) en **ruim** (13 tot 20). Die woorden staan overal gelijk: op stap 4, op stap 5, op het blad en in Week per spier.

De trede "genoeg om vooruit te gaan" is nieuw in deze versie. Versie 3 noemde alles van 6 tot 12 "genoeg om te groeien". Dat was te rooskleurig: de richtlijn voor krachttraining uit 2026 legt de drempel voor betere spiergroei bij 10 sets per spiergroep per week, met afnemende winst boven ongeveer 18 tot 20 (zeker dat de richtlijn dat zegt). Zes sets is ruim boven wat vasthouden kost en genoeg voor kracht, maar voor groei eronder (waarschijnlijk). De app zegt dat nu eerlijk.

### 3.3 Hoeveel plekken

Onderzoek naar hoeveel spiergroepen tegelijk extra werk kunnen krijgen bestaat niet (zeker dat het ontbreekt). Trainers houden één tot twee groepen aan, hoogstens drie, met de rest op onderhoud, en zeggen dat hoog volume ongeveer acht weken vol te houden is (waarschijnlijk dat dit de praktijk is). De regel is daarom een praktijkregel en de app zegt dat ook op het scherm.

De regel: nooit meer dan het aantal trainingen min één, nooit meer dan drie, en nooit meer dan er in de tijd past zonder dat een groep op Normaal onder zijn bodem zakt. Wat dat geeft, alles op Normaal:

- 2 keer 45 of 60 minuten: geen plek.
- 2 keer 75 minuten: 1 plek.
- 3 keer 45 minuten: geen plek (eigen rekensom op de waarden uit 3.4: 36 sets ruimte tegen 40 nodig; waarschijnlijk).
- 3 keer 60 minuten: 1 plek.
- 3 keer 75 minuten: 2 plekken.
- 4 keer 45 minuten: 1 plek (eigen rekensom, waarschijnlijk).
- 4 keer 60 of 75 minuten: 3 plekken, waarvan twee het advies. Bij de derde zegt het scherm dat twee gangbaar is.
- 5 keer: 3 plekken.

De rijen voor 2, 3, 4 en 5 trainingen volgen het onderzoek; de tijdsgrens en de rijen voor 45 minuten komen uit mijn rekensom (waarschijnlijk; de test in fase 1 legt ze vast, en wijkt de motor af dan wint de motor en verandert deze lijst met de reden erbij). Een grote groep op Onderhouden kan een plek erbij geven.

Een plek telt voor elke groep even zwaar, ook voor armen of kuit, die de motor minder kosten. Dat is een bewuste vereenvoudiging: één regel die je onthoudt.

Nadruk hoort bij één blok. Aan het blokeinde vraagt het blad of je de nadruk houdt of wisselt (7.3). De reden is de praktijkregel van acht weken; de rest op zijn bodem kan maanden zonder verlies (waarschijnlijk).

Bewuste afwijking van het onderzoek: het stelde voor om bij drie of meer loop- of bergdagen in de week een plek minder te geven, en noemde dat zelf een gok. Ik neem dat niet als standaard over. De eigenaar loopt vaak; hij zou dan bij 3 keer 60 minuten geen enkele plek hebben, en dat is precies kritiek 1. De benen worden al gespaard door de beenregel (3.5), en voor het bovenlichaam is er geen bewijs dat lopen stoort (waarschijnlijk). Het komt wel als instelling: "Minder nadruk bij veel lopen", advies uit. Zie vraag 3.

Instelbaar in Instellingen onder Forge: "Plekken voor nadruk", advies Automatisch, anders 1, 2 of 3. Kiest de eigenaar meer dan er past, dan zegt het scherm wat de rest daardoor krijgt; het blokkeert niet.

### 3.4 De regels in de motor

Alles is een pure functie, `focusPlan`, met dezelfde uitkomst bij dezelfde invoer.

De sets per niveau, in directe sets per week, bij Spiermassa:

- Rug, borst, benen: Onderhouden 4, Normaal 10, Meer 15.
- Schouders: Onderhouden 3, Normaal 6, Meer 9.
- Armen en bil: Onderhouden 2, Normaal 4, Meer 6.
- Kuit: Normaal 4, Meer 6. Geen Onderhouden.

Armen, schouders en bil kosten minder omdat sets van grote oefeningen voor hen half meetellen (waarschijnlijk juist als telwijze). De waarden voor Onderhouden bij deze drie zijn mijn invulling (gok): de eis is dat de spier met de halve sets erbij op minstens 4 uitkomt, en de test bewijst dat of de waarde gaat omhoog.

Per groep nooit meer dan 20 sets per week. Per spier nooit meer dan 10 sets in één training (`sessionCap`, zeker).

Bij Maximale kracht is Normaal 8 voor de grote groepen en het plafond 10 (de bestaande doelen, zeker); Meer is dan 10. Bij Algemene fitheid is Normaal 6 en Meer 9. Bij Sterk voor de berg zijn de waarden per groep die uit 5.1, met Meer voor rug 15, schouders 9, benen 10, kuit 8, armen 6, romp 4, en borst zonder Meer. Bij niveau Beginner is Normaal 8 en Meer 12 (hoofdstuk 4).

De ruimte is het aantal trainingen keer de sets die in een training passen: 12 bij 45 minuten, 16 bij 60, 20 bij 75. Onderzoek naar sets per training bestaat niet; 16 in een uur is een praktijkregel, 12 en 20 zijn doorgerekend (gok). Instelbaar onder Forge als "Sets per training", advies 16. De ruimte is een bovengrens, nooit een doel: wat overblijft wordt niet opgevuld.

Als het niet past, in deze volgorde:

1. De groepen op Normaal zakken, elke ronde één set per groep, grote groepen tot een bodem van 6, schouders tot 4, armen, bil en kuit tot 3.
2. Past het dan nog niet: de groepen op Meer zakken tot 12 (kleine groepen in verhouding).
3. Past het dan nog niet en staat er iets op Meer: de keuze wordt geweigerd met de reden. Op het scherm is dat "Geen plek meer".
4. Past het zonder enige Meer nog niet (dat gebeurt bij 2 keer 45 minuten: 24 sets ruimte tegen een bodem van 31): de groepen zakken verder naar hun waarde voor Onderhouden, en het scherm zegt eerlijk "vasthouden" en "Bij 2 korte trainingen houd je vast wat je hebt. Groeien vraagt meer tijd." Deze vierde stap ontbrak in versie 3 (eigen rekensom, waarschijnlijk).

Groepen die de eigenaar zelf op Onderhouden zet zakken nooit verder. De volgorde binnen een ronde is `FOCUS_ORDER`.

De bodem van 6, 4 en 3 is ruim boven wat vasthouden kost: kracht en spiergrootte blijven bij jonge volwassenen maanden bewaard met heel weinig werk zolang het zwaar blijft (waarschijnlijk, één overzichtsstudie).

**Welke functie geldt.** De bestaande `focusTargets` geeft de focusspieren anderhalf keer hun doel en laat de rest zakken naar 6 en dan naar 4 (zeker). De regel is: heeft een blok `focus.levels`, dan leest alles (Week per spier, het blad, Forge slim) de doelen uit `focusPlan`. Heeft een blok alleen de oude `focus.muscles`, dan blijft `focusTargets` gelden en verandert er niets. Zo geven de wizard en Week per spier nooit twee verschillende getallen voor hetzelfde blok, en verandert een oud blok niet stil. De laatste fase haalt `focusTargets` weg.

### 3.5 De beenregel

- Benen en bil op Meer worden niet aangeboden bij twee of meer beenzware loopdagen in de week. Nieuw.
- Bij drie of meer beenzware loopdagen staan de benen op hoogstens 6. Dat doet `legsForRunLoad` nu al (zeker).
- Rug, schouders en armen mogen altijd op Meer.
- Samen duur en kracht trainen schaadt spiergroei en maximale kracht volgens een samenvatting van proeven niet, met een klein nadeel dat vooral bij hardlopen en vooral in de benen zit (zeker voor de conclusie). Een aantal sets voor de benen bij veel kilometers geeft geen studie. De beenregel is dus een ontwerpkeuze (zeker dat het een keuze is). Daarom instelbaar: "Benen sparen bij veel lopen", advies aan.

### 3.6 Bijstellen

Drie manieren, van grof naar exact:

1. Op stap 4: de niveaus en de plekken.
2. In Instellingen onder Forge: het aantal plekken, de sets per training, benen sparen bij veel lopen, minder nadruk bij veel lopen. Elk met advies en één zin.
3. In Week per spier: het exacte doel per spier, met de bestaande stapjes (`tuneTarget` en `stepTargets` bestaan, zeker). Dit blijft de exacte weg. Een doel dat de eigenaar daar zelf zet gaat voor het niveau, en stap 4 toont dan bij die groep "Zelf ingesteld: 12 sets per week" met `TextButton` "Terug naar het niveau". `budgetChanges` blijft append-only (zeker dat het dat nu is).

### 3.7 Vier voorbeelden

Deze vier worden letterlijk de tests van fase 1.

- **3 trainingen van 60 minuten, borst op Meer.** Eén plek, gebruikt. Borst 15, rug 9, schouders 5, armen 3, benen 9, bil 3, kuit 3. Samen 47 van 48. Op het scherm: borst "ruim"; rug en benen "9 sets per week, was 10. Genoeg om vooruit te gaan." en bij Spiermassa de regel over 10 sets; schouders, armen, bil en kuit met het getal dat de halve sets erbij telt (waarschijnlijk boven 6; R5 controleert het).
- **4 trainingen van 60 minuten, rug, borst en armen op Meer.** Drie plekken, alle drie gebruikt, met de regel dat twee gangbaar is. Rug 15, borst 15, armen 6, schouders 6, benen 10, bil 4, kuit 4. Samen 60 van 64. Niets zakt, niets wordt opgevuld.
- **5 trainingen, borst, rug en benen op Meer.** 15, 15 en 15, plus schouders 6, armen 4, bil 4, kuit 4. Samen 63 van 80. De rest blijft over.
- **4 trainingen, Sterk voor de berg, twee beenzware loopdagen, rug op Meer.** Benen 8, bil 4, kuit 6, romp 2, rug 15, schouders 6, borst 6, armen 4. Samen 51 van 64. Benen op Meer staat uit.

### 3.8 Van niveaus naar de week

De niveaus geven directe sets per groep. De regel `weekFromRules` vult de week per spier, met halve sets voor helpers (`weightOf`, waarschijnlijk dat die al met gewichten onder 1 rekent). Die twee moeten op hetzelfde uitkomen. Eis in fase 2: voor de vier voorbeelden wijkt het aantal geplande sets per groep hoogstens 2 af van 3.7. Lukt dat niet, dan zijn de waarden in 3.4 fout en meldt de bouwer het, in plaats van de regel te verbuigen. Het getal op stap 4 en stap 5 is altijd wat er werkelijk gepland is.

## 4. Je niveau: de vraag, de mijlpalen en meegroeien

### 4.1 Wat er al is

- Per oefening een geschatte kracht na elke training (`SessionPoint.smoothed`, als reeks via `oneRmSeries`, verandering over vier weken via `oneRmChange`; zeker).
- Het type `StrengthLevel` in `data/goalGrowth.ts` kent al de drie waarden beginner, gevorderd en ervaren (zeker). `strengthLevelFor(historyDays)` geeft alleen gevorderd of ervaren terug en wordt alleen gebruikt voor de meter Krachttrend van het doel Sterker worden (zeker). Het commentaar bij het type zegt dat het niveau "nooit uit een vraag" komt (regel 56 en 57, zeker). Dat commentaar moet bij de bouw mee veranderen, want er komt nu juist een vraag.
- De regel dat de app zegt "nog 10 kg voor 5 herhalingen" en nooit "je max is" (zeker). Die neem ik over.
- Mijlpalen en ladderstappen als lijsten die alleen groeien (`GoalMilestoneProgress`, `SkillStepProgress`, zeker). De bestaande soort `MilestoneRequirement` kent geen "gewicht voor herhalingen op een oefening" (zeker); een nieuwe soort daar zou de back-ups en `progression.ts` raken. De krachtmijlpalen krijgen daarom een eigen vaste lijst en een eigen pure functie, met de opslagvorm van `SkillStepProgress` als voorbeeld.
- Geen veld voor ervaring met krachttraining (zeker).

### 4.2 Het niveau

Drie niveaus, met de woorden die de code al heeft: **Beginner**, **Gevorderd**, **Ervaren**.

Eerlijk over wat die woorden waard zijn: er bestaat geen gemeten grens tussen de drie. De bruikbare ankers zijn ongeveer een halfjaar regelmatig trainen en ongeveer twee jaar (waarschijnlijk). De richtlijn uit 2026 vindt dat ervaring weinig verandert aan wat werkt (zeker dat ze dat schrijft). Daarom zijn de gevolgen van het niveau klein en altijd terug te draaien (4.6), en is het niveau nergens een voorwaarde.

Het niveau is geen vlag. Er is een lijst, alleen om aan toe te voegen: `{ level, from, source, reason, part? }`, met `source` profiel, voorstel of zelf. Het niveau van nu is de laatste regel zonder `part`. Zo blijft zichtbaar wanneer en waarom het veranderde, en verandert er nooit iets stil. Het veld `part` (`boven` of `benen`) is voor de stand Per onderdeel (4.8); in de stand Eén niveau wordt het nooit geschreven.

### 4.3 De startwaarde: de vraag

Besluit 12 van 3 december: trainingservaring is een profielvraag bij de start (zeker). Twee plekken:

**In de eerste start.** De start is een blad met stappen (`StartWizard.tsx`), en de stappen komen uit `startSteps` in `engine/firstPlan.ts` (zeker). Er komt één stap bij, direct na de stap `strength` en alleen als daar krachttraining gekozen is. In code heet de stap `strengthExperience`. Bouwwerk: het type `StartStep`, `startSteps`, titel en regel in `StartWizard.tsx`, `StartAnswers` en `buildFirstPlan` om het antwoord weg te schrijven (zeker dat dit de plekken zijn).

- Titel: "Hoeveel ervaring heb je met krachttraining?"
- Drie rijen in de bestaande `ChoiceList` van de start:
  - "Nog weinig": "Minder dan een halfjaar regelmatig." Wordt Beginner.
  - "Een tijd": "Een halfjaar tot twee jaar." Wordt Gevorderd.
  - "Jaren": "Langer dan twee jaar, zonder lange pauzes." Wordt Ervaren.
- "Niet nu" houdt Gevorderd aan zonder een regel te schrijven.

Het scherm neemt de vorm van de bestaande start over en niet de kaartvorm van het Krachtblok, zodat de start één geheel blijft en er geen redesign als bijwerking komt.

De bestaande stap over (weer) beginnen met sporten blijft zoals hij is en staat los van deze vraag. De antwoorden heten bewust anders ("Nog weinig" tegenover "Ja, ik begin (weer)"), de krachtvraag komt ongeacht dat antwoord, en geen van de twee vult de ander in. Iemand kan jaren lopen en nooit een gewicht hebben getild, en andersom.

**In Instellingen onder Forge**, als rij "Krachttraining ervaring" die hetzelfde blad opent als de regel op stap 1 (4.5). Voor de eigenaar, die de start al gehad heeft, is dit de plek.

Voor wie de vraag nooit kreeg leidt de app een startwaarde af uit de logs, voorzichtig: Ervaren bij meer dan twee jaar krachtlogs en minstens 100 krachttrainingen in de laatste 12 maanden, anders Gevorderd. Nooit Beginner uit logs alleen. Dat is geen regel in de lijst: het is wat de app aanneemt tot de eigenaar "Klopt dit?" beantwoordt. Krachttrainingen tellen kan met `isStrengthTemplateId`, zoals `beginnerStart.ts` al doet (waarschijnlijk). De grens van 100 is een praktijkregel (gok).

### 4.4 Meegroeien: mijlpalen, voorstel, zichtbaar

**De tilmijlpalen.** Een vaste lijst in `src/data/strengthMilestones.ts`, per hoofdoefening drie treden als veelvoud van je lichaamsgewicht, altijd voor 5 herhalingen. Er bestaat geen wetenschappelijke norm voor recreatieve sporters; wat bestaat zijn grote verzamelingen van mensen die hun trainingen bijhouden en wedstrijduitslagen, en die verschillen onderling een trede of meer (zeker dat het zo ligt). De treden hieronder liggen aan de voorzichtige kant daarvan: de eerste trede is ongeveer wat iemand na een halfjaar regelmatig trainen haalt, de derde ongeveer wat de middelste van die groep na twee jaar haalt (waarschijnlijk voor de richting, gok voor de afronding op 0,05).

Mannen en vrouwen verschillen hier echt: in die verzamelingen halen vrouwen ongeveer 60 tot 65 procent van de verhouding van mannen bij drukken en trekken en 70 tot 75 procent bij squat en deadlift (waarschijnlijk). Eén gemengde lijst is voor mannen te makkelijk en voor vrouwen bij de hoogste trede onhaalbaar; de lijst uit versie 3 had precies dat gebrek. Daarom twee kolommen, man en vrouw. De eigenaar besloot op 5 december: geen derde keuze en geen middenlijst.

- Squat: man 1,0, 1,25 en 1,5; vrouw 0,65, 0,85 en 1,1.
- Bankdrukken: man 0,75, 0,9 en 1,1; vrouw 0,4, 0,5 en 0,65.
- Deadlift: man 1,25, 1,5 en 1,75; vrouw 0,85, 1,1 en 1,3.
- Drukken boven het hoofd: man 0,45, 0,55 en 0,7; vrouw 0,3, 0,35 en 0,45.
- Roeien met stang of halter: man 0,6, 0,75 en 0,9; vrouw 0,4, 0,5 en 0,6.
- Optrekken, in herhalingen met eigen gewicht: man 3, 7 en 12; vrouw 1, 3 en 6.

**Welke kolom: de bestaande instelling Figuur.** De app heeft al de instelling Figuur (`figure` met de waarden auto, man en vrouw, in `src/engine/figureSettings.ts`, zeker). `resolveFigure` geeft terug welk figuur geldt en waar dat vandaan komt: je eigen keuze, een koppeling, of de terugval (zeker). De mijlpalen lezen dezelfde instelling. Er komt geen tweede veld en geen tweede vraag.

- Is de bron je eigen keuze of een koppeling: die kolom geldt.
- Is de bron de terugval (Automatisch, en geen koppeling weet het; dat is nu altijd zo, want geen enkele koppeling levert het, zeker): de app neemt voor de mijlpalen niet stil Man aan. Voor het figuur op Lichaam is een terugval onschuldig, voor een maat niet. De tilmijlpalen met lichaamsgewicht wachten dan, en de app vraagt het één keer:
  - **In de eerste start**, als eigen stap direct na de krachtvraag en alleen als kracht gekozen is en de bron de terugval is. Titel: "Ben je een man of een vrouw?" Regel: "Voor je figuur en voor de gewichten van je mijlpalen. Blijft op je toestel." Twee rijen in `ChoiceList`: Man, Vrouw. "Niet nu" schrijft niets. Het antwoord vult de instelling `figure` zelf.
  - **Op het blad Mijlpalen**, voor wie de start al gehad heeft: bovenaan de rij "Kies man of vrouw, dan tellen je tilmijlpalen." Tik opent een klein blad met dezelfde twee rijen en de zin "Dit is dezelfde keuze als je figuur op Lichaam." Ook dat vult `figure`.
- Zolang er geen antwoord is, werken optrekken met de laagste van de twee kolommen niet stil mee: ook optrekken wacht. Volhouden en eigen vooruitgang tellen wel, en het niveau kan via die weg gewoon omhoog.
- De keuze doet verder nergens iets: het niveau, de sets en de planning hangen er niet van af. Wie de keuze later wijzigt, wijzigt ook het figuur op Lichaam; het blad zegt dat.

**Lichaamsgewicht.** De verhouding is oneerlijk bij een heel laag of heel hoog gewicht (waarschijnlijk). De app rekent met hoogstens 113 kg en toont onder 50 kg of boven 113 kg één zin: "Je gewicht valt buiten waar deze treden voor gemaakt zijn." (gok voor de grenzen). Zonder lichaamsgewicht kunnen alleen optrekken (als het figuur bekend is), volhouden en eigen vooruitgang gehaald worden; het blad zegt dan: "Vul je gewicht in, dan tellen ook je tilmijlpalen."

**Hoe een trede heet.** Met het feit, nooit met een rangwoord: "Squat: 100 kg voor 5, dat is 1,25 keer je gewicht. 3 december." Geen woorden als gemiddeld of gevorderd bij een oefening.

**Toestellen.** Toestellen tellen niet voor een trede en er wordt nooit van een toestel naar een vrij gewicht omgerekend. De reden is alleen dat het getal niet te vergelijken is: het gewicht op een stapel hangt af van de katrolverhouding, de wrijving en het eigen gewicht van het toestel, en dat verschilt per merk en per sportschool, terwijl een stang van 20 kg met schijven overal bijna hetzelfde weegt (waarschijnlijk; de bronnen zijn uitleg van leveranciers, geen onderzoek). De reden is niet dat vrije gewichten beter zouden zijn: een overzicht van dertien proeven vond geen verschil in kracht of spiergroei tussen toestellen en vrije gewichten (zeker voor de conclusie). De app zegt dat dus nergens. De uitleg op het blad: "Een toestel telt per sportschool anders. Daarom tellen alleen stang en halters voor de treden."

Ook kracht is specifiek voor hoe je hem meet: wie op de squat traint wint meer op de squat dan op de beenpers (waarschijnlijk). Een mijlpaal op de squat gaat dus alleen over de squat. De Roemeense deadlift is een andere oefening dan de deadlift en telt niet voor die rij.

Toestellen tellen wel op twee manieren:

- Voor de **volhoudmijlpalen**: 50, 150 en 300 krachttrainingen, en je eerste Krachtblok afgemaakt.
- Met een **zin over eigen vooruitgang** bij elke oefening, ook op een toestel: "Nog 5 kg voor 5 herhalingen, op de beenpers van je laatste training." Gebonden aan de oefening zoals het log hem noemt.

**Een bevinding die hier zwaar weegt.** De voorkeurslijst van `weekFromRules` bestaat grotendeels uit toestellen: beenpers, hack squat, borstpers, lat pulldown, roeien met borststeun (zeker, `PREFERENCE`). Wie het blok volgt dat de app samenstelt, doet dus zelden een oefening uit de lijst hierboven en haalt bijna geen tilmijlpaal. Als het niveau alleen op tilmijlpalen omhoog kon, zou het voor zo iemand nooit meegroeien. Daarom krijgt het niveau een tweede weg op eigen vooruitgang (hieronder), en komt er per oefening één mijlpaal bij die geen lichaamsgewicht en geen vrije stang nodig heeft:

- **Eigen vooruitgang**: je gewicht voor 5 herhalingen ligt een kwart hoger dan je start op die oefening. De start is de middelste van je eerste drie trainingen op die oefening. Geldt voor elke oefening met gewicht, ook toestellen, zolang het log dezelfde oefening noemt. Een kwart is een praktijkregel zonder norm (gok). Zie vraag 1.

**Wanneer een mijlpaal gehaald is.** Uit echte sets, niet uit de schatting: twee trainingen, minstens zeven dagen uit elkaar, met een werkset op of boven het gewicht voor minstens 5 herhalingen. De bouwer gebruikt `isWorkSet` op `effectiveStrengthData(log)` en `matchExercise` of `exerciseKey` voor de oefening (zeker dat die bestaan); `estimateSet` is hiervoor te indirect. `SessionPoint.smoothed` dient alleen voor de zin "in september was dat 80 kg".

Een gehaalde mijlpaal wordt een regel in een lijst die alleen groeit: `{ id, milestoneId, clearedDate, sourceSessionLogId, weightKg, reps, bodyKg, figure }`. Gehaald blijft gehaald, ook als de lijst, je gewicht of je figuur later verandert. De logs worden niet aangeraakt.

**Wanneer het niveau omhoog mag.** Een pure functie op de mijlpalen en de logs. Er zijn twee wegen; één is genoeg.

- Naar Gevorderd, altijd: minstens 36 krachttrainingen verspreid over minstens 12 weken. En daarbij: twee tilmijlpalen van de eerste trede op verschillende oefeningen, of eigen vooruitgang op twee verschillende oefeningen.
- Naar Ervaren, altijd: meer dan twee jaar krachtlogs (730 dagen, dezelfde grens als `strengthReadiness.ts`, zeker) en minstens 100 krachttrainingen in de laatste 12 maanden. En daarbij: twee tilmijlpalen van de tweede trede op verschillende oefeningen, of de volhoudmijlpaal van 300 trainingen.

Versie 3 vroeg 24 trainingen voor Gevorderd. Dat is bij drie per week acht weken, veel korter dan het halfjaar dat de bronnen noemen; 36 over 12 weken is verdedigbaarder (gok voor de getallen). Het aantal trainingen is de echte bescherming: wie vroeger al sterk was haalt een trede meteen.

De tilmijlpalen voor het niveau worden geteld in de kolom van het figuur dat nu geldt. Het niveau zelf hangt niet van het figuur af: het telt treden, geen kilo's.

**Het voorstel.** Is aan de voorwaarde voldaan en staat het niveau lager, dan komt er één voorstel in de gewone voorstelstroom, als blad (`ForgeSheet`, `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`):

1. `Eyebrow` "Kracht", titel "Je bent sterker geworden".
2. Het droge feit, in gewicht en herhalingen die je deed: "Je squat nu 100 kg voor 5. In september was dat 80 kg."
3. De mijlpaal: "Gehaald: 1,25 keer je gewicht op de squat." met de datum.
4. De vraag: "Wil je dat je Krachtblok daarop doorgaat?"
5. Wat er dan verandert, in drie regels: "Je niveau wordt gevorderd. Normaal wordt 10 sets per week in plaats van 8. Aan het eind van een blok stelt de app een lichte week voor."
6. Wanneer: "Vanaf je volgende blok." Loopt er een blok, dan verandert dat niet halverwege; staat het blok op zijn eind, dan zit het in het voorstel Nieuw blok.
7. `AskButtons`: "Liever niet" en "Akkoord".

Akkoord schrijft één regel in de lijst van het niveau met `source: 'voorstel'`. Liever niet schrijft niets aan het niveau; de mijlpaal blijft gehaald en hetzelfde voorstel komt pas terug bij een volgende mijlpaal, niet eerder dan acht weken later.

**Omlaag gaat nooit vanzelf.** Ook niet na een pauze; waarom staat in hoofdstuk 8. De eigenaar kan het zelf doen op het blad Je niveau.

**De zichtbare mijlpaal.** Op Forge komt een rij "Mijlpalen" met als waarde de laatste ("Squat: 100 kg voor 5, 3 december"). Tik opent een blad met, van boven naar beneden: alleen als het figuur nog niet bekend is de rij "Kies man of vrouw, dan tellen je tilmijlpalen.", de lijst gehaald (met datum, gewicht en herhalingen), en de eerstvolgende per oefening ("Nog 7,5 kg voor 5 herhalingen"). Stijl: een vinkje in ijsblauw, want het is status. Geen medailles, geen brons of goud, geen balk die volloopt naar een volgend niveau, geen woord als level of rang. Bij het halen: één regel op de afronding van die training ("Mijlpaal: 1,25 keer je gewicht op de squat.") en verder niets.

Standen van het blad Mijlpalen: leeg ("Nog geen mijlpalen. Ze komen vanzelf uit je trainingen." met de eerstvolgende per oefening eronder); laden (kop en drie grijze rijen); fout ("Je mijlpalen konden niet geladen worden." met `SecondaryButton` "Opnieuw proberen").

### 4.5 Het blad Je niveau

Geopend vanaf stap 1 en vanuit Instellingen.

1. `SheetGrip`, `Eyebrow` "Kracht", titel "Je niveau".
2. Het niveau van nu en waar het op rust: "Gevorderd. Sinds 3 december, na je mijlpaal op de squat." of "Gevorderd. Dat neemt de app aan uit 84 krachttrainingen in het afgelopen jaar."
3. Drie rijen in `SheetRows`: Beginner, Gevorderd, Ervaren, elk met één regel wat het verandert (4.6) en een vinkje bij de gekozen.
4. Eén regel: "Het niveau verandert weinig en je kunt altijd terug."
5. `TextButton` "Annuleren".

Een andere keuze schrijft een regel met `source: 'zelf'` en geldt in het concept van de wizard meteen; in een lopend blok vanaf het volgende blok, en het blad zegt dat.

### 4.6 Wat het niveau verandert

- **Startvolume.** Beginner: Normaal 8 en Meer 12. Gevorderd en Ervaren: 10 en 15. Beginners winnen sneller en hebben niet veel werk nodig; 8 ligt ruim boven het minimum (waarschijnlijk voor de richting, gok voor de getallen).
- **Lichte week.** Beginner: de schakelaar aan het blokeinde staat standaard uit. Gevorderd en Ervaren: standaard aan bij een blok van 6 of 8 weken. De regel uit versie 3 dat Ervaren al na zes weken een voorstel kan krijgen vervalt: er is niets dat ervoor of ertegen pleit.
- **Stilstand als signaal** (pas in de fase met signalen): Beginner na drie trainingen zonder vooruitgang op een hoofdoefening, Gevorderd na drie weken, Ervaren na vier weken. Versie 3 had twee weken voor Gevorderd; dat valt binnen de gewone schommeling van dag tot dag van 3 tot 5 procent (waarschijnlijk).
- **Uitleg.** Beginner krijgt bij de herhalingen één regel over hoeveel je overhoudt.
- **Niet.** Het niveau verandert geen doel, geen aantal trainingen, geen plekken voor nadruk en geen gewicht. Het gewicht volgt uit je eigen sets.

`strengthLevelFor` voor het doel Sterker worden blijft zoals het is. Het nieuwe niveau vervangt het niet en wordt er niet in gelezen; samenvoegen is een eigen onderwerp.

`strengthModelKey` haalt `forgeMode`, `strengthAim`, `forgeWhenStuck`, `forgePlan` en `budgetChanges` al weg voor het de sleutel maakt (zeker). Niveau, mijlpalen, de lichte week, de herstart en de instelling "Herhalingen volgen je doel" komen in dezelfde lijst: ze mogen geen nieuw rekenmodel van de zwaarte geven.

### 4.7 Eén niveau of per onderdeel: de afweging

De eigenaar zei: "per spiergroep klinkt goed maar dan moet het heel goed in elkaar zitten, misschien beide als optie". De afweging, eerlijk:

Voor per onderdeel pleit: iemand kan echt ongelijk zijn. Wie jaren loopt en pas begint met bovenlichaam heeft sterke benen en een rug van een beginner.

Tegen pleit: er is geen onderzoek naar een niveau per spiergroep, en geen enkele bron of toepassing die ik kon vinden houdt voor de planning een niveau per spiergroep bij (waarschijnlijk). De driedeling is op zichzelf al zwak onderbouwd; een tweede laag vergroot de schijn van precisie. Het geeft meer voorstellen in beeld. En het is ongeveer het dubbele werk van fase 4 (gok). Het verschil per spiergroep zit bovendien al op drie plekken: de geschatte kracht per oefening, de mijlpalen per oefening en de nadruk per groep.

De eigenaar vroeg daarna uitdrukkelijk: kunnen we dat wel doen, maak het logisch, hoe ziet het eruit. Het antwoord: ja, het kan, en het kan kleiner dan het dubbele werk als de motor het vanaf het begin zo rekent. Hoe het logisch wordt staat in 4.8.

**Mijn advies over de volgorde: de motor in de eerste versie, de schermen in de fase direct erna.** De reden:

- De regels voor één niveau en voor een onderdeel zijn dezelfde functie, de ene keer over alle oefeningen en de andere keer over een deel ervan. Wie die functie in fase 4 meteen met een onderdeel als invoer bouwt, bouwt hem één keer. Eerst één niveau bouwen en later ombouwen is het dubbele werk waar het onderzoek voor waarschuwde.
- De schermen zijn het deel dat mis kan gaan: meer regels op een smal scherm en meer voorstellen. Die horen een eigen bouwmoment met Lookout en Pathfinder te krijgen, nadat het voorstel "Je bent sterker geworden" met één niveau op een echt toestel gezien is.
- Tot die schermen er zijn merkt de eigenaar niets van de stand: alles werkt als één niveau.

Dus niet in dezelfde stap als de rest van het niveau, maar ook geen verre fase: fase 4b, direct na fase 4 en voor de lichte week. Zie vraag 2.

### 4.8 De stand Per onderdeel

**Welke onderdelen, en waarom deze.** Twee onderdelen met een eigen niveau:

- **Bovenlichaam**: rug, borst, schouders, armen.
- **Benen en bil**: benen, bil, kuit.

De romp krijgt geen eigen niveau. De reden is eerlijkheid: het niveau verandert alleen het startvolume van de grote groepen en het tempo van het stilstandsignaal. De romp heeft bij elk niveau 2 sets en op Meer 4, en geen tilmijlpaal. Een niveau voor de romp zou een woord op het scherm zijn dat niets doet. Het blad zegt dat in één regel.

Fijner heb ik overwogen en laat ik liggen:

- **Duwen en trekken apart** (borst en schouders tegenover rug). Het zou "gevorderd in rug" letterlijk mogelijk maken. Maar armen horen bij allebei, elk onderdeel houdt dan maar twee oefeningen over om het niveau op te bouwen, en het verschil tussen duwen en trekken bij één persoon is in de praktijk klein vergeleken met het verschil tussen boven en onder. De echte scheefgroei bij iemand die veel loopt en klimt zit tussen benen en bovenlichaam.
- **Zeven groepen.** Zeven woorden, zeven voorstellen, en voor de meeste groepen geen oefening om het op te meten.

De indeling is een ontwerpkeuze; er is geen onderzoek naar (gok). Het verschil tussen rug en borst blijft zichtbaar waar het al zat: in de mijlpalen per oefening en in de nadruk per groep.

**Hoe een onderdeel uit je trainingen volgt.** Elke oefening hoort bij één onderdeel, via zijn hoofdspier in de oefeningenlijst (de spier met gewicht 1; zeker dat de lijst die kent). Een deadlift hoort bij Benen en bil, ook al werkt de rug mee; er wordt nooit dubbel geteld. Per onderdeel telt de app drie dingen, alle drie uit echte werksets (`isWorkSet` op `effectiveStrengthData`):

- **Trainingen van het onderdeel**: krachtlogs met minstens één werkset van een oefening uit dat onderdeel.
- **Tilmijlpalen van het onderdeel**: bankdrukken, drukken boven het hoofd, roeien en optrekken voor Bovenlichaam; squat en deadlift voor Benen en bil.
- **Eigen vooruitgang** op oefeningen van het onderdeel, ook toestellen.

Daarop draait dezelfde regel als in 4.4, alleen met de tellingen van het onderdeel:

- Naar Gevorderd: 36 trainingen van het onderdeel over minstens 12 weken, en twee tilmijlpalen van trede 1 op verschillende oefeningen van het onderdeel of eigen vooruitgang op twee oefeningen van het onderdeel. Bij Benen en bil zijn de twee tilmijlpalen dus precies squat en deadlift; wie op de beenpers traint gaat via eigen vooruitgang.
- Naar Ervaren: meer dan 730 dagen sinds je eerste werkset in het onderdeel, 100 trainingen van het onderdeel in de laatste 12 maanden, en twee tilmijlpalen van trede 2 of 300 trainingen van het onderdeel.
- De aanname zonder regel: Ervaren bij meer dan 730 dagen en 100 trainingen van het onderdeel in 12 maanden, anders Gevorderd. Nooit Beginner uit logs. Wie jaren loopt en net met het bovenlichaam begint, krijgt dus de aanname Gevorderd en zet Bovenlichaam zelf op Beginner bij "Klopt dit?". Dat is bewust: weinig logs in de app zegt niet dat je net begint.
- Het antwoord op de krachtvraag in de start geldt voor beide onderdelen.

In de stand Eén niveau draait precies dezelfde functie over alle oefeningen samen. Dat is de hele truc: één functie, met of zonder onderdeel.

**Hoe het de planning stuurt.** Voorbeeld: Benen en bil op Beginner, Bovenlichaam op Gevorderd.

- **Startvolume per groep.** Elke groep volgt zijn onderdeel. Rug en borst: Normaal 10, Meer 15. Benen: Normaal 8, Meer 12. De kleine groepen (schouders, armen, bil, kuit) hebben bij elk niveau dezelfde waarden; daar verandert het niveau niets.
- **Nadruk.** De plekken, de bodem, het maximum van drie en de beenregel veranderen niet: dat zijn vaste regels die voor iedereen gelden. Het niveau verandert alleen de getallen waarmee `focusPlan` begint. Een lager niveau vraagt minder sets, dus er blijft eerder ruimte over; het aantal plekken wordt er nooit hoger door dan de vaste grens.
- **Doorgerekend**, 3 trainingen van 60 minuten, borst op Meer: borst 15, rug 10, schouders 6, armen 4, benen 8, bil 4, kuit 4 is samen 51 en past niet in 48. Eén ronde zakken van de groepen op Normaal geeft borst 15, rug 9, schouders 5, armen 3, benen 7, bil 3, kuit 3: samen 45 van 48. Met één niveau Gevorderd stonden de benen op 9. Dit wordt een test.
- **De vaste regels gaan voor.** Benen op Beginner en drie beenzware loopdagen: de benen staan op hoogstens 6, zoals altijd. Benen op Ervaren en twee beenzware loopdagen: benen op Meer blijft uit. Het niveau maakt geen uitzondering op een regel die je benen spaart.
- **Uitleg.** De extra regel over hoeveel je overhoudt staat alleen bij oefeningen van een onderdeel op Beginner.
- **Stilstand** (pas in de fase met signalen): per oefening, met het tempo van het onderdeel van die oefening.
- **Wat één blijft voor de hele persoon.** De lichte week is een hele week en staat standaard aan zodra één onderdeel Gevorderd of hoger is. De herstart na een pauze telt alle kracht samen. Het doel, het aantal trainingen en de plekken hangen niet van het niveau af.

**De regels van de opslag en de voorstellen.**

- Elk onderdeel heeft zijn eigen reeks in dezelfde lijst, met `part` gevuld. Elke reeks groeit alleen.
- Zet je de stand aan, dan begint elk onderdeel op de aanname uit zijn eigen logs (of op je antwoord uit de start), zonder een regel te schrijven. Het blad vraagt per onderdeel "Klopt dit?".
- Hoogstens één voorstel voor een hoger niveau per acht weken, over beide onderdelen samen. Zijn beide tegelijk toe, dan één blad met beide, één Akkoord.
- Zet je de stand terug op Eén niveau, dan geldt weer de reeks zonder `part`, die al die tijd is blijven staan. De reeksen per onderdeel blijven bewaard en doen niets.
- Een wissel van stand verandert een lopend blok niet; het geldt vanaf het volgende blok, zoals elk ander niveau.

**Hoe het eruitziet, op 360 px.** Alles met bestaande onderdelen, geen nieuwe kleur.

Het blad Je niveau, van boven naar beneden:

1. `SheetGrip`, `Eyebrow` "Kracht", titel "Je niveau".
2. Een `Segmented` met `tall`, label "Hoe de app je niveau bijhoudt": "Eén niveau" en "Per onderdeel". Eronder één zin: "Kies per onderdeel als je benen veel sterker of zwakker zijn dan je bovenlichaam."
3. In de stand Per onderdeel twee rijen in `SheetRows`, elk met een naam, rechts het niveau, en eronder in `ink-dim` waar het op rust:
   - "Bovenlichaam" met rechts "Gevorderd" en eronder "Sinds 3 december, na 70 kg bankdrukken voor 5."
   - "Benen en bil" met rechts "Beginner" en eronder "Dat koos je zelf op 5 december."
4. Eén regel in `ink-dim`: "Je romp heeft geen eigen niveau. Daar verandert het niets."
5. `TextButton` "Annuleren".

In de stand Eén niveau staat op de plek van punt 3 en 4 de lijst uit 4.5. Wisselen tussen de twee standen verandert alleen wat eronder staat; er klapt niets uit.

Tik op een rij opent een tweede blad (eigen `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`, de rij krijgt `data-sheet-from`):

1. `Eyebrow` "Je niveau", titel "Bovenlichaam".
2. Waar het op rust, in drie korte regels met een getal en wat het betekent: "41 trainingen met bovenlichaam in 16 weken." "Gehaald: 70 kg bankdrukken voor 5, en 8 keer optrekken." "Volgende: nog 5 kg op de bankdruk voor 5."
3. Drie rijen: Beginner, Gevorderd, Ervaren, elk met wat het hier verandert ("Normaal is 8 sets per week voor rug en borst." of "Normaal is 10 sets per week voor rug en borst."), met een vinkje bij de gekozen.
4. "Geldt vanaf je volgende blok." als er een blok loopt.
5. `TextButton` "Annuleren".

De wizard:

- Stap 1, de regel over je niveau: "Je niveau: bovenlichaam gevorderd, benen en bil beginner. Klopt dit?" met `TextButton` "Aanpassen". Dat zijn op 360 px twee regels tekst.
- Stap 4: het getal onder een groep is al het getal van zijn onderdeel. Alleen waar het niveau het getal lager maakt staat er een halve zin bij: "8 sets per week. Genoeg om vooruit te gaan. Je benen staan op beginner."
- Stap 5: "Doel: spiermassa. Niveau: bovenlichaam gevorderd, benen en bil beginner."

Het voorstel heet "Je benen zijn sterker geworden" of "Je bovenlichaam is sterker geworden", met de opbouw uit 4.4 en als gevolg alleen wat voor dat onderdeel verandert: "Benen en bil wordt gevorderd. Normaal wordt daar 10 sets per week in plaats van 8."

Het blad Mijlpalen groepeert de lijst met een `Eyebrow` per onderdeel.

Standen: een onderdeel zonder logs toont "Nog geen trainingen. De app neemt gevorderd aan."; laden toont de kop en twee grijze rijen; fout "Je niveau kon niet geladen worden." met `SecondaryButton` "Opnieuw proberen".

**Wat het extra kost, per fase** (mijn schatting, gok):

- Fase 1: bijna niets. `focusPlan` krijgt het niveau per groep als invoer in plaats van één niveau; in fase 1 is dat voor elke groep Gevorderd.
- Fase 4: ongeveer een kwart erbij in de motor. De functie krijgt een onderdeel als invoer, elke oefening krijgt een onderdeel, en de grenstests draaien twee keer. De opslag kost niets extra: het veld `part` zat er al in.
- Fase 4b: de schermen. Eén bouwmoment voor sonnet met Lookout en Pathfinder: de schakelaar, de twee rijen, het tweede blad, de drie regels in de wizard, de naam van het voorstel.
- Fase 5: één regel (de lichte week staat aan zodra één onderdeel Gevorderd of hoger is).
- De fase met signalen: het tempo per onderdeel, klein.

Samen ongeveer de helft van fase 4 erbij, in plaats van het dubbele. Dat het minder is dan het onderzoek schatte komt door twee keuzes: de romp krijgt geen eigen niveau, en de motor rekent vanaf het begin per onderdeel.

Bewust niet in deze stand: geen zeven niveaus, geen niveau per losse spier, geen niveau voor de romp, geen eigen lichte week per onderdeel, geen totaalscore over de onderdelen, geen uitzondering op de beenregel of de plekken.

## 5. Wat het doel echt verandert in de motor (onderdeel b)

Alles is een pure functie in `src/engine/`, zonder klok, zonder toeval, zonder AI. Bij gelijke stand wint de vaste volgorde, zoals `weekFromRules` nu al doet (zeker).

### 5.1 Sets per spier per week

- Spiermassa (`uiterlijk`): elke doelspier 10, band 6 tot 20. Zoals nu (zeker).
- Maximale kracht (`kracht`): elke doelspier 8, hoogstens 10, en elke spier op twee dagen. Zoals nu (zeker).
- Algemene fitheid (`fitheid`, nieuw): elke doelspier 6, hoogstens 10 (zeker dat `groeiMin` 6 is; dat fitheid daarop komt is de keuze).
- Sterk voor de berg (`lopen_bergen`): nieuwe waarden, besloten.

**Sterk voor de berg, wat er verandert in `forgeSlim.ts`.** De groepswaarden die besloten zijn: benen 8, bil 4, kuit 6, romp 2, rug, borst en schouders 6, armen 4. Per spier in `RUN_HILLS`:

- Bovenbeen voor en achter, bil: 8. Onveranderd.
- Kuit: van 8 naar 6.
- Borst, brede rug, schouders opzij: van 4 naar 6.
- Bovenrug: 6. Onveranderd.
- Schouders achter, biceps, triceps: 4. Onveranderd.
- Scheen: 2. Onveranderd.
- Romp (`core`): nieuw, 2. De spier wordt een doelspier zodra hij een doel boven 0 krijgt, zoals de scheen nu (zeker dat `muscleBudget.ts` dat zo beschrijft).

In `RUN_HILLS_MAX`: brede rug en bovenrug van 6 naar 15; schouders opzij en achter van 6 naar 9; borst, biceps en triceps blijven 6; benen en kuit blijven 10; romp 4; scheen blijft 4.

**De keuze bij rug en schouders.** Het code-onderzoek wees erop dat een maximum van 15 via de bestaande `focusTargets` nooit bereikt wordt: die geeft anderhalf keer het doel, dus 9. Mijn keuze, met reden:

- Voor de **rug** blijft het maximum 15. Een blok uit de wizard heeft `focus.levels`, en dan zet `focusPlan` het doel op het niveau Meer, dus 15, begrensd door het maximum (3.4). De rug draagt de rugzak; dit is de groep waarvoor het bergdoel nadruk wil toelaten.
- Voor de **schouders** wordt het maximum 9 en niet 15. Meer is voor schouders bij elk doel 9; een hoger plafond dan het niveau ooit vraagt is een getal dat niets doet en alleen een test laat omvallen.
- Een oud blok zonder `levels` blijft via `focusTargets` op 9 uitkomen voor de rug. Dat is geen fout: het is wat dat blok vandaag ook doet in verhouding, en het verandert pas als de eigenaar het blok in de wizard opnieuw bevestigt.

De proef van het code-onderzoek draaide met schouders opzij op 15 en schouders achter op 6. Met mijn waarden (beide 9) moet de bouwer hem opnieuw draaien; ik verwacht dezelfde omvallende tests met andere getallen (waarschijnlijk).

**Wat er in `forgeSlim.test.ts` omvalt en hoe het wordt aangepast** (zeker voor welke regels, uit de proef; de nieuwe getallen bij schouders volgen uit mijn keuze):

- Regel 223, "lopen en bergen volgens het onderzoek": de kuit gaat van 8 naar 6. De bewering wordt bovenbeen voor en achter en bil 8, kuit 6.
- Regel 224: borst, brede rug en schouders opzij gaan van 4 naar 6; schouders achter, biceps en triceps blijven 4. Erbij: romp 2.
- Regel 237, "de maxima uit het onderzoek": brede rug en bovenrug 15, schouders opzij en achter 9, borst, biceps en triceps 6. Erbij: romp 4. Regel 236 (benen en kuit 10) blijft.
- Regel 286 tot 289, "focus op schouders gaat van 4 naar 6 (het maximum)": de schouders opzij worden met focus 9 (6 keer anderhalf, precies het nieuwe maximum). De test die de regel van het maximum bewaakt verhuist naar de biceps (van 4 naar 6, maximum 6), en er komt een bewering bij voor schouders opzij 9. De titel verandert mee.
- Regel 303, "drie beenzware duurdagen": van 6, 6, 6, 8 naar 6, 6, 6, 6. De titel wordt "de kuit blijft 6".
- Regel 308, "twee beenzware dagen en een rustige loop": van 8, 8, 8, 8 naar 8, 8, 8, 6.

Geen test wordt weggehaald; elke aanpassing staat met oud en nieuw getal in de commit. De andere zes bestanden met het bergdoel bleven in de proef groen (zeker): `weekFromRules.test.ts`, `muscleWeek.test.ts`, `mountainMuscles.test.ts`, `muscleBudget.test.ts`, `strengthBlock.test.ts` en `src/storage/forgeSlimBackup.test.ts`.

Wat het verder raakt:

- Het commentaar boven `RUN_HILLS` (regel 23 tot 28) zegt nu dat de kuit niet meezakt en de romp geen doel heeft. Dat wordt herschreven.
- `weekFromRules` plant door de nieuwe waarden meer sets voor borst, brede rug en schouders (in de proef 7 in plaats van 4) en minder voor de kuit (ruim 6 in plaats van ruim 8). De tijd per dag verandert dus voor wie dit doel heeft. `kaart:vergelijk` en de gouden scenario's zijn in de proef niet gedraaid; de bouwer draait ze en verklaart elk verschil.
- **De romp kan nu nergens geplaatst worden.** Dit is de kern van de bouwtaak voor de romp (zeker, uit de proef): `PREFERENCE` heeft geen regel voor `core`, en `PATTERNS` bevat het patroon `core` bij geen enkele dagsoort. Met alleen een doel van 2 meldt de week "Je romp komt op 0 van 2: meer past niet in deze week." Wat erbij moet in `weekFromRules.ts`:
  - een regel in `PREFERENCE` voor `core`: pallof press, kabelcrunch, hangend been heffen, en als laatste de plank voor een sportschool zonder kabel;
  - het patroon `core` in `PATTERNS` bij elke dagsoort, als laatste in de volgorde, zodat de romp na de grote oefeningen komt;
  - `MIN_PER_SET` hoeft niet te veranderen: alles buiten de grote oefeningen rekent al 2 minuten (zeker).
  Bij de andere drie doelen heeft de romp geen doel en wordt er dus niets geplaatst; hun weken veranderen niet.
- Er zijn vijftien oefeningen met `core` als hoofdspier, waarvan zes met gewicht of kabel (zeker). De keuze voor pallof press vooraan is de mijne (gok): tegen draaien in met een rugzak op is wat het bergdoel vraagt.
- Een plank is een houding en loopt niet door het rekenmodel maar door de ladder en op tijd (waarschijnlijk). Of een houding in Week per spier meetelt als set voor de romp is niet nagelopen (gok). Daarom staan de oefeningen met kabel vooraan; de bouwer bevestigt het in `muscleVolume.ts` en meldt het als een plank niet telt.
- In de tests betekent `priority: 'core'` kernoefening van de training en niet romp (zeker). Wie naar beweringen over de romp zoekt filtert dat weg.
- Het woord: de app toont nu "Core" als naam (zeker); op de nieuwe schermen staat "romp". Of het bestaande label meeverandert is een tekstkeuze voor de bouwer met de coördinator.
- Er komt een nieuwe test bij: bij Sterk voor de berg heeft de romp minstens 2 sets in een week van 3 trainingen of meer, en staat hij niet in `short`.

Nieuw en wezenlijk voor alle doelen: ze gelden ook bij Vast. Week per spier toont ze altijd. Slim of vast bepaalt alleen nog hoe een training korter wordt als de tijd op is. De instelling `krachtDoel` zegt nu "Bepaalt bij Slim hoeveel sets elke spier per week nodig heeft"; die zin verandert bewust.

### 5.2 Herhalingen en sets per oefening

Besloten: herhalingen bewegen mee met het doel, als instelling ("Herhalingen volgen je doel", advies aan).

**Hoe het in de code past** (zeker, gelezen door het code-onderzoek):

- De training leest het doel nergens. `forgeWorkout.ts` neemt de herhalingen letterlijk uit de tekst van het slot (`parseReps(slot.reps)`) en geeft die als plan mee aan `prescribe`.
- In `prescribe` wint het plan van het bereik dat het model zelf afleidt (`strengthModel.ts` regel 816 tot 821); `deriveRange` is alleen de terugvaller. Er is dus geen botsing.
- De zwaarte schuift vanzelf mee: het gewicht is het zwaarste waarmee de geschatte kracht nog het laagste aantal herhalingen haalt. Een lager bereik geeft een zwaarder gewicht zonder extra code.
- Een doelwissel is voorzien: ligt het nieuwe bereik ver van de vorige training, dan mag het gewicht vrij meebewegen, ook lichter dan vorige keer (`sameGoal`, regel 859).

De bouw is dus klein en zit op één plek: een nieuwe pure functie `aimPrescription(doel, soort oefening)` geeft herhalingen en het hoogste aantal sets per oefening, en `toSlots` in `weekFromRules.ts` (regel 313) vult daarmee `slot.reps` in plaats van de drie vaste teksten van nu ('12-15' voor kuit en scheen, '6-10' voor grote oefeningen, '10-12' voor de rest). `forgeWorkout.ts` en `strengthModel.ts` veranderen niet.

- Spiermassa: groot 6 tot 10, klein 10 tot 15, kuit 12 tot 15. Hoogstens 5 sets per oefening.
- Maximale kracht: de eerste grote oefening van de dag 3 tot 6 met 4 of 5 sets, de andere grote 5 tot 8, klein 8 tot 12.
- Sterk voor de berg: benen 8 tot 12 met een voorkeur voor eenbenig, kuit 12 tot 20, romp 10 tot 15 of bij een houding 45 seconden, bovenlichaam 8 tot 12.
- Algemene fitheid: alles 8 tot 12, hoogstens 3 sets per oefening.

De bereiken zijn een keuze binnen de gangbare richting (waarschijnlijk juist als richting; de grenzen zijn een keuze). Staat de instelling uit, dan stuurt het doel alleen het aantal sets en blijven de teksten van nu.

Valkuilen voor de bouwer (zeker, uit het code-onderzoek):

- Een bereik waarvan het eerste getal nul is of het tweede kleiner dan het eerste wordt genegeerd.
- Een houding moet als "45s" in `reps` staan en loopt dan het pad op tijd.
- Bij Ruilen vervalt het bereik uit het plan en geldt weer wat het model afleidt. Dat is bestaand gedrag en blijft zo.
- De bereiken 3 tot 6 en 8 tot 12 zijn breder dan wat het model zelf ooit afleidt (altijd drie breed). Eén test op 3 tot 6 bewijst dat "Afvinken telt als het doel" met de ondergrens van het plan blijft werken.

Het doel stuurt alleen de herhalingen van trainingen die de regel samenstelt. Kiest de eigenaar "Je huidige trainingen houden", dan houden die hun eigen herhalingen, en het overzicht zegt dat: "Je eigen trainingen houden hun herhalingen."

### 5.3 De trainingen zelf

Besloten: de app mag trainingen zelf samenstellen. `weekFromRules` maakt uit dagen, minuten, doel, focus en je loopdagen de week. Wat eraan verandert:

- `focus` wordt de uitkomst van `focusPlan` (een doel per groep) in plaats van één groep (nu `focus?: FocusGroupId`, zeker).
- `StrengthAim` krijgt `fitheid`; bij fitheid kiest `dayKindsFor` bij 3 dagen altijd heel lichaam.
- De herhalingen komen uit `aimPrescription` (5.2).
- Een vaste opzet kan worden meegegeven.
- De romp krijgt een voorkeursoefening en een plek in elke dagsoort (5.1).

Uit de uitkomst maakt een nieuwe functie echte trainingen: per dag een `SessionTemplate` met `type: 'strength'`, een naam ("Heel lichaam A"), de oefeningen, een `baseStressProfile` dat bij de dagsoort hoort en geen vaste weekdag. De id is uniek per blok, bijvoorbeeld `tpl_kb_<blok-id>_1`. Een gemaakte training wordt nooit overschreven of verwijderd: logs wijzen ernaar en historie is append-only. Pas je het blok aan, dan komen er nieuwe ids.

Ingebouwde sjablonen worden bij elke start teruggezet (zeker). Of een sjabloon met een onbekende id daarbij blijft staan is niet nagelopen (waarschijnlijk wel; de bouwer bewijst het met een test).

### 5.4 De planner

De planner verandert niet. `strengthScheduling.ts` neemt de eerste N uit `sessionTemplateIds` en beslist alleen waar ze komen (zeker). De pagina maakt een concept van `StrengthProgramStrategy`, rekent het voorstel met `computeStrengthPlacementPlan` en toont het gevolg met `blockEffect`. Akkoord roept `activateStrengthProgram(concept)` aan, dat het voorstel opnieuw vers rekent en schrijft (zeker). Deze en volgende week alleen via de knop op Klaar.

Volgorde bij Akkoord, alles of niets: eerst de gemaakte trainingen, dan doel, niveaus per groep en eventueel je niveau in de instellingen, dan `activateStrengthProgram`. Liever één transactie; of de opslaglaag dat over deze winkels toelaat is niet gelezen (gok). Zie randgeval R12.

## 6. De opgeslagen vorm (onderdeel c)

Uitgangspunt: alles komt erbij, niets verandert van betekenis, het schemanummer blijft. Dat is het patroon van `migrateForgeSlim` (zeker).

### 6.1 StrengthAim

- De waarden `uiterlijk`, `kracht` en `lopen_bergen` blijven. Alleen de labels worden Spiermassa, Maximale kracht en Sterk voor de berg. Erbij: `fitheid`.
- Waarom geen nieuwe namen: `normalizeStrengthSettings` laat een onbekende waarde vallen en neemt dan het advies (zeker). Hernoemen zou elke oude back-up stil op het advies zetten. De prijs: de naam in de code wijkt af van het label; één regel commentaar bij `STRENGTH_AIMS` legt dat uit.
- Een oudere app die een back-up met `fitheid` leest valt terug op Spiermassa. Aanvaardbaar.
- Geen stap in `src/storage/migrations.ts` nodig (waarschijnlijk; dat bestand zelf is niet gelezen, wel `migrationsSettings.ts`). Wel aanraken: `strengthSettings.ts`, `forgeSlim.ts`, `weekFromRules.ts`, `settingsDefs/forge.ts`, `settingsSummary.ts`, `ForgeGroup.tsx`, `backupClean.ts`, `backupMerge.ts` en `instellingen-foto.json` (zeker dat ze `strengthAim` of `krachtDoel` raken).
- De nieuwe bergwaarden zijn geen opgeslagen vorm: ze staan in de code. Wie een eigen doel per spier zette in Week per spier houdt dat (`budgetChanges`, append-only).

### 6.2 Nadruk als niveaus

Nu: `forgePlan[blok-id].focus = { muscles, from }` (zeker). Erbij, optioneel:

- `focus.levels`: per groep `onderhouden`, `normaal` of `meer`. Groepen die ontbreken zijn Normaal.
- `focus.muscles` blijft en is de vereniging van de spieren van de groepen op Meer, zodat alles wat nu `muscles` leest blijft werken.

De plekken en de sets worden niet opgeslagen: ze volgen uit niveaus, doel, je niveau, aantal en minuten.

`cleanForgePlan` moet het veld kennen: een onbekende groep of een onbekend niveau valt weg en telt als overgeslagen; meer dan drie keer Meer wordt de eerste drie in `FOCUS_ORDER`. Een oude back-up zonder `levels` blijft een blok zonder `levels` en rekent met `focusTargets` zoals nu (3.4); er wordt niets stil omgezet. Een oudere app die een nieuwe back-up leest gooit het veld waarschijnlijk weg en houdt `muscles` (waarschijnlijk; de test in R8 bewijst het).

De velden `musclePriorities` en `muscleMaintenance` op de strategie worden door geen motor gelezen (zeker). Ik gebruik ze niet; opruimen is I-316.

### 6.3 Het blok

`StrengthProgramStrategy` krijgt twee optionele velden: `minutesPerSession` (45, 60 of 75) en `generated` (waar als de trainingen uit de regel komen). `splitType` is al een vrije tekst (zeker) en krijgt de waarden `auto`, `full_body`, `upper_lower` en `upper_lower_upper`. `plannedBlockWeeks` bestaat al (zeker).

De back-up leest strategieën met alleen een controle op de id (`cleanList(..., hasId, ...)`, zeker), dus extra velden gaan mee zonder stap. Een test bewijst dat een oude back-up hetzelfde blok geeft als nu.

### 6.4 Je niveau en de mijlpalen

- `levelHistory`: de lijst uit 4.2, met het optionele veld `part` (`boven` of `benen`). Alleen toevoegen. Een kapotte regel of een onbekend `part` valt weg en telt; de volgorde blijft. In de stand Eén niveau wordt nooit een `part` geschreven en tellen regels met een `part` niet mee.
- `levelAsked`: per mijlpaal de dag van Liever niet, zodat hetzelfde voorstel niet terugkomt.
- Geen nieuw veld voor man of vrouw: de mijlpalen lezen de bestaande instelling `figure` via `resolveFigure` (4.4). Die is al optioneel en zonder migratie (zeker).
- `levelMode`: `een` of `onderdeel`. Optioneel; ontbreekt het of staat er iets onbekends, dan geldt één niveau. Het veld komt in fase 4 in de opslag; de schakelaar die het zet komt in fase 4b.
- De gehaalde mijlpalen: een eigen lijst onder een eigen sleutel, naar het voorbeeld van `storage/skillGoals.ts` met `SKILL_GOALS_KEY`, `backupApply.ts` en `backupExport.ts` (zeker dat dat patroon bestaat). Mee in de export; een kapotte regel telt als overgeslagen.
- Een oude back-up heeft niets hiervan en blijft zoals hij is; het niveau wordt dan aangenomen en de mijlpalen worden bij de eerste keer openen uit de logs berekend. Dat geeft in één keer een rij mijlpalen met de datum van toen. Dat is juist, maar er hoort geen stroom meldingen bij (R36).

### 6.5 Markeringen op een week: lichte week en herstart

`forgePlan[blok-id].lightWeeks`: een lijst van `{ weekStart, setsFactor, weightFactor?, from, at, undoneAt? }`, met `from` gelijk aan `blokeinde`, `pauze` of later `signaal`. Alleen erbij; terugdraaien is `undoneAt` op dezelfde rij. De lichte week en de herstart na een pauze gebruiken dezelfde lijst: het is in beide gevallen een week waarin Forge minder sets geeft, bij de herstart ook een lager gewicht. De instellingen zijn gewone keuzes in `settingsDefs/forge.ts`.

### 6.6 Gemaakte trainingen

Gewone `SessionTemplate`-rijen. Ze gaan mee in de export zoals elke training (waarschijnlijk). Geen nieuwe winkel.

## 7. De lichte week en het blokeinde

### 7.1 Wat het is

Eén week met ongeveer de helft van de sets, hetzelfde gewicht, en bij elke set twee herhalingen meer over dan normaal. Geen stop. Op het scherm heet het altijd "lichte week".

Eerlijk over het bewijs: trainers zijn het erover eens dat een lichte week in elk blok kan en dat hoe vaak afhangt van de sporter, maar een aantal weken geven ze niet; een volledige week stoppen gaf in onderzoek geen voordeel (zeker voor beide uitspraken). De app belooft daarom niets over groei. De tekst zegt: "Een week met minder sets om te herstellen."

### 7.2 Wanneer: eerst alleen het blokeinde

Besluit 10 van 3 december: rustweek op signalen met een maximum, instelbaar (zeker). De eigenaar koos op 5 december de volgorde: eerst het blokeinde, de signalen later.

**In de eerste bouw:**

- Aan het eind van een blok van 6 of 8 weken stelt de app voor dat het nieuwe blok met een lichte week begint. Bij 4 weken niet. Bij niveau Beginner staat de schakelaar standaard uit.
- Het maximum: hoogstens 8 weken tussen twee lichte weken. Is die grens bereikt en loopt het blok nog (bijvoorbeeld na Liever niet en vier weken door), dan komt het voorstel los, als eigen blad met dezelfde opbouw als punt 5 en 6 van 7.3.

Instelbaar in Instellingen onder Forge: "Lichte week" aan of uit (advies aan), "Hoogstens zoveel weken ertussen" (advies 8), "Hoeveel lichter" (advies de helft). Elk met één zin uitleg.

**Later, als eigen bouwmoment:** de signalen (stilstand per niveau, structureel twee herhalingen minder over dan gepland, herstel en slaap die de app al kent). Eerst naspelen met echte logs via de skill `naspelen`, zodat duidelijk is hoe vaak elk signaal zou afgaan. Pas daarna bouwen. Elk signaal wordt apart instelbaar en de app plant nooit zelf. Zie fase 8.

### 7.3 Samen met stap 4 van I-309

Stap 4 van I-309 is het blokeinde als één voorstel "Nieuw blok" met Akkoord; Liever niet is vier weken doorlopen (besluit 3 december, zeker). De bestanden die de inventaris daarvoor noemt, `budgetTuning.ts` en `BlockEndProposal.tsx`, bestaan nog niet (zeker). Stap 4 is dus nog niet gebouwd.

Fase 5 van dit plan ís stap 4 van I-309, één keer gebouwd, met de lichte week erin. Het blad aan het blokeinde, van boven naar beneden:

1. `SheetGrip`, `Eyebrow` "Krachtblok", titel "Je blok is klaar".
2. De feitregel van het blok dat afloopt, en als er in dit blok een mijlpaal gehaald is die ene regel.
3. "Nieuw blok: zelfde trainingen, 8 weken, tot 26 maart 2027." Volgt uit het aflopende blok.
4. Stond er nadruk in het blok: "Je nadruk lag 8 weken op rug en armen." met `TextButton` "Nadruk wisselen", die de wizard opent op de stap nadruk. Zonder tik blijft de nadruk.
5. Ligt er een voorstel voor een hoger niveau, dan staat het hier als regel met wat het verandert, en geldt het met hetzelfde Akkoord. Er komt dan geen los voorstel.
6. Bij 6 of 8 weken een `Toggle` "Begin met een lichte week", met eronder wat het betekent in getallen: "Week 1: de helft van je sets, zelfde gewicht. Houd bij elke set 2 herhalingen meer over."
7. Wat verandert in je planning, uit `blockEffect`.
8. `AskButtons`: "Liever niet" en "Akkoord". Daaronder `TextButton` "Zelf samenstellen", die de wizard opent.

Eén Akkoord, één mint. De `Toggle` is een keuze binnen het voorstel, geen tweede vraag.

Standen: bezig ("Bezig…", tijdsgrens 15 seconden); fout ("Opslaan lukte niet. Er is niets veranderd." in amber); geen lege stand, want het blad bestaat alleen als er een blok afloopt.

### 7.4 Hoe het werkt in de motor

- De lichte week is een markering op een week, geen andere training. De planner plaatst dezelfde trainingen op dezelfde dagen; `strengthScheduling.ts` en de gouden scenario's bewegen niet.
- Forge leest de markering als hij de training van die dag opbouwt (`planExercise` in `forgeWorkout.ts`, zeker dat daar de sets en het plan per oefening ontstaan): per oefening de helft van de sets, naar boven afgerond, nooit minder dan 1; de kern blijft, extra oefeningen met 1 set vallen het eerst weg. De twee herhalingen meer over gaan als `rir` in het plan mee; `prescribe` zelf verandert niet (waarschijnlijk dat dit zo kan, omdat het plan al een `rir` mag dragen; de bouwer bewijst het met een test). Bovenaan de training staat in ijsblauw: "Lichte week. Zelfde gewicht, minder sets, houd 2 herhalingen meer over."
- Week per spier toont in die week de gehalveerde doelen met de regel "Lichte week", zodat de week niet als tekort kleurt.
- Sets uit een lichte week tellen niet als stilstand; een gehaald gewicht telt wel voor een mijlpaal.
- Logs worden nooit aangepast.

### 7.5 Lopen en bergen in de lichte week

Besloten: minder lopen is een eigen voorstel, niet in hetzelfde Akkoord.

- Na Akkoord op de lichte week verschijnt één vervolgvoorstel: "Ook je lopen een week lichter? Ongeveer 30 procent minder kilometers." met Liever niet en Akkoord en de week eronder. Dat gaat via de bestaande rustweek van het loopprogramma (`restWeek.ts` bestaat met `restWeekChange` en een voorstel om een rustweek over te slaan, zeker; of het een week ook lichter kan maken in plaats van overslaan is niet gelezen, gok).
- Staat er in die week al een rustweek van het loopprogramma, dan komt het vervolgvoorstel niet en zegt het blad: "Je loopt die week al rustig."
- Staat er een bergtocht in die week, dan komt daarvoor een derde, apart voorstel (verplaatsen of korter). Liever niet laat de tocht staan.
- De reden: het doel blijft het doel. Wie voor de berg traint wil misschien wel minder sets maar niet minder kilometers.

## 8. Na een pauze: rustig terug beginnen

### 8.1 Waarom dit nodig is en waar het op rust

De eigenaar vroeg: waarom nodig, en waar is het op gebaseerd. Het antwoord in twee delen.

**Waarom geen lager niveau.** Vier redenen:

- Het niveau stuurt hoeveel sets je krijgt en hoe snel stilstand een signaal is, niet het gewicht. Een lager niveau lost het probleem van te zwaar beginnen dus niet op.
- Wat je kwijt bent komt snel terug. In onderzoek bij oudere mannen was minder dan acht weken nodig om na twaalf weken stoppen de oude kracht terug te hebben (zeker voor die ene studie, een kleine groep). De vuistregel uit de praktijk is dat terugkomen ongeveer de helft van de pauze kost (waarschijnlijk voor de richting, gok voor het getal). Een lager niveau zou na een paar weken alweer fout staan en een tweede voorstel vragen om terug omhoog te gaan.
- Het niveau is iets van jou over jaren; een pauze of blessure is tijdelijk.
- Geen enkele bron stelt een lager niveau na een pauze voor. Ze beschrijven allemaal een regel voor de herstart.

**Waarom wel een herstart.** De app schrijft het gewicht voor uit je geschatte kracht van voor de pauze. Na tien weken stilstaan krijg je zonder regel dus het gewicht van tien weken geleden. Of het rekenmodel zelf al rekening houdt met de tijd sinds de laatste training is niet gelezen (gok). De bouwer leest dat eerst: doet het model dat al, dan vervalt het deel over het gewicht en blijft alleen het deel over de sets.

**Waar de getallen op rusten.**

- De drempel van 28 dagen: een samenvatting van 103 studies naar stoppen met trainen laat zien dat kracht bij jonge volwassenen ongeveer vier weken vrijwel gelijk blijft en dat het verlies daarna versnelt (waarschijnlijk; het is de lezing van die samenvatting door een tweede bron). Twee weken geeft geen meetbaar verlies.
- Boven 65 jaar gaat het verlies ongeveer twee keer zo snel (waarschijnlijk, dezelfde bron). Daarom is de drempel dan 14 dagen. Dat getal zelf is afgeleid, niet gemeten (gok).
- Spiermassa begint pas na ongeveer 7 tot 20 weken te zakken (waarschijnlijk).
- Het gewicht bij de herstart, 80 procent na een korte pauze en twee derde na een lange: praktijkregel van één schrijver, door geen studie getoetst (gok).
- De helft van de sets in week één en driekwart in week twee: volgt uit "begin licht" en uit het bewijs dat vasthouden weinig kost. Geen studie bepaalt dit (gok).

Samengevat: dat er na vier weken iets verandert en dat het snel terugkomt is redelijk onderbouwd. De precieze percentages zijn een voorzichtige praktijkregel. Daarom is het een voorstel met Akkoord, tijdelijk, instelbaar en terug te draaien, en verandert het niets blijvends.

### 8.2 De regel

Een pure functie `restartPlan(dagen sinds de laatste krachtlog, leeftijd of onbekend)`:

- **Korter dan de drempel** (28 dagen, of 14 boven 65 jaar): niets.
- **4 tot 8 weken pauze**: week één 80 procent van het voorgeschreven gewicht en de helft van de sets; week twee 90 procent en driekwart van de sets; daarna het gewone blok.
- **Langer dan 8 weken, tot een jaar**: week één twee derde van het gewicht en de helft van de sets; week twee driekwart van het gewicht en driekwart van de sets; week drie 85 procent en alle sets; daarna het gewone blok. De tussenstappen in week twee en drie zijn mijn invulling (gok).
- **Langer dan een jaar**: hetzelfde als hierboven, met de regel erbij: "Na zo'n lange pauze is dit een voorzichtig begin. Kies gerust lichter; de app rekent mee met wat je doet."

Kent de app je leeftijd niet, dan geldt 28 dagen. Er komt geen nieuw veld voor leeftijd; of de app een geboortejaar heeft is niet gelezen (gok).

Een pauze telt vanaf je laatste krachtlog, niet vanaf je laatste training in het algemeen. Wie is blijven lopen heeft voor kracht toch een pauze gehad.

### 8.3 Het voorstel

Zodra de drempel voorbij is en er weer een krachttraining gepland staat, komt er één voorstel in de gewone voorstelstroom, en dezelfde regel staat bovenaan de eerstvolgende krachttraining. Het blad (`ForgeSheet`, `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`):

1. `Eyebrow` "Kracht", titel "Rustig terug beginnen".
2. Het droge feit: "Je laatste krachttraining was 6 weken geleden."
3. Wat de app voorstelt, in getallen met uitleg: "Deze week: 80 procent van je gewicht en de helft van je sets. Volgende week: 90 procent en driekwart. Daarna je gewone blok."
4. Eén voorbeeld uit je eigen training: "Squat: 80 kg in plaats van 100 kg, 2 sets in plaats van 4."
5. Waarom: "Na vier weken zakt je kracht een beetje. Het komt snel terug."
6. "Je niveau en je mijlpalen blijven zoals ze zijn."
7. `AskButtons`: "Liever niet" en "Akkoord".

Akkoord schrijft de weken als rijen in `lightWeeks` met `from: 'pauze'` en de factoren. Liever niet schrijft niets; het voorstel komt voor deze pauze niet terug. Tijdens de herstart staat bovenaan elke krachttraining in ijsblauw: "Rustig terug: 80 procent, minder sets." met `TextButton` "Stoppen met rustig terug", die `undoneAt` zet op de resterende weken.

Standen: bezig en fout zoals elk voorstel. Geen lege stand.

### 8.4 Hoe het werkt in de motor

- Dezelfde markering als de lichte week (6.5), met een `weightFactor` erbij. Forge past de factor toe op het gewicht dat `prescribe` teruggeeft, op dezelfde plek waar de lichte week de sets halveert. `prescribe` zelf verandert niet.
- De planner beweegt niet: dezelfde trainingen op dezelfde dagen.
- Sets uit een herstartweek tellen niet als stilstand. Ze mogen de geschatte kracht niet kunstmatig omlaag trekken: het model sluit sets met veel herhalingen over al uit (waarschijnlijk, `estimateSet` sluit sets boven een grens uit). De bouwer bewijst met een test dat de schatting na twee herstartweken niet lager staat dan ervoor door die weken alleen.
- Een herstart telt als lichte week voor het maximum van 8 weken: de teller begint opnieuw.
- Is het blok tijdens de pauze afgelopen, dan komt eerst het blad "Je blok is klaar". De schakelaar heet dan "Begin rustig terug" in plaats van "Begin met een lichte week" en volgt de regel uit 8.2. Eén blad, één Akkoord.
- Een voorstel voor een hoger niveau komt na een pauze pas terug op een mijlpaal die na de pauze is gehaald.

Instelbaar in Instellingen onder Forge: "Rustig terug beginnen na een pauze", advies aan, met "Na zoveel dagen" (14, 21, 28 of 42; advies 28). Eén zin uitleg: "Na vier weken zonder kracht begint de app een week of twee lichter. Je beslist zelf."

Bewust niet: geen lager niveau, geen verlies van mijlpalen, geen herstart zonder Akkoord, geen herstart voor lopen (dat heeft zijn eigen regels), geen vraag waarom je weg was.

## 9. Lopend blok, Doel afsluiten, Forge slim en de rij op Ascend (onderdeel d)

- **Lopend blok.** De pagina opent met alles van nu ingevuld. Niets verandert tot Akkoord. Op het overzicht kiest de eigenaar tussen aanpassen (einddatum blijft) en een nieuw blok (begint vandaag, het oude krijgt `completed`; zo doet `activateStrengthProgram` het al, zeker). Logs worden nooit herschreven.
- **Alleen doel of nadruk anders.** Geen wijziging in de planning, dus "Je planning klopt hier al mee." Akkoord schrijft dan alleen de instellingen. Nu gelden Doel en Slim of vast op het blad meteen zonder Akkoord (zeker); op de pagina gaat alles door één Akkoord.
- **Een oud blok zonder niveaus per groep.** Blijft rekenen zoals nu tot de eigenaar het in de wizard bevestigt (3.4).
- **Een hoger niveau tijdens een blok.** Geldt vanaf het volgende blok.
- **Blokeinde.** Zie 7.3.
- **Doel afsluiten.** Die flow is niet gelezen en de Lookout-controle (9c) staat nog open (zeker dat hij open staat; de rest gok). Voorstel: de flow verandert niet en raakt het Krachtblok niet aan. Sluit de eigenaar een bergdoel af terwijl het krachtdoel Sterk voor de berg is, dan toont het blad Krachtblok één regel: "Je bergdoel is afgesloten. Past je Krachtblok nog?" met `TextButton` "Krachtblok aanpassen". Geen stille wijziging.
- **Forge slim.** Slim of vast staat niet in de wizard. Het blijft een rij op het blad en in Instellingen en betekent nog maar één ding: hoe een training korter wordt als de tijd op is. De regels `AIM_FOCUS_VAST_LINE` en `MODE_VAST_LINE` in `strengthBlock.ts` zeggen nu dat doel en focus bij Vast niets doen; die worden herschreven. Het aanvullen op budget (`fillByBudget`) draait in schaduw en blijft dat.
- **De rij Kracht op Ascend.** Blijft, leest dezelfde `factLine`, opent het blad. De kaart-invariant dat Ascend, Forge, Instellingen en het blad dezelfde regel tonen geldt nu ook voor stap 1, stap 5, Klaar en het blad aan het blokeinde.
- **Het blad Krachtblok.** Wordt de plek om te bekijken: feitregel, doel, niveau, nadruk in woorden ("Meer: rug en armen. Onderhouden: borst."), Week per spier, Slim of vast, en één `SecondaryButton` "Krachtblok aanpassen". De stappen Trainingen, Doel en Focus in het blad vervallen in de fase opruimen. Dit vult het besluit van 3 december aan en vraagt een nieuw besluitbestand; het oude wordt niet herschreven.

## 10. Bouwplan (onderdeel e)

Voor alle fases: werk op een tak `claude/krachtblok-wizard`, bouwen alleen op het bouwmoment, vooraf `git log origin/main --grep` op de code uit de Inbox. Controles: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk`, en na een wijziging in `docs/` ook `npm run kennisindex:vergelijk` en `npx vitest run src/werkbriefjes.scan.test.ts`. Eén Warden en één Lookout per bouwmoment.

Wat in geen enkele fase mag bewegen:

- `src/storage/planGolden.test.ts`, scenario A en C.
- `scheduler.ts`, `weekReconciliation.ts`, `candidatePlacement.ts`, `strengthScheduling.ts` en de teksten daarin (die staan in opgeslagen voorstellen), en `strengthScheduling.test.ts`, met name de test dat het blad en `activateStrengthProgram` het voorstel met dezelfde argumenten rekenen.
- Historie: geen log, geen `MilestoneProgress`, geen `GoalMilestoneProgress`, geen `SkillStepProgress` en geen bestaande training wordt herschreven.
- De planner verandert alleen via een voorstel met Akkoord.
- De ingebouwde trainingen en het standaardprogramma (`defaultProgram.ts`, `buildDefaultStrengthProgramStrategy`).
- De rekenkern van de zwaarte (`strengthModel.ts`, `prescribe`, `deriveRange`), `forgeWorkout.ts` buiten de ene plek waar een weekmarkering gelezen wordt, en `strengthLevelFor` in `strengthReadiness.ts`.
- De bestaande stap over (weer) beginnen in de start en alles rond `beginnerStart`.
- De importkring: `strengthBlock.ts` nooit importeren in `strengthTraining.ts` of lagere modules; `muscleBudget.ts` nooit uit `forgeTimeCap.ts`.

### Fase 0: besluit (coördinator, geen bouw)

Een besluit in `docs/beslissingen/` met: de vier doelen, de nieuwe bergwaarden met de romp, nadruk als niveaus met plekken (en waarom geen punten), aanpassen op een eigen pagina, "Je trainingen", herhalingen volgen het doel, de lichte week eerst aan het blokeinde met lopen apart, het niveau met vraag en meegroeien, de stand Per onderdeel met twee onderdelen (motor in fase 4, schermen in fase 4b), man of vrouw uit de bestaande instelling Figuur, de herstart na een pauze, toestellen buiten de treden. Dit ontwerp gaat naar `docs/ontwerp/` met een regel in `docs/kennisindex/bronnen.json`. De onderzoeken blijven buiten de repo.

### Fase 1: doelen en nadruk in de motor (opus; poort Warden en Lookout)

Bestanden: `src/engine/strengthSettings.ts`, `forgeSlim.ts` en `forgeSlim.test.ts`, `focusAdvice.ts`, nieuw `src/engine/focusPlan.ts`, `muscleBudget.ts`, `strengthBlock.ts`, `forgeTimeCap.ts` (alleen waar het doel bij Vast wegvalt), `weekFromRules.ts` (alleen de romp: `PREFERENCE` en `PATTERNS`), `src/engine/settingsDefs/forge.ts`, `settingsSummary.ts`, `src/data/settingsChoices.ts`, `src/storage/migrationsSettings.ts`, `backupClean.ts`, `backupMerge.ts`, `instellingen-foto.json`, en waar Week per spier zijn doelen haalt (`muscleWeek.ts`, niet gelezen, gok op de naam). Tot fase 4 rekent `focusPlan` met niveau Gevorderd.

Eisen met een controleerbare uitkomst:

- E1.1 De labels zijn Spiermassa, Maximale kracht, Sterk voor de berg, Algemene fitheid; de opgeslagen waarden van de eerste drie zijn onveranderd. Test: een back-up met `uiterlijk` geeft na import label Spiermassa en dezelfde doelen per spier als voor de wijziging.
- E1.2 `fitheid` geeft 6 per doelspier en hoogstens 10. Test.
- E1.3 `RUN_HILLS` en `RUN_HILLS_MAX` hebben de waarden uit 5.1. De zes plekken in `forgeSlim.test.ts` (regel 223, 224, 237, 286 tot 289, 303 en 308) zijn aangepast zoals 5.1 beschrijft, met oud en nieuw getal in de commit. Geen test is verwijderd.
- E1.4 De romp wordt geplaatst: bij Sterk voor de berg heeft de romp minstens 2 sets in een week van 3 trainingen of meer en staat hij niet in `short`, voor 3 keer 60, 4 keer 60 en 4 keer 75 minuten. Nieuwe test. Bij de andere drie doelen is de week uit `weekFromRules` gelijk aan voor de wijziging. Test.
- E1.5 Week per spier toont de doelen van het krachtdoel ook bij Vast. Test: zelfde week, Vast en Slim, dezelfde doelen.
- E1.6 `focusPlan` geeft voor de vier voorbeelden uit 3.7 exact de genoemde sets. Vier tests.
- E1.7 Het aantal plekken is voor de negen gevallen uit 3.3 wat daar staat, of de lijst in het ontwerp is aangepast aan de motor met de reden erbij. Test per geval.
- E1.8 Er wordt nooit opgevuld. Test: voorbeeld drie houdt 17 over.
- E1.9 Past het niet: eerst Normaal tot de bodem, dan Meer tot 12, dan een weigering met reden; zonder Meer zakt alles naar Onderhouden. Test per stap, waaronder 2 keer 45 minuten.
- E1.10 Een vierde groep op Meer wordt geweigerd door de motor, niet alleen door het scherm. Test.
- E1.11 Het oordeel in woorden komt uit één functie en is op alle plekken gelijk. Test op de grenzen 3, 4, 5, 6, 9, 10, 12, 13, 20.
- E1.12 Twee en drie groepen op Meer: de feitregel noemt ze ("focus rug en armen", "focus rug, armen en kuit"). Test op `strengthBlockView`; de kaart-invariant blijft groen.
- E1.13 Elke nieuwe keuze (plekken voor nadruk, sets per training, benen sparen bij veel lopen, minder nadruk bij veel lopen, herhalingen volgen je doel) staat in `settingsDefs/forge.ts` met advies en één zin, en in de foto.
- E1.14 Een eigen doel uit Week per spier gaat voor het niveau van de groep. Test.
- E1.15 Een blok met `focus.levels` leest overal `focusPlan`; een blok zonder leest `focusTargets` en geeft dezelfde getallen als voor de wijziging. Test op beide.
- E1.16 Bij Sterk voor de berg geeft rug op Meer 15 voor brede rug en bovenrug en schouders op Meer 9. Test.

Randgevallen met test:

- R1 Benen en bil samen op Meer: één plek.
- R2 Rug op Meer en schouders op Onderhouden: de gedeelde spier krijgt het hoogste.
- R3 Benen op Meer in een fase waarin `focusAllowed` nee zegt: geweigerd met reden.
- R4 Twee beenzware loopdagen: benen en bil op Meer geweigerd. Drie: benen hoogstens 6.
- R5 Onderhouden bij schouders, armen en bil, en de kleine groepen op de bodem: de spier komt met de halve sets erbij op minstens 4. Haalt hij dat niet, dan klopt de waarde niet en meldt de bouwer het.
- R6 Kuit op Onderhouden: geweigerd.
- R7 Een oude back-up met een focus van precies één groep: gedrag en tekst onveranderd.
- R8 Een back-up met `levels`, gelezen en weer geschreven: gelijk. Een kapot niveau valt weg en telt.
- R9 `budgetChanges` blijft in volgorde en ongewijzigd.
- R10 Het aantal trainingen daalt terwijl er drie groepen op Meer staan: de motor weigert niets stil, de uitkomst zegt welke groep niet meer past.
- R11 De gouden scenario's A en C zijn gelijk voor en na de nieuwe bergwaarden.
- R11a Materiaal sluit elke kabeloefening voor de romp uit: de plank wordt gekozen. Telt een houding niet als set in Week per spier, dan meldt de bouwer dat voor hij verder gaat.
- R11b Een test die op `priority: 'core'` zoekt wordt niet per ongeluk als rompbewering aangepast.

De teksten in `settingsDefs/forge.ts` en de foto veranderen hier bewust; de bouwer noemt elk verschil in `kaart:vergelijk` bij naam, ook het verschil in tijd per dag bij het bergdoel.

### Fase 2: trainingen uit de regel (opus; poort Warden en Lookout)

Bestanden: `src/engine/weekFromRules.ts` (`toSlots`, de invoer), nieuw `src/engine/aimPrescription.ts`, nieuw `src/engine/krachtblokDraft.ts` (concept naar voorbeeld, naar trainingen en naar strategie; puur), `src/models/strengthProgram.ts` (twee optionele velden), `strengthSettings.ts` (de nieuwe instelling in de lijst van `strengthModelKey`). Niet wijzigen: `forgeWorkout.ts` en `strengthModel.ts`.

Eisen:

- E2.1 `weekFromRules` neemt doelen per groep uit `focusPlan` en een vaste opzet. Met de oude invoer is de uitkomst gelijk aan na fase 1.
- E2.2 Voor de vier voorbeelden wijkt het aantal geplande directe sets per groep hoogstens 2 af van 3.7. Test.
- E2.3 `aimPrescription` geeft per doel en soort de herhalingen uit 5.2, en `toSlots` zet ze in `slot.reps`; met de instelling uit staan er de drie teksten van nu. Test.
- E2.4 Zelfde invoer, zelfde uitkomst, ook de ids van de gemaakte trainingen. Test die twee keer rekent.
- E2.5 Elke gemaakte training heeft `type: 'strength'`, een `baseStressProfile` en past in de minuten. Test.
- E2.6 "Je huidige trainingen houden" geeft een strategie met exact de huidige `sessionTemplateIds` in dezelfde volgorde, maakt geen trainingen en verandert geen herhalingen. Test.
- E2.7 Een slot met "3-6" geeft via `prescribe` een zwaarder gewicht dan hetzelfde slot met "8-12" bij dezelfde geschiedenis, en "Afvinken telt als het doel" werkt met de ondergrens 3. Test, zonder wijziging in `strengthModel.ts`.
- E2.8 De instelling "Herhalingen volgen je doel" verandert `strengthModelKey` niet. Test: de sleutel is gelijk met de instelling aan en uit.
- E2.9 Een houding voor de romp staat als "45s" in `reps`. Test.

Randgevallen:

- R12 Akkoord mislukt halverwege: er staat geen half blok. Test met een opslag die bij de tweede schrijfactie faalt.
- R13 Geen plek voor een zware beendag naast het lopen: de dag wordt licht en het voorbeeld zegt het.
- R14 Materiaal sluit de voorkeursoefening uit: de volgende uit de lijst, en geen lege training.
- R15 Een spier haalt zijn doel niet in 2 keer 45 minuten: hij staat in `short` en het overzicht zegt "meer past niet".
- R16 De gemaakte trainingen overleven een herstart van de app.
- R16a Doelwissel van Spiermassa naar Maximale kracht midden in een reeks: het gewicht mag vrij meebewegen en de training toont geen stap terug als fout. Test op het bestaande gedrag van `sameGoal`.
- R16b Ruilen in een training met een bereik uit het doel: het bereik van het model geldt, zoals nu. Test dat dit niet verandert.

### Fase 3: de pagina (sonnet; poort Lookout, Pathfinder omdat het een nieuwe flow is, Warden alleen op het stuk Akkoord)

Bestanden: nieuw `src/pages/KrachtblokPage.tsx` met de stappen in `src/components/krachtblok/`, de route in `src/App.tsx`, `src/components/forge/KrachtblokSheet.tsx` (de knop en de regel over nadruk erbij), `krachtblokSave.ts` (hergebruik). De regel over je niveau op stap 1 komt met fase 4.

Eisen:

- E3.1 Elke stap heeft een eigen adres; de terugknop van het toestel gaat één stap terug en van stap 1 naar Forge. Test met de router.
- E3.2 Op 360 px breed valt niets buiten beeld en is geen tekst afgekapt, ook niet de drie segmenten op stap 4. Lookout met een screenshot per stap.
- E3.3 Eén mint per scherm: `oneMintPerLayer.scan.test.ts` groen. Geen hex of rgba: de bestaande scan groen. De rondjes van de plekken gebruiken alleen bestaande tokens.
- E3.4 Elk blad gaat door `useSheetClose` met `SheetGrip`: `sheetDrag.scan.test.ts` groen.
- E3.5 Er wordt niets geschreven voor Akkoord. Test: doorlopen tot stap 5 en weggaan, de database is gelijk.
- E3.6 Akkoord zonder wijziging is uit. Test.
- E3.7 Akkoord heeft een tijdsgrens en een zichtbare uitkomst. Test met een opslag die hangt.
- E3.8 De feitregel op stap 1, stap 5, Klaar, het blad, Forge, Instellingen en Ascend is dezelfde tekst. Kaart-invariant uitgebreid.
- E3.9 Geen verboden woord op het scherm (schema, split, indeling, strategie, prioriteit, programma) en nergens het woord punten. Een scan over de nieuwe map.
- E3.10 Het aantal rondjes op stap 4 is het aantal plekken uit `focusPlan`; het segment Meer is uit zodra ze op zijn. Test.
- E3.11 Het getal en het oordeel onder elke groep op stap 4 zijn gelijk aan stap 5 voor dezelfde keuzes. Test.
- E3.12 Stap 4 heeft geen stand waarin Verder uit is. Test over alle combinaties van aantal en minuten.
- E3.13 Bij Spiermassa en een groep op 6 tot 9 staat de regel over 10 sets er; bij 10 of meer niet. Test.
- E3.14 Bij de derde plek op 4 trainingen staat de regel dat twee gangbaar is, zonder amber en zonder blokkade. Test.

Randgevallen:

- R17 Zonder blok: de pagina opent met het advies en de knop op het blad heet "Krachtblok maken".
- R18 Een lopend blok met één training per week: stap 2 opent op 2 met de regel "Je traint nu 1 keer. Twee is het minimum voor een blok dat werkt."
- R19 Herladen op stap 4: het concept staat er nog.
- R20 Terug van stap 4 naar stap 3 en de tijd verlagen terwijl er twee groepen op Meer staan: stap 4 zegt welke groep niet meer past en zet die zichtbaar op Normaal, met de regel erbij. Niet stil.
- R21 "Naar 4 keer per week" op stap 4: de keuze bij Je trainingen springt naar Automatisch en stap 5 toont de nieuwe week.
- R22 Geen plekken: geen rondjes, de uitleg staat er, Onderhouden werkt.
- R23 Rustig en Uit: geen schuifbeweging en geen vulbeweging, de eindstand staat er.
- R24 Schermlezer: voortgang, plekken, gekozen niveau, het oordeel en de reden van een uitgeschakeld segment worden voorgelezen.
- R24a Een oud blok zonder niveaus per groep openen in de wizard: stap 4 toont de groep van de oude focus op Meer als voorstel, en er verandert niets tot Akkoord.

### Fase 4: je niveau en mijlpalen, met de motor per onderdeel (motor en opslag opus, schermen sonnet; poort Warden en Lookout, Pathfinder voor de nieuwe flows)

Bestanden, motor en opslag: nieuw `src/data/strengthMilestones.ts` (de lijst met twee kolommen en het onderdeel per oefening), nieuw `src/engine/strengthMilestones.ts` (welke gehaald, welke volgt, eigen vooruitgang; puur), nieuw `src/engine/strengthLevel.ts` (niveau van nu, aanname uit logs, wanneer omhoog; puur, met een optioneel onderdeel als invoer), `figureSettings.ts` (alleen lezen via `resolveFigure`), `strengthSettings.ts` en `migrationsSettings.ts` (`levelHistory` met het optionele `part`, `levelAsked`, `levelMode`), een eigen opslagsleutel voor de mijlpalen met export en import naar het voorbeeld van `storage/skillGoals.ts`, `focusPlan.ts` (Beginner 8 en 12), `engine/firstPlan.ts` (`StartStep`, `startSteps`, `StartAnswers`, `buildFirstPlan`), `data/goalGrowth.ts` (alleen het commentaar op regel 56 en 57), `settingsDefs/forge.ts` en de foto. Lezen: `workSets.ts`, `exerciseCorrection.ts`, `exerciseMatch.ts`, `strengthHistory.ts`, `weekShape.ts`.

Bestanden, schermen: de stap in `src/components/start/StartWizard.tsx`, het blad Je niveau, de regel op stap 1, de rij en het blad Mijlpalen op Forge, het voorstel "Je bent sterker geworden", de regel op de afronding van een training, de rijen in Instellingen.

Eisen:

- E4.1 De vraag in de start staat direct na de stap over kracht en alleen als kracht gekozen is; hij schrijft één regel met `source: 'profiel'`; Niet nu schrijft niets. Test op `startSteps` en op het wegschrijven.
- E4.2 De bestaande stap over (weer) beginnen en `beginnerStart` geven dezelfde uitkomst als voor deze fase, bij elk antwoord op de krachtvraag. Test.
- E4.3 Het niveau van nu is de laatste regel zonder `part`; geen regel wordt ooit gewijzigd of verwijderd. Test die de lijst voor en na elke actie vergelijkt.
- E4.4 Zonder regel neemt de app Gevorderd aan, of Ervaren bij meer dan 730 dagen krachtlogs en minstens 100 trainingen in 12 maanden. Nooit Beginner. Test op de grenzen.
- E4.5 De treden per oefening en kolom zijn de getallen uit 4.4. Test die de lijst vastlegt. De kolom komt uit `resolveFigure`: bij de bron eigen keuze of koppeling geldt dat figuur; bij de bron terugval wordt geen enkele tilmijlpaal met lichaamsgewicht en geen optrekmijlpaal gehaald. Test per bron.
- E4.5a De vraag man of vrouw staat in de start alleen als kracht gekozen is en de bron de terugval is, en op het blad Mijlpalen alleen bij de terugval. Het antwoord schrijft de bestaande instelling `figure` en geen ander veld; het figuur op Lichaam verandert mee. Niet nu schrijft niets. Test.
- E4.6 Een tilmijlpaal is gehaald na twee trainingen, minstens zeven dagen uit elkaar, met een echte werkset op of boven het gewicht voor minstens 5 herhalingen. Opwarmsets, toestellen en een andere oefening (Roemeense deadlift voor deadlift) tellen niet. Test per uitsluiting.
- E4.7 Lichaamsgewicht boven 113 kg rekent als 113; onder 50 of boven 113 staat de zin erbij. Test.
- E4.8 Eigen vooruitgang is gehaald als het gewicht voor 5 herhalingen in twee trainingen, zeven dagen uit elkaar, een kwart boven de middelste van de eerste drie trainingen op die oefening ligt. Ook op een toestel. Test.
- E4.9 Een gehaalde mijlpaal blijft gehaald als je lichaamsgewicht, de lijst, de kolom of een log daarna verandert. Test.
- E4.10 Naar Gevorderd: 36 trainingen over minstens 12 weken, en twee tilmijlpalen van trede 1 op verschillende oefeningen of eigen vooruitgang op twee oefeningen. Naar Ervaren: 730 dagen, 100 trainingen in 12 maanden, en twee tilmijlpalen van trede 2 of 300 trainingen. Test op elke grens en op elke weg.
- E4.11 Het voorstel komt alleen als de voorwaarde gehaald is en het niveau lager staat. Akkoord schrijft één regel met `source: 'voorstel'`; Liever niet schrijft niets aan het niveau. Test.
- E4.12 De tekst van het voorstel en van elke mijlpaal noemt een gewicht en herhalingen uit een echte set en nooit een geschat maximum of een rangwoord. Scan op "je max".
- E4.13 Een hoger niveau verandert een lopend blok niet; het geldt vanaf het volgende. Test.
- E4.14 Het niveau en de kolom komen niet in `strengthModelKey`: de voorgeschreven gewichten zijn gelijk voor en na. Test.
- E4.15 Beginner geeft Normaal 8 en Meer 12 in `focusPlan`. Test.
- E4.16 Het blad Mijlpalen heeft geen woord als level, rang of punten, zegt nergens dat vrije gewichten beter zijn, en gebruikt geen tokens buiten de bestaande. Scan en Lookout.
- E4.17 `strengthLevelFor` en het doel Sterker worden geven dezelfde uitkomst als voor deze fase. De bestaande tests blijven ongewijzigd groen.
- E4.18 Een regel in `levelHistory` met een `part` wordt bewaard bij lezen en schrijven en telt in de stand Eén niveau niet mee. Een onbekend `part` valt weg en telt als overgeslagen. Test.
- E4.19 De functie voor het niveau neemt een optioneel onderdeel. Zonder onderdeel telt hij alle oefeningen; met een onderdeel alleen trainingen, tilmijlpalen en eigen vooruitgang van oefeningen met een hoofdspier in dat onderdeel. Elke oefening hoort bij precies één onderdeel. Test per onderdeel en op de deadlift.
- E4.20 `focusPlan` neemt het niveau per groep. Met voor elke groep hetzelfde niveau is de uitkomst gelijk aan fase 1. Met benen Beginner en bovenlichaam Gevorderd, 3 keer 60 minuten en borst op Meer: borst 15, rug 9, schouders 5, armen 3, benen 7, bil 3, kuit 3. Test.
- E4.21 Zonder `levelMode` of met een onbekende waarde geldt één niveau en is er op geen scherm iets van onderdelen te zien. Test.

Randgevallen:

- R25 Geen lichaamsgewicht bekend: alleen optrekken, volhouden en eigen vooruitgang; het blad zegt waarom.
- R26 Lichaamsgewicht stijgt na een gehaalde mijlpaal: gehaald blijft gehaald, de volgende trede rekent met het nieuwe gewicht.
- R27 Dezelfde oefening onder twee namen gelogd: één reeks, via de bestaande herkenning.
- R28 Een log met de laag "Dit was eigenlijk": de mijlpaal leest de gecorrigeerde oefening via `effectiveStrengthData`. Wordt de correctie teruggedraaid, dan blijft een al gehaalde mijlpaal staan; dat is de prijs van append-only en het blad toont de bron.
- R29 Twee mijlpalen in één training: twee regels, één voorstel.
- R30 Liever niet, en een week later weer een mijlpaal: geen nieuw voorstel binnen acht weken.
- R31 De eigenaar zet zijn niveau zelf lager: er komt geen voorstel omhoog op mijlpalen die al gehaald waren, pas op een nieuwe.
- R32 Wie alleen op toestellen traint: geen tilmijlpaal, wel eigen vooruitgang en volhouden, en het niveau kan via die weg omhoog. Test.
- R33 Het voorstel voor een hoger niveau en het blokeinde vallen samen: één blad, één Akkoord (7.3).
- R34 Het figuur wisselt van man naar vrouw: gehaalde regels blijven staan met hun eigen `figure`, er komen mijlpalen bij met de datum van toen, zonder melding per stuk, en hoogstens één voorstel. Wisselt het van vrouw naar man, dan blijven de gehaalde regels staan en telt het niveau de treden van de nieuwe kolom.
- R34a Het figuur stond op Automatisch en wordt later op het scherm Lichaam gekozen: de tilmijlpalen gaan vanaf dat moment tellen, met de datum van de trainingen van toen en zonder stroom meldingen.
- R35 Een oude back-up zonder niveau en mijlpalen: importeert zoals eerst.
- R36 Na een import of bij de eerste keer openen worden mijlpalen uit oude logs gevonden: ze krijgen de datum van toen, er komt geen melding per stuk, en hoogstens één voorstel voor het niveau.
- R37 De vraag wordt overgeslagen en later in Instellingen beantwoord met een lager niveau dan de logs rechtvaardigen: de keuze van de eigenaar geldt.
- R37a De eerste drie trainingen op een oefening waren duidelijk een proef (veel lichter dan de vierde): de middelste van de drie is de start. De bouwer speelt dit na met echte logs en meldt het als eigen vooruitgang daardoor te vroeg valt.
- R37b In de start: iemand zegt bij sporten "Ja, ik begin (weer)" en bij kracht "Jaren". Beide antwoorden worden bewaard zoals gegeven.

### Fase 4b: niveau per onderdeel, de schermen (sonnet; poort Lookout en Pathfinder, Warden alleen op het schrijven van de reeksen)

Direct na fase 4 en voor fase 5. De motor en de opslag liggen er al; deze fase maakt de stand zichtbaar. Bestanden: het blad Je niveau (de schakelaar en de twee rijen), een nieuw tweede blad per onderdeel, de regel op stap 1, stap 4 en stap 5, het voorstel (de naam en het gevolg per onderdeel), het blad Mijlpalen (groeperen), `settingsDefs/forge.ts` en `settingsSummary.ts` (de instelling "Niveau" met advies Eén niveau en één zin), de foto.

Eisen:

- E4b.1 De schakelaar heeft twee standen met Eén niveau als advies. Met Eén niveau is elk scherm gelijk aan na fase 4. Test.
- E4b.2 Bij het aanzetten begint elk onderdeel op zijn aanname en wordt er geen regel geschreven. Test.
- E4b.3 Een keuze op het tweede blad schrijft één regel met dat `part` en `source: 'zelf'`; geen regel wordt gewijzigd of verwijderd; de reeks zonder `part` blijft onaangeroerd. Test.
- E4b.4 Het tweede blad toont het aantal trainingen, de gehaalde mijlpalen en de eerstvolgende van dat onderdeel, uit dezelfde functie als de motor. Test dat blad en motor hetzelfde getal geven.
- E4b.5 Het getal onder een groep op stap 4 en stap 5 is het getal van zijn onderdeel, en de halve zin over het niveau staat er alleen als het niveau het getal lager maakt. Test.
- E4b.6 Hoogstens één voorstel per acht weken over beide onderdelen; twee tegelijk worden één blad met één Akkoord. Test.
- E4b.7 Terug naar Eén niveau: het niveau is de laatste regel zonder `part`, de reeksen per onderdeel staan er nog. Test.
- E4b.8 Het tweede blad gaat door `useSheetClose` met `SheetGrip`; `sheetDrag.scan.test.ts` en `oneMintPerLayer.scan.test.ts` groen. Op 360 px past de regel op stap 1 op hoogstens twee regels en is niets afgekapt. Lookout met een screenshot van het blad, het tweede blad en stap 1.
- E4b.9 De vaste regels gaan voor: benen op Ervaren en twee beenzware loopdagen houdt benen op Meer uit; benen op Beginner en drie beenzware loopdagen geeft benen hoogstens 6; het aantal plekken is bij elke combinatie van niveaus nooit hoger dan in 3.3. Test.
- E4b.10 De romp heeft op geen scherm een niveau; het blad toont de ene regel waarom. Test en scan.

Randgevallen:

- R56 Een onderdeel zonder enige log: Gevorderd als aanname, met de lege stand op het blad.
- R57 Een oefening die meer spieren traint (deadlift, optrekken): hij telt bij het onderdeel van zijn hoofdspier en nooit dubbel.
- R58 Een back-up met reeksen per onderdeel in een app die op Eén niveau staat: de reeksen blijven bewaard en doen niets.
- R59 Een back-up uit de stand Per onderdeel in een oudere app zonder deze fase: het niveau is de laatste regel zonder `part`.
- R60 De eigenaar zet één onderdeel zelf lager: alleen dat onderdeel verandert, en er komt geen voorstel omhoog op mijlpalen die al gehaald waren.
- R61 Wie alleen benen op toestellen traint: Benen en bil kan omhoog via eigen vooruitgang op twee oefeningen.
- R62 De stand wisselt tijdens een lopend blok: het blok verandert niet halverwege.
- R62a Schermlezer: de twee rijen worden voorgelezen als "Bovenlichaam, gevorderd, sinds 3 december".

### Fase 5: lichte week aan het blokeinde (opus; poort Warden en Lookout, Pathfinder voor het nieuwe blad)

Dit is stap 4 van I-309, één keer gebouwd. Zonder signalen. Bestanden: nieuw `src/engine/lightWeek.ts` (wanneer, hoeveel, het maximum; puur), nieuw `src/engine/blockEnd.ts` (het voorstel aan het blokeinde; of dit `budgetTuning.ts` uit de inventaris vervangt beslist de bouwer met de inventaris ernaast), nieuw `src/components/forge/BlockEndProposal.tsx`, `strengthSettings.ts` en `migrationsSettings.ts` (het veld `lightWeeks`), `settingsDefs/forge.ts` en de foto, `forgeWorkout.ts` (alleen het lezen van de markering in `planExercise`), Week per spier, en lezen van `restWeek.ts` voor het vervolgvoorstel.

Eisen:

- E5.1 Aan het eind van een blok van 6 of 8 weken bevat het voorstel de schakelaar voor de lichte week, aan als advies; bij 4 weken niet; bij Beginner staat hij uit. In de stand Per onderdeel staat hij aan zodra één onderdeel Gevorderd of hoger is. Test per lengte, niveau en stand.
- E5.2 Liever niet laat het blok vier weken doorlopen en schrijft niets aan de planning. Test (bestaand besluit).
- E5.3 In een lichte week heeft elke oefening de helft van de sets, naar boven afgerond, minstens 1; het gewicht is gelijk. Test op drie trainingen.
- E5.4 De planner plaatst in een lichte week dezelfde trainingen op dezelfde dagen. Test: het voorstel van `strengthScheduling` is gelijk met en zonder markering.
- E5.5 Week per spier toont in een lichte week gehalveerde doelen met de regel "Lichte week". Test.
- E5.6 Het maximum: na het ingestelde aantal weken zonder lichte week komt het voorstel los. Test.
- E5.7 Akkoord op de lichte week laat alle loop- en tochtsessies gelijk. Het lopen verandert alleen na een eigen Akkoord; een bergtocht alleen na een derde. Test.
- E5.8 Het woord op het scherm is "lichte week". Scan.
- E5.9 Zonder markering geeft `forgeWorkout` exact dezelfde training als voor deze fase. Test op de bestaande gevallen.
- E5.10 Stond er nadruk in het blok, dan toont het blad de regel met "Nadruk wisselen"; zonder tik blijft de nadruk gelijk. Test.

Randgevallen:

- R38 Een lichte week waarin al een training gelogd is: de log blijft gelijk, de rest van de week is licht.
- R39 Lichte week terugdraaien: `undoneAt` op de rij, de sets zijn weer normaal, niets anders verandert.
- R40 De lichte week valt samen met een rustweek van het loopprogramma: geen vervolgvoorstel.
- R41 Een oude back-up zonder `lightWeeks`: gedrag van nu. Een kapotte rij valt weg en telt.
- R42 Het blok eindigt terwijl de wizard openstaat met een concept: het voorstel aan het blokeinde wacht tot de wizard dicht is.
- R43 Een gehaald gewicht in een lichte week telt voor een mijlpaal.

### Fase 6: rustig terug beginnen na een pauze (opus; poort Warden en Lookout)

Hangt aan fase 5, omdat hij dezelfde weekmarkering gebruikt. Bestanden: nieuw `src/engine/restartAfterBreak.ts` (`restartPlan`; puur), `lightWeek.ts` (de factor voor gewicht), `forgeWorkout.ts` (dezelfde ene plek), het voorstelblad, `BlockEndProposal.tsx` (de andere naam van de schakelaar), `settingsDefs/forge.ts` en de foto. Eerste leesopdracht: houdt `prescribe` al rekening met de tijd sinds de laatste training.

Eisen:

- E6.1 Bij 27 dagen zonder krachtlog komt er geen voorstel, bij 28 wel; met een bekende leeftijd boven 65 bij 14. Zonder leeftijd 28. Test op de grenzen.
- E6.2 4 tot 8 weken: week één 80 procent en de helft van de sets, week twee 90 procent en driekwart, daarna niets. Langer dan 8 weken: twee derde en de helft, driekwart en driekwart, 85 procent en alles, daarna niets. Test per week.
- E6.3 Akkoord schrijft alleen rijen in `lightWeeks` met `from: 'pauze'`. `levelHistory` en de mijlpalen zijn gelijk voor en na. Test.
- E6.4 Liever niet schrijft niets, en het voorstel komt voor dezelfde pauze niet terug. Test.
- E6.5 `prescribe` wordt niet gewijzigd; de factor wordt toegepast op zijn uitkomst. Test: zonder markering dezelfde training als voor deze fase.
- E6.6 De geschatte kracht staat na twee herstartweken niet lager door die weken alleen. Test met nagemaakte logs.
- E6.7 Het voorbeeld in het voorstel noemt een oefening en gewichten uit de eerstvolgende echte training. Test.
- E6.8 De instelling staat in `settingsDefs/forge.ts` met advies aan, de drempel in dagen en één zin. Met de instelling uit komt er nooit een voorstel. Test.
- E6.9 Een herstart zet de teller voor het maximum van de lichte week op nul. Test.

Randgevallen:

- R44 Gelopen maar geen kracht in 6 weken: het voorstel komt. Kracht gedaan maar niet gelopen: geen voorstel.
- R45 Het blok liep af tijdens de pauze: één blad "Je blok is klaar" met de schakelaar "Begin rustig terug", één Akkoord.
- R46 Eén losse krachttraining na 5 weken en dan weer 5 weken niets: de tweede pauze telt opnieuw vanaf die training.
- R47 "Stoppen met rustig terug" in week één: `undoneAt` op de resterende weken, de training van vandaag is weer gewoon.
- R48 Een nieuwe gebruiker zonder enige krachtlog: geen voorstel, er is geen pauze.
- R49 Na een import van een oude back-up met een laatste krachtlog van maanden terug: één voorstel bij de eerstvolgende geplande krachttraining, niet bij het openen van de app.
- R50 Pauze langer dan een jaar: de extra regel staat erbij.
- R51 Een oefening die na de pauze nieuw is in het blok: geen factor, er is geen oud gewicht.

### Fase 7: opruimen en uitleg (sonnet; alleen de controles en één screenshot)

De stappen Trainingen, Doel en Focus uit het blad, `focusTargets` weghalen zodra geen blok zonder niveaus per groep meer actief is (met elk verschil verklaard; een oud blok in de geschiedenis hoeft niet te rekenen), de regel bij Doel afsluiten, de helpteksten `forge-doel` en `forge-slim`, het werkbriefje `forge.md`, de inventaris bijwerken, een regel in het kostenlogboek. Raakt I-313 en I-316, en stap 5 van I-309. I-314 (Ongedaan maken) en I-315 (Eigen gewicht) blijven apart.

### Fase 8, later: lichte week op signalen (eerst sonnet voor naspelen, dan opus; poort Warden en Lookout)

Eerst naspelen, dan pas bouwen. Stap één: met de skill `naspelen` op een echte back-up tellen hoe vaak elk signaal in het afgelopen jaar zou zijn afgegaan, per niveau. De uitkomst gaat naar de eigenaar met de vraag of dat aantal past. Stap twee, alleen na zijn antwoord: bouwen.

Bestanden: `lightWeek.ts` (de signalen als pure functie op de logs), `settingsDefs/forge.ts` en de foto, het voorstelblad. Waar de app nu al stilstand herkent (`forgeWhenStuck` bestaat als instelling, zeker; de code erachter is niet gelezen, gok) wordt dat hergebruikt in plaats van een tweede meting.

Eisen:

- E8.1 Stilstand telt per niveau: Beginner drie trainingen zonder vooruitgang op een hoofdoefening, Gevorderd drie weken, Ervaren vier weken. In de stand Per onderdeel geldt het niveau van het onderdeel van die oefening. Test op de grenzen.
- E8.2 Elk signaal is een eigen instelling; met alles uit komt er geen voorstel op signalen. Test.
- E8.3 Een signaal geeft een voorstel met Akkoord en plant nooit zelf. Test.
- E8.4 Sets uit een lichte week of een herstartweek tellen niet als stilstand. Test.
- E8.5 Het verslag van het naspelen staat in `docs/onderhoud/` zonder gegevens van de eigenaar, alleen aantallen.

Randgevallen:

- R52 Twee signalen in dezelfde week: één voorstel.
- R53 Liever niet op een voorstel op signalen: hetzelfde signaal vraagt het niet opnieuw binnen twee weken.
- R54 Een signaal in de week voor het blokeinde: geen los voorstel, het blokeinde vraagt het al.
- R55 Een signaal tijdens een herstart: geen voorstel.

### Volgorde en tussenstand

Fase 1 kan alleen live en maakt het huidige blad meteen beter. Schuift fase 2 uit, dan kan fase 3 toch live met "Je huidige trainingen houden" en de opzetten die met de vier bestaande trainingen kunnen. Fase 4 hangt alleen aan fase 1 en kan naast fase 3 lopen. Fase 4b volgt direct op fase 4 en vraagt dat fase 3 er staat, omdat hij regels in de wizard verandert. Fase 5 hangt aan fase 1 en leest het niveau; komt hij voor fase 4, dan rekent hij met Gevorderd, en de regel dat de lichte week aan staat zodra één onderdeel Gevorderd of hoger is hoort bij fase 5. Fase 6 hangt aan fase 5. Fase 7 sluit de eerste ronde af. Fase 8 staat los en komt alleen na naspelen en een eigen besluit. Elke fase op een eigen bouwmoment.

## 11. Bewust niet (onderdeel f)

- Geen punten en geen budget in sets op het scherm.
- Geen vijfde doel en geen los doel Kracht vasthouden.
- Geen weekdagen kiezen in de wizard.
- Geen oefeningen kiezen of wisselen in de wizard.
- Geen zeven niveaus en geen niveau voor de romp; per onderdeel betekent bovenlichaam en benen en bil.
- Geen derde keuze naast man en vrouw, geen middenlijst, en geen tweede veld naast de instelling Figuur. Zonder antwoord wordt er niets stil aangenomen voor de mijlpalen.
- Geen niveau dat vanzelf omhoog of omlaag gaat; omhoog alleen via Akkoord, omlaag alleen door de eigenaar. Ook niet na een pauze.
- Geen medailles, rangen, rangwoorden bij een oefening, balken naar een volgend niveau, reeksen of beloningen. Geen brons of goud, geen nieuwe kleur, geen nieuw token.
- Geen mijlpaal op een geschat maximum en geen zin "je max is".
- Geen trede voor toestellen, geen omrekening van toestel naar vrij gewicht, en nergens de bewering dat vrije gewichten beter zijn.
- Geen vergelijking met andere mensen op het scherm. De kolommen bepalen alleen waar een trede ligt.
- Geen wijziging aan de rekenkern van de zwaarte, aan `strengthLevelFor` of aan de bestaande stap over (weer) beginnen.
- Geen stille lichte week, geen volledige stopweek, geen belofte dat een lichte week meer groei geeft, en in de eerste ronde geen lichte week op signalen.
- Geen lopen of bergtocht in hetzelfde Akkoord als de lichte week.
- Geen plek minder bij veel lopen als standaard.
- Geen 1 keer en geen 6 keer per week.
- Geen plaatjes van lichamen, geen afkortingen uit de trainingsleer.
- Geen wijziging aan de planner, de ingebouwde trainingen of het standaardprogramma.
- Geen Ongedaan maken na Akkoord (I-314) en geen aanpassing van Eigen gewicht (I-315).
- Slim wordt niet het advies en het aanvullen op budget gaat niet aan.
- Geen redesign van Forge, het blad, de start of Week per spier als bijwerking.

## 12. Vragen voor de eigenaar (onderdeel g)

Alleen wat echt open is. De vier vragen uit versie 3 zijn beantwoord en verwerkt. Elke vraag hieronder staat op zichzelf; zonder antwoord geldt het advies.

1. **Mag het niveau ook meegroeien op eigen vooruitgang, zonder stang?** De trainingen die de app samenstelt bestaan grotendeels uit toestellen, en toestellen tellen niet voor de tilmijlpalen. Zonder tweede weg groeit het niveau dus niet mee voor wie het blok van de app volgt. Voorstel: een kwart zwaarder dan uw start op twee oefeningen, plus 36 trainingen over 12 weken, is ook genoeg voor het voorstel naar Gevorderd. Advies: ja. Kiest u nee, dan kan het niveau alleen omhoog via squat, bankdrukken, deadlift, roeien, drukken en optrekken, of doordat u het zelf aanpast. Zonder antwoord: de tweede weg wordt gebouwd.
2. **Niveau per onderdeel: twee onderdelen, en de schermen direct na het niveau zelf?** U vroeg of het kan en hoe het eruitziet. Het kan. Het voorstel is twee onderdelen, Bovenlichaam en Benen en bil, elk met een eigen niveau dat uit de trainingen en mijlpalen van dat onderdeel volgt. De romp krijgt geen niveau, omdat het daar niets verandert. Rug en borst apart heb ik overwogen en niet gekozen: armen horen bij allebei en er blijven te weinig oefeningen over om het eerlijk op te meten. Advies: de rekenregels meteen zo bouwen (fase 4) en de schermen in de stap direct erna (fase 4b), zodat het eerste voorstel "Je bent sterker geworden" eerst op uw telefoon gezien is. Kiest u alles in één keer, dan wordt fase 4 groter en krijgt hij een zwaardere controle. Kiest u rug en borst toch apart, dan worden het drie onderdelen en moet 4.8 opnieuw. Zonder antwoord: twee onderdelen, fase 4b direct na fase 4, standaard op Eén niveau.
3. **Een plek voor nadruk minder als u drie keer of vaker per week loopt?** Het onderzoek stelde dat voor en noemde het zelf een gok. Advies: nee als standaard, wel als instelling. Met de regel aan zou u bij drie trainingen van een uur geen enkele plek voor nadruk hebben, en dat was juist uw eerste punt van kritiek. Uw benen worden al gespaard door een eigen regel. Zonder antwoord: de instelling komt er en staat uit.

De getallen van de herstart na een pauze (80 procent, twee derde, de helft van de sets) zijn deels een praktijkregel. Dat is geen vraag: het is een voorstel met Akkoord dat u elke keer kunt weigeren en in Instellingen kunt uitzetten. Wilt u andere getallen, dan is dat één bestand.

## 13. Samenvatting

Een eigen pagina met vijf schermen vervangt de drie losse stappen in het blad: doel, dagen en trainingen, tijd en lengte, nadruk, overzicht met Akkoord. Het doel krijgt gymtaal en gaat echt werken, ook bij Vast; Sterk voor de berg krijgt nieuwe waarden met de romp erbij, en de romp krijgt een plek in de rekenregel die hij nu niet heeft. Nadruk leg je met een paar plekken en drie niveaus per spiergroep, en je ziet in woorden wat het oplevert, eerlijk over het verschil tussen vooruitgaan en groeien. De herhalingen volgen het doel door alleen de tekst van een oefening anders te vullen; de rekenkern blijft dicht. Je niveau begint bij een vraag in de start en groeit mee via een voorstel, op tilmijlpalen met stang en halters of op eigen vooruitgang op elke oefening. De maat voor de tilmijlpalen is man of vrouw, uit de instelling Figuur die er al is. Het niveau kan per onderdeel, bovenlichaam en benen en bil: de motor rekent zo vanaf het begin, de schermen volgen direct, en standaard blijft het één niveau. Na vier weken zonder kracht stelt de app een rustig begin voor in plaats van een lager niveau. Aan het eind van een blok van 6 of 8 weken stelt de app een lichte week voor; de signalen komen later, na naspelen. De opslag groeit alleen met optionele velden en lijsten die alleen groeien. De planner blijft onaangeroerd. Negen bouwmomenten: fase 1 tot en met 7 met fase 4b ertussen als eerste ronde, en fase 8 later na naspelen.

## 14. Wat nu onderbouwd is en wat gok blijft

**Vervangen door onderzoek of gelezen code:**

- De mijlpaaltreden: nu twee kolommen, man en vrouw, uit grote verzamelingen van trainingslogs, in plaats van één lijst uit mijn hoofd (waarschijnlijk voor de richting).
- De instelling Figuur en `resolveFigure` met de drie bronnen: gelezen (zeker).
- De grens naar Gevorderd: 36 trainingen over 12 weken in plaats van 24.
- Stilstand bij Gevorderd: drie weken in plaats van twee.
- De woorden bij 6 tot 9 sets: "genoeg om vooruit te gaan", met de drempel van 10 sets voor groei (zeker dat de richtlijn dat zegt).
- De plekken per aantal trainingen: in lijn met de praktijk van één tot twee, hoogstens drie.
- Toestellen buiten de treden: onderbouwd met onvergelijkbaarheid, niet met een voorsprong van vrije gewichten.
- Geen lager niveau na een pauze: onderbouwd.
- Herhalingen per doel botsen niet met de rekenkern: gelezen (zeker).
- De romp: vijftien oefeningen bestaan, en de regel kan ze nu nergens plaatsen: gedraaid (zeker).
- De zes plekken in `forgeSlim.test.ts` die omvallen, en dat de andere zes bestanden groen blijven: gedraaid (zeker), met de kanttekening dat mijn waarden voor de schouders afwijken van de proef.
- Hoe de start is opgebouwd en dat `StrengthLevel` de waarde beginner al kent: gelezen (zeker).

**Blijft gok of praktijkregel:**

- De afronding van elke trede.
- De indeling in twee onderdelen, en de schatting dat het ongeveer de helft van fase 4 erbij kost.
- De grenzen 50 en 113 kg.
- Een kwart als maat voor eigen vooruitgang, en de middelste van drie als start.
- 100 trainingen in 12 maanden voor Ervaren.
- Beginner op 8 en 12 sets.
- 12, 16 en 20 sets per training, en daarmee de rijen voor 45 minuten in 3.3.
- De waarden voor Onderhouden bij schouders, armen en bil.
- De bodem van 6, 4 en 3 als getal (de richting is onderbouwd).
- De percentages en de tussenstappen van de herstart, en 14 dagen boven 65 jaar.
- De volgorde van oefeningen voor de romp, en of een houding als set telt.
- De herhalingenbereiken per doel als precieze grenzen.

**Niet gecontroleerd, eerste leesopdracht van de bouwer:** `src/storage/migrations.ts` zelf; of `prescribe` rekening houdt met de tijd sinds de laatste training; `muscleWeek.ts`, `muscleVolume.ts` en `MuscleWeekSheet.tsx`; de flow Doel afsluiten; de code achter `forgeWhenStuck`; of `restWeek.ts` een loopweek lichter kan maken; of `Meter` een toon aanneemt; of gemaakte trainingen een herstart van de app overleven; of de opslag één transactie over de betrokken winkels toelaat; of de app een geboortejaar en een lichaamsgewicht heeft en waar; en de volledige testsuite, `kaart:vergelijk`, lint en build met de nieuwe bergwaarden. Speel de getallen na met de gouden scenario's en een echte back-up voor ze vastliggen.
