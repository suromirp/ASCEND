# Test: gevorderde recreatieloper, halve marathon in 12 weken

Naspeling met een nagemaakt profiel, zonder iets te repareren. Profiel: 40 jaar, 10 km in 52:00 (5:12 per km), doel halve marathon over 12 weken in 1:55 (5:27 per km), vier loopdagen en 40 tot 60 km per week gevraagd, heuvelachtig, lange duurloop op zondag, twee krachttrainingen. In week 5 een 10 km wedstrijd (49:30), in week 8 een enkelklacht van drie dagen.

Gemeten met Chromium op telefoonformaat, een eigen klok per dag (3 december 2026 tot en met 21 februari 2027) en alle loggen via de schermen zelf. Alle gegevens zijn nagemaakt.

Zekerheid per punt: [Certain] is gezien en nagelezen in scherm of code, [Likely] is een sterke afleiding, [Guessing] is een gok.

## Top 5 op ernst

### 1. Stuk: een halve-marathonloper krijgt vanaf week 8 geen lange duurloop meer maar een bergtocht met rugzak

[Certain] Vanaf de fase Bergcapaciteit (25 januari) vervangt "Bergtocht" de lange duurloop van zondag: 31 januari 120 minuten, 7 februari 150 minuten, 14 februari 165 minuten met "Rugzak zwaarder". Dat is één week voor de wedstrijd. De weken 8 tot en met 10 hebben maar twee loopsessies en geen enkele lange duurloop. Het advies erbij zegt: "Extra training: Rugzakwandeling, je grootste tekort is lang onderweg zijn voor Marathon".

[Certain] Oorzaak in de code: `PATTERN_SWAPS` in `src/engine/programLayout.ts` maakt `tpl_long_run` tot `tpl_mountain_hike` in de fases Bergcapaciteit, Expeditieklaar en Taper, zolang de instelling `longSundaySession` op de standaard "hike" staat. Wie de instelling op "run" zet, houdt de lange duurloop. Voor een loper die dit niet weet, valt het plan precies in de zwaarste en belangrijkste weken uit elkaar.

Waarom dit bovenaan staat: het raakt het doel zelf. De laatste weken voor een halve marathon zijn de langste duurlopen en de taper, geen rugzakwandeling van drie uur.

### 2. Stuk: het doel heet Marathon en kent geen doeltijd

[Certain] Bij het kiezen van "Halve marathon" in de onboarding krijgt het doel in de app toch de naam "Marathon" (21,1 km). `buildMarathonGoal` in `src/engine/goalMigration.ts` geeft altijd die naam en zet geen `kind`, ook bij de halve. Het eerste-plan-scherm zegt wel "Halve marathon", dus de app spreekt zichzelf tegen.

[Certain] De onboarding vraagt niet naar een doeltijd, een huidig tempo of niveau. Op racedag staat er "Wedstrijd 127 min" en nergens 1:55. Na de onboarding is er ook geen plek om een doeltijd in te stellen. Voor een loper met een tijddoel is dat het belangrijkste getal en het ontbreekt.

[Certain] Het Ascend-scherm noemt "8 weken" naast "7 weken" in de seizoenskop.

### 3. Stuk of verwarrend: het plan past niet bij vier loopdagen en 40 tot 60 km

[Certain] Het plan heeft drie loopdagen en drie krachtdagen, dus niet vier en twee. Een loopdag is 5 tot 10 km, de rustige duurloop is 30 tot 35 minuten voor iemand die 10 km in 52 minuten loopt. Het weekvolume dat uit mijn loggen volgde was 11 tot 28 km per week, ruim onder de 40 tot 60 km die dit profiel noemt. Ik heb de wensen in de onboarding wel opgegeven; de app heeft er niets van laten zien of afgewezen.

[Certain] Zaterdag Heuvelintervallen vlak voor de lange duurloop op zondag. Op 7 januari staat een rustige loop op dezelfde dag als Benen A (zwaar), met de tekst "liefst 6 uur ertussen".

[Likely] Dit is eerder een gevolg van de gekozen planvorm voor een beginner dan voor een gevorderde. De app weet niet dat dit een gevorderde loper is.

### 4. Verwarrend: een slecht gelogde testloop wordt zonder waarschuwing geloofd

[Certain] De testloop van 5 km (17 december en 21 januari) kon ik met 45 minuten loggen. De app telt dat als 7,2 km op 6:15 per km mee, leidt VDOT 30 af en toont "Rustige loop 7:40 tot 8:40 per km". Dat is mijn slechte invoer, maar de app valideert niets: er is wel een knop "Niet laten meetellen", maar geen vraag of 45 minuten voor 5 km klopt.

[Certain] Een 10 km wedstrijd van 5:00 per km (2 januari) herijkt de tempo's niet; er verschijnt alleen "Duurzaam tempo 5:00".

[Certain] Doel toevoegen: "Welke tijd wil je neerzetten?" accepteert "49:30" zonder foutmelding maar slaat niets op. Het doel "10 km wedstrijd" heeft alleen een afstandseis. Het blijft ook "actief" na de datum (gecontroleerd op 7 februari). De invoer van de duur accepteerde "49,5" en rondde af op 50 minuten; "49:30" liet Opslaan uitgeschakeld.

### 5. Verwarrend: pijn en wat blijft staan

[Certain] Het veld "Energie, slaap of pijn invullen" heeft geen pijninvoer. Pijn gaat via het logblad. Daar kan "Ja" zonder plek worden opgeslagen, zonder waarschuwing. Op 21 januari gaf een afgebroken testloop met "Slechter" en pijn zonder plek het advies "Houd het morgen rustig", "Beenindex 2,4 fris", en de dag erna stond toch Benen A (zwaar).

[Certain] "Niet fit?" is alleen ziekte. "Bekijk wat helpt" is alleen rekken.

[Certain] "Eerst nog één vraag over je enkel" blijft meer dan een week staan. Niet-gedaan-kaarten (Lange duurloop 24 januari, Bergtocht 31 januari, 7 en 14 februari) blijven weken in beeld.

## Wat goed werkt en je wilt houden

[Certain] Enkelpijn gelogd (23 januari, plek Enkel): "Pijn aan je enkel. Trainen mag, zolang het morgenochtend niet erger is; de komende 2 weken blijft de opbouw op die plek gelijk. Scherpe pijn of pijn die erger wordt is een reden om te stoppen." Kort, concreet, met een stopregel. Daarbij kwam het advies om de lange duurloop rustig te houden.

[Certain] Een wedstrijd toevoegen geeft een voorstel met Akkoord: de race viel op 2 januari, Benen A schoof van woensdag naar donderdag, de lange duurloop na de race ging van 65 naar 30 minuten, en het hoofddoel (de halve marathon) bleef staan. Dit is precies het gedrag dat het ontwerp belooft.

[Certain] De racedagweek: een taperweek met 45 minuten kracht, een rustige loop van 20 minuten en een rustdag op zaterdag. De kaart "Gisteren liep je je wedstrijd" na de race. Een rustweek in week 4 van elk blok (21 december, 18 januari, 15 februari).

[Certain] Geen console-errors in alle runs. Het startscherm was nooit leeg; alleen bij een koude start staat kort "De klim wordt voorbereid…".

## Tijdlijn per week

Week 1 (3 tot en met 6 december, Basisfase, week 1 van 4): rustige duurloop van 30 minuten (5 km), Bovenlichaam B van 75 minuten, Heuvelintervallen van 35 minuten, lange duurloop van 50 minuten. De eerste dag staat meteen "Weeg je even voor je begint" voor een loopsessie. Eerste loop 5 km op 6:00 per km.

Week 2 (7 tot en met 13 december): maandag rustdag, dan Bovenlichaam A, Benen A (zwaar), rustige duurloop 35 minuten, Bovenlichaam B, Heuvelsprints en afdalen 40 minuten, lange duurloop 55 minuten. Ongeveer 21 km gelopen.

Week 3 (14 tot en met 20 december): "Zwaarste week" van het blok, met op donderdag een testloop van 5 km (45 minuten, zie bevinding 4), vrijdag niets gepland, zaterdag Heuvelintervallen 40 minuten, zondag lange duurloop 60 minuten. Ongeveer 23 km.

Week 4 (21 tot en met 27 december): rustweek. Benen A (zwaar), Bovenlichaam A en B, tempoloop 35 minuten, duurloop met versnellingen 25 minuten, lange duurloop 45 minuten met "D+ ook lager". Ongeveer 11 km, maar dat komt ook door mijn eigen niet-loggen op die dag.

Week 5 (28 december tot en met 3 januari): Opbouw, week 1 van 4. Tempoloop 40 minuten ("Wennen aan drempeltempo"), kracht op dinsdag, woensdag, vrijdag. Op 2 januari de 10 km wedstrijd (49:30, als Verkenning gelogd). De app toonde de racedag als "Wedstrijd 60 minuten". Lange duurloop daarna van 65 naar 30 minuten teruggezet op 3 januari. Voorstel met Akkoord werkte. Ongeveer 22 km.

Week 6 (4 tot en met 10 januari): Bovenlichaam A, Benen A (zwaar) donderdag na een lege woensdag, Bovenlichaam B, Heuvelsprints 43 minuten, lange duurloop 65 minuten. Ongeveer 25 km.

Week 7 (11 tot en met 17 januari): "Zwaarste week" met rustige duurloop 44 minuten, Intervallen 60 minuten, lange duurloop 70 minuten. Dit is de langste duurloop van het hele plan. Ongeveer 28 km.

Week 8 (18 tot en met 24 januari): rustweek, daarna op donderdag de tweede testloop (21 januari, afgebroken met pijn, zie bevinding 5), en op 23 januari de enkelklacht gelogd met plek Enkel. Zaterdag duurloop met versnellingen 27 minuten, zondag lange duurloop 59 minuten. Ongeveer 5 km gelogd. De enkelreactie was goed (zie "Wat goed werkt").

Week 9 (25 tot en met 31 januari): Bergcapaciteit, week 1 van 4. Rustige duurloop 35 minuten, Intervallen 50 minuten, en zondag de Bergtocht van 120 minuten in plaats van de lange duurloop (zie bevinding 1). Ongeveer 14 km.

Week 10 (1 tot en met 7 februari): tempoloop 45 minuten, duurloop met versnellingen 30 minuten, Bergtocht 150 minuten ("Meer hoogtemeters"). Ongeveer 12 km.

Week 11 (8 tot en met 14 februari): tempoloop 50 minuten, duurloop met versnellingen 35 minuten, Bergtocht 165 minuten ("Rugzak zwaarder"), één week voor de race. Ongeveer 15 km.

Week 12 (15 tot en met 21 februari): rustweek en taper. Kracht van 45 minuten, rustige duurloop van 20 minuten, vrijdag Bovenlichaam B, zaterdag rustdag, zondag de race: "Wedstrijd 127 minuten". Ongeveer 24 km gelogd over de week.

De getallen per week zijn mijn eigen invoer. De app berekent ze zelf niet voor je, dus lees ze als schatting; ze bewijzen vooral dat het plan nooit in de buurt van 40 tot 60 km komt.

## Wat ik niet kon testen

[Certain] Tikdoelen onder 44 px en tekst onder 12 px: mijn meting liep wel, maar gaf op Vandaag, Week, Ascend en Lichaam steeds lege lijsten. Ik vertrouw dat resultaat niet als bewijs dat alles in orde is, want de meting kan op die schermen hebben gemist wat er staat. Dit blijft open.

[Certain] Het Stand-scherm (voorspelling na de test en de race) heb ik niet bekeken, dus niet nagegaan of de racevoorspelling klopt met 1:55.

[Certain] Geen koppelingen (Garmin, Strava of andere bronnen): alles is met de hand gelogd. Dus ook niet getest hoe hartslag en hoogtemeters uit een bron het plan veranderen.

[Likely] Kracht loggen gebeurde zonder sets, alleen met Afronden en RPE. De meldingen als "Rustiger instap de eerste week terug?", "Op dinsdag viel je training 5 van 6 keer weg" en "159% zwaarder" komen waarschijnlijk daarvan, niet van de app. Ik meld ze niet als fouten.

[Guessing] Op een paar plekken stonden Bovenlichaam A en B op opeenvolgende dagen na een verschuiving, met een waarschuwing "te dicht op elkaar". Ik kan niet zeggen of de app dat zelf zo plande of dat mijn verplaatsing het veroorzaakte.

[Certain] Mijn eigen keuzes die het plan beïnvloeden: ik koos "Verkenning" voor de 10 km wedstrijd, zes trainingsdagen in de onboarding, en logde kracht zonder sets. Een andere keuze kan het plan anders maken.
