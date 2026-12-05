# Krachtblok samenstellen: ontwerp en bouwplan

Datum: 5 december 2026, tweede versie. Rol: Cartographer. Status: voorstel, er is niets gebouwd en niets in de repo gewijzigd.

Achter elke bewering staat hoe zeker ik ben: (zeker) is in de code of een besluit gelezen, (waarschijnlijk) is afgeleid uit wat ik las maar niet tot op de regel nagelopen, (gok) is een aanname die de bouwer eerst moet controleren.

Wat er sinds de eerste versie veranderde:

- De eigenaar heeft op 5 december geantwoord: vier doelen; alleen het aantal trainingen, geen weekdagen; de app mag trainingen zelf samenstellen; herhalingen bewegen mee met het doel, als instelling; bloklengte 4, 6 of 8 weken met 8 als advies; de namen "Sterk voor de berg" en "Je trainingen" blijven.
- Focus wordt een scherm met punten (hoofdstuk 3).
- De lichte week zit nu in het bouwplan, als eigen fase, samen met het blokeinde als voorstel (hoofdstuk 7).
- Ervaring telt mee, zonder aparte vraag in de wizard (hoofdstuk 4).
- De volgorde van de stappen is veranderd: tijd komt voor focus, omdat de tijd het puntenbudget bepaalt.

## 0. Waar dit op antwoordt

De eigenaar gaf op 4 en 5 december vier punten kritiek op het blad Krachtblok:

1. Je moet meerdere focusspieren kunnen hebben.
2. Trainingssoort en dagen los instellen slaat nergens op, het moet één keuze zijn.
3. De doelen Uiterlijk en Kracht zijn niet duidelijk en niet in gymtaal.
4. Het moet professioneler: een echt scherm met losse schermen achter elkaar, dat een blok maakt dat echt goed werkt.

Het antwoord in één alinea: het Krachtblok krijgt een eigen pagina met vijf schermen achter elkaar (doel, dagen en trainingen, tijd en lengte, focus met punten, overzicht). Het doel wordt meer dan een instelling van Slim: het bepaalt sets per spier per week, de herhalingen en welke trainingen je krijgt, ook als Forge op Vast staat. Focus verdeel je met punten: elke set per week is één punt, je trainingstijd is het budget. Het aantal dagen en de trainingen zijn één scherm. Er wordt niets opgeslagen en niets gepland tot Akkoord op het laatste scherm. Aan het eind van een blok van 6 of 8 weken stelt de app een lichte week voor. Het blad Krachtblok blijft de ene plek om het blok te bekijken en krijgt één knop naar deze pagina.

Wat nu feitelijk waar is en waarom de kritiek klopt:

- Doel en focus worden nu alleen bij Slim gelezen; bij Vast geeft `slimBudgetFor` niets terug (zeker). Slim kort alleen in binnen een tijdsgrens, en het advies voor die grens is niet inkorten. Bij de eigenaar doen doel en focus nu dus waarschijnlijk niets zichtbaars (waarschijnlijk).
- Er zijn vier sportschooltrainingen (Bovenlichaam A en B, Benen A en B) plus Eigen gewicht (zeker). Het blad laat je vinkjes zetten; het aantal per week is het aantal vinkjes (zeker). Een training voor het hele lichaam bestaat niet als sjabloon (zeker).
- Er ligt al een rekenregel klaar die uit dagen, minuten, doel en focus een hele krachtweek maakt met sets per spier tegen het doel: `src/engine/weekFromRules.ts`. Die is nog nergens aangesloten (zeker). Dit ontwerp sluit hem aan.

## 1. Woorden en doelen

### 1.1 Het woord voor de weekopzet

Het besluit van 3 december staat op het scherm alleen het woord Krachtblok toe en verbant onder meer schema, split, indeling en prioriteit (zeker). De keuze bij stap 2 heet **Je trainingen** en elke keuze heet naar wat je doet ("Heel lichaam, 3 keer", "Boven, onder, boven"). De eigenaar had hier geen bezwaar tegen. In de code blijft `splitType` bestaan.

### 1.2 De doelen

Vier doelen (besloten), elk met één regel die zegt wat er verandert:

- **Spiermassa.** "Meer sets per spier, 6 tot 15 herhalingen." Het advies.
- **Maximale kracht.** "Zwaarder en minder herhalingen op de grote oefeningen, elke spier twee keer per week."
- **Sterk voor de berg.** "Benen en kuiten voorop, bovenlichaam op onderhoud. Past naast veel lopen."
- **Algemene fitheid.** "Alles een beetje, korte trainingen voor het hele lichaam."

Kracht vasthouden is geen doel maar het niveau Onderhouden per spiergroep. Onder de lijst staat: "Wil je allebei? Kies Spiermassa. De zware grote oefeningen zitten er al in."

## 2. De pagina (onderdeel a)

### 2.1 Vorm

- Een eigen pagina, geen blad: `/forge/krachtblok/:stap`, met `stap` gelijk aan `doel`, `trainingen`, `tijd`, `focus`, `overzicht` en `klaar`. Zonder stap ga je naar `doel`. De app gebruikt `HashRouter` en de terugknop van Android gaat zo vanzelf één scherm terug (zeker voor de router; dat elke stap een eigen adres krijgt is de keuze).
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
3. Loopt er een blok: één regel in `ink-dim` met de feitregel van nu, bijvoorbeeld "Nu: 3 keer per week, focus rug, blok tot 29 januari 2027." Uit `strengthBlockView.factLine`, nooit zelf samengesteld (zeker).
4. Vier rijen in `SheetRows`, elk een `SheetRow` met de naam (16 px, vet als gekozen), de regel uit 1.2 (14 px, `ink-dim`) en rechts een vinkje als hij gekozen is. Bij Spiermassa staat "Het advies" voor de regel.
5. Kleine regel: "Wil je allebei? Kies Spiermassa. De zware grote oefeningen zitten er al in."
6. De regel over ervaring (hoofdstuk 4): "Ik ga uit van gemiddeld: 84 krachttrainingen in het afgelopen jaar. Klopt dit?" met `TextButton` "Aanpassen". Die opent een blad (`ForgeSheet`, `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`, de knop krijgt `data-sheet-from`) met drie rijen: Beginner, Gemiddeld, Gevorderd, elk met één regel wat het verandert, en `TextButton` "Annuleren".
7. Vast onderin: `PrimaryButton` "Verder".

Standen: bij een bestaand blok is het huidige doel gekozen; zonder blok het advies. Verder is nooit uit. Zijn er geen logs en geen antwoord uit het profiel, dan staat er: "Ik ga uit van gemiddeld. Klopt dit?"

Bewust niet: geen plaatjes van lichamen, geen rangen, geen aparte vraag naar ervaring als eigen scherm.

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
3. `Segmented` met `tall`, label "Minuten per training": 45, 60, 75. Het advies is 60. Uitleg: "Met warming-up. 60 minuten is ongeveer 16 sets." Het getal beweegt mee: 12 bij 45, 20 bij 75. De regel rekent met 8 minuten warming-up, 3 minuten per set op een grote oefening en 2 op een kleine (zeker, `MIN_PER_SET`); 16 bij 60 komt uit het onderzoek, 12 en 20 heb ik zelf doorgerekend (gok).
4. Een regel in `Num`: "3 keer 16 is 48 sets per week. Dat is je budget op het volgende scherm."
5. `Segmented` met `tall`, label "Lengte van het blok": 4, 6, 8 weken. Het advies is 8 (`BLOCK_WEEKS`, zeker). Uitleg met de datum: "Tot vrijdag 29 januari 2027. Daarna stelt de app een nieuw blok voor."
6. Bij 6 of 8 weken: "Aan het eind stelt de app een lichte week voor." Bij 4: "Bij 4 weken komt er geen lichte week, tenzij je training erom vraagt."
7. `PrimaryButton` "Verder".

Kiest de eigenaar bij stap 2 "Je huidige trainingen houden", dan staat de tijd uit met de regel: "Je eigen trainingen houden hun lengte." Het budget wordt dan geteld uit de sets die er nu in staan.

Bewust niet: geen materiaalkeuze hier (de regel leest wat de sportschool heeft via `allowed`), geen vrije invoer van minuten.

### 2.5 Stap 4, focus met punten

Missie: verdeel je punten over je spieren. Dit beantwoordt kritiek 1. De rekenregel staat in hoofdstuk 3.

1. `PageHeader`: eyebrow "Krachtblok, stap 4 van 5", titel "Verdeel je punten", regel "Eén punt is één set per week."
2. Voortgangsbalk.
3. De puntenbalk, vast onder de kop zodat hij bij het scrollen in beeld blijft: links "43 van 48 punten" in `Num` (20 px), rechts "5 over". Daaronder een `Meter` van gebruikt tegen budget, in de tabkleur. Eén regel uitleg: "Je budget is 3 trainingen van 16 sets. Over is goed: je hoeft niets op te maken."
4. Zeven blokken onder elkaar, in de volgorde van `FOCUS_ORDER`: rug, borst, schouders, armen, benen, bil, kuit. Per blok:
   - links de naam (16 px), rechts de punten in `Num`: "15 punten", met klein eronder "15 sets per week, plafond 20";
   - een `Segmented` met `tall`, label "Rug", waarin de prijs op de knop staat: "Onderhouden 4", "Normaal 10", "Meer 15". Het woord op 14 px, het getal in `Num`. Drie segmenten met prijs passen op 328 px binnenbreedte (waarschijnlijk; de Lookout meet het op 360 px; past het niet, dan staat het getal onder het woord).
5. Onder de blokken één regel: "Meer is anderhalf keer zoveel sets en die oefeningen komen vooraan. Onderhouden is genoeg om te houden wat je hebt en geeft punten terug. Bij armen, schouders en bil tellen sets van de grote oefeningen half mee, daarom kosten ze minder."
6. `PrimaryButton` "Verder".

Wat je ziet gebeuren:

- Elke tik beweegt de puntenbalk en het getal van het blok meteen, in 150 ms, zonder lus.
- Kom je boven het budget, dan blokkeert het scherm niet. Het zegt in amber wat de app doet: "5 punten te veel. De groepen op Normaal zakken naar 9 sets." De getallen in die blokken veranderen zichtbaar mee, met klein "was 10".
- Past het ook met Normaal op de bodem niet: "Nog 3 punten te veel. Meer zakt naar 12 sets."
- Past het dan nog niet: amber, en Verder is uit. "Dit past niet in 3 trainingen. Voeg een training toe of zet één groep terug." Met `TextButton` "Naar 4 keer per week", die het aantal in het concept ophoogt en op dit scherm blijft.
- Hoogstens drie groepen op Meer. Staan er drie, dan is Meer bij de andere uit: "Drie is het maximum. Zet er eerst één terug."
- Benen bevat bil. Staat benen op Meer, dan staat bil vast op Meer met "Zit in benen" en kost hij niet dubbel.
- Benen en bil op Meer zijn uit bij twee of meer beenzware loopdagen ("Je loopt 2 keer zwaar. Je benen krijgen daar al genoeg van.") en in een fase waarin `focusAllowed` nee zegt ("Niet in deze fase van je bergdoel."; zeker dat die functie dat regelt voor Bergcapaciteit, Expeditieklaar en afbouw).
- Kuit heeft geen Onderhouden: Normaal is daar al het minimum. Het segment is uit met "Kuit staat al op het minimum."
- Bij het doel Sterk voor de berg staan de beginwaarden anders (benen 8, bovenlichaam laag) en zegt een regel in ijsblauw: "Je doel is Sterk voor de berg. Rug en schouders mogen op Meer: die dragen je rugzak."

Standen: zonder keuze staat alles op Normaal; focus is niet verplicht en Verder is aan zolang het past. Bij een lopend blok staan de niveaus van nu ingevuld. Geen laadstand: alles is al geladen bij stap 1 en het rekenen is direct.

Bewust niet: geen vrije punten per set (zie 3.1), geen keuze per losse spier, geen lichaamsfiguur, geen afkortingen uit de trainingsleer op het scherm.

### 2.6 Stap 5, overzicht en Akkoord

Missie: dit is je blok, klopt het? Het patroon is het voorstelscherm dat de eigenaar het beste scherm noemde: het voorstel, de week eronder, Akkoord en Liever niet vast onderin.

1. `PageHeader`: eyebrow "Krachtblok, stap 5 van 5", titel "Zo ziet je blok eruit".
2. Voortgangsbalk, vol.
3. De feitregel zoals hij wordt, uit dezelfde functie als overal: "3 keer per week, focus rug en armen, blok tot 29 januari 2027." Daaronder: "Doel: spiermassa. 43 van 48 punten."
4. `Eyebrow` "Je week". Per training een rij: naam, minuten in `Num` ("58 min"), en de eerste drie oefeningen als één regel. Tik opent een blad (`ForgeSheet`, met `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`, de rij krijgt `data-sheet-from`) met de hele training: oefening, sets, herhalingen. Alleen lezen.
5. `Eyebrow` "Sets per spier per week". Elf rijen, één per doelspier: naam, `Meter` van gepland tegen doel, rechts "15 van 15" in `Num`, en een oordeel in woorden:
   - "goed voor groei" bij 6 tot 20,
   - "onderhoud" bij 4 of 5,
   - "te weinig" in amber onder 4,
   - "meer past niet" in amber als de week het doel niet haalt (`short` uit de regel).
   Uitleg eronder: "Hier tellen sets van grote oefeningen half mee voor de spieren die helpen. Onder 4 per week houd je een spier niet vast."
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

## 3. Focus met punten: de keuze en de rekenregel

### 3.1 Echte puntenpot of niveaus met een puntenbudget

De eigenaar wil werken met punten. Er zijn twee manieren om dat te bouwen en ik leg ze eerlijk naast elkaar.

**Een echte puntenpot.** Je krijgt bijvoorbeeld 48 punten en zet ze per stuk waar je wilt, met plus en min per spiergroep.

- Voor: het voelt het meest als punten, je hebt volle vrijheid en het budget is glashelder.
- Tegen: het scherm laat dan uitkomsten toe die niet werken, zoals 3 sets benen of 25 sets borst. Om dat te voorkomen heb je toch een bodem (4) en een plafond (20) per groep nodig, en dan kies je in de praktijk tussen een handvol zinnige waarden. Het vraagt per groep een afweging die niemand kan onderbouwen (is 11 beter dan 12?). Zeven plus- en minknoppen met elk tien tikken is op een telefoon trager dan zeven keer één tik. En het nodigt uit om de pot leeg te maken, terwijl ruimte overhouden juist goed is.

**Niveaus met een zichtbaar puntenbudget.** Elke groep heeft drie niveaus met een vaste prijs; de pot is je echte trainingstijd.

- Voor: elke uitkomst is veilig, elke keuze is één tik, en de punten zijn geen spelgeld maar sets: wat je uitgeeft is wat je traint. Onderhouden geeft punten terug die je ergens anders op Meer kunt zetten; dat is het ruilen dat punten leuk maakt.
- Tegen: je kunt niet zelf 12 kiezen als je tussen Normaal en Meer in wilt zitten.

**Keuze: niveaus met een puntenbudget.** De reden: het geeft het gevoel en de eerlijkheid van punten (een pot, prijzen, ruilen, live zien wat het kost) zonder de onzin-uitkomsten en het vele tikken. Het bezwaar is klein en heeft al een plek: wie een eigen getal per spier wil, stelt dat bij in Week per spier (`tuneTarget` en `stepTargets` bestaan, zeker). Het onderzoek adviseert dezelfde vorm. Wil de eigenaar toch een echte pot, dan is dat een ander scherm (zeven `Stepper`-rijen) op dezelfde rekenregel; zie vraag 1.

Dit is geen spel: geen niveaus om vrij te spelen, geen beloning, geen kleurtjes per punt. Het woord punten staat er omdat het een budget is.

### 3.2 De prijslijst

Eén punt is één directe set per week. Een set van een grote oefening telt voor een helpende spier voor de helft; daarom kosten armen, schouders en bil minder punten voor hetzelfde resultaat (waarschijnlijk juist als telwijze; de getallen zelf zijn een afgeleide en niet getoetst, gok tot waarschijnlijk).

Bij Spiermassa:

- Rug, borst, benen: Onderhouden 4, Normaal 10, Meer 15.
- Schouders: Onderhouden 3, Normaal 6, Meer 9.
- Armen en bil: Onderhouden 2, Normaal 4, Meer 6.
- Kuit: Normaal 4, Meer 6. Geen Onderhouden.

De prijzen voor Onderhouden bij schouders, armen en bil zijn mijn invulling (gok): het onderzoek geeft alleen 4 voor een grote groep. De eis is dat de spier met de halve sets erbij op minstens 4 uitkomt; de test in fase 1 bewijst dat of de prijs gaat omhoog.

Per groep nooit meer dan 20 sets per week. Per spier nooit meer dan 10 sets in één training (`sessionCap`, zeker).

Bij Maximale kracht is Normaal 8 voor de grote groepen en het plafond 10 (dat zijn de bestaande doelen, zeker); Meer is dan 10, niet 12. De kleine groepen volgen in dezelfde verhouding. Bij Algemene fitheid is Normaal 6 en Meer 9. Bij ervaring Beginner is Normaal 8 en Meer 12 (hoofdstuk 4).

Bij Sterk voor de berg zijn de beginwaarden: benen 8, bil 4, kuit 6, rug 6, schouders 6, borst 6, armen 4, plus 2 voor de romp. Rug en schouders mogen op Meer (rug wordt dan 15). Let op: dit zijn de waarden uit het onderzoek en ze wijken af van wat de motor nu heeft in `RUN_HILLS` (benen en kuit 8, bovenlichaam 4, bovenrug 6, scheen 2; zeker). Romp is nu geen doelspier (zeker). Welke van de twee geldt is vraag 2.

### 3.3 Het budget

Budget is het aantal trainingen keer de sets per training: 12 bij 45 minuten, 16 bij 60, 20 bij 75. De sets per training zijn instelbaar in Instellingen onder Forge ("Sets per training", advies 16).

Het budget is een bovengrens, nooit een doel. Blijft er over, dan vult de app niets op. Het scherm zegt dat ook.

### 3.4 Als het niet past

In deze volgorde, en het scherm laat elke stap zien:

1. De groepen op Normaal zakken, elke ronde één set per groep, grote groepen tot een bodem van 6, schouders tot 4, armen, bil en kuit tot 3.
2. Past het dan nog niet: de groepen op Meer zakken tot 12 (kleine groepen in verhouding).
3. Past het dan nog niet: geen stille oplossing. "Voeg een training toe of zet één groep terug."

Groepen op Onderhouden zakken nooit. De volgorde binnen een ronde is `FOCUS_ORDER`, zodat dezelfde invoer altijd dezelfde uitkomst geeft.

De bestaande functie `focusTargets` laat de rest zakken naar 6 en dan naar 4 (zeker). De nieuwe regel is anders (Normaal tot 6, dan Meer tot 12, dan melden). Voorstel: een nieuwe pure functie `focusPoints` naast de oude; de oude blijft voor Week per spier tot fase 5 hem vervangt, zodat niets stil van uitkomst verandert.

### 3.5 De beenregel

- Benen en bil op Meer worden niet aangeboden bij twee of meer beenzware loopdagen in de week. Nieuw.
- Bij drie of meer beenzware loopdagen staan de benen op hoogstens 6. Dat doet `legsForRunLoad` nu al (zeker). Het onderzoek spreekt van een aftrek per loopdag; de bestaande functie werkt met één drempel. Ik houd de bestaande functie aan, omdat hij getest is en in de planning al meetelt.
- Rug, schouders en armen mogen altijd op Meer.
- Er is geen onderzoek naar focus op één spiergroep naast veel lopen. De beenregel is een ontwerpkeuze, geen feit (zeker dat het een keuze is). Daarom instelbaar: "Benen sparen bij veel lopen", advies aan.

### 3.6 Vier voorbeelden

Deze vier worden letterlijk de tests van fase 1.

- **3 trainingen van 60 minuten, budget 48, borst op Meer.** Alles op Normaal kost 48. Borst naar 15 maakt 53: vijf te veel. Eén ronde zakken: borst 15, rug 9, schouders 5, armen 3, benen 9, bil 3, kuit 3. Samen 47. Een tweede groep op Meer past niet zonder dat Normaal onder de bodem zakt, tenzij je iets op Onderhouden zet. Het scherm zegt dat en biedt "Naar 4 keer per week".
- **4 trainingen, budget 64, rug, borst en armen op Meer.** Rug 15, borst 15, armen 6, schouders 6, benen 10, bil 4, kuit 4. Samen 60. Past, 4 over, niets wordt opgevuld.
- **5 trainingen, budget 80, borst, rug en benen op Meer.** 15, 15 en 15, plus schouders 6, armen 4, bil 4, kuit 4. Samen 63. Er blijft 17 over. Dat blijft over: de sets worden over meer dagen gespreid en er is ruimte voor het lopen.
- **4 trainingen, Sterk voor de berg, twee beenzware loopdagen, rug op Meer.** Benen 8, bil 4, kuit 6, romp 2, rug 15, schouders 6, borst 6, armen 4. Samen 51 van 64. Benen op Meer staat uit.

### 3.7 Van punten naar de week

De punten zijn een belofte in directe sets per groep. De regel `weekFromRules` vult de week per spier, met halve sets voor helpers (`weightOf`, waarschijnlijk dat die al met gewichten onder 1 rekent). Die twee moeten op hetzelfde uitkomen. Eis in fase 2: voor de vier voorbeelden wijkt het aantal geplande sets per groep hoogstens 2 af van de punten, en het totaal blijft binnen het budget. Lukt dat niet, dan is de prijslijst fout en meldt de bouwer het, in plaats van de regel te verbuigen. Stap 5 toont altijd wat er werkelijk gepland is.

## 4. Ervaring

Besluit 12 van 3 december zegt: trainingservaring is een profielvraag bij de start, niet per training (zeker). De wizard stelt daarom geen eigen vraag. Volgorde:

1. Is er een antwoord uit het profiel, dan geldt dat.
2. Anders leidt de app het af uit de logs.
3. Op stap 1 staat één regel "Ik ga uit van gemiddeld. Klopt dit?" met Aanpassen. Wat de eigenaar daar kiest gaat voor alles.

De profielvraag bestaat nog niet in de code: ik vond geen veld voor ervaring (zeker dat een zoekopdracht niets gaf; waarschijnlijk is besluit 12 dus nog niet gebouwd). Deze bouw maakt het veld en de afleiding; de vraag bij de eerste start is een kleine aanvulling in fase 1 (zie vraag 4).

Afleiden, als pure functie op de logs van de laatste 12 maanden:

- Beginner: minder dan 24 krachttrainingen.
- Gevorderd: 100 of meer krachttrainingen en logs die minstens twee jaar teruggaan.
- Gemiddeld: alles ertussen, en ook als er geen logs zijn.

Deze grenzen zijn een praktijkregel, geen gemeten drempel (gok). De regel op het scherm noemt het getal waar het op rust, zodat de eigenaar kan zien of het klopt.

Wat het verandert:

- Beginner: Normaal 8 en Meer 12 in plaats van 10 en 15; geen geplande lichte week, alleen op signalen; bij de herhalingen één regel uitleg over hoeveel je overhoudt.
- Gemiddeld: de standaard.
- Gevorderd: de standaard, en de lichte week mag al na 6 weken worden voorgesteld, ook bij een blok van 8.

Hoe de zwaarte per training vooruitgaat (per training of per week) verandert in deze bouw niet; dat zit in het rekenmodel van Forge en is een eigen onderwerp.

## 5. Wat het doel echt verandert in de motor (onderdeel b)

Alles is een pure functie in `src/engine/`, zonder klok, zonder toeval, zonder AI. Bij gelijke stand wint de vaste volgorde, zoals `weekFromRules` nu al doet (zeker).

### 5.1 Sets per spier per week

- Spiermassa (`uiterlijk`): elke doelspier 10, band 6 tot 20. Zoals nu (zeker).
- Maximale kracht (`kracht`): elke doelspier 8, hoogstens 10, en elke spier op twee dagen. Zoals nu (zeker).
- Sterk voor de berg (`lopen_bergen`): zie 3.2 en vraag 2.
- Algemene fitheid (`fitheid`, nieuw): elke doelspier 6, hoogstens 10. Zes is de ondergrens voor groei uit `BUDGET_ADVICE` (zeker dat `groeiMin` 6 is; dat fitheid daarop komt is mijn keuze).

Daarna de punten uit hoofdstuk 3 en de ervaring uit hoofdstuk 4.

Nieuw en wezenlijk: deze doelen gelden ook bij Vast. Week per spier toont ze altijd. Slim of vast bepaalt alleen nog hoe een training korter wordt als de tijd op is. De instelling `krachtDoel` zegt nu "Bepaalt bij Slim hoeveel sets elke spier per week nodig heeft"; die zin verandert bewust.

### 5.2 Herhalingen en sets per oefening

Besloten: herhalingen bewegen mee met het doel, als instelling ("Herhalingen volgen je doel", advies aan). Een nieuwe pure functie `aimPrescription(doel, soort oefening)` geeft herhalingen en het hoogste aantal sets per oefening. Soort is groot (squat, heffen, drukken, trekken), klein (isolatie) of kuit en scheen.

- Spiermassa: groot 6 tot 10, klein 10 tot 15, kuit 12 tot 15. Hoogstens 5 sets per oefening. Dit is bijna wat `toSlots` nu vast invult (zeker voor 6 tot 10 en 12 tot 15; klein staat nu op 10 tot 12).
- Maximale kracht: de eerste grote oefening van de dag 3 tot 6 met 4 of 5 sets, de andere grote 5 tot 8, klein 8 tot 12.
- Sterk voor de berg: benen 8 tot 12 met een voorkeur voor eenbenig en langzaam zakken, kuit 12 tot 20, bovenlichaam 8 tot 12.
- Algemene fitheid: alles 8 tot 12, hoogstens 3 sets per oefening.

De bereiken zijn een keuze binnen de gangbare richting (waarschijnlijk juist als richting; de precieze grenzen zijn een keuze). Staat de instelling uit, dan stuurt het doel alleen het aantal sets.

Waar herhalingen en zwaarte in een lopende training vandaan komen (`forgeWorkout.ts#planExercise`) heb ik niet gelezen. Of de zwaarte daar meeschuift met een ander bereik weet ik niet (gok). De bouwer van fase 2 leest dat eerst.

### 5.3 De trainingen zelf

Besloten: de app mag trainingen zelf samenstellen. `weekFromRules` maakt uit dagen, minuten, doel, focus en je loopdagen de week. Wat eraan verandert:

- `focus` wordt de uitkomst van de punten (een doel per groep) in plaats van één groep (nu `focus?: FocusGroupId`, zeker).
- `StrengthAim` krijgt `fitheid`; bij fitheid kiest `dayKindsFor` bij 3 dagen altijd heel lichaam.
- De herhalingen komen uit `aimPrescription` in plaats van de drie vaste teksten in `toSlots`.
- Een vaste opzet kan worden meegegeven ("Boven, onder, boven" ook als de regel zelf heel lichaam zou kiezen).

Uit de uitkomst maakt een nieuwe functie echte trainingen: per dag een `SessionTemplate` met `type: 'strength'`, een naam ("Heel lichaam A"), de oefeningen, een `baseStressProfile` dat bij de dagsoort hoort (zware benen zoals Benen A, boven zoals Bovenlichaam A) en geen vaste weekdag. De id is uniek per blok, bijvoorbeeld `tpl_kb_<blok-id>_1`. Een gemaakte training wordt nooit overschreven of verwijderd: logs wijzen ernaar en historie is append-only. Pas je het blok aan, dan komen er nieuwe ids.

Ingebouwde sjablonen worden bij elke start teruggezet (zeker). Of een sjabloon met een onbekende id daarbij blijft staan heb ik niet nagelopen (waarschijnlijk wel; de bouwer bewijst het met een test).

### 5.4 De planner

De planner verandert niet. `strengthScheduling.ts` neemt de eerste N uit `sessionTemplateIds` en beslist alleen waar ze komen (zeker). De pagina maakt een concept van `StrengthProgramStrategy`, rekent het voorstel met `computeStrengthPlacementPlan` en toont het gevolg met `blockEffect`. Akkoord roept `activateStrengthProgram(concept)` aan, dat het voorstel opnieuw vers rekent en schrijft (zeker). Deze en volgende week alleen via de knop op Klaar.

Volgorde bij Akkoord, alles of niets: eerst de gemaakte trainingen, dan doel, focus en ervaring in de instellingen, dan `activateStrengthProgram`. Liever één transactie; of de opslaglaag dat over deze winkels toelaat heb ik niet gelezen (gok). Zie randgeval R12.

## 6. De opgeslagen vorm (onderdeel c)

Uitgangspunt: alles komt erbij, niets verandert van betekenis, het schemanummer blijft. Dat is het patroon van `migrateForgeSlim` (zeker).

### 6.1 StrengthAim

- De waarden `uiterlijk`, `kracht` en `lopen_bergen` blijven. Alleen de labels worden Spiermassa, Maximale kracht en Sterk voor de berg. Erbij: `fitheid`.
- Waarom geen nieuwe namen: `normalizeStrengthSettings` laat een onbekende waarde vallen en neemt dan het advies (zeker). Hernoemen zou elke oude back-up stil op het advies zetten tenzij er een vertaalstap komt. De prijs: de naam in de code wijkt af van het label; één regel commentaar bij `STRENGTH_AIMS` legt dat uit.
- Een oudere app die een back-up met `fitheid` leest valt terug op Spiermassa. Aanvaardbaar.
- Geen stap in `src/storage/migrations.ts` nodig (waarschijnlijk; dat bestand zelf heb ik niet gelezen, wel `migrationsSettings.ts`). Wel aanraken: `strengthSettings.ts`, `forgeSlim.ts`, `weekFromRules.ts`, `settingsDefs/forge.ts`, `settingsSummary.ts`, `ForgeGroup.tsx`, `backupClean.ts`, `backupMerge.ts` en `instellingen-foto.json` (zeker dat ze `strengthAim` of `krachtDoel` raken).

### 6.2 Focus als niveaus

Nu: `forgePlan[blok-id].focus = { muscles, from }` (zeker). Erbij, optioneel:

- `focus.levels`: per groep `onderhouden`, `normaal` of `meer`. Groepen die ontbreken zijn Normaal.
- `focus.muscles` blijft en is de vereniging van de spieren van de groepen op Meer, zodat alles wat nu `muscles` leest blijft werken.

De punten zelf worden niet opgeslagen: ze volgen uit niveaus, doel, ervaring, aantal en minuten. Zo kan een back-up nooit een budget bevatten dat niet meer klopt.

`cleanForgePlan` moet het veld kennen: een onbekende groep of een onbekend niveau valt weg en telt als overgeslagen; meer dan drie keer Meer wordt de eerste drie in `FOCUS_ORDER`. Een oude back-up zonder `levels` krijgt bij lezen Meer voor de groep die `groupOfFocus` vindt; vindt die niets, dan blijft het "eigen spieren" zoals nu. Een oudere app die een nieuwe back-up leest gooit het veld waarschijnlijk weg en houdt `muscles` (waarschijnlijk; de test in R8 bewijst het).

De velden `musclePriorities` en `muscleMaintenance` op de strategie worden door geen motor gelezen (zeker). Ik gebruik ze niet; opruimen is I-316.

### 6.3 Het blok

`StrengthProgramStrategy` krijgt twee optionele velden: `minutesPerSession` (45, 60 of 75) en `generated` (waar als de trainingen uit de regel komen). `splitType` is al een vrije tekst (zeker) en krijgt de waarden `auto`, `full_body`, `upper_lower` en `upper_lower_upper`. `plannedBlockWeeks` bestaat al (zeker).

De back-up leest strategieën met alleen een controle op de id (`cleanList(..., hasId, ...)`, zeker), dus extra velden gaan mee zonder stap. Een test bewijst dat een oude back-up hetzelfde blok geeft als nu.

`strengthModelKey` sluit doel, focus en modus uit (zeker). Dat blijft zo, en ervaring en de lichte week komen in dezelfde uitzondering: ze mogen geen nieuw rekenmodel van de zwaarte geven.

### 6.4 Ervaring

`strengthModel.experience = { level, source, at }`, met `level` beginner, gemiddeld of gevorderd en `source` profiel, logs of zelf. Optioneel; ontbreekt het, dan wordt het afgeleid. Onbekende waarde valt weg en telt.

### 6.5 De lichte week

`forgePlan[blok-id].lightWeeks`: een lijst van `{ weekStart, setsFactor, from, at }`, met `from` blokeinde of signaal. Alleen erbij, nooit herschreven; een lichte week terugdraaien is een regel `undoneAt` op dezelfde rij. De instellingen (aan of uit, hoogstens zoveel weken ertussen, grootte) zijn gewone keuzes in `settingsDefs/forge.ts`.

### 6.6 Gemaakte trainingen

Gewone `SessionTemplate`-rijen. Ze gaan mee in de export zoals elke training (waarschijnlijk). Geen nieuwe winkel.

## 7. De lichte week en het blokeinde

### 7.1 Wat het is

Eén week met ongeveer de helft van de sets, hetzelfde gewicht, en bij elke set twee herhalingen meer over dan normaal. Geen stop. Op het scherm heet het altijd "lichte week".

Eerlijk over het bewijs: dat een lichte week helpt is praktijkervaring van trainers, geen uitkomst van een proef; een volledige week stoppen gaf in onderzoek geen voordeel (waarschijnlijk). De app belooft daarom niets over groei. De tekst zegt: "Een week met minder sets om te herstellen."

### 7.2 Wanneer

Besluit 10 van 3 december: rustweek op signalen met een maximum, instelbaar (zeker). Dit is de uitwerking:

- **Gepland, als vangnet.** Aan het eind van een blok van 6 of 8 weken stelt de app voor dat het nieuwe blok met een lichte week begint. Bij 4 weken niet.
- **Op signalen, eerder.** Twee trainingen achter elkaar zonder vooruitgang op een hoofdoefening, of structureel twee herhalingen minder over dan gepland, of herstel en slaap die de app al kent. Dan een voorstel in de gewone voorstelstroom. Elk signaal is apart instelbaar en de app plant nooit zelf (dezelfde regel als het besluit kansen met gegevens, zeker).
- **Het maximum.** Hoogstens zoveel weken tussen twee lichte weken, advies 8. Is die grens bereikt en loopt het blok nog (bijvoorbeeld na Liever niet, vier weken door), dan komt het voorstel los.

Instelbaar in Instellingen onder Forge: "Lichte week" aan of uit (advies aan), "Hoogstens zoveel weken ertussen" (advies 8), "Hoeveel lichter" (advies de helft), en per signaal een schakelaar. Elk met één zin uitleg.

### 7.3 Samen met stap 4 van I-309

Stap 4 van I-309 is het blokeinde als één voorstel "Nieuw blok" met Akkoord; Liever niet is vier weken doorlopen (besluit 3 december, zeker). De bestanden die de inventaris daarvoor noemt, `budgetTuning.ts` en `BlockEndProposal.tsx`, bestaan nog niet (zeker, gezocht). Stap 4 is dus nog niet gebouwd.

Voorstel: fase 4 van dit plan ís stap 4 van I-309, één keer gebouwd, met de lichte week erin. Er komt geen tweede voorstel naast. Het blad aan het blokeinde, van boven naar beneden:

1. `SheetGrip`, `Eyebrow` "Krachtblok", titel "Je blok is klaar".
2. De feitregel van het blok dat afloopt en één regel wat het opleverde in gewone woorden.
3. "Nieuw blok: zelfde trainingen, 8 weken, tot 26 maart 2027." Volgt uit het aflopende blok.
4. Bij 6 of 8 weken een `Toggle` "Begin met een lichte week", aan als advies, met eronder wat het betekent in getallen: "Week 1: 24 sets in plaats van 48, zelfde gewicht. Houd bij elke set 2 herhalingen meer over."
5. Wat verandert in je planning, uit `blockEffect`.
6. `AskButtons`: "Liever niet" en "Akkoord". Daaronder `TextButton` "Zelf samenstellen", die de wizard opent.

Eén Akkoord, één mint. De `Toggle` is een keuze binnen het voorstel, geen tweede vraag.

Het lopen staat er bewust niet in: zie 7.5.

### 7.4 Hoe het werkt in de motor

- De lichte week is een markering op een week, geen andere training. De planner plaatst dezelfde trainingen op dezelfde dagen; `strengthScheduling.ts` en de gouden scenario's bewegen niet.
- Forge leest de markering als hij de training van die dag opbouwt: per oefening de helft van de sets, naar boven afgerond, nooit minder dan 1; de kern blijft, extra oefeningen met 1 set vallen het eerst weg. Bovenaan de training staat in ijsblauw: "Lichte week. Zelfde gewicht, minder sets, houd 2 herhalingen meer over."
- Week per spier toont in die week de gehalveerde doelen met de regel "Lichte week", zodat de week niet rood kleurt als tekort.
- Logs worden nooit aangepast. Een lichte week die al gelogd is blijft wat er gelogd is.
- De signalen zijn een pure functie op de logs. Waar de app nu al stagnatie herkent (`forgeWhenStuck` bestaat als instelling, zeker; de code erachter heb ik niet gelezen, gok) wordt dat hergebruikt in plaats van een tweede meting.

### 7.5 Lopen en bergen in de lichte week

Het onderzoek adviseert in de lichte week ook ongeveer 30 procent minder loopvolume, en een bergtocht nooit stil te schrappen.

- Minder lopen is een wijziging van de planning en dus een eigen voorstel met Akkoord. Na Akkoord op de lichte week verschijnt één vervolgvoorstel: "Ook je lopen een week lichter? Ongeveer 30 procent minder kilometers." met Liever niet en Akkoord en de week eronder. Dat gaat via de bestaande rustweek van het loopprogramma (`restWeek.ts` bestaat met `restWeekChange` en een voorstel om een rustweek over te slaan, zeker; of het een week ook lichter kan maken in plaats van overslaan heb ik niet gelezen, gok).
- Staat er in die week al een rustweek van het loopprogramma, dan komt het vervolgvoorstel niet en zegt het blad: "Je loopt die week al rustig."
- Staat er een bergtocht in die week, dan komt daarvoor een apart voorstel (verplaatsen of korter), nooit in hetzelfde Akkoord. Liever niet laat de tocht staan.
- Waarom niet alles in één Akkoord: het doel blijft het doel. Wie voor de berg traint wil misschien wel minder sets maar niet minder kilometers. Zie vraag 3.

## 8. Lopend blok, Doel afsluiten, Forge slim en de rij op Ascend (onderdeel d)

- **Lopend blok.** De pagina opent met alles van nu ingevuld. Niets verandert tot Akkoord. Op het overzicht kiest de eigenaar tussen aanpassen (einddatum blijft) en een nieuw blok (begint vandaag, het oude krijgt `completed`; zo doet `activateStrengthProgram` het al, zeker). Logs worden nooit herschreven.
- **Alleen doel of focus anders.** Geen wijziging in de planning, dus "Je planning klopt hier al mee." Akkoord schrijft dan alleen de instellingen. Nu gelden Doel en Slim of vast op het blad meteen zonder Akkoord (zeker); op de pagina gaat alles door één Akkoord.
- **Blokeinde.** Zie 7.3.
- **Doel afsluiten.** Ik heb die flow niet gelezen en de Lookout-controle (9c) staat nog open (zeker dat hij open staat; de rest gok). Voorstel: de flow verandert niet en raakt het Krachtblok niet aan. Sluit de eigenaar een bergdoel af terwijl het krachtdoel Sterk voor de berg is, dan toont het blad Krachtblok één regel: "Je bergdoel is afgesloten. Past je Krachtblok nog?" met `TextButton` "Krachtblok aanpassen". Geen stille wijziging.
- **Forge slim.** Slim of vast staat niet in de wizard. Het blijft een rij op het blad en in Instellingen en betekent nog maar één ding: hoe een training korter wordt als de tijd op is. De regels `AIM_FOCUS_VAST_LINE` en `MODE_VAST_LINE` in `strengthBlock.ts` zeggen nu dat doel en focus bij Vast niets doen; die worden herschreven. Het aanvullen op budget (`fillByBudget`) draait in schaduw en blijft dat.
- **De rij Kracht op Ascend.** Blijft, leest dezelfde `factLine`, opent het blad. De kaart-invariant dat Ascend, Forge, Instellingen en het blad dezelfde regel tonen geldt nu ook voor stap 1, stap 5, Klaar en het blad aan het blokeinde.
- **Het blad Krachtblok.** Wordt de plek om te bekijken: feitregel, doel, punten ("43 van 48"), Week per spier, Slim of vast, en één `SecondaryButton` "Krachtblok aanpassen". De stappen Trainingen, Doel en Focus in het blad vervallen in de laatste fase. Dit vult het besluit van 3 december aan en vraagt een nieuw besluitbestand; het oude wordt niet herschreven.

## 9. Bouwplan (onderdeel e)

Voor alle fases: werk op een tak `claude/krachtblok-wizard`, bouwen alleen op het bouwmoment, vooraf `git log origin/main --grep` op de code uit de Inbox. Controles: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk`, en na een wijziging in `docs/` ook `npm run kennisindex:vergelijk` en `npx vitest run src/werkbriefjes.scan.test.ts`. Eén Warden en één Lookout per bouwmoment.

Wat in geen enkele fase mag bewegen:

- `src/storage/planGolden.test.ts`, scenario A en C.
- `scheduler.ts`, `weekReconciliation.ts`, `candidatePlacement.ts`, `strengthScheduling.ts` en de teksten daarin (die staan in opgeslagen voorstellen), en `strengthScheduling.test.ts`, met name de test dat het blad en `activateStrengthProgram` het voorstel met dezelfde argumenten rekenen.
- Historie: geen log, geen `MilestoneProgress` en geen bestaande training wordt herschreven.
- De planner verandert alleen via een voorstel met Akkoord.
- De ingebouwde trainingen en het standaardprogramma (`defaultProgram.ts`, `buildDefaultStrengthProgramStrategy`).
- De importkring: `strengthBlock.ts` nooit importeren in `strengthTraining.ts` of lagere modules; `muscleBudget.ts` nooit uit `forgeTimeCap.ts`.

### Fase 0: besluit (coördinator, geen bouw)

Een besluit in `docs/beslissingen/` met: de vier doelen, focus als niveaus met een puntenbudget, aanpassen op een eigen pagina, "Je trainingen", herhalingen volgen het doel, de lichte week als voorstel, ervaring uit profiel of logs. Dit ontwerp gaat naar `docs/ontwerp/` met een regel in `docs/kennisindex/bronnen.json`. De twee onderzoeken blijven buiten de repo.

### Fase 1: doelen, punten en ervaring in de motor (opus; poort Warden en Lookout)

Bestanden: `src/engine/strengthSettings.ts`, `forgeSlim.ts`, `focusAdvice.ts`, nieuw `src/engine/focusPoints.ts`, nieuw `src/engine/strengthExperience.ts`, `muscleBudget.ts`, `strengthBlock.ts`, `forgeTimeCap.ts` (alleen waar het doel bij Vast wegvalt), `src/engine/settingsDefs/forge.ts`, `settingsSummary.ts`, `src/data/settingsChoices.ts`, `src/storage/migrationsSettings.ts`, `backupClean.ts`, `backupMerge.ts`, `instellingen-foto.json`, en waar Week per spier zijn doelen haalt (`muscleWeek.ts`, niet gelezen, gok op de naam).

Eisen met een controleerbare uitkomst:

- E1.1 De labels zijn Spiermassa, Maximale kracht, Sterk voor de berg, Algemene fitheid; de opgeslagen waarden van de eerste drie zijn onveranderd. Test: een back-up met `uiterlijk` geeft na import label Spiermassa en dezelfde doelen per spier als voor de wijziging.
- E1.2 `fitheid` geeft 6 per doelspier en hoogstens 10. Test.
- E1.3 Week per spier toont de doelen van het krachtdoel ook bij Vast. Test: zelfde week, Vast en Slim, dezelfde doelen.
- E1.4 `focusPoints` geeft voor de vier voorbeelden uit 3.6 exact de genoemde getallen en totalen. Vier tests.
- E1.5 Het budget is trainingen keer sets per training; er wordt nooit opgevuld. Test: voorbeeld drie houdt 17 over.
- E1.6 Past het niet: eerst Normaal tot de bodem, dan Meer tot 12, dan een uitkomst "past niet" met de reden. Test per trede.
- E1.7 Een vierde groep op Meer wordt geweigerd door de motor, niet alleen door het scherm. Test.
- E1.8 Twee en drie groepen op Meer: de feitregel noemt ze ("focus rug en armen", "focus rug, armen en kuit"). Test op `strengthBlockView`; de kaart-invariant blijft groen.
- E1.9 Ervaring: profiel gaat voor logs, zelf gaat voor alles. Beginner geeft Normaal 8 en Meer 12. Test per bron en per grens (23, 24, 99, 100 trainingen).
- E1.10 Elke nieuwe keuze (sets per training, benen sparen, herhalingen volgen je doel) staat in `settingsDefs/forge.ts` met advies en één zin, en in de foto.

Randgevallen met test:

- R1 Benen en bil samen op Meer: de bil kost één keer.
- R2 Rug op Meer en schouders op Onderhouden: de gedeelde spier krijgt het hoogste.
- R3 Benen op Meer in een fase waarin `focusAllowed` nee zegt: geweigerd met reden.
- R4 Twee beenzware loopdagen: benen en bil op Meer geweigerd. Drie: benen hoogstens 6.
- R5 Onderhouden bij schouders, armen en bil: de spier komt met de halve sets erbij op minstens 4. Haalt hij dat niet, dan klopt de prijs niet en meldt de bouwer het.
- R6 Kuit op Onderhouden: geweigerd.
- R7 Een oude back-up met een focus van precies één groep: gedrag en tekst onveranderd.
- R8 Een back-up met `levels`, gelezen en weer geschreven: gelijk. Een kapot niveau valt weg en telt.
- R9 `budgetChanges` blijft in volgorde en ongewijzigd.
- R10 Geen logs en geen profiel: gemiddeld.

De teksten in `settingsDefs/forge.ts` en de foto veranderen hier bewust; de bouwer noemt elk verschil in `kaart:vergelijk` bij naam.

### Fase 2: trainingen uit de regel (opus; poort Warden en Lookout)

Bestanden: `src/engine/weekFromRules.ts`, nieuw `src/engine/aimPrescription.ts`, nieuw `src/engine/krachtblokDraft.ts` (concept naar voorbeeld, naar trainingen en naar strategie; puur), `src/models/strengthProgram.ts` (twee optionele velden), en lezen van `forgeWorkout.ts`.

Eisen:

- E2.1 `weekFromRules` neemt doelen per groep uit de punten en een vaste opzet. Met de oude invoer is de uitkomst gelijk aan nu. Test met de bestaande gevallen.
- E2.2 Voor de vier voorbeelden wijkt het aantal geplande directe sets per groep hoogstens 2 af van de punten en blijft het totaal binnen het budget. Test.
- E2.3 `aimPrescription` geeft per doel en soort de herhalingen uit 5.2; met de instelling uit blijven de herhalingen van nu. Test.
- E2.4 Zelfde invoer, zelfde uitkomst, ook de ids van de gemaakte trainingen. Test die twee keer rekent.
- E2.5 Elke gemaakte training heeft `type: 'strength'`, een `baseStressProfile` en past in de minuten. Test.
- E2.6 "Je huidige trainingen houden" geeft een strategie met exact de huidige `sessionTemplateIds` in dezelfde volgorde en maakt geen trainingen. Test.

Randgevallen:

- R11 Geen plek voor een zware beendag naast het lopen: de dag wordt licht en het voorbeeld zegt het.
- R12 Akkoord mislukt halverwege: er staat geen half blok. Test met een opslag die bij de tweede schrijfactie faalt.
- R13 Materiaal sluit de voorkeursoefening uit: de volgende uit de lijst, en geen lege training.
- R14 Een spier haalt zijn doel niet in 2 keer 45 minuten: hij staat in `short` en het overzicht zegt "meer past niet".
- R15 De gemaakte trainingen overleven een herstart van de app.

### Fase 3: de pagina (sonnet; poort Lookout, Pathfinder omdat het een nieuwe flow is, Warden alleen op het stuk Akkoord)

Bestanden: nieuw `src/pages/KrachtblokPage.tsx` met de stappen in `src/components/krachtblok/`, de route in `src/App.tsx`, `src/components/forge/KrachtblokSheet.tsx` (de knop en de puntenregel erbij), `krachtblokSave.ts` (hergebruik).

Eisen:

- E3.1 Elke stap heeft een eigen adres; de terugknop van het toestel gaat één stap terug en van stap 1 naar Forge. Test met de router.
- E3.2 Op 360 px breed valt niets buiten beeld en is geen tekst afgekapt, ook niet de segmenten met prijs op stap 4. Lookout met een screenshot per stap.
- E3.3 Eén mint per scherm: `oneMintPerLayer.scan.test.ts` groen. Geen hex of rgba: de bestaande scan groen.
- E3.4 Elk blad gaat door `useSheetClose` met `SheetGrip`: `sheetDrag.scan.test.ts` groen.
- E3.5 Er wordt niets geschreven voor Akkoord. Test: doorlopen tot stap 5 en weggaan, de database is gelijk.
- E3.6 Akkoord zonder wijziging is uit. Test.
- E3.7 Akkoord heeft een tijdsgrens en een zichtbare uitkomst. Test met een opslag die hangt.
- E3.8 De feitregel op stap 1, stap 5, Klaar, het blad, Forge, Instellingen en Ascend is dezelfde tekst. Kaart-invariant uitgebreid.
- E3.9 Geen verboden woord op het scherm (schema, split, indeling, strategie, prioriteit, programma). Een scan over de nieuwe map.
- E3.10 De puntenbalk op stap 4 toont hetzelfde totaal als `focusPoints` en beweegt bij elke tik. Test.
- E3.11 Boven budget is Verder alleen uit als de regel "past niet" zegt; in de twee tredes ervoor blijft hij aan. Test.

Randgevallen:

- R16 Zonder blok: de pagina opent met het advies en de knop op het blad heet "Krachtblok maken".
- R17 Een lopend blok met één training per week: stap 2 opent op 2 met de regel "Je traint nu 1 keer. Twee is het minimum voor een blok dat werkt."
- R18 Herladen op stap 4: het concept staat er nog.
- R19 Terug van stap 4 naar stap 3 en de tijd veranderen: het budget en de uitkomst op stap 4 rekenen opnieuw, en een keuze die niet meer past wordt gemeld, niet stil verlaagd.
- R20 "Naar 4 keer per week" op stap 4: de keuze bij Je trainingen springt naar Automatisch en stap 5 toont de nieuwe week.
- R21 Rustig en Uit: geen schuifbeweging, de eindstand staat er.
- R22 Schermlezer: voortgang, punten, gekozen niveau en de reden van een uitgeschakeld segment worden voorgelezen.

### Fase 4: lichte week en blokeinde (opus; poort Warden en Lookout, Pathfinder voor het nieuwe blad)

Dit is stap 4 van I-309, één keer gebouwd. Bestanden: nieuw `src/engine/lightWeek.ts` (wanneer, hoeveel, de signalen; puur), nieuw `src/engine/blockEnd.ts` (het voorstel aan het blokeinde; of dit `budgetTuning.ts` uit de inventaris vervangt beslist de bouwer met de inventaris ernaast), nieuw `src/components/forge/BlockEndProposal.tsx`, `strengthSettings.ts` en `migrationsSettings.ts` (het veld `lightWeeks`), `settingsDefs/forge.ts` en de foto, waar Forge de training van de dag opbouwt (`forgeWorkout.ts`, niet gelezen), Week per spier, en lezen van `restWeek.ts` voor het vervolgvoorstel.

Eisen:

- E4.1 Aan het eind van een blok van 6 of 8 weken bevat het voorstel de schakelaar voor de lichte week, aan als advies; bij 4 weken niet. Test per lengte.
- E4.2 Liever niet laat het blok vier weken doorlopen en schrijft niets aan de planning. Test (bestaand besluit).
- E4.3 In een lichte week heeft elke oefening de helft van de sets, naar boven afgerond, minstens 1; het gewicht is gelijk. Test op drie trainingen.
- E4.4 De planner plaatst in een lichte week dezelfde trainingen op dezelfde dagen. Test: het voorstel van `strengthScheduling` is gelijk met en zonder markering.
- E4.5 Week per spier toont in een lichte week gehalveerde doelen met de regel "Lichte week". Test.
- E4.6 Elk signaal is een eigen instelling; met alles uit komt er geen voorstel op signalen. Test.
- E4.7 Het maximum: na het ingestelde aantal weken zonder lichte week komt het voorstel. Test.
- E4.8 Het lopen verandert alleen na een eigen Akkoord; een bergtocht alleen na een derde, apart Akkoord. Test: Akkoord op de lichte week laat alle loop- en tochtsessies gelijk.
- E4.9 Beginner krijgt geen geplande lichte week; gevorderd mag hem na 6 weken krijgen. Test.
- E4.10 Het woord op het scherm is "lichte week". Scan.

Randgevallen:

- R23 Een lichte week waarin al een training gelogd is: de log blijft gelijk, de rest van de week is licht.
- R24 Lichte week terugdraaien: `undoneAt` op de rij, de sets zijn weer normaal, niets anders verandert.
- R25 De lichte week valt samen met een rustweek van het loopprogramma: geen vervolgvoorstel.
- R26 Een oude back-up zonder `lightWeeks`: gedrag van nu. Een kapotte rij valt weg en telt.
- R27 Het blok eindigt terwijl de wizard openstaat met een concept: het voorstel aan het blokeinde wacht tot de wizard dicht is.
- R28 Twee signalen in dezelfde week: één voorstel.
- R29 Liever niet op een voorstel op signalen: hetzelfde signaal vraagt het niet opnieuw binnen twee weken.

De signalen mogen als tweede bouwmoment binnen deze fase (zie vraag 5); het geplande deel staat dan los.

### Fase 5: opruimen en uitleg (sonnet; alleen de controles en één screenshot)

De stappen Trainingen, Doel en Focus uit het blad, `focusTargets` vervangen door `focusPoints` in Week per spier (met elk verschil verklaard), de regel bij Doel afsluiten, de helpteksten `forge-doel` en `forge-slim`, het werkbriefje `forge.md`, de inventaris bijwerken, een regel in het kostenlogboek. Raakt I-313 en I-316, en stap 5 van I-309. I-314 (Ongedaan maken) en I-315 (Eigen gewicht) blijven apart.

Volgorde en tussenstand: fase 1 kan alleen live en maakt het huidige blad meteen beter. Schuift fase 2 uit, dan kan fase 3 toch live met "Je huidige trainingen houden" en de opzetten die met de vier bestaande trainingen kunnen. Fase 4 hangt alleen aan fase 1 en kan naast fase 3 lopen, mits op een eigen bouwmoment.

## 10. Bewust niet (onderdeel f)

- Geen vrije puntenpot per set (zie 3.1 en vraag 1).
- Geen vijfde doel en geen los doel Kracht vasthouden.
- Geen weekdagen kiezen in de wizard.
- Geen oefeningen kiezen of wisselen in de wizard.
- Geen stille lichte week, geen volledige stopweek, geen belofte dat een lichte week meer groei geeft.
- Geen lopen of bergtocht in hetzelfde Akkoord als de lichte week.
- Geen aparte vraag naar ervaring als eigen scherm.
- Geen andere voortgang van de zwaarte per ervaring in deze bouw.
- Geen 1 keer en geen 6 keer per week.
- Geen plaatjes van lichamen, geen rangen of beloningen, geen afkortingen uit de trainingsleer. Geen brons of goud, geen nieuwe kleur, geen nieuw token.
- Geen wijziging aan de planner, de ingebouwde trainingen of het standaardprogramma.
- Geen Ongedaan maken na Akkoord (I-314) en geen aanpassing van Eigen gewicht (I-315).
- Slim wordt niet het advies en het aanvullen op budget gaat niet aan.
- Geen redesign van Forge, het blad of Week per spier als bijwerking.

## 11. Vragen voor de eigenaar (onderdeel g)

Alleen wat echt open is. Elke vraag staat op zichzelf; zonder antwoord geldt het advies.

1. **Punten als niveaus met een budget, of een echte pot?** U vroeg om punten. Het advies is drie niveaus per spiergroep met een vaste prijs in punten en uw trainingstijd als pot: één tik per groep, elke uitkomst werkt, en Onderhouden geeft punten terug. Een echte pot (elk punt los zetten met plus en min) geeft meer vrijheid maar ook uitkomsten die niet werken en veel meer tikken. Kiest u de pot, dan wordt stap 4 een scherm met zeven plus- en minrijen op dezelfde rekenregel; dat kost ongeveer een halve fase extra. Zonder antwoord: niveaus met een budget.
2. **Welke waarden voor Sterk voor de berg?** Nu rekent de app met benen en kuit 8, bovenlichaam 4 en bovenrug 6. Het nieuwe onderzoek stelt voor: benen 8, bil 4, kuit 6, borst en schouders 6, en 2 sets voor de romp. Advies: de nieuwe waarden, omdat ze het bovenlichaam minder laten wegzakken en de romp meenemen voor de rugzak; de romp wordt dan een doelspier erbij. Kiest u de waarden van nu, dan verandert er voor dit doel niets en vervalt de romp. Zonder antwoord: de nieuwe waarden.
3. **Lichte week: ook minder lopen in hetzelfde Akkoord?** Advies: nee, het lopen krijgt een eigen vervolgvraag direct erna (ongeveer 30 procent minder), en een bergtocht een derde. Zo wordt uw loopdoel nooit geraakt door een knop over kracht. Kiest u één Akkoord voor kracht en lopen samen, dan is het één tik minder maar verandert het loopplan mee. Zonder antwoord: aparte vraag.
4. **De profielvraag naar ervaring nu meebouwen?** Besluit 12 zegt dat ervaring een vraag bij de start is, maar die vraag bestaat nog niet. U heeft de start al gehad, dus voor u leidt de app het af uit uw logs en vraagt de wizard "Klopt dit?". Advies: het veld en de afleiding nu, de vraag bij de eerste start pas als er een nieuwe start gebouwd wordt. Kiest u nu meebouwen, dan komt er één scherm bij in de eerste start. Zonder antwoord: niet nu.
5. **Lichte week op signalen in deze ronde, of eerst alleen aan het blokeinde?** Advies: eerst alleen aan het blokeinde en het maximum van 8 weken; de signalen (geen vooruitgang, te zwaar, slecht herstel) als tweede bouwmoment, omdat ze eerst met uw echte logs nagespeeld moeten worden. Kiest u alles tegelijk, dan duurt fase 4 langer en is de kans op een voorstel op het verkeerde moment groter. Zonder antwoord: eerst het blokeinde.

## 12. Samenvatting

Een eigen pagina met vijf schermen vervangt de drie losse stappen in het blad: doel, dagen en trainingen, tijd en lengte, focus met punten, overzicht met Akkoord. Het doel krijgt gymtaal en gaat echt werken, ook bij Vast. Focus verdeel je met punten: één punt is één set per week, je trainingstijd is het budget, elke spiergroep staat op Onderhouden, Normaal of Meer met een vaste prijs, en de app zegt hardop wat er zakt als het niet past. Ervaring komt uit het profiel of de logs, met één regel "Klopt dit?". Aan het eind van een blok van 6 of 8 weken stelt de app een lichte week voor, in hetzelfde blad als het nieuwe blok; dat is stap 4 van I-309, één keer gebouwd. De opslag groeit alleen met optionele velden en één nieuwe doelwaarde. De planner blijft onaangeroerd en verandert alleen na Akkoord. Vijf fases: motor, trainingen uit de regel, de pagina, lichte week en blokeinde, opruimen.

Wat ik niet heb kunnen controleren: `src/storage/migrations.ts` zelf, `forgeWorkout.ts` (waar zwaarte, herhalingen en sets in een lopende training vandaan komen), `muscleWeek.ts` en `MuscleWeekSheet.tsx`, de flow Doel afsluiten, de code achter `forgeWhenStuck`, of `restWeek.ts` een loopweek lichter kan maken, of `Meter` een toon aanneemt, of eigen trainingen een herstart overleven, en of de prijslijst voor de kleine groepen uitkomt op wat de rekenregel werkelijk plant. Die punten staan in de tekst als gok of waarschijnlijk en zijn de eerste leesopdracht van de bouwer. De getallen (10, 15, 20, bodem 6, 16 sets per training, de helft in een lichte week, de grenzen voor ervaring) zijn onderbouwd maar niet getoetst; speel ze na met de gouden scenario's en een echte back-up voor ze vastliggen.
