# Hartslagankers en hoe ze automatisch kloppen

Kort, voor de eigenaar:

- "Alle cijfers zijn waardeloos" klopt niet. Belasting, beenindex, tempo's, wedstrijdvoorspelling, doelen en Forge hangen niet aan je hartslag. Wat wel aan één getal hangt: je zones, het hartslagdoel op je horloge, de minuten per zone en het oordeel "te hard". Dat ene getal is je drempelhartslag, niet je maximum.
- Je maximale hartslag doet in ASCEND bijna niets zolang er een drempel staat. De melding van Garmin over een bijgesteld maximum verandert in ASCEND dus niets, en dat is voor je zones ook goed zo. ASCEND stelt het maximum nergens zelf bij.
- De echte zwakte is een andere: geen enkel getal draagt zijn herkomst of leeftijd. Je drempel kan drie jaar oud zijn en met de hand getypt, en de app toont hem even stellig als een test van vorige week. Lichaam, Hartslag overschrijft zonder spoor.
- De rusthartslag in dit blok is een dood veld: niemand kan hem invullen, terwijl Tempo bij zone 2 ermee wil rekenen.
- Voorstel, eerste stap: een verloop met herkomst voor drempel en maximum (bron, datum, terug te zetten). Zonder dat is elk "automatisch" een getal dat verandert zonder dat je weet waarom. Daarna pas het maximum uit je eigen logs en de drempel uit gewone lopen.

Datum: 13 december 2026
Door: Scout Drempel en max (onafhankelijk oordeel, na I-326 en I-334)
Status: onderzoek en voorstel. In `src/` is niets veranderd. Er staat geen persoonsgegeven in dit bestand; elk getal in een voorbeeld is nagemaakt (drempel 170, maximum 190, zoals de testdata in `src/engine/fixtures/runLogs.ts`).

Dit is geen medisch advies. Een maximale inspanning is zwaar. Wie pijn op de borst, duizeligheid of een hartslag heeft die zonder reden veel hoger ligt dan gewoon, stopt en gaat naar een arts.

## Hoe ik gewerkt heb en hoe zeker iets is

- Gelezen: de code op `origin/main` van 13 december (de bestanden hieronder, met regel), de werkbriefjes lopen-en-tests en lichaam-en-herstel, de drie onderzoeken over de drempel, de besluiten `2026-10-25-hartslag-op-het-horloge.md` en `2026-11-17-drempel-uit-je-tests.md`, en `docs/backlog.md`.
- "Zeker" is uit de code gelezen. "Afgeleid" is een redenering van mij. "Niet gecontroleerd" staat er waar ik het niet kon nagaan.
- Niet gedaan: geen back-up van de eigenaar gelezen, geen test gedraaid op echte gegevens, de app niet gestart. Wat de app bij hem toont heb ik dus niet gezien.

## 1. Per getal: waar het vandaan komt

Alle drie de hartslaggetallen staan in één veld: `AppSettings.heartRate` met `maxHr`, `lthr` en `restingHr` (`src/storage/databaseSettings.ts` regel 77). Er is geen standaardwaarde. Zonder waarde toont de app alleen het zonenummer.

### Drempelhartslag (LTHR)

In de app (zeker):

- Twee schrijvers. De eerste ben jij: Lichaam, Hartslag, veld Drempel (`src/components/settings/groups/LichaamSheets.tsx` regel 263 tot 268 en 284). Dat overschrijft het getal direct, zonder bron, datum of spoor. Bij het sluiten van het blad gaan je workouts opnieuw naar het horloge.
- De tweede is Akkoord op de kaart Zones bijwerken na een test (`src/components/ZoneUpdateCard.tsx` regel 115 tot 117). Dat antwoord wordt wel bewaard, met oud en nieuw getal en de dag (`settings.zoneAnswers`, `src/models/zoneAnswer.ts`), en is terug te zetten (regel 82).
- De schatting zelf: 98 procent van je gemiddelde hartslag over de laatste 20 minuten van het teststuk, alleen bij 24 tot 40 minuten, zonder gat of stop, met borstband tijdens het teststuk (`src/engine/thresholdEstimate.ts`, grenzen regel 24 tot 54, de rekenregel regel 190 tot 238). Het voorstel neemt het midden van je laatste drie geldige tests binnen 12 maanden (regel 269 tot 282) en komt pas bij 3 slagen verschil (`src/engine/zoneUpdate.ts` regel 34 en 123).
- Grenzen: 100 tot 220, lager dan of gelijk aan je maximum, hoger dan je rusthartslag (`src/engine/inputLimits.ts` regel 45 tot 62).
- Ontbreekt hij: de zones vallen terug op je maximum (`src/engine/heartRateZones.ts` regel 43), en zonder maximum blijft alleen het zonenummer over.
- Wat intervals.icu ervan vindt wordt gelezen maar nooit overgenomen: `lthr` en `max_hr` uit de sportinstellingen voor hardlopen (`src/integrations/intervalsIcu.ts` regel 768 tot 774), bewaard op het toestel met het tijdstip van lezen (`src/storage/watchWorkouts.ts` regel 93 tot 115). Het dient om jouw slagen als percentage naar het horloge te schrijven (`src/engine/watchHeartRate.ts` regel 66 tot 73). Wijkt het meer dan 3 slagen af, dan staat dat als regel onder Hartslag op je horloge (`src/engine/settingsSummary.ts` regel 141 tot 152). Geen melding, geen voorstel.

Drie zwakke plekken die ik vond (zeker, uit de code):

- Het getal veroudert nooit. De tests tellen 12 maanden mee voor een voorstel, maar het opgeslagen getal blijft daarna staan zonder dat de app iets zegt.
- Een voorstel verdwijnt stil als de nieuwe drempel boven je ingevulde maximum zou komen (`zoneUpdate.ts` regel 124). Een te laag maximum in ASCEND blokkeert dus je drempel, zonder zin erbij.
- Bij het inlezen van een back-up vond ik geen toets op de grenzen van dit veld (`src/storage/backupClean.ts` noemt `heartRate` niet). De lezers toetsen wel zelf (`zoneBpm`), dus onzin geeft geen zones, maar het staat dan wel in het veld.

### Maximale hartslag

In de app (zeker):

- Eén schrijver: jij, in hetzelfde blad (`LichaamSheets.tsx` regel 287). Grenzen 120 tot 230.
- De app leidt hem nergens af en neemt hem nergens over. Er is geen regel die hem bijstelt.
- Elk geïmporteerd log draagt wel de hoogste hartslag van die activiteit (`cardioData.maxHeartRate`, `src/models/training.ts` regel 357, uit `max_heartrate` van intervals.icu, `intervalsIcu.ts` regel 299) en, als de reeks gelezen is, de seconden per hartslag (`SessionLog.hrTime`, `src/models/hrTime.ts`). Niemand leest die om een maximum te bepalen.
- Waar hij gebruikt wordt als er een drempel staat: alleen als bovenkant van een stap op intensiteit 4 op het horloge (`watchHeartRate.ts` regel 100; zonder maximum 110 procent van de drempel) en als bovengrens voor de drempel in de invoertoets. Verder nergens.
- Zonder drempel is hij de basis van alle zones (50 tot 60, 60 tot 70, 70 tot 80, 80 tot 95 procent; `heartRateZones.ts` regel 32 tot 37).

### Rusthartslag

- Het veld `restingHr` bestaat, met grenzen 30 tot 110 (`inputLimits.ts` regel 48), maar er is geen invoerveld en geen schrijver. Alleen een oude back-up kan hem vullen (zeker: ik vond hem buiten tests alleen in `heartRateZones.ts`, `inputLimits.ts` en `aerobicTrend.ts`).
- Eén lezer: Tempo bij zone 2 rekent je tempo om naar een vaste hartslag via de hartslagreserve (`src/engine/aerobicTrend.ts` regel 251 tot 253). Zonder rusthartslag rekent hij met 0, dus evenredig. Het onderzoek `Loopgegevens en vooruitgang.md` rekent voor dat dit bij 4 slagen verschil ongeveer 10 in plaats van 15 seconden per km corrigeert. De correctie is dus bij iedereen te klein.
- De rusthartslag per ochtend is iets anders en werkt wel: uit intervals.icu (`restingHR`, 25 tot 150, `intervalsIcu.ts` regel 501) of Health Connect, voor de ochtendkaart, Vroeg ziek zien en Wat speelde er. Die raakt het veld hierboven niet.

### Drempeltempo en kritieke snelheid

- Drempeltempo komt niet uit je hartslag maar uit de tijd van je test: VDOT, 84 tot 88 procent (`src/engine/racePaces.ts` regel 83 en 110 tot 130). Geen eigen opslag, geen invoerveld: elke keer opnieuw uit de logs.
- Kritieke snelheid bestaat niet in de code (zeker: geen treffer in `src/`). Hij staat alleen in `Drempel volgen door de tijd.md` en in I-334.
- `threshold_pace` van intervals.icu wordt niet gelezen.

### De 5 km-tijd als basis

- Bron: logs van de testloop, of de snelste 5 km aaneen uit de reeks van het horloge (`src/engine/bestEffort.ts`), die pas telt na jouw Akkoord. Welke tests tellen beslist één functie: `countedTests` (`src/engine/racePrediction.ts` regel 192), met je antwoorden Telt mee en Telt niet mee.
- Ontbreekt hij: geen tempo's ("Je tempo komt hier te staan zodra je een testloop hebt gedaan"), en de afstandszin op Vandaag valt terug op je laatste rustige lopen.
- Een test die duidelijk trager is dan de vorige wacht op je antwoord; tot dan gelden de oude tempo's. Dit deel is het best beschermde van de vijf.
- Wat ontbreekt: ook hier geen leeftijd. Een test van tien maanden oud stuurt je tempo's zonder dat de app dat zegt.

## 2. Wat aan welk getal hangt, en hoe gevoelig

Rekenvoorbeeld (nagemaakt): bij drempel 170 loopt zone 2 van 138 tot 151. Bij 165 is dat 134 tot 147, bij 160 is het 130 tot 142. Vijf slagen fout in de drempel schuift de bovenkant van zone 2 dus 4 slagen, tien slagen fout schuift hem 9.

Hangt aan de drempelhartslag:

- Zones in slagen op elk scherm (blad Zones, Briefing, Lichaam; `zoneBpm`). Evenredig: 66 tot 101 procent van de fout.
- Hartslagdoel op je horloge en de vaste slagen bij wandelen (`watchWorkout.ts`, `walkHeartRate.ts`). Evenredig, en direct voelbaar: het horloge piept 4 of 9 slagen te vroeg of te laat. Hoog.
- Oordeel bij een rustige loop: rustig, Rond je grens of te hard (`src/engine/easyRunVerdict.ts` regel 105 tot 125, marge advies 3 slagen). Een fout van 5 slagen is groter dan de marge en draait het oordeel om. Hoog.
- Harder dan rustig op de kaart van je horloge (`src/engine/activityFit.ts` regel 92 tot 104, 5 slagen op het gemiddelde). Draait om bij meer dan 5 slagen fout. Hoog.
- Minuten per zone, de zonebalk en de verdeling rustig, middel, hard op Je stand (`src/engine/hrTime.ts` regel 79 tot 90, `src/engine/intensityMinutes.ts` regel 24 tot 40). Hoog: rustige lopen liggen juist rond de grens van zone 2 en 3, dus een paar slagen verschuift veel minuten.
- Weekbudget zonder doel: een minuut in zone 4 of hoger telt dubbel (`src/engine/weekBudget.ts` regel 70 tot 83). Matig: een te lage drempel laat je budget te vroeg vol lijken. Of daar een voorstel aan hangt heb ik niet nagelopen.
- Tempo bij zone 2 (`aerobicTrend.ts`): de zone kiest welke stukken meetellen en legt de hartslag waarnaar wordt omgerekend. De richting van de trend blijft goed, want dezelfde drempel geldt voor de hele reeks. Het getal zelf en het aantal lopen dat meetelt verschuiven. Laag voor de trend, matig voor het getal.
- Loopinzicht, Run in detail en het vergelijken met soortgelijke lopen (`runInsight.ts`, `runDetailView.ts`, `runComparison.ts`): zelfde zone 2. Matig.

Goed om te weten: de zones worden pas bij het lezen toegepast. Een nieuwe drempel herleest dus ook al je oude lopen. Er staat nergens een fout getal vast in je historie.

Hangt aan het maximum:

- Met een drempel: alleen de bovenkant van een harde stap op het horloge. Laag.
- Zonder drempel: alles hierboven, en grover. Bij maximum 190 is zone 2 dan 114 tot 133, tegen 138 tot 151 uit drempel 170. Het weghalen van je drempel is dus een sprong van 18 slagen, veel groter dan welke fout in het maximum ook. Tien slagen fout in het maximum schuift de bovenkant van zone 2 dan 7 slagen.
- Een te laag maximum blokkeert stil een nieuw drempelvoorstel (hoofdstuk 1).

Hangt aan de 5 km-tijd:

- Rustig tempo, drempeltempo en 5 km-tempo, dus de tempodoelen op je horloge, het tempo in de Briefing, het testtempo van de korte test, de voorspelling voor je wedstrijd, Klaar voor je doel en de band waarin een doeltijd mag bewegen. Evenredig: 3 procent fout in de test is ongeveer 3 procent in elk tempo, bij 5:35 per km ongeveer 10 seconden. Een test schommelt zelf 1 tot 3,5 procent.

Hangt aan geen van deze getallen (zeker):

- Belasting en weeklast: minuten maal zwaarte (`src/engine/sessionLoad.ts` regel 42). ASCEND rekent geen TSS of TRIMP uit hartslag.
- De beenindex en alles wat de planner beslist.
- Forge: geen enkele verwijzing naar hartslag of zones in de Forge-code. Een "Forge-hartslag" bestaat niet in de app.
- De signalen uit je ochtenden (ziek, korte nacht, wat speelde er): eigen gemiddelde, eigen meting.

## 3. Wat bedacht is en niet gebouwd

Gebouwd en live:

- Drempel uit je tests, eerlijk en rustig (I-79 stap 1 en 2, besluit 17 november): de poorten, het midden van drie, de marge in het voorstel.
- De korte test (I-79 stap 3, I-91, I-95): alleen tekst, verandert nooit zones.
- Oordeel met marge en Rond je grens (I-328, commit 85de5f5, besluit `2026-12-07-oordeel-met-marge.md`).
- Oudere lopen ophalen (I-327, zelfde commit).
- Hartslag op het horloge in de slagen van ASCEND (besluit 25 oktober).

Wacht:

- I-332, oudere lopen ophalen vindt te weinig lopen. Deels gedaan: commit d1e676c laat de app zeggen hoeveel er gevonden zijn en waarom de rest niet telt. Het punt staat nog open in de Inbox. Of de oorzaak gevonden is kon ik niet controleren; dat vraagt de echte back-up.
- I-334, de drempel leert van gewone lopen (ondergrens uit een stevig stuk, kritieke snelheid, marge die groeit, testloop voorstellen). Niets gebouwd. Wacht op I-332. Het onderzoek ligt er (`Drempel volgen door de tijd.md`, hoofdstuk 4).
- I-326, drempel uit een labtest (verloop, labwaarde met voorrang, eigen factor, LT1 voor de bovenkant van zone 2). Niets gebouwd. Het onderzoek ligt er (`Drempel uit een labtest.md`, hoofdstuk 5). Deel b, c en d wachten op een labwaarde; deel a, het verloop, wacht nergens op.
- Uit `Drempel en submaximale test.md`: stap 4 (praattest voor je rustige grens) en stap 5 (test van 30 minuten). Niet gebouwd, geen backlogpunt gevonden.
- Poorten die het besluit van 17 november bewust oversloeg: warmte, zwaarte 7 of lager, ziek, korte nacht. Een test op een slechte dag telt dus nog voor je drempel.

Wat in geen van de drie onderzoeken staat: het maximum. Het wordt alleen genoemd als iets dat met de jaren zakt. Niemand onderzocht waar het in ASCEND vandaan hoort te komen. Dat gat vult dit document.

## 4. Wat Garmin doet met "bijgesteld"

- Uit de handleiding van Garmin (pagina "Detecting Performance Measurements Automatically", gelezen via het zoekresultaat, niet de pagina zelf): Auto Detection staat standaard aan, het horloge kan je maximale hartslag en je lactaatdrempel tijdens een activiteit vanzelf bepalen, en het stelt het maximum alleen bij als je hartslag hoger komt dan de waarde in je profiel. Bron: [Garmin, fenix 5](https://www8.garmin.com/manuals/webhelp/fenix5/EN-US/GUID-0EDC68E3-D886-48D2-B624-AA634739B421.html) en [Garmin, Forerunner 245](https://www8.garmin.com/manuals/webhelp/forerunner245/EN-US/GUID-F7949BD6-8AC9-4015-8D63-E5F085E55279.html).
- Afgeleid: het gaat dus alleen omhoog, nooit omlaag, en één meetfout kan het te hoog zetten.
- Afgeleid: op een horloge met zones als procent van de drempel (zoals het besluit van 25 oktober beschrijft) verschuift een nieuw maximum de zones op het horloge niet.
- Niet gevonden: hoe lang de hartslag hoger moet zijn, of het horloge pieken wegfiltert, of pols en borstband gelijk tellen, en wat de precieze tekst van de melding betekent.
- Niet gecontroleerd: of het bijgestelde maximum van Garmin in de sportinstellingen van intervals.icu terechtkomt. Het eerdere onderzoek zegt dat Garmin afgeleide getallen niet aan partners doorgeeft. Te zien zonder iets te bouwen: ASCEND leest `max_hr` al; verandert dat getal na zo'n melding niet, dan komt het niet mee.

## 5. Oordeel

- Het uitgangspunt van de opdracht is te zwaar. De getallen die sturen wat je doet (planning, belasting, benen, tempo's) hangen niet aan je hartslagankers. Het stuk dat er wel aan hangt is smal maar zichtbaar: het piepen van je horloge en het oordeel na elke rustige loop.
- Het maximum is het minst belangrijke getal van de drie zolang er een drempel staat. Daar het eerst aan bouwen omdat Garmin er een melding over gaf, is de verkeerde volgorde.
- De drempel zelf wordt goed geschat. Wat ontbreekt is alles eromheen: herkomst, leeftijd, een spoor bij invullen met de hand, en een zin als de app een voorstel inslikt.
- "Automatisch" kan hier alleen betekenen: de app merkt het zelf en komt met een voorstel. Niet: het getal verandert vanzelf. Dat laatste is precies wat Garmin deed en wat de verwarring gaf.

## 6. Voorstel in kleine stappen

Voor elke stap geldt: het getal verandert alleen na Akkoord of doordat je het zelf invult; elke keuze is een instelling met het advies als standaard; de rekenkern is puur en geeft bij dezelfde logs en dezelfde dag hetzelfde antwoord; `planGolden.test.ts` beweegt niet; een nieuwe drempel verandert de vingerafdruk van workouts, dus oud en nieuw vergelijken.

### Stap 1. Herkomst en verloop

- Wat: een lijst naast de logs, alleen toevoegen: per wijziging het veld (drempel of maximum), het getal, de bron in een `source`-veld (zelf, testloop, labtest, horloge, intervals.icu, eigen logs), de dag van de meting en de dag van de wijziging. Lichaam, Hartslag toont onder elk getal één regel: "Uit je testloop van 3 november, zes weken oud." Een getal dat je typt wordt een nieuwe regel; je kiest de bron erbij of laat hem op Zelf. Terugzetten naar de vorige regel met één tik.
- Erbij, klein: de zin als een drempelvoorstel niet kan omdat je maximum lager staat; een toets op de grenzen bij het inlezen van een back-up; de rusthartslag in dit blok krijgt een schrijver of gaat eruit (zie de vraag onderaan).
- Levert op: je weet van elk getal waar het vandaan komt en hoe oud het is. Dit is I-326 deel a, en de grond onder elke volgende stap.
- Risico: opslag en een migratiestap (optioneel en additief, zoals `zoneAnswers`), en de bestaande antwoorden op Zones bijwerken horen als eerste regels in het verloop te komen. Warden en Lookout.

### Stap 2. Wat je bronnen zeggen, naast je eigen getal

- Wat: de waarden die ASCEND al bij intervals.icu leest (drempel en maximum voor hardlopen, met het tijdstip) als regel in het blad: "intervals.icu: drempel 172, maximum 191, gelezen vandaag." Via de adapter, met `source`, niet als leveranciersveld. Nu wordt alleen gelezen als de zones van ASCEND naar het horloge gaan; dat hoort altijd te gebeuren als de koppeling er is.
- Voor het maximum: wijkt de bron 3 slagen of meer af, dan een voorstel "Overnemen" met Akkoord en Liever niet, één keer per getal. Voor de drempel: alleen tonen. De schatting van een horloge zit er per persoon 15 tot 20 slagen naast (`Drempel en submaximale test.md`), dus die mag je eigen test nooit vervangen.
- Instelling "Getallen van je horloge": Tonen en voorstellen (advies), Alleen tonen, Uit.
- Levert op: een melding van je horloge komt als voorstel in ASCEND terecht, mits het getal bij intervals.icu aankomt. Dat laatste is niet gecontroleerd.
- Risico: laag. Geen nieuwe opslag buiten het verloop. Lookout, en Warden omdat het een voorstel is dat een instelling zet.

### Stap 3. Je maximum uit je eigen logs

- Wat: `measuredMaxHr(logs, vandaag)`. Per loop het hoogste getal dat minstens 10 seconden gehaald is, uit de seconden per hartslag die al op het log staan (`hrTime.bins`); een losse piek telt zo niet. Alleen lopen met borstband (`chestStrapSeen`), niet ingekort, van de laatste 24 maanden. De uitkomst is het hoogste getal dat door een tweede loop binnen 3 slagen wordt gesteund. Alle grenzen in één regelbestand; de 10 seconden, 24 maanden en 3 slagen zijn een gok.
- Hoger dan je ingevulde maximum: een voorstel met Akkoord, met de loop erbij waar het uit komt. Lager: geen voorstel, alleen een regel ("Je hoogste in twee jaar was 186, met borstband"). Uit gewone lopen kun je niet bewijzen dat je maximum lager is; je liep gewoon niet voluit.
- Zonder borstband: niets, tenzij je de instelling "Test zonder borstband" op ruime marge hebt staan; dan alleen de regel, nooit een voorstel.
- Levert op: je maximum is een gemeten getal met een loop erbij, en een te laag maximum blokkeert je drempel niet meer. Verder weinig: met een drempel stuurt het maximum bijna niets.
- Risico: laag tot matig. De val is een hartslag die aan je cadans blijft hangen; de eis van een borstband en een tweede loop vangt het meeste, maar dat hoort met echte lopen te worden nagespeeld. Warden en Lookout.

### Stap 4. Je drempel weet hoe oud hij is

- Wat: I-334 deel c. De marge bij je drempel groeit met de maanden en na een stop of ziekte, en krimpt bij een geldige test, volgens `Drempel volgen door de tijd.md` hoofdstuk 4. Je ziet "170, waarschijnlijk tussen 165 en 175". De marge stuurt niets, dus hij mag vanzelf veranderen. Ouder dan 12 maanden zonder geldige test: een amber regel in het blad en op het blad Zones, "Je drempel is ruim een jaar oud."
- Hetzelfde voor je tempo's: de leeftijd van je test staat erbij.
- Levert op: de app zegt zelf wanneer een getal niet meer te vertrouwen is. Dit is het hart van wat je vroeg.
- Risico: matig. Alle getallen van de marge zijn een gok en horen na een half jaar te worden nagekeken. Bouwt op stap 1. Warden en Lookout.

### Stap 5. Een test voorstellen als het nodig is

- Wat: I-334 deel d. Is de marge te breed, kom je terug na een pauze, of zeggen je lopen dat er iets verschoven is, dan één voorstel met Akkoord voor een testloop op de plek van een rustige loop, met de rustregels die er al zijn. Nooit in een wedstrijdweek.
- Erbij: de overgeslagen poorten uit het besluit van 17 november (warmte, zwaarte 7 of lager, ziek, korte nacht), zodat een test op een slechte dag je drempel niet zet.
- Levert op: je hoeft er niet zelf aan te denken. De meting blijft een echte test.
- Risico: hoger. Het raakt de planning. Warden en Lookout, en Pathfinder voor waar het voorstel staat.

### Stap 6. Signalen uit gewone lopen

- Wat: I-334 deel a en b. Een ondergrens voor je drempel uit een stevig stuk van 20 minuten, en een kritieke snelheid uit je snelste stukken als signaal dat je tempo's achterlopen. Zetten nooit een getal; ze voeden alleen stap 5.
- Wacht op I-332: zonder al je echte lopen valt er te weinig te leren. Eerst natellen of er genoeg geldige stukken zijn, voor er iets gebouwd wordt.
- Risico: het hoogst, en het minste bewijs. Warden en Lookout, naspelen met de back-up.

### Stap 7. De labwaarde

- I-326 deel b, c en d, zodra er een labwaarde is: anker met voorrang, eigen factor, en LT1 voor de bovenkant van zone 2. Dat laatste lost de grootste onzekerheid op die geen enkele stap hierboven raakt: de bovenkant van zone 2 is één vast percentage voor iedereen.

### Wat de app laat zien als een getal onzeker is

- Geen drempel, wel een maximum: bij elk zonebereik de zin dat het uit je maximum komt en grover is. Nu staat dat alleen achter de i.
- Een drempel zonder bron of ouder dan een jaar: het getal met zijn marge, de regel over de leeftijd, en na stap 5 het voorstel voor een test.
- Het oordeel na een loop zegt al Rond je grens binnen de marge. Die marge hoort na stap 4 mee te groeien met de leeftijd van je drempel.
- Nooit een leeg scherm en nooit een verborgen getal: de app toont wat hij heeft en zegt hoe zeker het is.

## 7. Wat ik niet weet

- Wat Garmin precies doet bij het bijstellen (duur, filter, pols of band), en of het getal bij intervals.icu aankomt.
- Of bij de eigenaar genoeg lopen de seconden per hartslag en het teken van de borstband dragen om stap 3 iets te laten zeggen. Dat is in de back-up na te tellen.
- Of de oorzaak van I-332 gevonden is.
- Of het weekbudget zonder doel via de minuten per zone een voorstel kan uitlokken.
- Of de hartslag die aan de cadans blijft hangen ook met borstband voorkomt in zijn lopen.
- Alle grenzen in stap 3 en 4 zijn een gok.

## Vraag aan de eigenaar

De rusthartslag in Lichaam, Hartslag: laten vullen uit je ochtenden of weghalen?

- Uit je ochtenden (advies): het midden van je laatste 30 ochtenden, getoond in het blad, zodat Tempo bij zone 2 rekent zoals het bedoeld is. Het getal volgt dan je metingen zonder Akkoord; het stuurt geen zone en geen planning, alleen de omrekening van die ene trend.
- Weghalen: de trend blijft rekenen zoals nu, iets te voorzichtig.
- Zonder antwoord: het advies, als instelling met Uit als tweede keuze.

## Bronnen

- Code op `origin/main`, 13 december 2026: de bestanden en regels in hoofdstuk 1 en 2.
- `docs/onderzoek/Drempel en submaximale test.md`, `docs/onderzoek/Drempel uit een labtest.md`, `docs/onderzoek/Drempel volgen door de tijd.md`, `docs/onderzoek/Loopgegevens en vooruitgang.md`.
- `docs/beslissingen/2026-10-25-hartslag-op-het-horloge.md`, `docs/beslissingen/2026-11-17-drempel-uit-je-tests.md`, `docs/beslissingen/2026-12-07-oordeel-met-marge.md`.
- `docs/backlog.md`: I-326, I-327, I-328, I-332, I-334.
- Garmin, handleiding: [Detecting Performance Measurements Automatically](https://www8.garmin.com/manuals/webhelp/fenix5/EN-US/GUID-0EDC68E3-D886-48D2-B624-AA634739B421.html) en [Detecting Your Heart Rate Automatically](https://www8.garmin.com/manuals/webhelp/forerunner245/EN-US/GUID-F7949BD6-8AC9-4015-8D63-E5F085E55279.html), gelezen via het zoekresultaat op 13 december 2026.
