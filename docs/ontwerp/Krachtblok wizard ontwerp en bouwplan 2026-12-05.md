# Krachtblok samenstellen: ontwerp en bouwplan

Datum: 4 december 2026. Rol: Cartographer. Status: voorstel, er is niets gebouwd en niets in de repo gewijzigd.

Achter elke bewering staat hoe zeker ik ben: (zeker) is in de code of een besluit gelezen, (waarschijnlijk) is afgeleid uit wat ik las maar niet tot op de regel nagelopen, (gok) is een aanname die de bouwer eerst moet controleren.

## 0. Waar dit op antwoordt

De eigenaar gaf op 4 en 5 december vier punten kritiek op het blad Krachtblok:

1. Je moet meerdere focusspieren kunnen hebben.
2. Trainingssoort en dagen los instellen slaat nergens op, het moet één keuze zijn.
3. De doelen Uiterlijk en Kracht zijn niet duidelijk en niet in gymtaal.
4. Het moet professioneler: een echt scherm met losse schermen achter elkaar, dat een blok maakt dat echt goed werkt.

Het antwoord in één alinea: het Krachtblok krijgt een eigen pagina met vijf schermen achter elkaar (doel, dagen en trainingen, focus, tijd en lengte, overzicht). Het doel wordt meer dan een instelling van Slim: het bepaalt sets per spier per week, de herhalingen en welke trainingen je krijgt, ook als Forge op Vast staat. Focus wordt een stand per spiergroep (Meer, Normaal, Onderhouden) met hoogstens drie keer Meer. Het aantal dagen en de trainingen zijn één scherm. Er wordt niets opgeslagen en niets gepland tot Akkoord op het laatste scherm. Het blad Krachtblok blijft de ene plek om het blok te bekijken en krijgt één knop naar deze pagina.

Wat nu feitelijk waar is en waarom de kritiek klopt:

- Doel en focus worden nu alleen bij Slim gelezen; bij Vast geeft `slimBudgetFor` niets terug (zeker). Slim kort alleen in binnen een tijdsgrens, en het advies voor die grens is niet inkorten. Bij de eigenaar doen doel en focus nu dus waarschijnlijk niets zichtbaars (waarschijnlijk).
- Er zijn vier sportschooltrainingen (Bovenlichaam A en B, Benen A en B) plus Eigen gewicht (zeker). Het blad laat je vinkjes zetten; het aantal per week is het aantal vinkjes (zeker). Een training voor het hele lichaam bestaat niet als sjabloon (zeker).
- Er ligt al een rekenregel klaar die uit dagen, minuten, doel en focus een hele krachtweek maakt met sets per spier tegen het doel: `src/engine/weekFromRules.ts`. Die is nog nergens aangesloten (zeker). Dit ontwerp sluit hem aan.

## 1. Woorden en doelen

### 1.1 Het woord voor de weekopzet

Het besluit van 3 december staat op het scherm alleen het woord Krachtblok toe en verbant onder meer schema, split, indeling en prioriteit (zeker). De wizard heeft toch een keuze nodig tussen bijvoorbeeld drie keer het hele lichaam of boven, onder, boven. Ik los dat op zonder nieuw begrip: de keuze heet gewoon **Je trainingen** en elke keuze heet naar wat je doet ("Heel lichaam, 3 keer", "Boven, onder, boven"). Het woord indeling komt niet op het scherm. In de code blijft `splitType` bestaan. Dit document gebruikt verder "opzet" als werkwoord voor ons, niet als schermtekst.

### 1.2 De doelen

Vier doelen, in gymtaal, elk met één regel die zegt wat er verandert:

- **Spiermassa.** "Meer sets per spier, 6 tot 15 herhalingen." Het advies.
- **Maximale kracht.** "Zwaarder en minder herhalingen op de grote oefeningen, elke spier twee keer per week."
- **Sterk voor de berg.** "Benen en kuiten voorop, bovenlichaam op onderhoud. Past naast veel lopen."
- **Algemene fitheid.** "Alles een beetje, korte trainingen voor het hele lichaam."

Bewust niet: "Kracht en spiermassa" als vijfde doel. Ik kan het niet verantwoorden: in de motor zou het precies tussen de eerste twee in vallen (9 sets, 5 tot 10 herhalingen) en dat verschil is kleiner dan wat één focusspier doet. Het kost een keuze en levert geen ander blok op (waarschijnlijk). Wie beide wil kiest Spiermassa: daar zitten de zware grote oefeningen al in. Die zin staat als kleine regel onder de lijst.

Kracht vasthouden is geen doel maar de stand Onderhouden per spiergroep (besluit coördinator, ik ben het eens: een doel dat alles op onderhoud zet is Algemene fitheid).

## 2. De pagina (onderdeel a)

### 2.1 Vorm

- Een eigen pagina, geen blad: `/forge/krachtblok/:stap`, met `stap` gelijk aan `doel`, `trainingen`, `focus`, `blok`, `overzicht` en `klaar`. Zonder stap ga je naar `doel`. De app gebruikt `HashRouter` en de terugknop van Android gaat zo vanzelf één scherm terug (zeker voor de router; dat elke stap een eigen adres krijgt is de keuze).
- Eén kolom, `max-w-md`, ontworpen op 360 px breed. Niets kleiner dan 12 px, elk tikdoel minstens 44 bij 44.
- Bovenaan elke stap `PageHeader` (de lage lucht met bergen uit `SkyBand`, terugknop linksboven) met `eyebrow` "Krachtblok, stap 2 van 5" in de kleur van Forge en als `title` de vraag van het scherm in Marcellus. `fallback` is de vorige stap, bij de eerste stap `/forge` (zeker dat `PageHeader` deze velden heeft).
- Direct onder de kop een voortgangsbalk: `Meter` over de volle breedte, vijf gelijke delen, in de tabkleur van Forge en niet in mint. Of `Meter` een toon aanneemt heb ik niet gelezen (gok); kan het niet, dan vijf streepjes van `var(--color-track)` met de gedane in de tabkleur, zonder nieuw token. Voor schermlezers: `role="progressbar"` met "Stap 2 van 5".
- Onderaan, vast boven de tabbalk: één `PrimaryButton` "Verder" (52 hoog). Dat is het ene mint accent van het scherm. Alles wat je kiest gebruikt de stille gekozen stand (rand `control-border`, vet, een vinkje), nooit mint. `Chip` heeft daarvoor `tone="quiet"` (zeker); `Segmented` is uit zichzelf niet mint (waarschijnlijk, de bouwer controleert het met `oneMintPerLayer.scan.test.ts`).
- Terug is altijd de terugknop in de kop en de terugknop van het toestel. Geen tweede knop Terug onderaan: dat zou naast Verder om aandacht vragen.
- Wat je invult is een concept. Het staat in het geheugen van de pagina en in `sessionStorage`, zodat terug, vooruit en een herlaad niets kwijtmaken. Er wordt niets in de database geschreven tot Akkoord. Verlaat je de pagina, dan staat op het blad Krachtblok de regel "Je was bezig met een nieuw blok." met `TextButton` "Verder gaan" en `TextButton` "Weggooien" (waarschijnlijk dat `sessionStorage` hier past; nergens anders in de app gezien, dus de bouwer kiest de bestaande manier als die er is).
- Beweging: een stap schuift 200 ms in, ease-out, geen lus. In Rustig en Uit staat het scherm er meteen.
- Laden: de pagina leest dezelfde gegevens als `useStrengthBlock`. Tot die er zijn staat de kop er al, met de voortgangsbalk en drie grijze rijen op de plek van de keuzes; Verder is uit. Nooit een leeg scherm.
- Fout bij laden: "Je Krachtblok kon niet geladen worden." met `SecondaryButton` "Opnieuw proberen" en `TextButton` "Terug naar Forge".

Ingangen: het blad Krachtblok (knop "Krachtblok aanpassen", of "Krachtblok maken" zonder blok), het voorstel aan het blokeinde (`TextButton` "Zelf samenstellen" naast Akkoord en Liever niet) en de rij in Instellingen onder Forge. De rij Kracht op Ascend blijft het blad openen, niet de pagina.

### 2.2 Stap 1, doel

Missie van het scherm: kies waar je kracht voor traint.

Van boven naar beneden:

1. `PageHeader`: eyebrow "Krachtblok, stap 1 van 5", titel "Waar train je voor?".
2. Voortgangsbalk.
3. Loopt er een blok: één regel in `ink-dim` met de feitregel van nu, bijvoorbeeld "Nu: 3 keer per week, focus rug, blok tot 29 januari 2027." Uit `strengthBlockView.factLine`, nooit zelf samengesteld (zeker dat dit de regel is).
4. Vier rijen in `SheetRows`, elk een `SheetRow` met de naam (16 px, vet als gekozen), de regel uit 1.2 (14 px, `ink-dim`) en rechts een vinkje als hij gekozen is. Bij Spiermassa staat "Het advies" voor de regel, zoals in Instellingen.
5. Kleine regel: "Wil je allebei? Kies Spiermassa. De zware grote oefeningen zitten er al in."
6. Vast onderin: `PrimaryButton` "Verder".

Standen: bij een bestaand blok is het huidige doel gekozen; zonder blok het advies. Verder is dus nooit uit. Geen foutstand: er wordt niets opgeslagen.

Bewust niet: geen plaatjes van lichamen, geen niveaus of punten, geen vraag naar ervaring (zie vraag 7).

### 2.3 Stap 2, dagen en trainingen

Missie: hoe vaak, en wat doe je dan. Eén scherm, één keuze die de tweede stuurt. Dit beantwoordt kritiek 2.

1. `PageHeader`: eyebrow "Krachtblok, stap 2 van 5", titel "Hoe vaak train je kracht?".
2. Voortgangsbalk.
3. `Segmented` met `tall`, label "Keer per week", opties 2, 3, 4 en 5. Eronder één regel uitleg bij het getal: "3 keer per week. De app kiest de dagen, je schuift ze in Week."
4. Bij 5 een regel in amber (`let op`): "Vijf keer kracht naast je lopen is veel. Vier is het advies." Het advies komt uit hoeveel beenzware loop- of tochtdagen de week heeft (`legHeavyRunDays`, zeker dat die functie bestaat).
5. `Eyebrow` "Je trainingen". Daaronder rijen in `SheetRows`, alleen wat bij het aantal past:
   - "Automatisch" met "Het advies. Nu: heel lichaam, 3 keer." De tweede zin komt uit de rekenregel en verandert mee met het aantal, het doel en je loopdagen.
   - De keuzes die bij dit aantal bestaan. Bij 2: "Heel lichaam, 2 keer". Bij 3: "Heel lichaam, 3 keer" en "Boven, onder, boven". Bij 4: "Boven en onder, 2 keer". Bij 5: "Boven en onder, 2 keer, plus een dag zonder benen". Dit zijn precies de uitkomsten van `dayKindsFor` (zeker), dus er komt geen opzet op het scherm die de motor niet kan maken.
   - Loopt er een blok met je eigen trainingen: "Je huidige trainingen houden" met de namen eronder ("Bovenlichaam A, Benen A, Bovenlichaam B"). Past het aantal niet bij die lijst, dan staat deze rij uit met de reden: "Je hebt er 3 en kiest 4 keer."
6. Onder de gekozen rij, als gewone tekst en niet uitklapbaar: de week als voorbeeld, één regel per training. "1. Heel lichaam, zware benen. 2. Heel lichaam, lichte benen. 3. Heel lichaam, zware benen." De namen komen uit `DAY_LABEL` (zeker).
7. Heeft de week twee of meer beenzware loopdagen: een regel in ijsblauw (status): "Je loopt 3 keer zwaar. Eén beentraining wordt daarom licht." Tekst uit de notities van `weekFromRules`.
8. `PrimaryButton` "Verder".

Standen: Verder is altijd aan, want Automatisch is voorgekozen. Verandert het aantal en bestaat de gekozen rij niet meer, dan springt de keuze terug op Automatisch met één regel: "Bij 4 keer past Heel lichaam niet. Automatisch gekozen."

Bewust niet: geen weekdagen kiezen (de planner kiest, de eigenaar schuift in Week; zie vraag 3), geen 1 keer en geen 6 keer, geen losse vinkjes per training meer.

### 2.4 Stap 3, focus

Missie: welke spieren krijgen meer, welke minder. Dit beantwoordt kritiek 1.

1. `PageHeader`: eyebrow "Krachtblok, stap 3 van 5", titel "Wat wil je extra trainen?", regel "Hoogstens drie. Meer voor de één is minder voor de rest."
2. Voortgangsbalk.
3. Een teller in `Num`: "1 van 3 gekozen."
4. Zeven blokken onder elkaar, in de volgorde van `FOCUS_ORDER`: rug, borst, schouders, armen, benen, bil, kuit. Per blok:
   - de naam (16 px) en rechts het gevolg in `Num` met eenheid: "15 sets per week", en eronder klein "was 10" als het afwijkt van Normaal;
   - een `Segmented` met `tall`, label "Rug", opties "Onderhouden", "Normaal", "Meer". Drie segmenten passen op 328 px binnenbreedte met 14 px tekst (waarschijnlijk; de Lookout meet het op 360 px).
5. Onderaan één regel uitleg bij de getallen: "Meer is anderhalf keer zoveel sets en die oefeningen komen vooraan. Onderhouden is 4 sets per week: genoeg om te houden wat je hebt. Er komt geen dag bij."
6. `PrimaryButton` "Verder".

Regels op het scherm:

- Staan er drie op Meer, dan is het segment Meer bij de andere uit, met onder de teller: "Drie is het maximum. Zet er eerst één terug."
- Benen bevat bil. Staat benen op Meer, dan staat bil vast op Meer met de regel "Zit in benen" en telt hij niet apart mee.
- Rug en schouders delen de achterkant van de schouder. Die spier krijgt het hoogste van de twee, nooit dubbel. Het scherm zegt daar niets over; het overzicht toont de uitkomst per spier.
- Benen en bil mogen niet op Meer in een fase waarin `focusAllowed` nee zegt (Bergcapaciteit, Expeditieklaar, afbouw; zeker). Het segment is dan uit met de reden: "Niet in deze fase van je bergdoel."
- Bij het doel Sterk voor de berg staat het bovenlichaam al laag. Meer op borst geeft dan 6 sets, niet 15. Het getal rechts zegt dat gewoon.
- Past het totaal niet in de week, dan zakt de rest (eerst naar 6, dan naar 4; `focusTargets`, zeker). Het scherm toont dan in amber: "Dit past niet helemaal in 3 keer 60 minuten. De rest zakt naar 6 sets." De getallen in de andere blokken veranderen zichtbaar mee.

Standen: zonder keuze staat alles op Normaal en is Verder aan; focus is niet verplicht. Bij een lopend blok staan de standen van nu ingevuld.

Bewust niet: geen keuze per losse spier (elf rijen is te veel en de groepen dekken ze), geen schuif met vrije aantallen sets (dat blijft Week per spier), geen lichaamsfiguur.

### 2.5 Stap 4, tijd en lengte

Missie: hoe lang duurt een training en hoe lang loopt het blok.

1. `PageHeader`: eyebrow "Krachtblok, stap 4 van 5", titel "Hoeveel tijd heb je?".
2. Voortgangsbalk.
3. `Segmented` met `tall`, label "Minuten per training": 45, 60, 75. Het advies is 60. Uitleg: "Met warming-up. Bij 45 minuten vallen de laatste sets bijwerk weg." De regel rekent met 8 minuten warming-up, 3 minuten per set op een grote oefening en 2 op een kleine (zeker, `MIN_PER_SET`).
4. `Segmented` met `tall`, label "Lengte van het blok": 4, 6, 8 weken. Het advies is 8 (`BLOCK_WEEKS`, zeker). Uitleg in één regel met de datum: "Tot vrijdag 29 januari 2027. Daarna stelt de app een nieuw blok voor."
5. `PrimaryButton` "Verder".

Kiest de eigenaar bij stap 2 "Je huidige trainingen houden", dan staat de tijd uit met de regel: "Je eigen trainingen houden hun lengte."

Bewust niet: geen materiaalkeuze hier (de sportschool en wat er staat is al een instelling; de regel leest die via `allowed`), geen lichte week als schakelaar in de eerste bouw (zie vraag 6).

### 2.6 Stap 5, overzicht en Akkoord

Missie: dit is je blok, klopt het? Het patroon is het voorstelscherm dat de eigenaar het beste scherm noemde: het voorstel, de week eronder, Akkoord en Liever niet vast onderin.

1. `PageHeader`: eyebrow "Krachtblok, stap 5 van 5", titel "Zo ziet je blok eruit".
2. Voortgangsbalk, vol.
3. De feitregel zoals hij wordt, uit dezelfde functie als overal: "3 keer per week, focus rug en armen, blok tot 29 januari 2027." Daaronder het doel: "Doel: spiermassa."
4. `Eyebrow` "Je week". Per training een rij: naam, minuten in `Num` ("58 min"), en de eerste drie oefeningen als één regel. Tik opent een blad (`ForgeSheet`, met `useSheetClose`, `ref={sheetRef}`, `<SheetGrip />`, de rij krijgt `data-sheet-from`) met de hele training: oefening, sets, herhalingen. Alleen lezen.
5. `Eyebrow` "Sets per spier per week". Elf rijen, één per doelspier: naam, `Meter` van gedaan tegen doel, rechts "15 van 15" in `Num`, en een oordeel in woorden:
   - "goed voor groei" bij 6 tot 20,
   - "onderhoud" bij 4 of 5,
   - "te weinig" in amber onder 4,
   - "meer past niet" in amber als de week het doel niet haalt (`short` uit de regel).
   Eén regel uitleg eronder: "Een set telt voor de spier die het werk doet. Onder 4 per week houd je een spier niet vast."
6. `Eyebrow` "Wat verandert in je planning". Dezelfde tekst als het blad nu toont, uit `blockEffect` (zeker dat die bestaat en puur is): de kop ("Vanaf ma 14 december: ..."), waar ("31 weken veranderen. Deze en volgende week blijven staan."), de eerste week in hoogstens drie regels, en in amber de waarschuwing als het ergens niet past. Verandert er niets: "Je planning klopt hier al mee."
7. Loopt er een blok: een `Segmented`, label "Wat doe je met je blok van nu": "Dit blok aanpassen" en "Nieuw blok starten". Voorgekozen wat `daysChange` nu al beslist (zeker dat die `newBlock` teruggeeft). Uitleg: "Aanpassen houdt de einddatum. Een nieuw blok begint vandaag en het oude gaat naar je geschiedenis."
8. Vast onderin de bestaande `AskButtons`: "Liever niet" links, "Akkoord" rechts.

Standen:

- Is er niets veranderd ten opzichte van het lopende blok, dan is Akkoord uit en staat er: "Dit is je blok van nu. Er verandert niets." (De les van 4 december: Akkoord alleen bij een echte wijziging; zeker.)
- Bezig: Akkoord toont "Bezig…", beide knoppen uit, tijdsgrens 15 seconden via `withTimeout` en `saveBlock` (zeker dat die grens bestaat).
- Fout of te laat: "Opslaan lukte niet. Er is niets veranderd." in amber, met Akkoord weer aan. Het concept blijft staan.
- Liever niet: terug naar Forge, het concept blijft tot de sessie eindigt.

### 2.7 Klaar

1. `PageHeader` zonder stap: titel "Je Krachtblok staat".
2. De feitregel.
3. Wat er gebeurde: "31 weken bijgewerkt. Deze en volgende week zijn niet veranderd."
4. Zijn deze en volgende week anders dan het nieuwe blok: `SecondaryButton` "Ook deze en volgende week", zoals het blad nu al doet via `applyStrengthPlacementToCommittedRange` (zeker). Met eigen bezig- en foutstand.
5. `PrimaryButton` "Naar Forge". `TextButton` "Bekijk je week".

## 3. Wat het doel echt verandert in de motor (onderdeel b)

Alles is een pure functie in `src/engine/`, zonder klok, zonder toeval, zonder AI. Bij gelijke stand wint de vaste volgorde, zoals `weekFromRules` nu al doet (zeker).

### 3.1 Sets per spier per week

De opgeslagen namen blijven, alleen de labels veranderen, plus één nieuwe waarde (zie 4.1).

- Spiermassa (`uiterlijk`): elke doelspier 10, band 6 tot 20. Zoals nu (zeker).
- Maximale kracht (`kracht`): elke doelspier 8, hoogstens 10, en elke spier op twee dagen. Zoals nu (zeker).
- Sterk voor de berg (`lopen_bergen`): benen en kuit 8, bovenlichaam 4, bovenrug 6, scheen 2. Zoals nu (zeker).
- Algemene fitheid (`fitheid`, nieuw): elke doelspier 6, hoogstens 10. Zes is de ondergrens voor groei uit `BUDGET_ADVICE` (zeker dat `groeiMin` 6 is; dat fitheid daarop komt is mijn keuze).

Focus daarna: Onderhouden zet de spieren van die groep op 4 (`onderhoud`), Meer vermenigvuldigt met 1,5 tot het maximum van het doel, en past het niet dan zakt de rest naar 6 en dan 4. Dat is `focusTargets` met een lijst spieren, wat die functie al aankan (zeker). Nieuw is alleen dat Onderhouden vooraf in de basis gaat en dat een spier op Onderhouden nooit onder 4 zakt.

Nieuw en wezenlijk: deze doelen gelden ook bij Vast. Week per spier toont ze altijd. Slim of vast blijft alleen bepalen hoe een training korter wordt als de tijd op is. De instelling `krachtDoel` zegt nu "Bepaalt bij Slim hoeveel sets elke spier per week nodig heeft"; die zin verandert bewust (zie 5, fase 1).

### 3.2 Herhalingen en sets per oefening

Een nieuwe pure functie `aimPrescription(doel, soort oefening)` geeft herhalingen en het hoogste aantal sets per oefening. Soort is groot (squat, heffen, drukken, trekken), klein (isolatie) of kuit en scheen.

- Spiermassa: groot 6 tot 10, klein 10 tot 15, kuit 12 tot 15. Hoogstens 5 sets per oefening. Dit is wat `toSlots` nu vast invult (zeker voor 6 tot 10 en 12 tot 15; klein staat nu op 10 tot 12).
- Maximale kracht: de eerste grote oefening van de dag 3 tot 6 met 4 of 5 sets, de andere grote 5 tot 8, klein 8 tot 12.
- Sterk voor de berg: benen 8 tot 12 met een voorkeur voor eenbenig en langzaam zakken, kuit 12 tot 20, bovenlichaam 8 tot 12.
- Algemene fitheid: alles 8 tot 12, hoogstens 3 sets per oefening.

De bereiken zijn een keuze binnen wat het onderzoek ruwweg geeft (kracht 3 tot 6, spiermassa 6 tot 15, uithouding 12 tot 20) (waarschijnlijk juist als richting; de precieze grenzen zijn een keuze). Ze zijn instelbaar als één keuze in Instellingen onder Forge ("Herhalingen volgen je doel", advies aan), zodat de regel uit CLAUDE.md geldt dat elke keuze van de app instelbaar is.

Waar herhalingen en zwaarte in een lopende training precies vandaan komen (`forgeWorkout.ts#planExercise`) heb ik niet gelezen. Of de zwaarte per set daar meeschuift met een ander herhalingenbereik weet ik dus niet (gok). De bouwer van fase 2 leest dat eerst en meldt het als de zwaarte een eigen regel nodig heeft.

### 3.3 De trainingen zelf

`weekFromRules` maakt uit dagen, minuten, doel, focus en je loopdagen de week: per dag de soort, de oefeningen met sets, en per spier gedaan tegen doel. Dat is precies wat stap 2, 3 en 5 tonen. Wat eraan moet veranderen:

- `focus` wordt een lijst groepen in plaats van één (nu `focus?: FocusGroupId`, zeker), plus een lijst voor Onderhouden.
- `StrengthAim` krijgt `fitheid`, en bij fitheid kiest `dayKindsFor` bij 3 dagen altijd heel lichaam.
- De herhalingen komen uit `aimPrescription` in plaats van de drie vaste teksten in `toSlots`.
- Een vaste opzet moet meegegeven kunnen worden ("Boven, onder, boven" ook als de regel zelf heel lichaam zou kiezen).

Uit de uitkomst maakt een nieuwe functie echte trainingen: per dag een `SessionTemplate` met `type: 'strength'`, een naam ("Heel lichaam A"), de oefeningen, een `baseStressProfile` dat bij de dagsoort hoort (zware benen is zwaar onderlichaam, zoals Benen A; boven is zwaar bovenlichaam, zoals Bovenlichaam A) en geen vaste weekdag. De id is uniek per blok, bijvoorbeeld `tpl_kb_<blok-id>_1`. Een gemaakte training wordt nooit overschreven of verwijderd: logs wijzen ernaar en historie is append-only. Pas je het blok aan, dan komen er nieuwe ids.

Ingebouwde sjablonen worden bij elke start teruggezet (zeker). Of een sjabloon met een onbekende id daarbij blijft staan heb ik niet nagelopen (waarschijnlijk wel, omdat eigen trainingen bestaan; de bouwer bewijst het met een test).

### 3.4 De planner

De planner verandert niet. `strengthScheduling.ts` neemt de eerste N uit `sessionTemplateIds` en beslist alleen waar ze komen (zeker). De pagina maakt een concept van `StrengthProgramStrategy`, rekent het voorstel met `computeStrengthPlacementPlan` en toont het gevolg met `blockEffect`. Akkoord roept `activateStrengthProgram(concept)` aan, dat het voorstel opnieuw vers rekent en alles in één keer schrijft (zeker). Deze en volgende week alleen via de aparte knop op het scherm Klaar. De planning verandert dus alleen na Akkoord, nooit stil.

Volgorde bij Akkoord, alles of niets: eerst de gemaakte trainingen, dan doel en focus in de instellingen, dan `activateStrengthProgram`. Mislukt de laatste, dan blijven de trainingen als wees achter; dat is onschuldig (niets wijst ernaar) maar niet netjes. Liever één transactie; of de opslaglaag dat over deze drie winkels toelaat heb ik niet gelezen (gok). Zie randgeval R9.

## 4. De opgeslagen vorm (onderdeel c)

Uitgangspunt: alles komt erbij, niets verandert van betekenis, het schemanummer blijft. Dat is het patroon van `migrateForgeSlim` (zeker).

### 4.1 StrengthAim

- De waarden `uiterlijk`, `kracht` en `lopen_bergen` blijven. Alleen de labels worden Spiermassa, Maximale kracht en Sterk voor de berg.
- Erbij: `fitheid`.
- Waarom geen nieuwe namen: `normalizeStrengthSettings` laat een onbekende waarde vallen en neemt dan het advies (zeker). Hernoemen zou elke oude back-up stil op het advies zetten tenzij er een vertaalstap komt, en een oudere app zou een nieuwe back-up niet meer begrijpen. Labels wijzigen kost niets. De prijs: de naam in de code (`uiterlijk`) wijkt af van het label (Spiermassa). Eén regel commentaar bij `STRENGTH_AIMS` legt dat uit.
- Een oudere app die een back-up met `fitheid` leest valt terug op Spiermassa. Dat is het bestaande gedrag en aanvaardbaar.
- Geen stap in `src/storage/migrations.ts` nodig (waarschijnlijk; ik heb dat bestand zelf niet gelezen, wel `migrationsSettings.ts`). Wel aanraken omdat ze de waarden opsommen: `strengthSettings.ts`, `forgeSlim.ts`, `weekFromRules.ts`, `settingsDefs/forge.ts`, `settingsSummary.ts`, `ForgeGroup.tsx`, `backupClean.ts`, `backupMerge.ts` en `instellingen-foto.json` (zeker dat ze `strengthAim` of `krachtDoel` raken).

### 4.2 Focus met meerdere groepen en Onderhouden

Nu: `forgePlan[blok-id].focus = { muscles, from }` (zeker). De spierlijst kan al meerdere groepen bevatten, maar `groupOfFocus` herkent alleen precies één groep en zegt anders "eigen spieren" (zeker).

Erbij, beide optioneel:

- `focus.groups`: de gekozen groepen, hoogstens drie. `muscles` blijft de vereniging van hun spieren, zodat alles wat nu `muscles` leest blijft werken.
- `forgePlan[blok-id].maintain = { groups, from }`: de groepen op Onderhouden.

Waarom de groepen opslaan en niet afleiden: bil zit in benen en rug en schouders delen een spier, dus uit een spierlijst is niet altijd terug te rekenen wat er gekozen is.

`cleanForgePlan` moet de nieuwe velden kennen: een onbekende groep valt weg en telt als overgeslagen, meer dan drie wordt de eerste drie. Een oude back-up zonder `groups` krijgt bij lezen de groep die `groupOfFocus` vindt, en anders blijft het "eigen spieren" zoals nu. Een oudere app die een nieuwe back-up leest gooit de velden waarschijnlijk weg en houdt `muscles` (waarschijnlijk; hangt af van hoe streng `cleanForgePlan` nu is, de test in R6 bewijst het).

De velden `musclePriorities` en `muscleMaintenance` op de strategie worden door geen motor gelezen (zeker). Ik gebruik ze niet: focus hoort bij `forgePlan`, waar het nu al staat en waar de duur van focus (6 tot 8 weken) op rekent. Opruimen daarvan is I-316 en valt buiten dit werk.

### 4.3 Het blok

`StrengthProgramStrategy` krijgt twee optionele velden: `minutesPerSession` (45, 60 of 75) en `generated` (waar als de trainingen uit de regel komen). `splitType` is al een vrije tekst (zeker) en krijgt de waarden `auto`, `full_body`, `upper_lower` en `upper_lower_upper`. `plannedBlockWeeks` bestaat al (zeker).

De back-up leest strategieën met alleen een controle op de id (`cleanList(..., hasId, ...)`, zeker), dus extra velden gaan mee in export en import zonder stap. Een test bewijst dat een oude back-up zonder deze velden hetzelfde blok geeft als nu.

`strengthModelKey` sluit doel, focus en modus uit (zeker). Dat blijft zo: een ander doel mag geen nieuw rekenmodel van de zwaarte geven.

### 4.4 Gemaakte trainingen

Gewone `SessionTemplate`-rijen. Ze gaan mee in de export zoals elke training (waarschijnlijk). Geen nieuwe winkel, geen nieuw type.

## 5. Lopend blok, Doel afsluiten, Forge slim en de rij op Ascend (onderdeel d)

- **Lopend blok.** De pagina opent met alles van nu ingevuld. Niets verandert tot Akkoord. Op het overzicht kiest de eigenaar tussen aanpassen (einddatum blijft, de rij van het blok wordt bijgewerkt) en een nieuw blok (begint vandaag, het oude krijgt `completed`; zo doet `activateStrengthProgram` het al, zeker). Logs worden nooit herschreven.
- **Alleen doel of focus anders.** Geen wijziging in de planning, dus het gevolg zegt "Je planning klopt hier al mee." Akkoord schrijft dan alleen de instellingen. Nu gelden Doel en Slim of vast op het blad meteen zonder Akkoord (zeker); op de pagina gaat alles door één Akkoord. Dat is strenger en eenduidiger.
- **Blokeinde.** Het voorstel Nieuw blok blijft zoals besloten op 3 december: Akkoord herhaalt het blok, Liever niet laat het vier weken doorlopen (zeker). Erbij komt alleen `TextButton` "Zelf samenstellen", die de pagina opent met het aflopende blok ingevuld en "Nieuw blok starten" voorgekozen.
- **Doel afsluiten.** Ik heb die flow niet gelezen en de Lookout-controle (9c) staat nog open (zeker dat hij open staat; de rest gok). Voorstel: de flow verandert niet en raakt het Krachtblok niet aan. Sluit de eigenaar een bergdoel af terwijl het krachtdoel Sterk voor de berg is, dan toont het blad Krachtblok één regel: "Je bergdoel is afgesloten. Past je Krachtblok nog?" met `TextButton` "Krachtblok aanpassen". Geen stille wijziging, want het doel blijft het doel tot de eigenaar het verandert.
- **Forge slim.** Slim of vast staat niet in de wizard. Het blijft een rij op het blad en in Instellingen. Het betekent voortaan nog maar één ding: hoe een training korter wordt als de tijd op is. Daarmee verdwijnt de dubbeling "Slim betekent twee dingen" uit de inventaris van 3 december. De regels `AIM_FOCUS_VAST_LINE` en `MODE_VAST_LINE` in `strengthBlock.ts` zeggen nu dat doel en focus bij Vast niets doen; die worden herschreven. Het aanvullen op budget (`fillByBudget`) draait in schaduw en blijft dat.
- **De rij Kracht op Ascend.** Blijft, leest dezelfde `factLine`, opent het blad. De kaart-invariant dat Ascend, Forge, Instellingen en het blad dezelfde regel tonen blijft gelden en geldt nu ook voor stap 1, stap 5 en Klaar.
- **Het blad Krachtblok.** Wordt de plek om te bekijken: feitregel, doel, Week per spier, Slim of vast, en één `SecondaryButton` "Krachtblok aanpassen". De stappen Trainingen, Doel en Focus in het blad vervallen in de laatste fase. Dit vult het besluit van 3 december aan (één plek blijft één plek, maar aanpassen krijgt een eigen pagina) en vraagt een nieuw besluitbestand; het oude wordt niet herschreven.

## 6. Bouwplan (onderdeel e)

Voor alle fases geldt: werk op een tak `claude/krachtblok-wizard`, bouwen alleen op het bouwmoment, vooraf `git log origin/main --grep` op de code uit de Inbox. Controles: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run`, `npm run build`, `npm run kaart:vergelijk`, en na een wijziging in `docs/` ook `npm run kennisindex:vergelijk` en `npx vitest run src/werkbriefjes.scan.test.ts`.

Wat in geen enkele fase mag bewegen:

- `src/storage/planGolden.test.ts`, scenario A en C.
- `scheduler.ts`, `weekReconciliation.ts`, `candidatePlacement.ts`, `strengthScheduling.ts` en de teksten daarin (die staan in opgeslagen voorstellen), en `strengthScheduling.test.ts`, met name de test dat het blad en `activateStrengthProgram` het voorstel met dezelfde argumenten rekenen.
- Historie: geen log, geen `MilestoneProgress` en geen bestaande training wordt herschreven.
- De planner verandert alleen via een voorstel met Akkoord.
- De ingebouwde trainingen en het standaardprogramma (`defaultProgram.ts`, `buildDefaultStrengthProgramStrategy`).
- De importkring: `strengthBlock.ts` nooit importeren in `strengthTraining.ts` of lagere modules; `muscleBudget.ts` nooit uit `forgeTimeCap.ts`.

### Fase 0: besluit (coördinator, geen bouw)

Een besluit in `docs/beslissingen/` met: de vier doelen en hun namen, focus als drie standen met hoogstens drie keer Meer, aanpassen op een eigen pagina, het woord "Je trainingen". Dit ontwerp gaat naar `docs/ontwerp/` met een regel in `docs/kennisindex/bronnen.json`. Het onderzoek van de Scout blijft buiten de repo.

### Fase 1: doelen en focus in de motor (opus; poort Warden en Lookout)

Bestanden: `src/engine/strengthSettings.ts`, `forgeSlim.ts`, `focusAdvice.ts`, `muscleBudget.ts`, `strengthBlock.ts`, `forgeTimeCap.ts` (alleen waar het doel bij Vast wegvalt), `src/engine/settingsDefs/forge.ts`, `settingsSummary.ts`, `src/data/settingsChoices.ts`, `src/storage/migrationsSettings.ts`, `backupClean.ts`, `backupMerge.ts`, `instellingen-foto.json`, en waar Week per spier zijn doelen haalt (`muscleWeek.ts`, niet gelezen, gok op de naam).

Eisen met een controleerbare uitkomst:

- E1.1 De labels zijn Spiermassa, Maximale kracht, Sterk voor de berg, Algemene fitheid; de opgeslagen waarden van de eerste drie zijn onveranderd. Test: een back-up met `uiterlijk` geeft na import label Spiermassa en dezelfde doelen per spier als voor de wijziging.
- E1.2 `fitheid` geeft 6 per doelspier en hoogstens 10. Test op `slimTargets` en `slimMaxima`.
- E1.3 Week per spier toont de doelen van het krachtdoel ook bij Vast. Test: zelfde week, Vast en Slim, dezelfde doelen per spier.
- E1.4 Twee en drie groepen op Meer: de feitregel noemt ze ("focus rug en armen", "focus rug, armen en kuit"). Test op `strengthBlockView`. De kaart-invariant van de feitregel blijft groen.
- E1.5 Onderhouden zet de spieren van de groep op 4 en ze zakken nooit lager. Test.
- E1.6 Een vierde groep op Meer wordt geweigerd door de motor, niet alleen door het scherm. Test.

Randgevallen met test:

- R1 Benen en bil samen op Meer: de bil telt één keer.
- R2 Rug op Meer en schouders op Onderhouden: de gedeelde spier krijgt Meer.
- R3 Benen op Meer in een fase waarin `focusAllowed` nee zegt: geweigerd met reden.
- R4 Drie of meer beenzware loopdagen met benen op Meer: benen blijven op hoogstens 6 (`legsForRunLoad`), en de feitregel noemt de focus toch.
- R5 Een oude back-up met een focus van precies één groep: gedrag en tekst onveranderd.
- R6 Een back-up met `groups` en `maintain`, gelezen en weer geschreven: gelijk. Een kapotte groep valt weg en telt als overgeslagen.
- R7 `budgetChanges` blijft in volgorde en ongewijzigd.

De teksten in `settingsDefs/forge.ts` en de foto veranderen hier bewust; de bouwer noemt elk verschil in `kaart:vergelijk` bij naam.

### Fase 2: trainingen uit de regel (opus; poort Warden en Lookout)

Bestanden: `src/engine/weekFromRules.ts`, nieuw `src/engine/aimPrescription.ts`, nieuw `src/engine/krachtblokDraft.ts` (concept naar voorbeeld, naar trainingen en naar strategie; puur), `src/models/strengthProgram.ts` (twee optionele velden), en lezen van `forgeWorkout.ts`.

Eisen:

- E2.1 `weekFromRules` neemt een lijst focusgroepen, een lijst Onderhouden en een vaste opzet. Met de oude invoer is de uitkomst byte voor byte gelijk aan nu. Test met de bestaande gevallen.
- E2.2 `aimPrescription` geeft per doel en soort de herhalingen uit 3.2. Test per combinatie.
- E2.3 Zelfde invoer, zelfde uitkomst, ook de ids van de gemaakte trainingen. Test die twee keer rekent en vergelijkt.
- E2.4 Elke gemaakte training heeft `type: 'strength'`, een `baseStressProfile` en past in de minuten. Test.
- E2.5 "Je huidige trainingen houden" geeft een strategie met exact de huidige `sessionTemplateIds` in dezelfde volgorde en maakt geen trainingen. Test.

Randgevallen:

- R8 Geen plek voor een zware beendag naast het lopen: de dag wordt licht en het voorbeeld zegt het.
- R9 Akkoord mislukt halverwege: er staat geen half blok. Test met een opslag die bij de tweede schrijfactie faalt.
- R10 Materiaal sluit de voorkeursoefening uit: de volgende uit de lijst, en geen lege training.
- R11 Een spier haalt zijn doel niet in 2 keer 45 minuten: hij staat in `short` en het overzicht zegt "meer past niet".
- R12 De gemaakte trainingen overleven een herstart van de app (de ingebouwde worden teruggezet, deze blijven).

### Fase 3: de pagina (sonnet; poort Lookout, Pathfinder omdat het een nieuwe flow is, Warden alleen op het stuk Akkoord)

Bestanden: nieuw `src/pages/KrachtblokPage.tsx` met de stappen als onderdelen in `src/components/krachtblok/`, de route in `src/App.tsx`, `src/components/forge/KrachtblokSheet.tsx` (de knop erbij), `krachtblokSave.ts` (hergebruik), `BlockEndProposal.tsx` (de ingang).

Eisen:

- E3.1 Elke stap heeft een eigen adres; de terugknop van het toestel gaat één stap terug en van stap 1 naar Forge. Test met de router.
- E3.2 Op 360 px breed valt niets buiten beeld en is geen tekst afgekapt. Lookout met een screenshot per stap.
- E3.3 Eén mint per scherm: `oneMintPerLayer.scan.test.ts` groen. Geen hex of rgba: de bestaande scan groen.
- E3.4 Het blad met de hele training gaat door `useSheetClose` met `SheetGrip`: `sheetDrag.scan.test.ts` groen.
- E3.5 Er wordt niets geschreven voor Akkoord. Test: de pagina doorlopen tot stap 5 en weggaan, de database is gelijk.
- E3.6 Akkoord zonder wijziging is uit. Test.
- E3.7 Akkoord heeft een tijdsgrens en een zichtbare uitkomst. Test met een opslag die hangt.
- E3.8 De feitregel op stap 1, stap 5, Klaar, het blad, Forge, Instellingen en Ascend is dezelfde tekst. Kaart-invariant uitgebreid.
- E3.9 Geen verboden woord op het scherm (schema, split, indeling, strategie, prioriteit, programma). Een scan over de nieuwe map.

Randgevallen:

- R13 Zonder blok: de pagina opent met het advies en de knop op het blad heet "Krachtblok maken".
- R14 Een lopend blok met één training per week: stap 2 opent op 2 met de regel "Je traint nu 1 keer. Twee is het minimum voor een blok dat werkt." (zie vraag 3).
- R15 Herladen op stap 4: het concept staat er nog.
- R16 Rustig en Uit: geen schuifbeweging, de eindstand staat er.
- R17 Schermlezer: voortgang, gekozen stand en uitgeschakelde reden worden voorgelezen.

### Fase 4: opruimen en uitleg (sonnet; alleen de controles en één screenshot)

De stappen Trainingen, Doel en Focus uit het blad, de regel bij Doel afsluiten, de helptekst `forge-doel` en `forge-slim`, het werkbriefje `forge.md`, de inventaris bijwerken, een regel in het kostenlogboek. Lost onderweg op of raakt: I-313 (uitleg forge-slim) en I-316 (tekst na toepassen). I-314 (Ongedaan maken) en I-315 (Eigen gewicht) blijven apart.

Volgorde en tussenstand: fase 1 kan alleen live en maakt het huidige blad meteen beter (meerdere focusgroepen via de motor, doelen in gymtaal). Schuift fase 2 uit, dan kan fase 3 toch live met alleen "Je huidige trainingen houden" en de opzetten die met de vier bestaande trainingen kunnen; de rijen voor heel lichaam staan er dan niet. Eén Warden en één Lookout per bouwmoment.

## 7. Bewust niet (onderdeel f)

- Geen vijfde doel "Kracht en spiermassa" en geen los doel Kracht vasthouden.
- Geen weekdagen kiezen in de wizard.
- Geen oefeningen kiezen of wisselen in de wizard. Dat blijft in de training zelf.
- Geen lichte week of afbouw in de eerste bouw (vraag 6).
- Geen vraag naar ervaring en geen niveaus.
- Geen 1 keer en geen 6 keer per week.
- Geen plaatjes van lichamen, geen punten, rangen of beloningen. Geen brons of goud, geen nieuwe kleur, geen nieuw token.
- Geen wijziging aan de planner, de ingebouwde trainingen of het standaardprogramma.
- Geen Ongedaan maken na Akkoord (I-314 blijft een eigen punt).
- Geen aanpassing van de regel Eigen gewicht (I-315).
- Slim wordt niet het advies en het aanvullen op budget gaat niet aan.
- Geen redesign van Forge, het blad of Week per spier als bijwerking.

## 8. Vragen voor de eigenaar (onderdeel g)

Elke vraag staat op zichzelf. Zonder antwoord geldt het advies.

1. **Vier doelen of vijf?** Advies: vier (Spiermassa, Maximale kracht, Sterk voor de berg, Algemene fitheid). Een vijfde, Kracht en spiermassa, geeft bijna hetzelfde blok als Spiermassa. Kiest u toch vijf, dan komt er één waarde en één rij bij in fase 1. Zonder antwoord: vier.
2. **Twee of drie spiergroepen op Meer?** Advies: drie, met het aantal sets zichtbaar zodat u ziet wat het de rest kost. Kiest u twee, dan verandert alleen de grens. Zonder antwoord: drie.
3. **Kiest u zelf de weekdagen, of alleen het aantal?** Advies: alleen het aantal (2 tot 5); de app kiest de dagen en u schuift in Week. Kiest u zelf dagen, dan komt er een scherm bij en moet de planner vaste dagen leren, wat een eigen ontwerp vraagt. Zonder antwoord: alleen het aantal.
4. **Mag de app uw trainingen zelf samenstellen?** Advies: ja, met "Je huidige trainingen houden" als keuze ernaast. Zonder dit kan de wizard geen training voor het hele lichaam aanbieden en blijft het bij uw vier trainingen. Zegt u nee, dan vervalt fase 2 en wordt stap 2 smaller. Zonder antwoord: ja.
5. **Mogen de herhalingen meebewegen met het doel?** Advies: ja, als instelling die aan staat (Maximale kracht 3 tot 6 op de eerste grote oefening, Spiermassa 6 tot 15). Zegt u nee, dan stuurt het doel alleen het aantal sets per spier. Zonder antwoord: ja.
6. **Wilt u een lichte week aan het eind van een blok?** Advies: niet in deze bouw; later als voorstel bij het blokeinde (zelfde zwaarte, minder sets, met Akkoord). Zonder antwoord: niet nu.
7. **Moet de wizard naar uw ervaring vragen?** Advies: nee. De app heeft uw logs en u bent de enige gebruiker. Zonder antwoord: nee.
8. **De naam van het bergdoel: Sterk voor de berg?** Advies: ja. Het alternatief is Lopen en bergen, zoals het nu heet. Zonder antwoord: Sterk voor de berg.
9. **Het woord voor de keuze bij stap 2: Je trainingen?** Het besluit van 3 december verbiedt indeling en schema. Advies: Je trainingen, en elke keuze heet naar wat u doet. Zonder antwoord: Je trainingen.
10. **Bloklengte kiezen (4, 6 of 8 weken)?** Advies: ja, met 8 als advies zoals nu. Zegt u nee, dan vervalt de helft van stap 4 en blijft het 8. Zonder antwoord: ja.

## 9. Samenvatting

Een eigen pagina met vijf schermen vervangt de drie losse stappen in het blad. Het doel krijgt gymtaal en gaat echt werken: sets per spier, herhalingen en de trainingen zelf, ook bij Vast. Focus wordt Meer, Normaal of Onderhouden per spiergroep, hoogstens drie keer Meer. Dagen en trainingen zijn één keuze. De rekenregel die dit kan bestaat al en wordt aangesloten. De opslag groeit alleen met optionele velden en één nieuwe doelwaarde; oude back-ups blijven lezen zonder vertaalstap. De planner blijft onaangeroerd en verandert alleen na Akkoord. Vier fases: motor, trainingen uit de regel, de pagina, opruimen.

Wat ik niet heb kunnen controleren: `src/storage/migrations.ts` zelf, `forgeWorkout.ts#planExercise` (waar zwaarte en herhalingen in een lopende training vandaan komen), `muscleWeek.ts` en `MuscleWeekSheet.tsx`, de flow Doel afsluiten, of `Meter` een toon aanneemt, en of eigen trainingen een herstart overleven. Die punten staan in de tekst als gok of waarschijnlijk en zijn de eerste leesopdracht van de bouwer.
