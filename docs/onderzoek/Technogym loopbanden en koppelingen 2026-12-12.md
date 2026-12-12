# Technogym loopbanden en koppelingen

Datum: 2026-12-12. Vraag van de eigenaar: zijn nieuwe sportschool heeft Technogym loopbanden met een min-stand en QR-login. Kan ASCEND daar iets mee, bijvoorbeeld heuvelintervallen klaarzetten en de uitslag terugkrijgen? Niets hiervan is op een toestel geprobeerd. Alles komt uit webpagina's, recensies en documentatie; waar een pagina niet openging staat het erbij.

Evidentieniveaus: **T** = Technogym of partner zelf (productpagina, app-listing, documentatie), **D** = derden (recensies, forums, GitHub), **A** = afgeleid door mij.

## Kort antwoord

1. Een negatieve helling van min 3 procent is bij Technogym alleen bevestigd voor de Skillrun (T, catalogus). Voor de gewone Run en MyRun melden recensies juist geen min-stand (D). Voor Run Personal, Excite Live Run en Artis Run vond ik geen bevestiging. Het modelnummer op de band beslist.
2. Heuvelintervallen met helling en snelheid per stap klaarzetten kan nu al, maar alleen via Technogym zelf: de eigen profielbouwer in Technogym Live, of een TrainingPeaks-workout die de band automatisch uitvoert (T, 2022). Van ASCEND naar de band is er geen route zonder tussenstation.
3. De mywellness-API is een partner-API met sleutel van Technogym, geen open API voor een losse eindgebruiker (T). Past niet bij de regels van ASCEND.
4. Bluetooth FTMS is de interessantste route, maar voor Technogym is niet bevestigd dat de band snelheid en helling van een derde app accepteert. Eén recensie zegt van niet bij de MyRun (D). Alleen uitlezen lijkt wel mogelijk. Dit moet de eigenaar op de band zelf testen.

## 1. Welke lijnen en schermen bestaan

Wat ik kon bevestigen:

- **Skillrun** (2017 aangekondigd): helling min 3 tot 25 procent, snelheid 0,2 tot 30 km/u (T: Technogym-catalogus en Skill Line-brochure, via zoekresultaat; D: T3, 14 december 2017, noemt min 3 tot 25 procent en 30 km/u). Werkt met Apple GymKit (D, T3 2017). Heeft Cardio Fit-workouts met snel/langzaam en bergop/bergaf (D, T3). De Technogym-pagina zelf kon ik niet openen (403).
- **Technogym Run** (nieuwere lijn, ongeveer 2023): snelheid 0,1 tot 15,5 mph (ongeveer 25 km/u), helling 0 tot 15 procent, dus geen min-stand (D: Coachweb recensie; retaillistings noemen dezelfde 0 tot 15). Inlog met NFC of QR-code op de console; inloggen is niet verplicht maar aanbevolen voor geschiedenis (D: Coachweb). Bluetooth en ANT+ voor hartslagbanden (D: Coachweb). TechRadar-recensie noemt QR-login, FTMS/Bluetooth en integratie met TrainingPeaks, Strava en Apple Health, maar de inhoud van die recensie werd afgekapt, dus de details staan niet vast.
- **MyRun** (oudere lijn): helling tot 12 procent, geen negatieve helling, snelheid tot 20 km/u (D: DC Rainmaker, oktober 2023, die zegt letterlijk "There is no negative decline"). Alleen Bluetooth, geen wifi, geen ANT+, één Bluetooth-verbinding tegelijk (D: DC Rainmaker 2023). Gewicht gebruiker tot 140 kg (D, TrainingPeaks-hulppagina via zoekresultaat).
- **Run Personal** (en de Unity-console): één retaillisting zegt topsnelheid 18 km/u, andere zeggen 15,5 mph; helling consequent 0 tot 15 procent, geen bevestigde min-stand (D: retailers en reviews via zoekresultaat; de Architonic-pagina gaf geen specificaties). Onzeker en onderling tegenstrijdig.
- **Excite Live Run** en **Excite+ Run** (oudere commerciële lijn): spec-PDF van Technogym (T) gaf wel afmetingen (loopvlak 1570 x 560 mm, 160 kg), maar de helling stond niet in wat ik kon lezen. Een DC Rainmaker-zin over "geen negatieve helling" gaat over een niet duidelijk benoemd model. Onbekend.
- **Artis Run**: hier vond ik niets over. Onbekend.
- **Run Now**: niets over gevonden. Onbekend.

Schermen (consoles): Technogym Live is de naam van het systeem op het scherm, met een bijbehorende iPad-app (T, App Store). Unity is de oudere console-naam. Excite-lijn heeft eigen consoles (Live 22 inch, 5000/7000/9000 volgens de PDF). Hoe een model precies met welke console gecombineerd wordt, heb ik niet kunnen bevestigen.

**Hoe herken je het model?** Op de band zelf: een typeplaatje of sticker aan het frame (naam en serienummer), en op het scherm onder Instellingen of Info (A, algemene gewoonte; niet door een bron bevestigd). Zoek daar de woorden Skillrun, Run, MyRun of Excite. Vraag er ook één foto van.

Wie bovenstaande leest: een band die "min" kan is waarschijnlijk een Skillrun, maar dat is een afleiding (A). De nieuwe Run heeft het volgens recensies niet. Dat kan een gym ook als Skillrun verkopen onder de naam "luxe loopband".

## 2. Wat de QR-login doet

- De app heet **Technogym** (vroeger Technogym App, nu "Training & Gym", iOS-versie 3.46 in december 2025/2026, T: App Store). Aparte app **Technogym Live** voor iPad (T). Daarnaast bestaat **Mywellness** met QR of Bluetooth-koppeling aan apparatuur (T: App Store-listing).
- Inloggen op de band met QR (scannen met de telefoon) of handmatig met je gegevens (D: universiteitssites Newcastle en Portsmouth, via zoekresultaat). Daarna "bewaart" de app wat je deed en laat je zien waar je de vorige keer bleef (D: dezelfde bronnen).
- Een Technogym-medewerker antwoordt in de App Store dat treadmill- en fietssessies naar Strava komen als je vóór de training op de apparatuur inlogde (T, developer-antwoord in een review).
- Wat er na afloop wordt opgeslagen (afstand, tijd, helling, hartslag): niet door een bron letterlijk bevestigd. De TrainingPeaks-pagina zegt dat voltooide trainingen naar zowel de Technogym-cloud als TrainingPeaks gaan (T, persbericht 10 februari 2022). Details van de velden onbekend.
- Gebruikersreviews van de app melden dat QR-scannen soms een fout geeft en dat Strava-sync niet altijd werkt (D: App Store-reviews, wisselend en niet gedateerd).
- Een recensent van Technogym Live schrijft dat het scherm van de band niet verbindt met de gewone Technogym-app voor telefoon (D: DC Rainmaker 2023). Dit kan inmiddels veranderd zijn.

Wat de band toont na inloggen (programma's van een coach, eigen workouts, Technogym Coach): de App Store beschrijft een door AI gemaakt persoonlijk programma (Technogym Coach), eigen workouts en trainerprogramma's via zorgverlener of sportschool (T). Of dat op de loopband zelf zichtbaar wordt, is niet bevestigd. Zeker is: de Technogym Live-omgeving draait interval-, tijds-, afstands- en hartslagtrainingen, en bij MyRun een eigen profiel van snelheid en helling (T: App Store-listing Technogym Live).

## 3. Welke workouts kun je klaarzetten

Eigen profielbouwer (Technogym Live, MyRun): snelheid en helling per segment, elk segment apart gemaakt, volgens DC Rainmaker "frustrerend" (D, 2023). Je kunt dus heuvelintervallen bouwen, maar traag en op de band of iPad zelf. Of dit op de Run Personal of Skillrun hetzelfde werkt, is niet bevestigd.

**TrainingPeaks** is de enige externe workoutbron die Technogym bevestigt (T, persbericht 2022; TrainingPeaks-hulppagina). Werkwijze: accounts koppelen, dan verschijnt bij een geplande gestructureerde workout een TP-knop naast Quick Start, en de band volgt snelheid en helling per stap. Uitsluitingen volgens de hulppagina (D, via samenvatting van een zoekresultaat, want de pagina gaf 403): geen workouts op RPE, geen percentage van drempelvermogen, geen gemengde afstand-en-tijd blokken. Bouw dus op tijd of tempo met helling. Resultaat gaat terug naar TrainingPeaks. Fase 1 was MyRun en Cycle (februari 2022), fase 2 de hele loopportfolio met Technogym Live (maart 2022).

**Intervals.icu, FIT, ZWO**: niets gevonden dat Technogym die rechtstreeks accepteert. Of Intervals.icu naar TrainingPeaks kan doorsturen, heb ik niet nagegaan (onbekend). ASCEND heeft al een Intervals.icu-koppeling (src/integrations/intervalsIcu.ts), dus dit is de eerste vraag die de moeite loont, maar het zou een TrainingPeaks-account vragen, mogelijk betaald.

**Strava**: Technogym Live kan een buitenrun van Strava of Garmin "naspelen" met de snelheid en helling van die run (T, App Store; D, DC Rainmaker). Dat is interessant: een Strava-route met heuvels wordt dan een band-workout.

**Wat de sportschool moet aanzetten**: niet gevonden. Of de sportschool de Technogym-cloud, Technogym Live-licentie of TrainingPeaks-koppeling op het gym-account moet inschakelen, is onbekend (vraag 2 hieronder).

## 4. Open koppelingen

**Mywellness cloud API** (apidocs.mywellness.com en openplatformdocs.mywellness.com, geopend):

- Doel: gegevens uitwisselen met mywellness-accounts, met expliciete toestemming van de gebruiker (T).
- Twee scenario's: server-naar-server voor software van sportscholen, en eindgebruiker-naar-eindgebruiker met OAuth 2 voor websites van derden (T: apidocs.mywellness.com).
- Toegang: via een Technogym-vertegenwoordiger. Je geeft bedrijfsnaam, e-mail, website, softwarenaam en doel; daarna een testomgeving (T). Een aparte open-platform-handleiding zegt: Technogym levert een API-sleutel en een auth domain per partner, test in enterprise-test.mywellness.com, en Technogym Professional Services moet goedkeuren voor productie (T).
- Eindpunten zichtbaar in de open-platform-handleiding: QR-login van apparatuur, programma's, workouts starten en afsluiten, workoutsessies met resultaten, biometrie (T). De lijst was afgekapt (ik las ongeveer de helft van 200.000 tekens), dus de rest van de lijst is onbekend.
- Kosten en voorwaarden: nergens genoemd.
- Conclusie (A): voor een losse eindgebruiker of een lokale app zonder backend is dit niet te gebruiken. Het vraagt partnerstatus en een geheime sleutel op een server. Dat botst met drie regels van CLAUDE.md tegelijk: geen backend, geen account, geen API-sleutel.

**Aggregators (Terra of andere)**: niet onderzocht en niet gevonden dat Technogym erbij hoort. Onbekend.

**Technogym-app naar andere diensten**: Apple Health en Apple Watch bevestigd (T, App Store). Strava, Garmin, Runkeeper en anderen staan in de listing van de Training Coach-versie genoemd (T, oudere listing), maar de nieuwste listing noemt ze niet. Google Health Connect en Intervals.icu: niet gevonden. Export als FIT of TCX per sessie: niet gevonden, en een recensent klaagt dat de app geen export heeft (D, App Store-review, ongedateerd).

Praktisch: ASCEND leest al Health Connect (src/integrations/healthConnect.ts) en Intervals.icu. Als de Technogym-app een sessie naar Strava of Apple Health schrijft, kan dat pad ASCEND zonder nieuwe code bereiken, mits de telefoon van de eigenaar het toelaat. Dit is een afleiding (A) en moet getest worden.

## 5. Bluetooth FTMS

Wat bekend is:

- De MyRun gebruikt Bluetooth FTMS, naast ander verkeer, en heeft geen wifi of ANT+ (D: DC Rainmaker 2023). Er is maar één Bluetooth-verbinding tegelijk, dus de Technogym-app moet echt dicht zijn voordat een andere app erbij kan (D: DC Rainmaker; vergelijkbaar bij fietsen: Zwift-forum, 2019).
- Zwift ontvangt snelheid, cadans en hartslag van de MyRun maar kan helling en tempo niet aanpassen, ook niet bij gestructureerde workouts. Technogym zou er volgens de recensent voor openstaan via een certificeringstraject dat Zwift niet heeft gebruikt (D: DC Rainmaker 2023). Dit is de sterkste aanwijzing: **uitlezen ja, aansturen zonder certificering waarschijnlijk niet**, voor de MyRun.
- Voor de Run, Skillrun en Excite: geen bron gevonden over FTMS of de Control Point.
- Een algemene waarschuwing van een fitnessapp-verkoper (D, via zoekresultaat): veel loopbanden negeren commando's voor snelheid of helling van apps die niet van het merk zijn, of staan alleen snelheid toe.
- In de FTMS-standaard is de Fitness Machine Control Point optioneel en moet eerst "Request Control" slagen (T: Bluetooth SIG, specificatie FTMS 1.0.1; via zoekresultaat). Een band hoeft het dus niet te hebben.
- Technogym heeft een openbare app BtleKit "om Bluetooth Low-energy protocollen te inspecteren en te testen" (T: App Store), wat laat zien dat er een eigen protocol is, mogelijk naast FTMS. Dat is een afleiding (A); er staat niet dat het open is.

Web Bluetooth in een PWA:

- Voorbeelden bestaan: janposselt/treadmill-monitor en de Decathlon-repo (D, GitHub). De Decathlon-repo is gearchiveerd en leest alleen, en gaat over Domyos-banden, niet Technogym. De treadmill-monitor-repo zou snelheid en helling kunnen sturen (D, samenvatting van een zoekresultaat; ik heb de code niet gelezen).
- Web Bluetooth werkt in Chrome op Android en vraagt HTTPS en een tik van de gebruiker (A, algemeen bekend, niet hier opnieuw nagelezen). Op iPhone werkt het niet in Safari; daar bestaat een app als Bluefy (D, treadmill-monitor). De eigenaar heeft een Android-telefoon met Chrome (CLAUDE.md noemt 412 px als zijn toestel; de Android-app staat in docs/onderzoek/Android-app.md), dus dit zou voor hem werken (A).
- Geen backend, geen account, geen sleutel: past volledig bij CLAUDE.md. Maar gebruik in de sportschool is dan "alleen tijdens de training, met scherm aan".

Wat je nog niet weet: of de band in FTMS-modus een Control Point toont, of die commando's accepteert terwijl een ingelogde Technogym-sessie loopt, en of de band bij een Bluetooth-verbinding vanaf een derde partij de QR-login blokkeert of juist overschrijft. Dit is alleen met een test te beantwoorden.

## 6. Wat dit voor ASCEND betekent, van klein naar groot

**A. Niets bouwen, alleen tekst en instelling (klein).** De bestaande plaats `incline_treadmill` en `tpl_hill_intervals` blijven; in de uitleg bij een heuvelinterval op de loopband kan één zin staan: "Zet op de band de helling en het tempo per interval zelf in, of laad het uit TrainingPeaks." Raakt placeAdvice alleen als tekst. Past bij alle regels. Niet getest op feitelijkheid in de app zelf.

**B. De uitslag overnemen via wat er al is (klein tot middel).** Als de Technogym-app een sessie naar Apple Health, Strava of Health Connect schrijft, kan ASCEND die al via Health Connect of Intervals.icu inlezen. Dan hoeft ASCEND niets nieuws te bouwen, maar het logformulier met "Helling %" (src/components/logForm/LogFormParts.tsx) krijgt een gemiddelde helling alleen als de bron die meegeeft. Vooraf te weten: komt helling mee in die bron? Onbekend. Past: geen backend, geen account, geen sleutel.

**C. Workout als bestand exporteren (middel).** ASCEND maakt van een heuvelinterval een gestructureerde workout (tijd, tempo, helling per stap) die de eigenaar zelf in TrainingPeaks of Intervals.icu plakt of importeert. Past binnen "geen sleutel" als het handmatig is, maar de ASCEND-regel dat de planning deterministisch en lokaal blijft verandert niet. Raakt src/integrations/ (nieuw adapterbestand met een `source`-veld, geen leveranciersnaam), tpl_hill_intervals, en de uitleg. Onbekend of Technogym Intervals.icu-bestanden accepteert; TrainingPeaks is de enige bevestigde bron.

**D. Web Bluetooth uitlezen (middel).** Verbind de telefoon met de band alleen om snelheid, helling, afstand en tijd te lezen, en vul het logformulier automatisch. Past bij CLAUDE.md. Risico: de band staat maar één Bluetooth-verbinding toe, dus de Technogym-app moet dicht, en dan gaat de login of Strava-sync van die sessie verloren (D: DC Rainmaker). Dat moet de eigenaar willen.

**E. Web Bluetooth aansturen (groot).** ASCEND stuurt per interval snelheid en helling via de Control Point. Dit is wat de eigenaar waarschijnlijk wil, het past bij de regels, maar het is **niet bevestigd dat het kan**. Alleen bouwen na een test met een BLE-tool op de echte band. Raakt een nieuwe adapter, de ochtend- en sessiekaart, en een veilige stopknop (een app die helling verandert terwijl iemand loopt vraagt eigen regels: bevestiging, noodstop, tijdsgrens per commando).

**F. Mywellness-API of partnerstatus (groot, past niet).** Vraagt een sleutel, een backend en een Technogym-contract. Niet doen.

Volgorde van advies: eerst nakijken en test (zie hieronder), dan A, dan B of D. E alleen als de test slaagt.

## Wat de eigenaar zelf kan nakijken

1. De modelnaam op de band: sticker of typeplaatje, plus Instellingen of Info op het scherm. Foto sturen. Staat er Skillrun, dan klopt de min 3 procent. Staat er Run, MyRun of Excite, vraag dan of de min-stand er echt is.
2. Op de band zelf: kan de helling onder 0? Kun je in de app of op het scherm een eigen programma met helling per stap maken? Staat er een knop "TP" (TrainingPeaks)?
3. In de Technogym-app: Instellingen, Gekoppelde apps. Staat er Apple Health, Strava, Garmin, TrainingPeaks? Doe na een sessie een Health Connect-controle: komt de loopsessie met helling terug op de telefoon?
4. Met een gratis BLE-app (nRF Connect of Bluefy) naast de band: verschijnt de band als FTMS (service 1826)? Staat er een Fitness Machine Control Point? Kijk eerst zonder te schrijven; doe pas een test met een commando als de band stilstaat en de eigenaar erop staat.

## Twee of drie vragen die het meest opleveren

1. Aan de sportschool: welk exact model en welke console zijn dit, en is "Technogym Live" met TrainingPeaks-koppeling aangezet voor leden? Dit beslist of route TrainingPeaks bestaat.
2. Aan Technogym (digitalsupport@technogym.com, adres uit de App Store-reviews; app@technogym.com ook genoemd): accepteert de band via Bluetooth FTMS snelheids- en hellingscommando's van een andere app (Control Point), en is er een open of certificeringsprogramma voor derden zoals bij Zwift?
3. Aan Technogym of de sportschool: komt een sessie uit de Technogym-app (met helling en hartslag) naar Apple Health, Strava of Health Connect, en in welke velden?

## Wat ik niet kon openen of niet vond

- technogym.com productpagina's voor Run en Skillrun (pagina gaf geen specificaties of 403).
- TrainingPeaks-hulppagina over Technogym (403); ik gebruikte de samenvatting uit het zoekresultaat.
- Het tweede deel van de mywellness open-platform-handleiding en de lijst van workout-eindpunten.
- De spec-PDF van Excite+ Run (binair, onleesbaar).
- Geen bron over Run Now, Artis Run, Terra, Google Health Connect-uitwisseling of FIT/TCX-export.
- Alle FTMS-uitspraken over Technogym zijn van één recensie (MyRun, 2023); alles voor de Run, Skillrun en Excite is afgeleid.

## 7. Hartslagborstband erbij: alles in één log

Extra vraag van de eigenaar. Kan een Bluetooth-borstband (Polar H10, Garmin HRM) de hartslag leveren, zodat tijd, afstand, snelheid en helling van de band, de hartslag van de borstband en de geplande intervallen van ASCEND samenkomen?

**(a) Meerdere verbindingen tegelijk.**
- Polar H10 zendt tegelijk via Bluetooth en ANT+ (T: Polar-handleiding, Getting started; ANT+ vanaf firmware 3.0.35). De instelling "2 Bluetooth devices" staat standaard aan, zodat twee apps of apparaten tegelijk de hartslag lezen, bijvoorbeeld een horloge en gymapparatuur (T: Polar-handleiding, Sensor settings; firmware 2.1.9 of nieuwer). Een ander Polar-antwoord is voorzichtiger en zegt dat het meestal één tegelijk is (T, Polar-support). Een DC Rainmaker-bericht uit 2019 zegt dat de H10 toen nog geen dubbele Bluetooth had (D, historisch). De stand van nu is dus: twee Bluetooth-verbindingen, mits de instelling aanstaat.
- De Polar-handleiding zegt ook: werkt de verbinding met loopbanden of andere gymapparaten niet, zet dan Secure mode uit (T).
- De borstband heeft meestal de standaard hartslagservice (0x180D, Heart Rate Service van de Bluetooth SIG). Dat de H10 die gebruikt is gangbaar (A); voor de Garmin HRM heb ik het niet nagezocht (onbekend).
- Of de Technogym-band zelf als ontvanger van een borstband werkt (Technogym noemt Bluetooth en ANT+ voor hartslagbanden, D: Coachweb over de Run, 2023; Technogym Live ondersteunt een Bluetooth-hartslagband, T: App Store) en dan nog een tweede verbinding laat: niet bevestigd. Is de band de eerste verbinding en de telefoon de tweede, dan heb je bij de H10 precies de twee plekken nodig, en een horloge zou er dan niet meer bij kunnen. Dit is een afleiding (A).

**(b) Web Bluetooth voor hartslag.**
- Web Bluetooth werkt in Chrome op Android (vanaf versie 56), Edge, Opera en Samsung Internet; niet in Safari op iPhone en iPad, ook niet in iOS 18 (D: compatibiliteitsgids, via zoekresultaat). Firefox heeft het niet (D).
- Een hartslagband lezen is het standaardvoorbeeld voor Web Bluetooth (A, algemeen bekend; in deze ronde niet opnieuw nagelezen). Vereist HTTPS en een tik van de gebruiker (A). ASCEND staat op GitHub Pages, dus HTTPS is er.
- iPhone: geen Safari-route. Bluefy is een aparte browser met Web Bluetooth die zich op hartslagbanden richt (D: App Store-listing). Een nieuwere Safari-extensie WebBLE vraagt iOS 26 (D: App Store-listing, niet gecontroleerd). Een ASCEND-PWA zou dan in een andere browser moeten draaien. Voor de eigenaar, met Android, speelt dit niet (A, op grond van docs/onderzoek/Android-app.md).
- Het scherm moet aan blijven en de pagina in beeld, anders stopt de verbinding vaak (A, gangbaar gedrag in browsers; hier niet bevestigd). Een training van 40 minuten vraagt dus een telefoon die voor je ligt of in een houder, met een Wake Lock-aanvraag (A).
- Geen backend, geen account, geen sleutel. Past bij CLAUDE.md.

**(c) Hoe voeg je het samen?** Vier wegen, van eenvoudig naar rijk:

1. **ASCEND neemt zelf de hartslag per seconde op**, via Web Bluetooth, en legt die naast de geplande stappen. Je krijgt hartslag per interval op het moment zelf, zonder een bestand. Band-data (snelheid en helling) staan dan alleen erin als jij ze invult of als de band ze via FTMS aan ASCEND geeft (zie hoofdstuk 5, niet bevestigd). Oplossing: de geplande helling en het geplande tempo gelden als wat er stond, en het werkelijke tempo komt uit de band of blijft handmatig.
2. **Via FTMS**: als de band naast hartslag ook snelheid en helling uitzendt (FTMS Treadmill Data), leest ASCEND alles uit één verbinding. Voor Technogym alleen voor de MyRun in de Zwift-test bevestigd als uitlezen van snelheid, cadans en hartslag (D: DC Rainmaker 2023). Helling in die data: niet bevestigd.
3. **Via Health Connect of de Technogym-app**: de sessie komt achteraf via Apple Health of Strava; helling en hartslag per seconde komen alleen mee als de bron ze meegeeft (onbekend). Voor ASCEND is dit het voordeligste pad zonder nieuwe verbinding, maar zonder live beeld.
4. **Via een FIT-bestand van een horloge**: werkt als er een horloge aan staat dat de borstband en de helling meeneemt (horloge heeft de borstband als sensor, helling kent het alleen als de band die doorgeeft of als je ze met de hand invoert). Een FIT-lezer zit niet in ASCEND (A, zie (d)).

Aanbevolen: begin met weg 1 voor hartslag als je live beeld wilt, en weg 3 voor de rest. Zet weg 2 pas op de lijst na de BLE-test op de band (zie hoofdstuk 5).

**(d) Wat ASCEND al heeft en wat ontbreekt.**
- `src/integrations/healthConnect.ts`: leest workouts, afstand, slaap, rusthartslag, HRV, gewicht en vetpercentage (HEALTH_KINDS in dat bestand), alleen lezen (T: de code zelf, regel 6 zegt "schrijft er nooit iets in"). Er is geen hartslag per seconde en geen helling in die lijst. Daar ontbreekt dus: een lezer voor een hartslagreeks van een sessie.
- `src/integrations/intervalsIcu*.ts`: streams per activiteit met tijd, hartslag, vermogen, snelheid, cadans, positie (T: de testcode in intervalsStreams.test.ts). Helling staat er niet bij in wat ik zag; wel hoogte via positie, wat een afgeleide helling zou geven (A, niet bekeken).
- `src/models/hrTime.ts` en `src/engine/hrTime.ts`: een afgeleide, onveranderlijke "tijd per hartslag" per log, gevuld uit streams (`attachHrTimeFromStreams` in `src/storage/activityDetail.ts`) en gelezen als zonebalk. Dit werkt met elke StreamSet, ook van een eigen opname (A: de functie neemt streams, geen bron). Een eigen opname zou dus alleen een StreamSet met `time` en `heartRate` moeten opleveren; de zonebalk volgt dan vanzelf.
- Ontbreekt: een bron van type "eigen opname" in `src/integrations/types.ts` (DataSourceAdapter, met een `source`-veld, geen leveranciersnaam), een Web Bluetooth-adapter (er is nergens `navigator.bluetooth` in src, gecontroleerd met grep), een koppeling tussen opgenomen seconden en de geplande stappen van het blok (A: workoutStructure bestaat, de koppeling per interval niet gecontroleerd), een instelling voor ja/nee per regel van CLAUDE.md ("elke keuze is instelbaar"), en migratie als de opgeslagen vorm verandert.
- Raakt: logForm (Helling % staat er, hartslag per seconde niet als invoer), tpl_hill_intervals, de zonebalk.

**(e) Privacy en CLAUDE.md.**
- Alles blijft lokaal: een Bluetooth-verbinding gaat van borstband naar telefoon, niets naar een server. Geen backend, geen account, geen sleutel: past (A).
- Hartslagreeks per seconde is gezondheidsdata. Opslaan in IndexedDB past bij de huidige aanpak; de back-up (export als leesbare JSON) wordt dan groter, en de repo blijft publiek zonder echte data (CLAUDE.md: testdata is nagemaakt).
- Historie is append-only: de opname wordt een afgeleide toevoeging aan een SessionLog, zoals `hrTime` en `runDetail`, nooit een herschrijving (CLAUDE.md, historie en logs).
- Elke knop die wacht (verbinden met de band) heeft een tijdsgrens en een zichtbare uitkomst; de app start nooit op een leeg scherm (CLAUDE.md).
- Browserregel: Web Bluetooth vraagt elke keer een keuze van het apparaat (veiligheidsmodel van de browser, A). Geen pairing op de achtergrond; de eigenaar tikt dus bij elke training "Verbind hartslagband".

**Praktische volgorde voor de borstband.**
1. Nu nakijken: in de Polar Beat-app H10, instelling "2 Bluetooth devices" aan, Secure mode uit, firmware 2.1.9 of hoger.
2. Op de band: kan hij een Bluetooth-hartslagband koppelen en welke andere verbinding blijft dan beschikbaar? (vraag voor de sportschool: wordt de band met de borstband of met de Technogym-polsband gebruikt?)
3. Met nRF Connect of Bluefy: zie je de H10 als 0x180D? Dat is een kleine test zonder risico.
4. Daarna pas een klein ASCEND-experiment: alleen live hartslag naast de geplande stap, nog geen band-data.

Niet gevonden of niet geopend in dit hoofdstuk: Garmin HRM-specificaties, Technogym-ondersteuning voor een tweede verbinding naast de borstband, wat Wake Lock en achtergrondverbindingen op de telefoon van de eigenaar doen, en de FIT-inhoud van de Technogym-app (onbekend).
