# Krachtblok samenstellen: ontwerp en bouwplan

Datum: 5 december 2026, derde versie. Rol: Cartographer. Status: voorstel, er is niets gebouwd en niets in de repo gewijzigd.

Achter elke bewering staat hoe zeker ik ben: (zeker) is in de code of een besluit gelezen, (waarschijnlijk) is afgeleid uit wat ik las maar niet tot op de regel nagelopen, (gok) is een aanname die de bouwer eerst moet controleren.

Wat er vastligt na de antwoorden van de eigenaar op 5 december:

- Vier doelen. Alleen het aantal trainingen, geen weekdagen. De app mag trainingen zelf samenstellen. Herhalingen bewegen mee met het doel, als instelling. Bloklengte 4, 6 of 8 weken met 8 als advies. De namen "Sterk voor de berg" en "Je trainingen" blijven.
- Sterk voor de berg krijgt de nieuwe waarden uit het onderzoek, met de romp als doelspier erbij (5.1).
- In de lichte week is minder lopen een eigen voorstel, nooit in hetzelfde Akkoord (hoofdstuk 7).
- Ervaring: de profielvraag wordt nu meegebouwd, en het niveau groeit mee met wat je bereikt, via een voorstel en een zichtbare mijlpaal (hoofdstuk 4).
- Focus: één punt is één set is losgelaten. Het scherm gaat over nadruk, niet over sets rekenen (hoofdstuk 3).

## 0. Waar dit op antwoordt

De eigenaar gaf op 4 en 5 december vier punten kritiek op het blad Krachtblok:

1. Je moet meerdere focusspieren kunnen hebben.
2. Trainingssoort en dagen los instellen slaat nergens op, het moet één keuze zijn.
3. De doelen Uiterlijk en Kracht zijn niet duidelijk en niet in gymtaal.
4. Het moet professioneler: een echt scherm met losse schermen achter elkaar, dat een blok maakt dat echt goed werkt.

Het antwoord in één alinea: het Krachtblok krijgt een eigen pagina met vijf schermen achter elkaar (doel, dagen en trainingen, tijd en lengte, nadruk, overzicht). Het doel bepaalt sets per spier per week, de herhalingen en welke trainingen je krijgt, ook als Forge op Vast staat. Nadruk leg je met een paar plekken: elke spiergroep staat op Meer, Normaal of Onderhouden en je ziet per groep in gymtaal wat dat oplevert. Je niveau komt uit een vraag bij de start en groeit mee met wat je tilt, altijd via een voorstel. Aan het eind van een blok van 6 of 8 weken stelt de app een lichte week voor. Er wordt niets opgeslagen en niets gepland tot Akkoord.

Wat nu feitelijk waar is en waarom de kritiek klopt:

- Doel en focus worden nu alleen bij Slim gelezen; bij Vast geeft `slimBudgetFor` niets terug (zeker). Slim kort alleen in binnen een tijdsgrens, en het advies voor die grens is niet inkorten. Bij de eigenaar doen doel en focus nu dus waarschijnlijk niets zichtbaars (waarschijnlijk).
- Er zijn vier sportschooltrainingen (Bovenlichaam A en B, Benen A en B) plus Eigen gewicht (zeker). Een training voor het hele lichaam bestaat niet als sjabloon (zeker).
- Er ligt al een rekenregel klaar die uit dagen, minuten, doel en focus een hele krachtweek maakt: `src/engine/weekFromRules.ts`. Die is nog nergens aangesloten (zeker). Dit ontwerp sluit hem aan.

## 1. Woorden en doelen

### 1.1 Woorden

Het besluit van 3 december staat op het scherm alleen het woord Krachtblok toe en verbant onder meer schema, split, indeling en prioriteit (zeker). De keuze bij stap 2 heet **Je trainingen**. De keuze bij stap 4 heet **nadruk**: het woord prioriteit is verbannen, en "focus" blijft het woord in de feitregel ("focus rug en armen"), zodat die niet verandert. In de code blijven `splitType` en `focus` bestaan.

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
- Bovenaan elke stap `PageHeader` (de lage lucht met bergen uit `SkyBand`, terugknop linksboven) met `eyebrow` "Krachtblok, stap 2 van 5" in de kleur van Forge en als `title` de vraag van het scherm in Marcellus. `fallback` is de vorige stap, bij de eerste stap `/forge` (zeker dat `PageHeader` deze velden heeft).
- Direct onder de kop een voortgangsbalk: `Meter` over de volle breedte, vijf gelijke delen, in de tabkleur van Forge en niet in mint. Of `Meter` een toon aanneemt heb ik niet gelezen (gok); kan het niet, dan vijf streepjes van `var(--color-track)` met de gedane in de tabkleur, zonder nieuw token. Voor schermlezers: `role="progressbar"` met "Stap 2 van 5".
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
5. Bij 6 of 8 weken: "Aan het eind stelt de app een lichte week voor." Bij 4: "Bij 4 weken komt er geen lichte week, tenzij je training erom vraagt."
6. `PrimaryButton` "Verder".

Kiest de eigenaar bij stap 2 "Je huidige trainingen houden", dan staat de tijd uit met de regel: "Je eigen trainingen houden hun lengte."

Bewust niet: geen materiaalkeuze hier (de regel leest wat de sportschool heeft via `allowed`), geen vrije invoer van minuten, geen aantal sets of punten op dit scherm.

### 2.5 Stap 4, nadruk

Missie: waar wil je de komende weken het meeste uit halen. Dit beantwoordt kritiek 1. Waarom deze vorm en hoe de motor erachter rekent staat in hoofdstuk 3.

1. `PageHeader`: eyebrow "Krachtblok, stap 4 van 5", titel "Waar leg je de nadruk?".
2. Voortgangsbalk.
3. De plekken, vast onder de kop zodat ze bij het scrollen in beeld blijven: twee of drie rondjes naast elkaar (24 px, rand `control-border`; een gebruikte plek is gevuld in de tabkleur van Forge), met ernaast in tekst "1 van 2 plekken gebruikt". Eronder één regel: "Met 3 trainingen van 60 minuten is er ruimte voor nadruk op 2 spiergroepen." De rondjes zijn geen knoppen. Voor schermlezers is het één zin.
4. Zeven blokken onder elkaar, in de volgorde van `FOCUS_ORDER`: rug, borst, schouders, armen, benen, bil, kuit. Per blok:
   - de naam (16 px);
   - een `Segmented` met `tall`, label "Rug", opties "Onderhouden", "Normaal", "Meer". Alleen woorden, geen getallen op de knoppen;
   - eronder wat het oplevert, in gymtaal met het getal als onderbouwing: "15 sets per week. Ruim, hier ligt je nadruk." of "10 sets per week. Genoeg om te groeien." of "4 sets per week. Je houdt vast wat je hebt." Het getal staat in `Num`, het oordeel in `ink-dim`. Verandert een getal door een keuze elders, dan staat er klein "was 10" achter.
5. Onder de blokken één regel uitleg: "Meer zet die oefeningen vooraan en geeft ze anderhalf keer zoveel sets. Onderhouden maakt ruimte voor nadruk ergens anders. Er komt geen training bij."
6. `TextButton` "Liever exact per spier? Dat doe je in Week per spier." Opent na Akkoord; hier is het alleen een verwijzing als regel tekst, geen navigatie midden in de wizard.
7. `PrimaryButton` "Verder".

Wat je ziet gebeuren:

- Elke tik op Meer vult een plek, in 150 ms, zonder lus. De regel onder het blok verandert mee.
- Zijn de plekken op, dan is Meer bij de andere groepen uit, met onder de rondjes: "Geen plek meer. Zet een groep op Onderhouden of train een keer vaker." Daarbij `TextButton` "Naar 4 keer per week", die het aantal in het concept ophoogt en op dit scherm blijft.
- Zet je een groep op Onderhouden, dan kan er een plek bijkomen. Het rondje verschijnt en de regel zegt: "Borst op Onderhouden maakt ruimte: je hebt nu 2 plekken." Nooit meer dan drie.
- Krijgt de rest minder door je nadruk, dan zegt het scherm dat rustig bij die groepen ("8 sets per week, was 10. Nog steeds genoeg om te groeien."). Amber alleen als een groep onder 6 komt: "Benen krijgt nu 5 sets. Dat is vasthouden, niet groeien."
- Is er geen enkele plek (bijvoorbeeld 2 keer 45 minuten): geen rondjes, wel de regel "Bij 2 korte trainingen is er geen ruimte voor extra nadruk. Alles krijgt genoeg om bij te blijven." De segmenten Meer zijn uit, Onderhouden en Normaal werken.
- Benen bevat bil. Staat benen op Meer, dan staat bil vast op Meer met "Zit in benen" en kost hij geen eigen plek.
- Benen en bil op Meer zijn uit bij twee of meer beenzware loopdagen ("Je loopt 2 keer zwaar. Je benen krijgen daar al genoeg van.") en in een fase waarin `focusAllowed` nee zegt ("Niet in deze fase van je bergdoel."; zeker dat die functie dat regelt voor Bergcapaciteit, Expeditieklaar en afbouw).
- Kuit heeft geen Onderhouden: Normaal is daar al het minimum. Het segment is uit met "Kuit staat al op het minimum."
- Bij Sterk voor de berg staan de beginwaarden anders en zegt een regel in ijsblauw: "Je doel is Sterk voor de berg. Rug en schouders mogen op Meer: die dragen je rugzak."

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
   - "genoeg om te groeien" bij 6 tot 12,
   - "vasthouden" bij 4 of 5,
   - "te weinig" in amber onder 4,
   - "meer past niet" in amber als de week het doel niet haalt (`short` uit de regel).
   Uitleg eronder: "Sets van grote oefeningen tellen half mee voor de spieren die helpen. Onder 4 per week houd je een spier niet vast."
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

De tweede versie van dit ontwerp maakte van elke set per week één punt, met de trainingstijd als pot. De eigenaar twijfelde daaraan, terecht. Wat eraan schort:

- **Het is rekenen, geen kiezen.** De vraag is "wat wil ik uit dit blok halen", niet "waar zet ik mijn 48 sets". Een pot met een teller trekt de aandacht naar het totaal in plaats van naar de spier.
- **Een set is geen vaste munt.** Een set roeien traint ook de biceps voor de helft. Armen kosten dan 4 punten voor hetzelfde resultaat als 10 punten borst. Dat klopt in de motor, maar op een scherm ziet het eruit als willekeur en moet er een voetnoot bij.
- **Het suggereert een precisie die er niet is.** Of 11 sets beter is dan 12 weet niemand; de getallen zelf zijn afgeleid en niet getoetst (gok tot waarschijnlijk). Een puntenteller doet alsof het wel uitmaakt.
- **Het nodigt uit om de pot leeg te maken.** Terwijl ruimte overhouden juist goed is, zeker naast lopen.
- **Het ruikt naar een spel.** Punten verdelen is precies de uitstraling die ASCEND niet wil.

Wat wel goed was en blijft: je ziet meteen wat een keuze kost en oplevert, Onderhouden maakt ruimte voor iets anders, en de app zegt hardop wat er zakt.

### 3.2 De laag: plekken en drie niveaus

- Elke spiergroep staat op **Onderhouden**, **Normaal** of **Meer**.
- Je hebt een klein aantal **plekken** voor Meer: nul tot drie, afhankelijk van hoe vaak en hoe lang je traint.
- Bij elke groep staat wat het oplevert, in woorden, met het aantal sets als onderbouwing en niet als munt: "15 sets per week. Ruim, hier ligt je nadruk."
- De maat in gymtaal heeft vier treden: **vasthouden** (4 of 5 sets), **genoeg om te groeien** (6 tot 12), **ruim** (13 tot 20) en in amber **te weinig** (onder 4). Die woorden staan overal gelijk: op stap 4, op stap 5, op het blad en in Week per spier.

Waarom dit beter is: de eigenaar denkt in "rug en armen eerst", de app vertaalt dat. De beperking is concreet en begrijpelijk (twee plekken, niet 48 punten). Elke uitkomst werkt, want de motor rekent de sets uit. En het getal staat er nog steeds, zodat het geen zwarte doos is.

Wat je ermee verliest: je kiest op dit scherm niet zelf 12 sets. Dat is bewust; de exacte weg blijft bestaan (3.6).

### 3.3 Hoeveel plekken

Het aantal plekken is geen tabel maar een uitkomst van de motor: het grootste aantal grote groepen dat op Meer kan zonder dat een groep op Normaal onder de bodem zakt. Daarbovenop twee grenzen: nooit meer dan het aantal trainingen min één, en nooit meer dan drie.

Wat dat met de adviesgetallen oplevert, alles op Normaal en geen groep op Onderhouden:

- 2 keer 45 of 60 minuten: geen plek.
- 2 keer 75 minuten: 1 plek.
- 3 keer 60 minuten: 1 plek.
- 3 keer 75 minuten: 2 plekken.
- 4 keer 60 minuten: 3 plekken.
- 5 keer: 3 plekken.

Deze uitkomsten heb ik met de hand doorgerekend op de prijzen uit 3.4 (waarschijnlijk juist; de test in fase 1 legt ze vast, en wijkt de motor af dan wint de motor en verandert deze lijst). Een grote groep op Onderhouden kan een plek erbij geven: bij 3 keer 60 minuten gaat het zo van 1 naar 2. Bij 2 keer 60 minuten helpt ook dat niet.

Een plek telt voor elke groep even zwaar, ook voor armen of kuit, die de motor minder kosten. Dat is een bewuste vereenvoudiging: één regel die je onthoudt, en wat overblijft gaat naar niets.

Instelbaar in Instellingen onder Forge: "Plekken voor nadruk", advies Automatisch, anders 1, 2 of 3. Kiest de eigenaar meer dan er past, dan zegt het scherm wat de rest daardoor krijgt; het blokkeert niet.

### 3.4 De regels in de motor

Dit ziet de eigenaar niet als rekensom, maar het is wat er gebeurt. Alles is een pure functie, `focusPlan`, met dezelfde uitkomst bij dezelfde invoer.

De sets per niveau, in directe sets per week, bij Spiermassa:

- Rug, borst, benen: Onderhouden 4, Normaal 10, Meer 15.
- Schouders: Onderhouden 3, Normaal 6, Meer 9.
- Armen en bil: Onderhouden 2, Normaal 4, Meer 6.
- Kuit: Normaal 4, Meer 6. Geen Onderhouden.

Armen, schouders en bil kosten minder omdat sets van grote oefeningen voor hen half meetellen (waarschijnlijk juist als telwijze). De waarden voor Onderhouden bij deze drie zijn mijn invulling (gok): de eis is dat de spier met de halve sets erbij op minstens 4 uitkomt, en de test bewijst dat of de waarde gaat omhoog.

Per groep nooit meer dan 20 sets per week. Per spier nooit meer dan 10 sets in één training (`sessionCap`, zeker).

Bij Maximale kracht is Normaal 8 voor de grote groepen en het plafond 10 (de bestaande doelen, zeker); Meer is dan 10. Bij Algemene fitheid is Normaal 6 en Meer 9. Bij niveau Beginner is Normaal 8 en Meer 12 (hoofdstuk 4).

De ruimte is het aantal trainingen keer de sets die in een training passen: 12 bij 45 minuten, 16 bij 60, 20 bij 75 (16 uit het onderzoek, 12 en 20 zelf doorgerekend, gok). Instelbaar onder Forge als "Sets per training", advies 16. De ruimte is een bovengrens, nooit een doel: wat overblijft wordt niet opgevuld.

Als het niet past, in deze volgorde:

1. De groepen op Normaal zakken, elke ronde één set per groep, grote groepen tot een bodem van 6, schouders tot 4, armen, bil en kuit tot 3.
2. Past het dan nog niet: de groepen op Meer zakken tot 12 (kleine groepen in verhouding).
3. Past het dan nog niet: de keuze wordt geweigerd met de reden. Op het scherm is dat "Geen plek meer".

Groepen op Onderhouden zakken nooit. De volgorde binnen een ronde is `FOCUS_ORDER`. Omdat het scherm alleen plekken aanbiedt die bij trede 1 passen, komt de eigenaar trede 2 en 3 alleen tegen als hij het aantal plekken zelf hoger heeft ingesteld, of als de week later krapper wordt (meer zware loopdagen).

De bestaande functie `focusTargets` laat de rest zakken naar 6 en dan naar 4 (zeker). De nieuwe regel is anders. Daarom een nieuwe functie naast de oude; de oude blijft voor Week per spier tot de laatste fase hem vervangt, zodat niets stil van uitkomst verandert.

### 3.5 De beenregel

- Benen en bil op Meer worden niet aangeboden bij twee of meer beenzware loopdagen in de week. Nieuw.
- Bij drie of meer beenzware loopdagen staan de benen op hoogstens 6. Dat doet `legsForRunLoad` nu al (zeker). Het onderzoek spreekt van een aftrek per loopdag; de bestaande functie werkt met één drempel. Ik houd de bestaande functie aan, omdat hij getest is en in de planning al meetelt.
- Rug, schouders en armen mogen altijd op Meer.
- Er is geen onderzoek naar nadruk op één spiergroep naast veel lopen. De beenregel is een ontwerpkeuze (zeker dat het een keuze is). Daarom instelbaar: "Benen sparen bij veel lopen", advies aan.

### 3.6 Bijstellen

Drie manieren, van grof naar exact:

1. Op stap 4: de niveaus en de plekken.
2. In Instellingen onder Forge: het aantal plekken, de sets per training, benen sparen bij veel lopen. Elk met advies en één zin.
3. In Week per spier: het exacte doel per spier, met de bestaande stapjes (`tuneTarget` en `stepTargets` bestaan, zeker). Dit blijft de exacte weg. Een doel dat de eigenaar daar zelf zet gaat voor het niveau, en stap 4 toont dan bij die groep "Zelf ingesteld: 12 sets per week" met `TextButton` "Terug naar het niveau". `budgetChanges` blijft append-only (zeker dat het dat nu is).

### 3.7 Vier voorbeelden

Deze vier worden letterlijk de tests van fase 1.

- **3 trainingen van 60 minuten, borst op Meer.** Eén plek, gebruikt. Borst 15, rug 9, schouders 5, armen 3, benen 9, bil 3, kuit 3. Samen 47 van 48. Op het scherm: borst "ruim", de rest "genoeg om te groeien" met "was 10" erbij, armen, bil en kuit met het getal en "genoeg" omdat de halve sets ze boven 6 houden (waarschijnlijk; R5 controleert het). Een tweede groep op Meer is uit tot er iets op Onderhouden staat.
- **4 trainingen, rug, borst en armen op Meer.** Drie plekken, alle drie gebruikt. Rug 15, borst 15, armen 6, schouders 6, benen 10, bil 4, kuit 4. Samen 60 van 64. Niets zakt, niets wordt opgevuld.
- **5 trainingen, borst, rug en benen op Meer.** 15, 15 en 15, plus schouders 6, armen 4, bil 4, kuit 4. Samen 63 van 80. De rest blijft over: de sets worden over meer dagen gespreid en er is ruimte voor het lopen.
- **4 trainingen, Sterk voor de berg, twee beenzware loopdagen, rug op Meer.** Benen 8, bil 4, kuit 6, romp 2, rug 15, schouders 6, borst 6, armen 4. Samen 51 van 64. Benen op Meer staat uit.

### 3.8 Van niveaus naar de week

De niveaus geven directe sets per groep. De regel `weekFromRules` vult de week per spier, met halve sets voor helpers (`weightOf`, waarschijnlijk dat die al met gewichten onder 1 rekent). Die twee moeten op hetzelfde uitkomen. Eis in fase 2: voor de vier voorbeelden wijkt het aantal geplande sets per groep hoogstens 2 af van 3.7. Lukt dat niet, dan zijn de waarden in 3.4 fout en meldt de bouwer het, in plaats van de regel te verbuigen. Het getal op stap 4 en stap 5 is altijd wat er werkelijk gepland is.

## 4. Je niveau: de profielvraag en meegroeien

### 4.1 Wat er al is

- Per oefening een geschatte kracht na elke training (`SessionPoint.smoothed` uit `strengthModel.ts`, als reeks via `oneRmSeries`, met de verandering over vier weken via `oneRmChange`; zeker).
- Een niveau per oefening voor het doel Sterker worden: `strengthLevelFor(historyDays)` in `strengthReadiness.ts` geeft "ervaren" boven twee jaar geschiedenis en anders "gevorderd" (zeker). Het commentaar daar zegt: beginner kiest ASCEND nooit zelf, want een korte geschiedenis in de app zegt niet dat je net begint (zeker). Dat principe neem ik over.
- De regel uit hetzelfde bestand dat de app zegt "nog 10 kg voor 5 herhalingen" en nooit "je max is" (zeker). Ook dat neem ik over: een mijlpaal noemt een gewicht en herhalingen die je echt deed.
- Mijlpalen bij een trainingsdoel (`GoalMilestone` en `GoalMilestoneProgress`) en stappen op een ladder met eigen gewicht (`SkillStepProgress`), beide append-only: een rij wordt toegevoegd en nooit herschreven (zeker).
- Geen veld voor trainingservaring en geen vraag ernaar bij de start (zeker dat zoeken niets gaf).

Er bestaan dus al geschatte kracht, een woord voor niveau en een manier om mijlpalen vast te leggen. Wat ontbreekt is één niveau voor kracht als geheel, de vraag, en mijlpalen voor kracht met gewicht.

### 4.2 Het niveau

Drie niveaus, met de woorden die de app al gebruikt: **Beginner**, **Gevorderd**, **Ervaren** (waarschijnlijk dat `StrengthLevel` in `data/goalGrowth.ts` deze drie kent; ik zag "gevorderd" en "ervaren" in gebruik en "beginner" in het commentaar).

Eén niveau voor kracht als geheel, niet per spiergroep. De reden: het niveau stuurt hoeveel werk je aankunt en hoe vaak je rust nodig hebt, en dat is een eigenschap van jou, niet van je borst. Per spiergroep zou zeven niveaus geven die elk een eigen voorstel kunnen doen; dat is druk en lastig uit te leggen. Het verschil per spiergroep zit al op twee andere plekken: de geschatte kracht per oefening en de nadruk. De mijlpalen zijn wel per oefening, zodat je ziet waar je vooruitgaat. Zie vraag 1.

Het niveau is geen vlag. Er is een lijst, alleen om aan toe te voegen: `{ level, from, source, reason }`, met `source` profiel, voorstel of zelf. Het niveau van nu is de laatste regel. Zo blijft zichtbaar wanneer en waarom het veranderde, en verandert er nooit iets stil.

### 4.3 De startwaarde: de profielvraag

Besluit 12 van 3 december: trainingservaring is een profielvraag bij de start (zeker). Die wordt nu gebouwd, op twee plekken:

- **Bij de eerste start**, als één scherm in de bestaande start (`StartWelcome.tsx` bestaat; hoe de start is opgebouwd heb ik niet gelezen, gok). Titel "Hoe lang train je al met gewichten?". Drie rijen in `SheetRows`:
  - "Ik begin net": "Minder dan een halfjaar regelmatig." Wordt Beginner.
  - "Een tijd": "Een halfjaar tot twee jaar." Wordt Gevorderd.
  - "Jaren": "Langer dan twee jaar, zonder lange pauzes." Wordt Ervaren.
  Eronder `TextButton` "Niet nu", dat Gevorderd aanhoudt zonder een regel te schrijven. `PrimaryButton` "Verder".
- **In Instellingen onder Forge**, als rij "Je niveau" die hetzelfde blad opent als de regel op stap 1 (4.5). Voor de eigenaar, die de start al gehad heeft, is dit de plek.

Voor wie de vraag nooit kreeg (de eigenaar nu) leidt de app een startwaarde af uit de logs, voorzichtig: Ervaren bij meer dan twee jaar krachtlogs en minstens 100 krachttrainingen in de laatste 12 maanden, anders Gevorderd. Nooit Beginner uit logs alleen. Dat is geen regel in de lijst: het is wat de app aanneemt tot de eigenaar "Klopt dit?" beantwoordt. De grens van 100 is een praktijkregel (gok).

### 4.4 Meegroeien: bewijs, voorstel, mijlpaal

**Krachtmijlpalen.** Een vaste lijst in `src/data/`, per hoofdoefening drie treden ten opzichte van je lichaamsgewicht, altijd voor 5 herhalingen:

- Squat: 0,75, 1 en 1,25 keer je lichaamsgewicht.
- Bankdrukken: 0,5, 0,75 en 1 keer.
- Deadlift of Roemeense deadlift: 1, 1,25 en 1,5 keer.
- Roeien: 0,5, 0,75 en 1 keer.
- Drukken boven het hoofd: 0,35, 0,5 en 0,65 keer.
- Optrekken: 1, 5 en 10 herhalingen.
- Daarnaast drie voor volhouden: 50, 150 en 300 krachttrainingen, en je eerste Krachtblok afgemaakt.

Deze getallen zijn praktijkmaten, geen gemeten drempels (gok). Ze staan in één gegevensbestand en de eigenaar mag ze laten bijstellen. Zie vraag 2. Toestellen (beenpers, borstpers) tellen niet voor een trede: het gewicht op een toestel zegt per sportschool iets anders. Ze tellen wel voor de volhoudmijlpalen. Welke oefening bij welke rij hoort loopt via de bestaande herkenning van oefeningen (`matchExercise`, zeker dat die bestaat), en er wordt nooit van de ene oefening naar de andere omgerekend.

**Wanneer een mijlpaal gehaald is.** Uit echte sets, niet uit de schatting: twee trainingen, minstens zeven dagen uit elkaar, met een werkset op of boven het gewicht voor minstens 5 herhalingen. Opwarmsets en sets met een aangenomen gevoel tellen niet, zoals in het bestaande model (zeker dat `estimateSet` die uitsluit). Zonder lichaamsgewicht kunnen alleen de volhoudmijlpalen en Optrekken gehaald worden; het blad zegt dan: "Vul je gewicht in, dan tellen ook je tilmijlpalen."

Een gehaalde mijlpaal wordt een regel in een lijst die alleen groeit: `{ id, milestoneId, clearedDate, sourceSessionLogId, weightKg, reps, bodyKg }`. Dezelfde betekenis als `GoalMilestoneProgress`: gehaald blijft gehaald, ook als de lijst of je gewicht later verandert. De logs worden niet aangeraakt.

**Wanneer het niveau omhoog mag.** Een pure functie op de mijlpalen en de logs:

- Naar Gevorderd: minstens twee mijlpalen van de eerste trede op verschillende oefeningen, en minstens 24 krachttrainingen.
- Naar Ervaren: minstens twee mijlpalen van de tweede trede op verschillende oefeningen, en meer dan twee jaar krachtlogs (dezelfde grens van 730 dagen als `strengthReadiness.ts`, zeker).

**Het voorstel.** Is aan de voorwaarde voldaan en staat het niveau lager, dan komt er één voorstel in de gewone voorstelstroom, als blad (`ForgeSheet`, `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`):

1. `Eyebrow` "Kracht", titel "Je bent sterker geworden".
2. Het droge feit, in gewicht en herhalingen die je deed: "Je squat nu 100 kg voor 5. In september was dat 80 kg."
3. De mijlpaal: "Gehaald: je lichaamsgewicht op de squat." met de datum.
4. De vraag: "Wil je dat je Krachtblok daarop doorgaat?"
5. Wat er dan verandert, in drie regels: "Je niveau wordt gevorderd. Normaal wordt 10 sets per week in plaats van 8. Aan het eind van een blok stelt de app een lichte week voor."
6. Wanneer: "Vanaf je volgende blok." Loopt er een blok, dan verandert dat niet halverwege; staat het blok op zijn eind, dan zit het in het voorstel Nieuw blok.
7. `AskButtons`: "Liever niet" en "Akkoord".

Akkoord schrijft één regel in de lijst van het niveau met `source: 'voorstel'`. Liever niet schrijft niets aan het niveau; de mijlpaal blijft gehaald en hetzelfde voorstel komt pas terug bij een volgende mijlpaal, niet eerder dan acht weken later.

**Omlaag gaat nooit vanzelf.** Na een lange pauze of een blessure stelt de app het niveau niet naar beneden bij; de eigenaar kan het zelf doen op het blad Je niveau. De geschatte kracht per oefening zakt wel mee met wat je tilt, dus de gewichten kloppen vanzelf. Zie vraag 3.

**De zichtbare mijlpaal.** Op Forge komt een rij "Mijlpalen" met als waarde de laatste ("Squat: je lichaamsgewicht, 3 december"). Tik opent een blad met twee lijsten: gehaald (met datum, gewicht en herhalingen) en de eerstvolgende per oefening ("Nog 7,5 kg voor 5 herhalingen", dezelfde zin als het doel Sterker worden). Stijl: een vinkje in ijsblauw, want het is status. Geen medailles, geen brons of goud, geen balk die volloopt naar een volgend niveau, geen woord als level of rang. Bij het halen: één regel op de afronding van die training ("Mijlpaal: je lichaamsgewicht op de squat.") en verder niets, geen confetti.

### 4.5 Het blad Je niveau

Geopend vanaf stap 1 en vanuit Instellingen.

1. `SheetGrip`, `Eyebrow` "Kracht", titel "Je niveau".
2. Het niveau van nu en waar het op rust: "Gevorderd. Sinds 3 december, na je mijlpaal op de squat." of "Gevorderd. Dat neemt de app aan uit 84 krachttrainingen in het afgelopen jaar."
3. Drie rijen in `SheetRows`: Beginner, Gevorderd, Ervaren, elk met één regel wat het verandert (4.6) en een vinkje bij de gekozen.
4. `TextButton` "Annuleren".

Een andere keuze schrijft een regel met `source: 'zelf'` en geldt in het concept van de wizard meteen; in een lopend blok vanaf het volgende blok, en het blad zegt dat.

### 4.6 Wat het niveau verandert

- **Startvolume.** Beginner: Normaal 8 en Meer 12. Gevorderd en Ervaren: 10 en 15.
- **Lichte week.** Beginner: alleen op signalen, niet gepland. Gevorderd: aan het eind van een blok van 6 of 8 weken. Ervaren: mag ook bij een blok van 8 al na 6 weken worden voorgesteld.
- **Progressie.** De rekenkern die het gewicht per set voorschrijft (`prescribe` in `strengthModel.ts`) verandert niet: die leert al van je eigen sets en is daarmee al persoonlijk (zeker dat hij bestaat en van sessies leert; hoe precies heb ik niet gelezen). Wat wel verandert is hoe snel de app stilstand een signaal noemt: bij Beginner na drie trainingen zonder vooruitgang op een hoofdoefening, bij Gevorderd na twee weken, bij Ervaren na vier weken. Ervaren lifters gaan trager vooruit en horen niet om de week een voorstel te krijgen.
- **Uitleg.** Beginner krijgt bij de herhalingen één regel over hoeveel je overhoudt.
- **Niet.** Het niveau verandert geen doel, geen aantal trainingen en geen plekken voor nadruk.

`strengthLevelFor` voor het doel Sterker worden blijft zoals het is, per oefening en op geschiedenis. Het nieuwe niveau vervangt het niet en wordt er niet in gelezen; samenvoegen is een eigen onderwerp.

`strengthModelKey` sluit doel, focus en modus uit (zeker). Niveau, mijlpalen en de lichte week komen in dezelfde uitzondering: ze mogen geen nieuw rekenmodel van de zwaarte geven.

## 5. Wat het doel echt verandert in de motor (onderdeel b)

Alles is een pure functie in `src/engine/`, zonder klok, zonder toeval, zonder AI. Bij gelijke stand wint de vaste volgorde, zoals `weekFromRules` nu al doet (zeker).

### 5.1 Sets per spier per week

- Spiermassa (`uiterlijk`): elke doelspier 10, band 6 tot 20. Zoals nu (zeker).
- Maximale kracht (`kracht`): elke doelspier 8, hoogstens 10, en elke spier op twee dagen. Zoals nu (zeker).
- Algemene fitheid (`fitheid`, nieuw): elke doelspier 6, hoogstens 10. Zes is de ondergrens voor groei uit `BUDGET_ADVICE` (zeker dat `groeiMin` 6 is; dat fitheid daarop komt is mijn keuze).
- Sterk voor de berg (`lopen_bergen`): nieuwe waarden, besloten.

**Sterk voor de berg, wat er verandert in `RUN_HILLS`.** Nu staat er in `forgeSlim.ts`: bovenbeen voor en achter, bil en kuit 8; borst, brede rug, schouders opzij en achter, biceps en triceps 4; bovenrug 6; scheen 2. Romp heeft geen doel. De maxima zijn benen en kuit 10, bovenlichaam 6, scheen 4 (zeker, gelezen).

Het onderzoek geeft per groep: benen 8, bil 4, kuit 6, romp 2, rug, borst en schouders 6, armen 4. Dat zijn directe sets per groep; `RUN_HILLS` is per spier en telt halve sets mee. De vertaling die ik voorstel, per spier:

- Bovenbeen voor en achter: 8. Onveranderd.
- Bil: 8. Onveranderd per spier; de groep kost 4 directe sets omdat squat en heffen de rest leveren.
- Kuit: van 8 naar 6.
- Borst, brede rug, schouders opzij: van 4 naar 6.
- Bovenrug: 6. Onveranderd.
- Schouders achter, biceps, triceps: 4. Onveranderd.
- Scheen: 2. Onveranderd; het onderzoek zegt er niets over en hij is op 3 december bewust toegevoegd.
- Romp (`core`): nieuw, 2. De spier bestaat al als meelifter en wordt een doelspier zodra hij een doel boven 0 krijgt, zoals de scheen nu (zeker dat `muscleBudget.ts` dat zo beschrijft).
- Maxima: brede rug, bovenrug en schouders van 6 naar 15, zodat rug en schouders op Meer kunnen voor de rugzak; borst en armen blijven 6; romp 4.

De vertaling van groep naar spier is mijn werk, niet dat van het onderzoek (gok). De bouwer rekent voorbeeld vier uit 3.7 na en past de spierwaarden aan tot het klopt; de groepswaarden zijn het besluit.

Wat dit raakt:

- `forgeSlim.ts`: `RUN_HILLS`, `RUN_HILLS_MAX` en het commentaar erboven (dat nu zegt dat de kuit niet meezakt en de romp geen doel heeft).
- Tests waarin deze getallen of het bergdoel voorkomen (zeker dat ze erin voorkomen, niet welke regels breken): `forgeSlim.test.ts`, `weekFromRules.test.ts`, `muscleWeek.test.ts`, `mountainMuscles.test.ts`, `muscleBudget.test.ts`, `strengthBlock.test.ts` en `src/storage/forgeSlimBackup.test.ts`. Elke test die omvalt wordt bewust aangepast met het oude en het nieuwe getal in de commit; geen test wordt weggehaald.
- De romp heeft oefeningen nodig in de voorkeurslijst van `weekFromRules` (`PREFERENCE` heeft nu geen regel voor `core`, zeker). Plank en zijplank staan al in de ingebouwde trainingen (zeker); of ze in de oefeningenlijst met `core` als hoofdspier staan heb ik niet gecontroleerd (gok).
- Week per spier krijgt een rij erbij bij dit doel, en het woord: de app toont nu "Core" als naam (zeker); op de nieuwe schermen staat "romp". Of het bestaande label meeverandert is een tekstkeuze voor de bouwer met de coördinator.
- `kaart:vergelijk` laat een verschil zien voor wie dit doel heeft; dat is het bedoelde verschil.
- De planning verandert niet: het gaat om sets in een training, niet om plaatsing. De gouden scenario's A en C bewegen niet (waarschijnlijk; ze draaien op het standaardprogramma, de test bewijst het).

Nieuw en wezenlijk voor alle doelen: ze gelden ook bij Vast. Week per spier toont ze altijd. Slim of vast bepaalt alleen nog hoe een training korter wordt als de tijd op is. De instelling `krachtDoel` zegt nu "Bepaalt bij Slim hoeveel sets elke spier per week nodig heeft"; die zin verandert bewust.

### 5.2 Herhalingen en sets per oefening

Besloten: herhalingen bewegen mee met het doel, als instelling ("Herhalingen volgen je doel", advies aan). Een nieuwe pure functie `aimPrescription(doel, soort oefening)` geeft herhalingen en het hoogste aantal sets per oefening. Soort is groot (squat, heffen, drukken, trekken), klein (isolatie) of kuit en scheen.

- Spiermassa: groot 6 tot 10, klein 10 tot 15, kuit 12 tot 15. Hoogstens 5 sets per oefening. Bijna wat `toSlots` nu vast invult (zeker voor 6 tot 10 en 12 tot 15; klein staat nu op 10 tot 12).
- Maximale kracht: de eerste grote oefening van de dag 3 tot 6 met 4 of 5 sets, de andere grote 5 tot 8, klein 8 tot 12.
- Sterk voor de berg: benen 8 tot 12 met een voorkeur voor eenbenig en langzaam zakken, kuit 12 tot 20, romp op tijd (45 seconden), bovenlichaam 8 tot 12.
- Algemene fitheid: alles 8 tot 12, hoogstens 3 sets per oefening.

De bereiken zijn een keuze binnen de gangbare richting (waarschijnlijk juist als richting; de precieze grenzen zijn een keuze). Staat de instelling uit, dan stuurt het doel alleen het aantal sets.

Het model leidt zelf een herhalingenbereik af uit je sets (`deriveRange` in `strengthModel.ts`, zeker dat die bestaat). Hoe een voorgeschreven bereik uit het doel zich daartoe verhoudt heb ik niet gelezen (gok). De bouwer van fase 2 leest dat eerst en meldt het als de twee elkaar tegenspreken.

### 5.3 De trainingen zelf

Besloten: de app mag trainingen zelf samenstellen. `weekFromRules` maakt uit dagen, minuten, doel, focus en je loopdagen de week. Wat eraan verandert:

- `focus` wordt de uitkomst van `focusPlan` (een doel per groep) in plaats van één groep (nu `focus?: FocusGroupId`, zeker).
- `StrengthAim` krijgt `fitheid`; bij fitheid kiest `dayKindsFor` bij 3 dagen altijd heel lichaam.
- De herhalingen komen uit `aimPrescription` in plaats van de drie vaste teksten in `toSlots`.
- Een vaste opzet kan worden meegegeven.
- De romp krijgt een voorkeursoefening.

Uit de uitkomst maakt een nieuwe functie echte trainingen: per dag een `SessionTemplate` met `type: 'strength'`, een naam ("Heel lichaam A"), de oefeningen, een `baseStressProfile` dat bij de dagsoort hoort (zware benen zoals Benen A, boven zoals Bovenlichaam A) en geen vaste weekdag. De id is uniek per blok, bijvoorbeeld `tpl_kb_<blok-id>_1`. Een gemaakte training wordt nooit overschreven of verwijderd: logs wijzen ernaar en historie is append-only. Pas je het blok aan, dan komen er nieuwe ids.

Ingebouwde sjablonen worden bij elke start teruggezet (zeker). Of een sjabloon met een onbekende id daarbij blijft staan heb ik niet nagelopen (waarschijnlijk wel; de bouwer bewijst het met een test).

### 5.4 De planner

De planner verandert niet. `strengthScheduling.ts` neemt de eerste N uit `sessionTemplateIds` en beslist alleen waar ze komen (zeker). De pagina maakt een concept van `StrengthProgramStrategy`, rekent het voorstel met `computeStrengthPlacementPlan` en toont het gevolg met `blockEffect`. Akkoord roept `activateStrengthProgram(concept)` aan, dat het voorstel opnieuw vers rekent en schrijft (zeker). Deze en volgende week alleen via de knop op Klaar.

Volgorde bij Akkoord, alles of niets: eerst de gemaakte trainingen, dan doel, niveaus per groep en eventueel je niveau in de instellingen, dan `activateStrengthProgram`. Liever één transactie; of de opslaglaag dat over deze winkels toelaat heb ik niet gelezen (gok). Zie randgeval R12.

## 6. De opgeslagen vorm (onderdeel c)

Uitgangspunt: alles komt erbij, niets verandert van betekenis, het schemanummer blijft. Dat is het patroon van `migrateForgeSlim` (zeker).

### 6.1 StrengthAim

- De waarden `uiterlijk`, `kracht` en `lopen_bergen` blijven. Alleen de labels worden Spiermassa, Maximale kracht en Sterk voor de berg. Erbij: `fitheid`.
- Waarom geen nieuwe namen: `normalizeStrengthSettings` laat een onbekende waarde vallen en neemt dan het advies (zeker). Hernoemen zou elke oude back-up stil op het advies zetten tenzij er een vertaalstap komt. De prijs: de naam in de code wijkt af van het label; één regel commentaar bij `STRENGTH_AIMS` legt dat uit.
- Een oudere app die een back-up met `fitheid` leest valt terug op Spiermassa. Aanvaardbaar.
- Geen stap in `src/storage/migrations.ts` nodig (waarschijnlijk; dat bestand zelf heb ik niet gelezen, wel `migrationsSettings.ts`). Wel aanraken: `strengthSettings.ts`, `forgeSlim.ts`, `weekFromRules.ts`, `settingsDefs/forge.ts`, `settingsSummary.ts`, `ForgeGroup.tsx`, `backupClean.ts`, `backupMerge.ts` en `instellingen-foto.json` (zeker dat ze `strengthAim` of `krachtDoel` raken).
- De nieuwe bergwaarden zijn geen opgeslagen vorm: ze staan in de code. Wie een eigen doel per spier zette in Week per spier houdt dat (`budgetChanges`, append-only).

### 6.2 Nadruk als niveaus

Nu: `forgePlan[blok-id].focus = { muscles, from }` (zeker). Erbij, optioneel:

- `focus.levels`: per groep `onderhouden`, `normaal` of `meer`. Groepen die ontbreken zijn Normaal.
- `focus.muscles` blijft en is de vereniging van de spieren van de groepen op Meer, zodat alles wat nu `muscles` leest blijft werken.

De plekken en de sets worden niet opgeslagen: ze volgen uit niveaus, doel, je niveau, aantal en minuten. Zo kan een back-up nooit iets bevatten dat niet meer klopt.

`cleanForgePlan` moet het veld kennen: een onbekende groep of een onbekend niveau valt weg en telt als overgeslagen; meer dan drie keer Meer wordt de eerste drie in `FOCUS_ORDER`. Een oude back-up zonder `levels` krijgt bij lezen Meer voor de groep die `groupOfFocus` vindt; vindt die niets, dan blijft het "eigen spieren" zoals nu. Een oudere app die een nieuwe back-up leest gooit het veld waarschijnlijk weg en houdt `muscles` (waarschijnlijk; de test in R8 bewijst het).

De velden `musclePriorities` en `muscleMaintenance` op de strategie worden door geen motor gelezen (zeker). Ik gebruik ze niet; opruimen is I-316.

### 6.3 Het blok

`StrengthProgramStrategy` krijgt twee optionele velden: `minutesPerSession` (45, 60 of 75) en `generated` (waar als de trainingen uit de regel komen). `splitType` is al een vrije tekst (zeker) en krijgt de waarden `auto`, `full_body`, `upper_lower` en `upper_lower_upper`. `plannedBlockWeeks` bestaat al (zeker).

De back-up leest strategieën met alleen een controle op de id (`cleanList(..., hasId, ...)`, zeker), dus extra velden gaan mee zonder stap. Een test bewijst dat een oude back-up hetzelfde blok geeft als nu.

### 6.4 Je niveau en de mijlpalen

- `strengthModel.levelHistory`: de lijst uit 4.2. Alleen toevoegen. Een kapotte regel valt weg en telt; de volgorde blijft.
- `strengthModel.levelAsked`: per mijlpaal de dag van Liever niet, zodat hetzelfde voorstel niet terugkomt.
- De gehaalde krachtmijlpalen: een eigen lijst die alleen groeit. Waar die het best staat (bij `strengthModel`, of als eigen sleutel zoals de vaardigheden in `storage/skillGoals.ts`) beslist de bouwer; mijn voorkeur is een eigen sleutel, omdat `strengthModel` al veel draagt (gok). In beide gevallen gaat hij mee in de export en telt een kapotte regel als overgeslagen.
- Een oude back-up heeft niets hiervan en blijft zoals hij is; het niveau wordt dan aangenomen en de mijlpalen worden bij de eerste keer openen uit de logs berekend. Let op: dat geeft na een import in één keer een rij mijlpalen met de datum van toen. Dat is juist, maar er hoort geen stroom meldingen bij (R36).

### 6.5 De lichte week

`forgePlan[blok-id].lightWeeks`: een lijst van `{ weekStart, setsFactor, from, at }`, met `from` blokeinde of signaal. Alleen erbij; een lichte week terugdraaien is `undoneAt` op dezelfde rij. De instellingen zijn gewone keuzes in `settingsDefs/forge.ts`.

### 6.6 Gemaakte trainingen

Gewone `SessionTemplate`-rijen. Ze gaan mee in de export zoals elke training (waarschijnlijk). Geen nieuwe winkel.

## 7. De lichte week en het blokeinde

### 7.1 Wat het is

Eén week met ongeveer de helft van de sets, hetzelfde gewicht, en bij elke set twee herhalingen meer over dan normaal. Geen stop. Op het scherm heet het altijd "lichte week".

Eerlijk over het bewijs: dat een lichte week helpt is praktijkervaring van trainers, geen uitkomst van een proef; een volledige week stoppen gaf in onderzoek geen voordeel (waarschijnlijk). De app belooft daarom niets over groei. De tekst zegt: "Een week met minder sets om te herstellen."

### 7.2 Wanneer

Besluit 10 van 3 december: rustweek op signalen met een maximum, instelbaar (zeker). Dit is de uitwerking:

- **Gepland, als vangnet.** Aan het eind van een blok van 6 of 8 weken stelt de app voor dat het nieuwe blok met een lichte week begint. Bij 4 weken niet. Bij niveau Beginner niet.
- **Op signalen, eerder.** Stilstand op een hoofdoefening (hoe lang hangt af van je niveau, 4.6), of structureel twee herhalingen minder over dan gepland, of herstel en slaap die de app al kent. Dan een voorstel in de gewone voorstelstroom. Elk signaal is apart instelbaar en de app plant nooit zelf (dezelfde regel als het besluit kansen met gegevens, zeker).
- **Het maximum.** Hoogstens zoveel weken tussen twee lichte weken, advies 8. Is die grens bereikt en loopt het blok nog (bijvoorbeeld na Liever niet, vier weken door), dan komt het voorstel los.

Instelbaar in Instellingen onder Forge: "Lichte week" aan of uit (advies aan), "Hoogstens zoveel weken ertussen" (advies 8), "Hoeveel lichter" (advies de helft), en per signaal een schakelaar. Elk met één zin uitleg.

### 7.3 Samen met stap 4 van I-309

Stap 4 van I-309 is het blokeinde als één voorstel "Nieuw blok" met Akkoord; Liever niet is vier weken doorlopen (besluit 3 december, zeker). De bestanden die de inventaris daarvoor noemt, `budgetTuning.ts` en `BlockEndProposal.tsx`, bestaan nog niet (zeker, gezocht). Stap 4 is dus nog niet gebouwd.

Fase 5 van dit plan ís stap 4 van I-309, één keer gebouwd, met de lichte week erin. Er komt geen tweede voorstel naast. Het blad aan het blokeinde, van boven naar beneden:

1. `SheetGrip`, `Eyebrow` "Krachtblok", titel "Je blok is klaar".
2. De feitregel van het blok dat afloopt, en als er in dit blok een mijlpaal gehaald is die ene regel.
3. "Nieuw blok: zelfde trainingen, 8 weken, tot 26 maart 2027." Volgt uit het aflopende blok.
4. Ligt er een voorstel voor een hoger niveau, dan staat het hier als regel met wat het verandert, en geldt het met hetzelfde Akkoord. Er komt dan geen los voorstel.
5. Bij 6 of 8 weken een `Toggle` "Begin met een lichte week", aan als advies, met eronder wat het betekent in getallen: "Week 1: de helft van je sets, zelfde gewicht. Houd bij elke set 2 herhalingen meer over."
6. Wat verandert in je planning, uit `blockEffect`.
7. `AskButtons`: "Liever niet" en "Akkoord". Daaronder `TextButton` "Zelf samenstellen", die de wizard opent.

Eén Akkoord, één mint. De `Toggle` is een keuze binnen het voorstel, geen tweede vraag.

### 7.4 Hoe het werkt in de motor

- De lichte week is een markering op een week, geen andere training. De planner plaatst dezelfde trainingen op dezelfde dagen; `strengthScheduling.ts` en de gouden scenario's bewegen niet.
- Forge leest de markering als hij de training van die dag opbouwt: per oefening de helft van de sets, naar boven afgerond, nooit minder dan 1; de kern blijft, extra oefeningen met 1 set vallen het eerst weg. Bovenaan de training staat in ijsblauw: "Lichte week. Zelfde gewicht, minder sets, houd 2 herhalingen meer over."
- Week per spier toont in die week de gehalveerde doelen met de regel "Lichte week", zodat de week niet als tekort kleurt.
- Sets uit een lichte week tellen niet als stilstand en niet voor een mijlpaal die om vooruitgang vraagt; een gehaald gewicht telt wel.
- Logs worden nooit aangepast.
- De signalen zijn een pure functie op de logs. Waar de app nu al stilstand herkent (`forgeWhenStuck` bestaat als instelling, zeker; de code erachter heb ik niet gelezen, gok) wordt dat hergebruikt in plaats van een tweede meting.

### 7.5 Lopen en bergen in de lichte week

Besloten: minder lopen is een eigen voorstel, niet in hetzelfde Akkoord.

- Na Akkoord op de lichte week verschijnt één vervolgvoorstel: "Ook je lopen een week lichter? Ongeveer 30 procent minder kilometers." met Liever niet en Akkoord en de week eronder. Dat gaat via de bestaande rustweek van het loopprogramma (`restWeek.ts` bestaat met `restWeekChange` en een voorstel om een rustweek over te slaan, zeker; of het een week ook lichter kan maken in plaats van overslaan heb ik niet gelezen, gok).
- Staat er in die week al een rustweek van het loopprogramma, dan komt het vervolgvoorstel niet en zegt het blad: "Je loopt die week al rustig."
- Staat er een bergtocht in die week, dan komt daarvoor een derde, apart voorstel (verplaatsen of korter). Liever niet laat de tocht staan.
- De reden: het doel blijft het doel. Wie voor de berg traint wil misschien wel minder sets maar niet minder kilometers.

## 8. Lopend blok, Doel afsluiten, Forge slim en de rij op Ascend (onderdeel d)

- **Lopend blok.** De pagina opent met alles van nu ingevuld. Niets verandert tot Akkoord. Op het overzicht kiest de eigenaar tussen aanpassen (einddatum blijft) en een nieuw blok (begint vandaag, het oude krijgt `completed`; zo doet `activateStrengthProgram` het al, zeker). Logs worden nooit herschreven.
- **Alleen doel of nadruk anders.** Geen wijziging in de planning, dus "Je planning klopt hier al mee." Akkoord schrijft dan alleen de instellingen. Nu gelden Doel en Slim of vast op het blad meteen zonder Akkoord (zeker); op de pagina gaat alles door één Akkoord.
- **Een hoger niveau tijdens een blok.** Geldt vanaf het volgende blok. Het lopende blok verandert niet halverwege.
- **Blokeinde.** Zie 7.3.
- **Doel afsluiten.** Ik heb die flow niet gelezen en de Lookout-controle (9c) staat nog open (zeker dat hij open staat; de rest gok). Voorstel: de flow verandert niet en raakt het Krachtblok niet aan. Sluit de eigenaar een bergdoel af terwijl het krachtdoel Sterk voor de berg is, dan toont het blad Krachtblok één regel: "Je bergdoel is afgesloten. Past je Krachtblok nog?" met `TextButton` "Krachtblok aanpassen". Geen stille wijziging.
- **Forge slim.** Slim of vast staat niet in de wizard. Het blijft een rij op het blad en in Instellingen en betekent nog maar één ding: hoe een training korter wordt als de tijd op is. De regels `AIM_FOCUS_VAST_LINE` en `MODE_VAST_LINE` in `strengthBlock.ts` zeggen nu dat doel en focus bij Vast niets doen; die worden herschreven. Het aanvullen op budget (`fillByBudget`) draait in schaduw en blijft dat.
- **De rij Kracht op Ascend.** Blijft, leest dezelfde `factLine`, opent het blad. De kaart-invariant dat Ascend, Forge, Instellingen en het blad dezelfde regel tonen geldt nu ook voor stap 1, stap 5, Klaar en het blad aan het blokeinde.
- **Het blad Krachtblok.** Wordt de plek om te bekijken: feitregel, doel, niveau, nadruk in woorden ("Meer: rug en armen. Onderhouden: borst."), Week per spier, Slim of vast, en één `SecondaryButton` "Krachtblok aanpassen". De stappen Trainingen, Doel en Focus in het blad vervallen in de laatste fase. Dit vult het besluit van 3 december aan en vraagt een nieuw besluitbestand; het oude wordt niet herschreven.

## 9. Bouwplan (onderdeel e)

Voor alle fases: werk op een tak `claude/krachtblok-wizard`, bouwen alleen op het bouwmoment, vooraf `git log origin/main --grep` op de code uit de Inbox. Controles: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk`, en na een wijziging in `docs/` ook `npm run kennisindex:vergelijk` en `npx vitest run src/werkbriefjes.scan.test.ts`. Eén Warden en één Lookout per bouwmoment.

Wat in geen enkele fase mag bewegen:

- `src/storage/planGolden.test.ts`, scenario A en C.
- `scheduler.ts`, `weekReconciliation.ts`, `candidatePlacement.ts`, `strengthScheduling.ts` en de teksten daarin (die staan in opgeslagen voorstellen), en `strengthScheduling.test.ts`, met name de test dat het blad en `activateStrengthProgram` het voorstel met dezelfde argumenten rekenen.
- Historie: geen log, geen `MilestoneProgress`, geen `GoalMilestoneProgress`, geen `SkillStepProgress` en geen bestaande training wordt herschreven.
- De planner verandert alleen via een voorstel met Akkoord.
- De ingebouwde trainingen en het standaardprogramma (`defaultProgram.ts`, `buildDefaultStrengthProgramStrategy`).
- De rekenkern van de zwaarte (`strengthModel.ts`, `prescribe`) en `strengthLevelFor` in `strengthReadiness.ts`.
- De importkring: `strengthBlock.ts` nooit importeren in `strengthTraining.ts` of lagere modules; `muscleBudget.ts` nooit uit `forgeTimeCap.ts`.

### Fase 0: besluit (coördinator, geen bouw)

Een besluit in `docs/beslissingen/` met: de vier doelen, de nieuwe bergwaarden met de romp, nadruk als niveaus met plekken (en waarom geen punten), aanpassen op een eigen pagina, "Je trainingen", herhalingen volgen het doel, de lichte week als voorstel met lopen apart, het niveau met profielvraag en meegroeien. Dit ontwerp gaat naar `docs/ontwerp/` met een regel in `docs/kennisindex/bronnen.json`. De onderzoeken blijven buiten de repo.

### Fase 1: doelen en nadruk in de motor (opus; poort Warden en Lookout)

Bestanden: `src/engine/strengthSettings.ts`, `forgeSlim.ts`, `focusAdvice.ts`, nieuw `src/engine/focusPlan.ts`, `muscleBudget.ts`, `strengthBlock.ts`, `forgeTimeCap.ts` (alleen waar het doel bij Vast wegvalt), `src/engine/settingsDefs/forge.ts`, `settingsSummary.ts`, `src/data/settingsChoices.ts`, `src/storage/migrationsSettings.ts`, `backupClean.ts`, `backupMerge.ts`, `instellingen-foto.json`, en waar Week per spier zijn doelen haalt (`muscleWeek.ts`, niet gelezen, gok op de naam). Tot fase 4 rekent `focusPlan` met niveau Gevorderd.

Eisen met een controleerbare uitkomst:

- E1.1 De labels zijn Spiermassa, Maximale kracht, Sterk voor de berg, Algemene fitheid; de opgeslagen waarden van de eerste drie zijn onveranderd. Test: een back-up met `uiterlijk` geeft na import label Spiermassa en dezelfde doelen per spier als voor de wijziging.
- E1.2 `fitheid` geeft 6 per doelspier en hoogstens 10. Test.
- E1.3 Sterk voor de berg geeft de groepswaarden uit 5.1 (benen 8, bil 4, kuit 6, romp 2, rug, borst en schouders 6, armen 4) en de romp is een doelspier. Test; elke bestaande test die hierdoor omvalt is aangepast met oud en nieuw getal in de commit.
- E1.4 Week per spier toont de doelen van het krachtdoel ook bij Vast. Test: zelfde week, Vast en Slim, dezelfde doelen.
- E1.5 `focusPlan` geeft voor de vier voorbeelden uit 3.7 exact de genoemde sets. Vier tests.
- E1.6 Het aantal plekken is voor de zes gevallen uit 3.3 wat daar staat, of de lijst in het ontwerp is aangepast aan de motor met de reden erbij. Test per geval.
- E1.7 Er wordt nooit opgevuld. Test: voorbeeld drie houdt 17 over.
- E1.8 Past het niet: eerst Normaal tot de bodem, dan Meer tot 12, dan een weigering met reden. Test per trede.
- E1.9 Een vierde groep op Meer wordt geweigerd door de motor, niet alleen door het scherm. Test.
- E1.10 Het oordeel in woorden (vasthouden, genoeg om te groeien, ruim, te weinig) komt uit één functie en is op alle plekken gelijk. Test op de grenzen 3, 4, 5, 6, 12, 13, 20.
- E1.11 Twee en drie groepen op Meer: de feitregel noemt ze ("focus rug en armen", "focus rug, armen en kuit"). Test op `strengthBlockView`; de kaart-invariant blijft groen.
- E1.12 Elke nieuwe keuze (plekken voor nadruk, sets per training, benen sparen, herhalingen volgen je doel) staat in `settingsDefs/forge.ts` met advies en één zin, en in de foto.
- E1.13 Een eigen doel uit Week per spier gaat voor het niveau van de groep. Test.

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

De teksten in `settingsDefs/forge.ts` en de foto veranderen hier bewust; de bouwer noemt elk verschil in `kaart:vergelijk` bij naam.

### Fase 2: trainingen uit de regel (opus; poort Warden en Lookout)

Bestanden: `src/engine/weekFromRules.ts`, nieuw `src/engine/aimPrescription.ts`, nieuw `src/engine/krachtblokDraft.ts` (concept naar voorbeeld, naar trainingen en naar strategie; puur), `src/models/strengthProgram.ts` (twee optionele velden), en lezen van `forgeWorkout.ts` en `deriveRange`.

Eisen:

- E2.1 `weekFromRules` neemt doelen per groep uit `focusPlan` en een vaste opzet. Met de oude invoer is de uitkomst gelijk aan nu, behalve bij het bergdoel, waar het verschil per test is verklaard.
- E2.2 Voor de vier voorbeelden wijkt het aantal geplande directe sets per groep hoogstens 2 af van 3.7. Test.
- E2.3 `aimPrescription` geeft per doel en soort de herhalingen uit 5.2; met de instelling uit blijven de herhalingen van nu. Test.
- E2.4 Zelfde invoer, zelfde uitkomst, ook de ids van de gemaakte trainingen. Test die twee keer rekent.
- E2.5 Elke gemaakte training heeft `type: 'strength'`, een `baseStressProfile` en past in de minuten. Test.
- E2.6 "Je huidige trainingen houden" geeft een strategie met exact de huidige `sessionTemplateIds` in dezelfde volgorde en maakt geen trainingen. Test.
- E2.7 Bij Sterk voor de berg bevat de week minstens één oefening voor de romp. Test.

Randgevallen:

- R12 Akkoord mislukt halverwege: er staat geen half blok. Test met een opslag die bij de tweede schrijfactie faalt.
- R13 Geen plek voor een zware beendag naast het lopen: de dag wordt licht en het voorbeeld zegt het.
- R14 Materiaal sluit de voorkeursoefening uit: de volgende uit de lijst, en geen lege training.
- R15 Een spier haalt zijn doel niet in 2 keer 45 minuten: hij staat in `short` en het overzicht zegt "meer past niet".
- R16 De gemaakte trainingen overleven een herstart van de app.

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

Randgevallen:

- R17 Zonder blok: de pagina opent met het advies en de knop op het blad heet "Krachtblok maken".
- R18 Een lopend blok met één training per week: stap 2 opent op 2 met de regel "Je traint nu 1 keer. Twee is het minimum voor een blok dat werkt."
- R19 Herladen op stap 4: het concept staat er nog.
- R20 Terug van stap 4 naar stap 3 en de tijd verlagen terwijl er twee groepen op Meer staan: stap 4 zegt welke groep niet meer past en zet die zichtbaar op Normaal, met de regel erbij. Niet stil.
- R21 "Naar 4 keer per week" op stap 4: de keuze bij Je trainingen springt naar Automatisch en stap 5 toont de nieuwe week.
- R22 Geen plekken: geen rondjes, de uitleg staat er, Onderhouden werkt.
- R23 Rustig en Uit: geen schuifbeweging en geen vulbeweging, de eindstand staat er.
- R24 Schermlezer: voortgang, plekken, gekozen niveau, het oordeel en de reden van een uitgeschakeld segment worden voorgelezen.

### Fase 4: je niveau en mijlpalen (motor en opslag opus, schermen sonnet; poort Warden en Lookout, Pathfinder voor de nieuwe flows)

Bestanden, motor en opslag: nieuw `src/data/strengthMilestones.ts` (de lijst), nieuw `src/engine/strengthMilestones.ts` (welke gehaald, welke volgt; puur), nieuw `src/engine/strengthLevel.ts` (niveau van nu, aanname uit logs, wanneer omhoog; puur), `strengthSettings.ts` en `migrationsSettings.ts` (`levelHistory`, `levelAsked`), de opslag van de mijlpalen met export en import (`backupExport.ts`, `backupNormalize.ts`, `backupTypes.ts`), `focusPlan.ts` (Beginner 8 en 12), `settingsDefs/forge.ts` en de foto. Lezen: `strengthModel.ts`, `strengthHistory.ts`, `exerciseMatch.ts`, `skillGoals.ts` als voorbeeld van een lijst die alleen groeit.

Bestanden, schermen: de vraag in de eerste start (`src/components/start/`), het blad Je niveau, de regel op stap 1, de rij en het blad Mijlpalen op Forge, het voorstel "Je bent sterker geworden", de regel op de afronding van een training.

Eisen:

- E4.1 De profielvraag schrijft één regel met `source: 'profiel'`; Niet nu schrijft niets. Test.
- E4.2 Het niveau van nu is de laatste regel van de lijst; geen regel wordt ooit gewijzigd of verwijderd. Test die de lijst voor en na elke actie vergelijkt.
- E4.3 Zonder regel neemt de app Gevorderd aan, of Ervaren bij meer dan 730 dagen krachtlogs en minstens 100 trainingen in 12 maanden. Nooit Beginner. Test op de grenzen.
- E4.4 Een mijlpaal is gehaald na twee trainingen, minstens zeven dagen uit elkaar, met een echte werkset op of boven het gewicht voor minstens 5 herhalingen. Opwarmsets, sets met aangenomen gevoel en toestellen tellen niet. Test per uitsluiting.
- E4.5 Een gehaalde mijlpaal blijft gehaald als je lichaamsgewicht, de lijst of een log daarna verandert. Test.
- E4.6 Het voorstel voor een hoger niveau komt alleen als de voorwaarde uit 4.4 gehaald is en het niveau lager staat. Akkoord schrijft één regel met `source: 'voorstel'`; Liever niet schrijft niets aan het niveau. Test.
- E4.7 De tekst van het voorstel noemt een gewicht en herhalingen uit een echte set en nooit een geschat maximum. Scan op "je max".
- E4.8 Een hoger niveau verandert een lopend blok niet; het geldt vanaf het volgende. Test: de trainingen van het lopende blok zijn gelijk voor en na Akkoord.
- E4.9 Het niveau komt niet in `strengthModelKey`: de voorgeschreven gewichten zijn gelijk voor en na een ander niveau. Test.
- E4.10 Beginner geeft Normaal 8 en Meer 12 in `focusPlan` en geen geplande lichte week. Test.
- E4.11 Het blad Mijlpalen heeft geen woord als level, rang of punten en geen tokens buiten de bestaande. Scan en Lookout.
- E4.12 `strengthLevelFor` en het doel Sterker worden geven dezelfde uitkomst als voor deze fase. De bestaande tests blijven ongewijzigd groen.

Randgevallen:

- R25 Geen lichaamsgewicht bekend: alleen volhoudmijlpalen en Optrekken; het blad zegt waarom.
- R26 Lichaamsgewicht stijgt na een gehaalde mijlpaal: gehaald blijft gehaald, de volgende trede rekent met het nieuwe gewicht.
- R27 Dezelfde oefening onder twee namen gelogd: één reeks, via de bestaande herkenning.
- R28 Een log met de laag "Dit was eigenlijk" (`exerciseCorrections`): de mijlpaal leest de gecorrigeerde oefening via `effectiveStrengthData`. Wordt de correctie teruggedraaid, dan blijft een al gehaalde mijlpaal staan; dat is de prijs van append-only en het blad toont de bron.
- R29 Twee mijlpalen in één training: twee regels, één voorstel.
- R30 Liever niet, en een week later weer een mijlpaal: geen nieuw voorstel binnen acht weken.
- R31 De eigenaar zet zijn niveau zelf lager: er komt geen voorstel omhoog op mijlpalen die al gehaald waren, pas op een nieuwe.
- R32 Sets uit een lichte week tellen voor een gehaald gewicht maar niet als stilstand.
- R33 Het voorstel voor een hoger niveau en het blokeinde vallen samen: één blad, één Akkoord (7.3).
- R34 Lange pauze: het niveau blijft, er komt geen voorstel omlaag.
- R35 Een oude back-up zonder niveau en mijlpalen: importeert zoals eerst.
- R36 Na een import of bij de eerste keer openen worden mijlpalen uit oude logs gevonden: ze krijgen de datum van toen, er komt geen melding per stuk, en hoogstens één voorstel voor het niveau.
- R37 De profielvraag wordt overgeslagen en later in Instellingen beantwoord met een lager niveau dan de logs rechtvaardigen: de keuze van de eigenaar geldt.

### Fase 5: lichte week en blokeinde (opus; poort Warden en Lookout, Pathfinder voor het nieuwe blad)

Dit is stap 4 van I-309, één keer gebouwd. Bestanden: nieuw `src/engine/lightWeek.ts` (wanneer, hoeveel, de signalen; puur), nieuw `src/engine/blockEnd.ts` (het voorstel aan het blokeinde; of dit `budgetTuning.ts` uit de inventaris vervangt beslist de bouwer met de inventaris ernaast), nieuw `src/components/forge/BlockEndProposal.tsx`, `strengthSettings.ts` en `migrationsSettings.ts` (het veld `lightWeeks`), `settingsDefs/forge.ts` en de foto, waar Forge de training van de dag opbouwt (`forgeWorkout.ts`, niet gelezen), Week per spier, en lezen van `restWeek.ts` voor het vervolgvoorstel.

Eisen:

- E5.1 Aan het eind van een blok van 6 of 8 weken bevat het voorstel de schakelaar voor de lichte week, aan als advies; bij 4 weken niet; bij Beginner niet. Test per lengte en niveau.
- E5.2 Liever niet laat het blok vier weken doorlopen en schrijft niets aan de planning. Test (bestaand besluit).
- E5.3 In een lichte week heeft elke oefening de helft van de sets, naar boven afgerond, minstens 1; het gewicht is gelijk. Test op drie trainingen.
- E5.4 De planner plaatst in een lichte week dezelfde trainingen op dezelfde dagen. Test: het voorstel van `strengthScheduling` is gelijk met en zonder markering.
- E5.5 Week per spier toont in een lichte week gehalveerde doelen met de regel "Lichte week". Test.
- E5.6 Elk signaal is een eigen instelling; met alles uit komt er geen voorstel op signalen. Test.
- E5.7 Het maximum: na het ingestelde aantal weken zonder lichte week komt het voorstel. Test.
- E5.8 Akkoord op de lichte week laat alle loop- en tochtsessies gelijk. Het lopen verandert alleen na een eigen Akkoord; een bergtocht alleen na een derde. Test.
- E5.9 Stilstand telt per niveau anders (drie trainingen, twee weken, vier weken). Test.
- E5.10 Het woord op het scherm is "lichte week". Scan.

Randgevallen:

- R38 Een lichte week waarin al een training gelogd is: de log blijft gelijk, de rest van de week is licht.
- R39 Lichte week terugdraaien: `undoneAt` op de rij, de sets zijn weer normaal, niets anders verandert.
- R40 De lichte week valt samen met een rustweek van het loopprogramma: geen vervolgvoorstel.
- R41 Een oude back-up zonder `lightWeeks`: gedrag van nu. Een kapotte rij valt weg en telt.
- R42 Het blok eindigt terwijl de wizard openstaat met een concept: het voorstel aan het blokeinde wacht tot de wizard dicht is.
- R43 Twee signalen in dezelfde week: één voorstel.
- R44 Liever niet op een voorstel op signalen: hetzelfde signaal vraagt het niet opnieuw binnen twee weken.

De signalen mogen als tweede bouwmoment binnen deze fase (zie vraag 4); het geplande deel staat dan los.

### Fase 6: opruimen en uitleg (sonnet; alleen de controles en één screenshot)

De stappen Trainingen, Doel en Focus uit het blad, `focusTargets` vervangen door `focusPlan` in Week per spier (met elk verschil verklaard), de regel bij Doel afsluiten, de helpteksten `forge-doel` en `forge-slim`, het werkbriefje `forge.md`, de inventaris bijwerken, een regel in het kostenlogboek. Raakt I-313 en I-316, en stap 5 van I-309. I-314 (Ongedaan maken) en I-315 (Eigen gewicht) blijven apart.

Volgorde en tussenstand: fase 1 kan alleen live en maakt het huidige blad meteen beter. Schuift fase 2 uit, dan kan fase 3 toch live met "Je huidige trainingen houden" en de opzetten die met de vier bestaande trainingen kunnen. Fase 4 hangt alleen aan fase 1 en kan naast fase 3 lopen. Fase 5 hangt aan fase 1 en leest het niveau; komt hij voor fase 4, dan rekent hij met Gevorderd. Elke fase op een eigen bouwmoment.

## 10. Bewust niet (onderdeel f)

- Geen punten en geen budget in sets op het scherm.
- Geen vijfde doel en geen los doel Kracht vasthouden.
- Geen weekdagen kiezen in de wizard.
- Geen oefeningen kiezen of wisselen in de wizard.
- Geen niveau per spiergroep (zie vraag 1).
- Geen niveau dat vanzelf omhoog of omlaag gaat; omhoog alleen via Akkoord, omlaag alleen door de eigenaar.
- Geen medailles, rangen, balken naar een volgend niveau, reeksen of beloningen. Geen brons of goud, geen nieuwe kleur, geen nieuw token.
- Geen mijlpaal op een geschat maximum en geen zin "je max is".
- Geen wijziging aan de rekenkern van de zwaarte of aan `strengthLevelFor`.
- Geen stille lichte week, geen volledige stopweek, geen belofte dat een lichte week meer groei geeft.
- Geen lopen of bergtocht in hetzelfde Akkoord als de lichte week.
- Geen 1 keer en geen 6 keer per week.
- Geen plaatjes van lichamen, geen afkortingen uit de trainingsleer.
- Geen wijziging aan de planner, de ingebouwde trainingen of het standaardprogramma.
- Geen Ongedaan maken na Akkoord (I-314) en geen aanpassing van Eigen gewicht (I-315).
- Slim wordt niet het advies en het aanvullen op budget gaat niet aan.
- Geen redesign van Forge, het blad of Week per spier als bijwerking.

## 11. Vragen voor de eigenaar (onderdeel g)

Alleen wat echt open is. Elke vraag staat op zichzelf; zonder antwoord geldt het advies.

1. **Eén niveau voor kracht, of een niveau per spiergroep?** Advies: één niveau (Beginner, Gevorderd, Ervaren), met mijlpalen per oefening zodat u toch ziet waar u vooruitgaat. Eén niveau stuurt hoeveel werk u aankunt en wanneer u rust krijgt, en dat is van u als geheel. Kiest u per spiergroep, dan krijgt elke groep een eigen niveau en een eigen voorstel; dat is ongeveer het dubbele werk in fase 4 en meer voorstellen in uw scherm. Zonder antwoord: één niveau.
2. **De krachtmijlpalen: zijn dit de goede oefeningen en maten?** Het voorstel is drie treden per oefening ten opzichte van uw lichaamsgewicht, voor 5 herhalingen (squat 0,75, 1 en 1,25 keer; bankdrukken 0,5, 0,75 en 1; deadlift 1, 1,25 en 1,5; roeien 0,5, 0,75 en 1; drukken boven het hoofd 0,35, 0,5 en 0,65; optrekken 1, 5 en 10 keer), plus 50, 150 en 300 krachttrainingen. Toestellen tellen niet mee. Advies: zo beginnen en na een maand met uw eigen logs bekijken of de treden te makkelijk of te ver zijn. U traint deels op toestellen; wilt u die erbij, dan kan dat alleen als vooruitgang ten opzichte van uzelf (bijvoorbeeld 10 en 25 procent zwaarder dan uw start), niet ten opzichte van uw gewicht. Zonder antwoord: de lijst zoals hier, zonder toestellen.
3. **Mag de app na een lange pauze voorstellen om een niveau terug te gaan?** Advies: nee. De gewichten zakken al vanzelf mee met wat u tilt, en een voorstel om terug te gaan voelt als een straf. U kunt het niveau zelf lager zetten. Kiest u ja, dan komt er na twaalf weken zonder kracht één voorstel met Akkoord. Zonder antwoord: nee.
4. **Lichte week op signalen in deze ronde, of eerst alleen aan het blokeinde?** Deze vraag stond nog open. Advies: eerst alleen aan het blokeinde en het maximum van 8 weken; de signalen (stilstand, te zwaar, slecht herstel) als tweede bouwmoment, omdat ze eerst met uw echte logs nagespeeld moeten worden. Kiest u alles tegelijk, dan duurt fase 5 langer en is de kans op een voorstel op het verkeerde moment groter. Zonder antwoord: eerst het blokeinde.

## 12. Samenvatting

Een eigen pagina met vijf schermen vervangt de drie losse stappen in het blad: doel, dagen en trainingen, tijd en lengte, nadruk, overzicht met Akkoord. Het doel krijgt gymtaal en gaat echt werken, ook bij Vast; Sterk voor de berg krijgt nieuwe waarden met de romp erbij. Nadruk leg je met een paar plekken en drie niveaus per spiergroep, en je ziet in woorden wat het oplevert; de sets, het plafond, het terugvallen en de beenregel zitten erachter, en Week per spier blijft de exacte weg. Je niveau begint bij een vraag en groeit mee met wat je tilt: een krachtmijlpaal uit echte sets, dan een voorstel met Akkoord, nooit stil en nooit vanzelf omlaag. Aan het eind van een blok van 6 of 8 weken stelt de app een lichte week voor in hetzelfde blad als het nieuwe blok; minder lopen is een eigen vraag. De opslag groeit alleen met optionele velden en lijsten die alleen groeien. De planner blijft onaangeroerd. Zes fases: doelen en nadruk, trainingen uit de regel, de pagina, niveau en mijlpalen, lichte week en blokeinde, opruimen.

Wat ik niet heb kunnen controleren: `src/storage/migrations.ts` zelf, `forgeWorkout.ts`, hoe `prescribe` en `deriveRange` precies leren, `muscleWeek.ts` en `MuscleWeekSheet.tsx`, hoe de eerste start is opgebouwd, of `StrengthLevel` de waarde beginner kent, of de romp oefeningen heeft met `core` als hoofdspier, welke regels in de zeven testbestanden omvallen door de nieuwe bergwaarden, de flow Doel afsluiten, de code achter `forgeWhenStuck`, of `restWeek.ts` een loopweek lichter kan maken, of `Meter` een toon aanneemt, en of eigen trainingen een herstart overleven. Die punten staan in de tekst als gok of waarschijnlijk en zijn de eerste leesopdracht van de bouwer. De getallen (10, 15, 20, bodem 6, 16 sets per training, het aantal plekken, de treden van de mijlpalen, de helft in een lichte week) zijn onderbouwd maar niet getoetst; speel ze na met de gouden scenario's en een echte back-up voor ze vastliggen.

## 13. Onderzoek dat een aanname kan vervangen

Het ontwerp is af met gemarkeerde aannames; geen van deze vragen houdt het tegen. Elk antwoord vervangt een gok door een onderbouwd getal of een gelezen feit. De eerste drie zijn onderzoek buiten de code, de laatste twee zijn leeswerk in de code voor de bouw begint.

1. **Krachtmijlpalen ten opzichte van lichaamsgewicht.** Vraag: welke treden zijn voor een recreatieve man en vrouw gangbaar en onderbouwd voor squat, bankdrukken, deadlift, roeien, drukken boven het hoofd en optrekken, uitgedrukt als gewicht keer lichaamsgewicht voor 5 herhalingen, en bestaat er een eerlijke maat voor toestellen? Waarom: de treden in 4.4 zijn praktijkmaten uit mijn hoofd. Wat ervan afhangt: de lijst in `src/data/strengthMilestones.ts`, wanneer het niveau omhoog mag, en vraag 2 aan de eigenaar. Voorlopige aanname: de treden uit 4.4, zonder toestellen.
2. **Wanneer is iemand beginner, gevorderd of ervaren, en wat verandert dat.** Vraag: welke kenmerken onderscheiden de drie niveaus betrouwbaar (trainingsjaren, kracht ten opzichte van lichaamsgewicht, tempo van vooruitgang), en wat is onderbouwd over het verschil in volume dat nodig is, hoe snel stilstand een signaal is, en hoe vaak een lichte week zin heeft? Waarom: de grenzen in 4.3 en 4.4 (24 en 100 trainingen, twee mijlpalen) en de gevolgen in 4.6 (8 tegen 10 sets, drie trainingen, twee weken, vier weken) zijn een keuze. Wat ervan afhangt: `strengthLevel.ts`, de eisen E4.3, E4.6, E4.10 en E5.9. Voorlopige aanname: de getallen zoals ze er staan.
3. **Hoeveel spiergroepen kunnen tegelijk nadruk krijgen.** Vraag: is er onderbouwing voor het aantal spiergroepen dat tegelijk extra volume kan krijgen bij 2, 3, 4 en 5 trainingen per week naast duurtraining, en voor de bodem van 6 sets voor de rest? Waarom: het aantal plekken in 3.3 volgt uit mijn eigen rekensom op afgeleide getallen; het eerdere onderzoek zegt hoogstens één bij 3 trainingen en drie bij 4 of 5, mijn regel geeft bij 3 keer 75 minuten twee. Wat ervan afhangt: de grens "trainingen min één", E1.6 en de tekst onder de rondjes. Voorlopige aanname: de regel uit 3.3.
4. **Leeswerk: de rekenkern en de start.** Vraag: hoe leren `prescribe` en `deriveRange` in `strengthModel.ts` van sets, en botst een voorgeschreven herhalingenbereik uit het doel daarmee; wat doet `forgeWorkout.ts` bij het opbouwen van een training; hoe is de eerste start opgebouwd; kent `StrengthLevel` de waarde beginner? Waarom: 5.2, 7.4 en 4.3 leunen erop. Voorlopige aanname: geen botsing, en de vraag past als één scherm in de start.
5. **Leeswerk: de romp en de bergwaarden.** Vraag: welke oefeningen in de lijst hebben `core` als hoofdspier, en welke regels in de zeven genoemde testbestanden vallen om bij de nieuwe waarden in `RUN_HILLS`? Waarom: 5.1 vertaalt groepswaarden naar spierwaarden op gevoel. Voorlopige aanname: de vertaling uit 5.1, plank en zijplank als oefening voor de romp.
