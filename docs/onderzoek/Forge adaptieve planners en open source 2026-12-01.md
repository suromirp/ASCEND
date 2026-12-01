# Forge: adaptieve planners en open source

Onderzoek door Scout adaptieve planners, 1 december 2026. Onderwerp G uit `Forge diepteonderzoek plan 2026-12-01.md`, voor I-240 (een generator in `src/engine/` die per dagslot krachtoefeningen kiest, deterministisch, zonder AI, met wissels alleen als voorstel met Akkoord). Er is geen code veranderd en er is geen besluit genomen: dit is achtergrond voor een ontwerp.

Wat al in `docs/onderzoek/` staat, herhaal ik niet: `Echte vervangers bij ruilen in Forge.md` (familie en nuance, afstand binnen een familie, JuggernautAI-advies over ruilen), `RIR en RPE in krachtapps.md`, `Spierindex opzet.md`, `Spierbelasting en beenvermoeidheid.md`, `Uitleg bij oefeningen en open bronnen.md` (licenties van wger, free-exercise-db en Workout Guide). Hier komt alleen bij wat nieuw is of anders bekeken wordt: hoe planners kiezen.

Grenzen die ik heb aangehouden: alleen openbare helppagina's, blogs, whitepapers, patenten en open-source code die ik zelf kon lezen, met de licentie erbij. Geen reverse engineering en geen appdata. Van elke bron staat erbij of ik hem zelf opende. Veel pagina's van Fitbod en Hevy gaven mij een fout (403); wat daarvan hieronder staat komt uit een zoeksamenvatting en is dan als zodanig gemarkeerd en nooit hoger dan [Waarschijnlijk]. Mijn zoekbudget raakte op voor de laatste vragen (GZCLP, nSuns en andere vaste programma's): die zijn niet onderzocht en staan niet in dit verslag als bewering.

Labels: [Zeker] (zelf gelezen in de bron zelf, of meerdere goede bronnen), [Waarschijnlijk] (één bron, of alleen een samenvatting), [Gok] (praktijk, expertmening of eigen afleiding). Licenties zijn een praktische lezing, geen juridisch advies.

## 1. In het kort

1. Geen enkel open-source project dat ik vond kiest oefeningen op basis van een herstelmodel per spier. Het dichtstbijzijnde is een openstaand voorstel in een klein project (een "jim"-repo), waar de formule alleen als wens op papier staat. [Waarschijnlijk]
2. Wat open source wel doet is eenvoudig en overal hetzelfde: een oefening heeft hoofdspieren, hulpspieren en materiaal; een filter houdt over wat past; een rangorde op spieroverlap bepaalt de vervangers. Liftosaur doet dat met punten per spier. [Zeker voor Liftosaur, gelezen in de broncode]
3. Het herstelmodel als percentage per spier (0 tot 100) is vooral een product van Fitbod en een Taiwanees patent. Het getal "tot 7 dagen" is een bedrijfsclaim, geen studieresultaat. [Waarschijnlijk, via samenvatting] De wetenschappelijke onderbouwing van een vaste herstelcurve per spier is zwak; de onderbouwing van wekelijkse sets per spier is veel beter (zie bestaand onderzoek, onderwerp D).
4. Volume per spier met de landmarks MEV, MAV en MRV is expertmening van Mike Israetel (RP Strength), niet het resultaat van een proef. [Zeker dat het zo gepresenteerd wordt, Gok als bewijs]
5. Rotatie is in de openbare uitleg bijna overal "wissel niet vaak". JuggernautAI zegt het letterlijk. Hevy en Alpha Progression laten je handmatig ruilen. Een automatische rotatie met regel heb ik nergens beschreven gevonden. [Waarschijnlijk]
6. Een patent dat het automatisch vervangen van een oefening op basis van spierherstel claimt, vond ik niet. De patenten die ik las claimen algemene workoutgeneratie, een fysiologisch signaal van een sensor, of een gym met cabines. Mijn zoekbereik was beperkt (hoofdstuk 4).

## 2. Open source

### Liftosaur (AGPL-3.0)

Wat het is: een open krachttraining-tracker als PWA. Licentie: AGPL-3.0 ([repo](https://github.com/astashov/liftosaur), README gelezen; de LICENSE-pagina zelf gaf een serverfout). [Zeker]

Wat de README zegt over kiezen: "Exercise substitution based on similar activated muscles" is de enige genoemde functie rond vervangen. Een automatische oefeningkeuze of programmageneratie noemt de README niet; programma's (zoals 5/3/1 en GZCLP) zijn sjablonen die de gebruiker kloont en aanpast, met eigen logica in een scripttaal (Liftoscript). [Zeker]

Wat de code doet (gelezen in [src/models/exercise.ts](https://raw.githubusercontent.com/astashov/liftosaur/master/src/models/exercise.ts), de tekst kwam via een samenvatter terug, dus geen regel voor regel gecontroleerd): [Waarschijnlijk]

- Elke oefening heeft doelspieren (`targetMuscles`), hulpspieren (`synergistMuscles`), lichaamsdelen, soorten en standaarduitrusting.
- De vervanger-score van kandidaat e voor de huidige oefening: voor elke doelspier van e plus 60 als de huidige oefening die ook als doelspier heeft, anders min 30, en plus 20 extra als het een hulpspier van de huidige is. Voor elke doelspier van de huidige oefening die e mist min 30. Voor hulpspieren van e plus 30 bij overeenkomst, anders min 15, en plus 10 extra als het een doelspier van de huidige is. Voor elke hulpspier van de huidige die e mist min 15. Kabel en toestel krijgen min 20.
- Alleen kandidaten met een score boven 0 blijven over, gesorteerd van hoog naar laag; bij een filter op spiergroep komen die met de juiste groep eerst, bij gelijke stand alfabetisch.

In gewone woorden: elke spier die klopt levert punten, elke spier die niet klopt of ontbreekt kost punten, en doelspieren wegen twee keer zo zwaar als hulpspieren. Het is een handgemaakte weging zonder bron of proef erbij. [Zeker dat het zo in de code staat, Gok dat de getallen goed zijn]

Wat dit is voor ASCEND: een nuttig idee (straf een ontbrekende spier, beloon een gedeelde, weeg hoofdspieren zwaarder), maar de code en de getallen neem ik niet over. AGPL-3.0 eist dat een afgeleid werk onder dezelfde licentie en met de broncode beschikbaar wordt, ook bij gebruik over een netwerk; ASCEND is een lokale app en kan dat niet zomaar combineren met een andere licentie. Het idee van een overlapscore valt buiten wat een licentie beschermt (code wel, een algemeen idee niet), maar de getallen en de exacte formule laat ik liggen. Eigen weging, eigen getallen. [Gok, praktische lezing]

Dit past bij wat ASCEND al heeft: `swapScore` in `forgeWorkout.ts` is dezelfde soort score, en `Echte vervangers bij ruilen in Forge.md` legde al vast waarom een puntenscore alleen onvoldoende is (een dip en een dumbbell bench press krijgen hetzelfde). Liftosaur heeft dat probleem ook: geen familie, geen patroon, alleen spieroverlap. [Waarschijnlijk, afgeleid]

### wger (AGPL-3.0-or-later voor code, CC-BY-SA 4.0 voor documentatie, data per oefening)

Licenties: code AGPL-3.0-or-later, documentatie CC-BY-SA-4.0, oefeningdata "Creative Commons (see individual entries)" ([repo](https://github.com/wger-project/wger)). [Zeker]

Datamodel (gelezen in [base.py](https://raw.githubusercontent.com/wger-project/wger/master/wger/exercises/models/base.py)): een oefening heeft een `variation_group`, een UUID waarmee varianten van dezelfde oefening bij elkaar horen, en een eigenschap `base_variations` die de andere leden van die groep geeft. Er is geen volgorde of afstand binnen de groep. Spieren, uitrusting en categorie zijn gekoppeld als id's (hier niet zelf in het model bevestigd; uit `Uitleg bij oefeningen en open bronnen.md` weten we dat er primaire en secundaire spieren zijn). [Zeker voor `variation_group`, Waarschijnlijk voor de rest]

Een routine bestaat uit dagen, slots en slotregels. Een slotregel ([slot_entry.py](https://raw.githubusercontent.com/wger-project/wger/master/wger/manager/models/slot_entry.py)) heeft één vaste oefening, een type (normaal, warming-up, dropset, myo en andere), eenheden en een progressieregel op gewicht, herhalingen, RIR, rust en sets, eventueel afhankelijk van eerdere logs. Er zit geen toeval of rotatie in; de oefening in een slot staat vast tot de gebruiker hem wijzigt. [Zeker]

Een gebruiker vroeg in 2024 om "dynamische workouts" (welke dag je doet, volgens regels); een bijdrager stelde voor dit op herstel te baseren (spiergroepen die een aantal dagen niet zijn getraind) en waarschuwde voor een vicieuze cirkel als slechte prestaties training blokkeren. Het issue staat nog open, zonder uitvoering ([issue 1564](https://www.github.com/wger-project/wger/issues/1564)). [Zeker]

Les voor ASCEND: de slot-gedachte (een dagslot met een rol, de oefening erin is vervangbaar) staat in wger al, de keuze zelf niet. De waarschuwing over een vicieuze cirkel is een goede ontwerpregel: een herstelsignaal mag een oefening naar beneden bijsturen of laten wisselen, maar nooit een training blokkeren. [Gok, eigen afleiding uit het issue]

### free-exercise-db (Unlicense)

Elke oefening is een eigen JSON met `primaryMuscles`, `secondaryMuscles`, `equipment`, `level`, `force` (duwen of trekken), `mechanic` (compound of isolation) en `category`. Het README meldt dat `force`, `mechanic` en `equipment` niet overal gevuld zijn ([repo](https://github.com/yuhonas/free-exercise-db)). Licentie van de repo: Unlicense; de herkomst van beelden en teksten is onduidelijk (al vastgelegd, zie `Uitleg bij oefeningen en open bronnen.md`). Er is geen generator. [Zeker]

Betekenis: de velden `force` en `mechanic` zijn een grove vorm van wat ASCEND een patroon noemt. Alleen als controle op een eigen indeling bruikbaar.

### exercemus/exercises (MIT voor code, per oefening een eigen licentie)

Een samengestelde verzameling uit wger en exercises.json, alleen oefeningen met een vrije licentie. Velden: `primary_muscles`, `secondary_muscles`, `equipment`, `category`, `muscle_groups` (groep naar spieren, voor filters) en `variation_on` (een lijst van oefeningen waarop deze een variant is, bijvoorbeeld de close-grip incline bench press als variant van zowel de close-grip bench press als de incline bench press) ([repo](https://github.com/exercemus/exercises)). Licentie van de code: MIT; elke oefening heeft een eigen licentie met naamsvermelding. [Zeker]

Betekenis: `variation_on` is een rijker model dan wger's vlakke groep, want een variant kan van twee ouders komen (een combinatie van nuances). Dat is hetzelfde idee als familie plus nuance in `Echte vervangers bij ruilen in Forge.md`.

### workout.cool en workout.lol

workout.lol (Vincenius): "a small web application to create workouts based on your available equipment and the muscles you want to train", licentie MIT; de pagina beschrijft het algoritme niet ([repo](https://github.com/Vincenius/workout-lol)). workout.cool (Snouzy, de opvolger): README zegt MIT, een Hacker News-bericht noemt ergens AGPL, en de licentie van de oefeningdata en video's staat er niet bij; ik heb de broncode van de generator niet kunnen lezen ([repo](https://github.com/Snouzy/workout-cool)). De opvolger kwam er omdat videolicenties te duur waren, volgens het README. [Zeker voor wat de pagina's zeggen; de werking van de generator is niet nagegaan]

### De "jim"-repo met een herstelvoorstel

Een klein project heeft een [voorstel (issue 834)](https://github.com/traxon99/jim/issues/834) voor herstel per spier. Het is een ontwerptekst, geen werkend en getoetst systeem, en de licentie van de repo staat niet op de pagina. Wat erin staat, alleen als illustratie van wat ontwikkelaars bedenken: [Gok]

- Alleen werkende sets uit de laatste 7 dagen tellen; warming-ups en cardio niet.
- Elke set telt per spier mee met 1,0 (hoofdspier) of 0,5 (hulpspier); een set met RPE 9 of hoger of tot falen telt 1,25 keer, RPE 6 of lager 0,75 keer.
- De last neemt exponentieel af met een halfwaardetijd van 30 uur voor grote spieren (quadriceps, hamstrings, bil, lats, borst, midden-rug) en 20 uur voor de rest.
- Herstel is 100 maal (1 min de vermoeidheid gedeeld door een capaciteit van 8 gewogen sets), begrensd tussen 0 en 100. Onder 60 heet een spier "herstellend" en wordt hij door de slimme workout overgeslagen tenzij de gebruiker hem toevoegt.

In gewone woorden: elke set maakt de spier vermoeid, die vermoeidheid zakt vanzelf weg, en een spier die te vermoeid is wordt niet gekozen. De getallen (30 uur, 8 sets, 60 procent) zijn de keuzes van één ontwikkelaar zonder bron. Ze zijn bruikbaar als startpunt voor een instelbare standaard, nooit als feit. [Gok]

### Wat open source samen laat zien

- Oefeningen zijn rijen met spieren (hoofd en hulp), uitrusting en een kleine categorie. [Zeker]
- Vervangers zijn meestal spieroverlap plus een uitrustingsfilter, soms een variantgroep (wger, exercemus). [Zeker]
- Rotatie en herstel zitten in geen enkel project dat ik opende als werkende functie. [Waarschijnlijk, mijn zoekbereik was een handvol projecten]
- Een wetenschappelijke onderbouwing van de gewichten in de overlapscore heb ik nergens gevonden. [Waarschijnlijk]

## 3. Commerciële apps: wat ze openbaar zeggen

### Fitbod

Wat ik via een zoeksamenvatting van de helppagina's en de blog zag (de pagina's gaven mij zelf 403; dus niet zelf gelezen) [Waarschijnlijk]:

- Elke spiergroep krijgt een herstelpercentage van 0 tot 100, geschat uit de gelogde sets, herhalingen en last. Volledig herstel duurt volgens het helpcentrum "tot 7 dagen", afhankelijk van intensiteit en individueel herstel; een ander helpartikel noemt zes dagen. Je kunt het percentage handmatig aanpassen ([Muscle Recovery](https://help.fitbod.me/hc/en-us/articles/360006269014-Muscle-Recovery)).
- De keuze van oefeningen zou putten uit "effectiviteitsgegevens van miljoenen gelogde trainingen", gefilterd op je uitrusting, bijgestuurd door je feedback (Recommend More, Less of Exclude) en begrensd door welke spieren hersteld zijn. Een verse spier krijgt voorrang; een vermoeide spier die toch getraind moet worden kan een lichtere of andere oefening krijgen ([How Fitbod Creates Your Workout](https://help.fitbod.me/hc/en-us/articles/360004429814-How-Fitbod-Creates-Your-Workout)).
- Een blog noemt onder 50 procent "grotendeels vermoeid" en 48 tot 72 uur tussen trainingen van dezelfde spier als vuistregel ([blog over spierherstel](https://fitbod.me/blog/muscle-recovery/)). Het helpcentrum zegt dat spierversheid maar één van de factoren is naast structuur, doel en materiaal.
- Doelen van 10 tot 20 sets per spiergroep per week stonden in dezelfde samenvatting. De bron daarvan is niet nagegaan.

Wat het is en niet is: een beschrijving van invoer en uitkomst. Hoe het percentage precies wordt berekend, hoe oefeningen worden gerangschikt en wat "effectiviteit" betekent, staat nergens. De claim over miljoenen trainingen is van het bedrijf zelf en niet onafhankelijk te toetsen. [Zeker dat het niet openbaar is; de rest Waarschijnlijk]

### Hevy (Hevy Trainer)

Volgens de [helppagina](https://help.hevyapp.com/hc/en-us/articles/38385724273047-Hevy-Trainer-Explained-How-It-Builds-Your-Workout-Program) (via zoeksamenvatting, de pagina zelf gaf 403) maakt Hevy Trainer een programma met "een algoritme, niet met AI", uit antwoorden over ervaring, doel, uitrusting, frequentie, duur en eventueel extra aandacht voor spiergroepen. Bij vervangen stelt de app vier alternatieven voor en vraagt of de wijziging blijvend is. [Waarschijnlijk]

Op de [productpagina](https://www.hevyapp.com/features/workout-plan-generator/) zelf gelezen: je kunt oefeningen uitsluiten, blessure-instellingen vervangen riskante bewegingen, je kunt een spiergroep prioriteren, en er zijn grafieken met sets per lichaamsdeel tegen een aanbevolen (groen) bereik. Gewicht gaat omhoog pas als je op alle sets de bovenkant van het herhalingenbereik haalt; een deload komt (als aangezet) na elke zes weken met 40 procent minder gewicht en dezelfde sets en herhalingen. Wat de aanbevolen bereiken zijn en hoe oefeningen worden gerangschikt, staat er niet. [Zeker voor wat de pagina zegt]

Wat hier terugkomt: uitsluiten en blessure-instelling als harde filters, prioriteit per spier, volume per spier tegen een bereik, vaste deloadregel. De zesweekse deload van 40 procent is een productkeuze zonder bron erbij. [Gok]

### JuggernautAI (JTS)

Zelf gelezen op de helppagina's van JTS:

- Je mag alles ruilen, maar kies bij hoofdoefeningen uit de lijst van de app; houd dezelfde oefening het hele blok, want wekelijks wisselen maakt het moeilijker vaardigheid en overbelasting op te bouwen; alleen op reis of zonder uitrusting mag je per week de "dichtstbijzijnde variant" kiezen ([Should I swap exercises?](https://help.jtsstrength.com/en/articles/4-should-i-swap-exercises)). [Zeker]
- De startwaarde van het minimale effectieve volume wordt aangepast aan geslacht, lengte en gewicht; de vragenlijst vraagt naar "sticking points"; voor elke training beantwoord je vragen over slaap, stemming, energie en spierpijn, die het volume of gewicht van die dag aanpassen. De pagina zegt niets over hoe oefeningen worden gekozen ([individualized](https://help.jtsstrength.com/en/articles/3-how-juggernautai-is-individualized-to-you)). [Zeker]

### RP Hypertrophy (Renaissance Periodization, Mike Israetel)

Zelf gelezen: de [volume landmarks-pagina van RP](https://rpstrength.com/blogs/articles/training-volume-landmarks-muscle-growth) definieert MV (onderhoud, ongeveer 6 sets per spier per week), MEV (minimaal effectief volume, de start van een mesocyclus), MAV (het bereik met de beste winst) en MRV (de bovengrens van wat je nog kunt herstellen). In het voorbeeld start je op 12 sets en ga je per week 2 sets omhoog (14, 16, 18, 20), met een deload in de laatste week. De weekaanpassing hangt af van twee scores van 1 tot 4 (spierpijnherstel en prestatie): beide 1 betekent 2 tot 3 sets erbij; 1 of 2 betekent 1 set erbij; een 3 met veel spierpijn betekent gelijk blijven; een prestatiescore van 4 betekent herstelsessie of deload. Een auteur staat niet bij de pagina. [Zeker voor wat er staat]

Dit is expertmening, geen proefresultaat. De RP-site zegt dat de apps "peer-reviewed research" als basis hebben, maar legt op de wetenschapspagina niet uit hoe volumedoelen of oefeningkeuze tot stand komen ([RP science](https://rpstrength.com/pages/science)). De oefeningkeuze in de app is volgens geen enkele bron die ik las gedocumenteerd; een reviewer zei alleen dat de app een voorgesteld weekschema met oefeningen geeft. [Waarschijnlijk]

### JEFIT, Dr. Muscle, Alpha Progression, Strong

Alleen marketing of derdepartijteksten gevonden, via zoeksamenvattingen, nooit zelf geopend: [Waarschijnlijk dat het zo gepresenteerd wordt, Gok als werkelijke werking]

- JEFIT beweert dat zijn AI elke training samenstelt op basis van eerdere prestaties, spierherstel en uitrusting, met een spierkaart (BodyMap) en vier "engines" (kracht, bewegingsbalans, stimulusvolume, NSPI). De vier engines kwamen uit een nieuwsbericht en zijn niet bij JEFIT zelf bevestigd ([JEFIT blog](https://www.jefit.com/blog/best-fitness-apps-tracking-volume-sets-recovery-2026)).
- Dr. Muscle: "23 wetenschappelijk bewezen principes", sets passen zich aan op hoe zwaar elke set voelde; niets over oefeningkeuze of rotatie ([App Store](https://apps.apple.com/ca/app/dr-muscle-ai-personal-trainer/id1073943857)).
- Alpha Progression: een plangenerator kiest oefeningen bij je materiaal; ruilen kan voor vandaag of blijvend; elke oefening heeft een "beoordeling van spieropbouwpotentie" waarvan de berekening niet wordt uitgelegd ([Alpha Progression](https://alphaprogression.com/en)).
- Strong: geen openbare uitleg over kiezen of ruilen gevonden.

## 4. Patenten

Ik opende de Google Patents-pagina's. Bij de meeste was de tekst afgekapt vóór de conclusies, dus de claimtekst kon ik zelden letterlijk lezen. Dat staat steeds bij. Geen juridisch advies, en geen vrijheid-om-te-werken-onderzoek.

- US 11,413,501 B2, "Method and system of planning fitness courses", J MEX Inc, voorrang 2017, verleend 2022, status actief (verwachte afloop 2041, volgens Google een aanname) ([Google Patents](https://patents.google.com/patent/US11413501B2/en)). Het patent beschrijft herstel als percentage dat in 120 uur terugkeert naar 100, lineair: een spiergroep die 10 procent verliest wint na 24 uur ongeveer 2 procent terug (24/120 maal 10). Claim 1 (het enige zelfstandige): een systeem dat een "physiological state signal" van een sensormodule neemt, daaruit "trainable muscle groups" voorstelt en een "item-planning suggestion" van de oefenserie geeft. Tiredness en herstel komen in afhankelijke claim 3. Dit is de dichtstbijzijnde match met een herstelpercentage per spier. [Zeker voor wat ik las; de rest van de conclusies niet gelezen]
- US 9,345,947 B2, "Exercise facility and related computer-generated personal training system and method", Harris en Harris (HAI Logan Gym LLC, nu Kinetic Holding Corp.), voorrang 2012, verleend 2016 ([Google Patents](https://patents.google.com/patent/US9345947B2/en)). Een gym van afgesloten cabines, elk met één oefening; het systeem past het programma van die dag aan "to take into account the fatigue", na een gripkrachttest en reactietest; ingevoerde herhalingen sturen latere sessies. Claim 1 niet gelezen. [Zeker voor de beschrijving; claim onbekend]
- US 9,901,778 B2, "Systems, applications, and methods for exercise workout generation", Fit Intuition LLC, voorrang 2013, verleend 2018, status "verlopen, niet-betaalde vergoedingen" ([Google Patents](https://patents.google.com/patent/US9901778B2/en)). De beschrijving: elke oefening heeft hoofdspier, lijst van hulpspieren, uitrusting en rusttijd; als een samengestelde oefening voor een doelspier niet past, kiest de generator willekeurig één of twee isolatie-oefeningen voor die spier. Over vermoeidheid of herstel zegt de tekst niets. Claim 1 niet gelezen. [Zeker voor de beschrijving]
- US 2014/0212857 A1, "Generating a workout routine", HybridMedia LLC, voorrang 2013, verlaten in 2016 ([Google Patents](https://patents.google.com/patent/US20140212857A1/en)). Claim 1: een eerste invoer met een beschikbaar hulpmiddel ontvangen, een set bewegingen op basis van dat hulpmiddel genereren, en daaruit een routine genereren. Geen vermoeidheid of herstel. [Zeker]
- US 2011/0281249 A1, "Method And System For Creating Personalized Workout Programs", Gain Fitness Inc., voorrang 2010, verlaten ([Google Patents](https://patents.google.com/patent/US20110281249)). Claim 1: invoer van persoonsgegevens, doel en agenda; een aanbevolen schema en lijst van activiteitsgroepen; feedback op die groepen; dan een persoonlijk plan. In de beschrijving: herstel komt als herstelsdagen terug, hoogstens vier zware dagen per week en twee achter elkaar, en latere intensiteit past zich aan op gemelde RPE. [Zeker]
- US 7,063,644 B2, "System and method for preparing workouts for a plurality of individuals…", Activ Trax, voorrang 2002, verleend 2006, verlopen ([Google Patents](https://patents.google.com/patent/US7063644B2/en)). Volgens een zoeksamenvatting kiest het systeem automatisch een oefening voor een spier uit een reeks en een tweede machine; de claimtekst kon ik zelf niet lezen. [Waarschijnlijk]

Conclusie voor ASCEND: het meest relevante patent is US 11,413,501 (herstelpercentage per spier om oefenvoorstellen te sturen), maar het claimt een systeem met een fysiologisch signaal van een sensormodule. Een eigen model zonder zo'n signaal, met een andere afvalvorm en een voorstel met Akkoord, ligt daar naar mijn lezing ver vandaan. Dat is een lezing van mij en geen oordeel. Wil de eigenaar zekerheid, dan hoort er een jurist of octrooigemachtigde naar te kijken voordat een herstelpercentage per spier gaat meesturen met een oefenkeuze. [Gok, geen juridisch advies]

Wat ik niet vond: een patent dat het vervangen van een oefening op basis van een herstelstand claimt. Dat betekent niet dat het niet bestaat; mijn zoekopdrachten waren een handvol Google Patents-zoekvragen.

## 5. Wetenschappelijke literatuur over algoritmische planning

Weinig, en weinig dat een generator als de onze onderbouwt. [Waarschijnlijk, het was een beperkte zoektocht]

- Su, Chiang en Chih (2014), "Ontological Knowledge Engine and Health Screening Data Enabled Ubiquitous Personalized Physical Fitness (UFIT)", Sensors 14(3):4560 ([PMC4003957](https://pmc.ncbi.nlm.nih.gov/articles/PMC4003957)). Gelezen: drie ontologieën (oefening, gebruikersprofiel, gezondheidsscreening), regels van adviseurs in SPIN en vragen in SPARQL, in vier stappen: doelen kiezen uit gezondheidsstatus, oefeningen ophalen die het doel halen, ongeschikte oefeningen eruit filteren op basis van het profiel (beperkingen als harde filters), het plan samenstellen. Test: één vrijwilliger en een vragenlijst bij 25 gebruikers (kleine steekproef, vooral leeftijd 20 tot 30). De auteurs melden dat de plannen consistenter maar minder flexibel zijn dan handmatige plannen. Het gaat om algemene fitness, niet om spiergroei. [Zeker voor wat het is; zwak als bewijs]
- Jones e.a. (2016), "A genetic-based algorithm for personalized resistance training", Biology of Sport ([PubMed 27274104](https://pubmed.ncbi.nlm.nih.gov/27274104/)). Via de samenvatting van de zoekopdracht: het voorspelt winst in kracht of uithouding uit 15 genvarianten. Dat gaat over genetica en soort training, niet over oefeningkeuze, dus niet bruikbaar voor ons. [Waarschijnlijk, alleen samenvatting]
- Overzichten van aanbevelingssystemen voor sport of gezondheid noemen dat oefenaanbevelingen minder aandacht kregen dan voeding en dat ze afhangen van persoonlijke activiteitsgegevens ([arXiv 2007.13058](https://arxiv.org/pdf/2007.13058); het sportoverzicht [arXiv 2312.03785](https://arxiv.org/pdf/2312.03785) kon ik niet lezen, de pdf was onleesbaar). [Waarschijnlijk, alleen via zoeksamenvatting]
- Een masterscriptie van Aalborg University over een aanbevelingssysteem voor krachttraining noemt in de inhoudsopgave "Personalisation through Constraint Satisfaction" en "Automated Exercise Sequence Generation" ([thesis](https://projekter.aau.dk/projekter/files/335100378/THESIS.pdf)); het bestand was te groot om te openen, dus ik kan de methode niet beoordelen. Een scriptie is bovendien geen peer review. [Gok dat het nuttig is; niet gelezen]

Wat ik niet vond: een gecontroleerde studie die laat zien dat een algoritmisch gekozen oefenset betere spiergroei of kracht geeft dan een door een coach gekozen set. Dat is het belangrijkste gat. [Waarschijnlijk]

## 6. Terugkerende mechanismen en wat ervan onderbouwd is

Herstel per spier als percentage. Komt voor bij Fitbod (bedrijfsclaim), het patent van J MEX en het "jim"-voorstel. De curve (7 dagen, 120 uur, halfwaardetijd van 20 tot 30 uur) is overal een keuze van de maker. Het idee zelf (een spier heeft na zware training tijd nodig; twee of meer keer per week per spier is minstens zo goed als één keer) is wel onderbouwd: de meta-analyse van Schoenfeld e.a. 2016 vond dat hoger trainingsfrequentie meer groei gaf en concludeert dat grote spiergroepen minstens twee keer per week getraind moeten worden ([PubMed 27102172](https://pubmed.ncbi.nlm.nih.gov/27102172/), via zoeksamenvatting gelezen; twee latere analyses (PMID 30236847 en 30558493) zien bij gelijk volume weinig verschil, dus het effect is deels volume). Een vaste herstelcurve als percentage is [Gok]; het idee dat twee zware beendagen vlak na elkaar herstel kosten is [Waarschijnlijk]. Wat ASCEND zelf al heeft aan beenvermoeidheid staat in `Spierbelasting en beenvermoeidheid.md`.

Volumedoel per spier per week. Fitbod (10 tot 20 sets, niet nagegaan), Hevy (bereik per lichaamsdeel, niet genoemd), RP (MEV tot MRV), JuggernautAI (startwaarde MEV). De dosis-responsrelatie tussen wekelijkse sets en groei is onderbouwd (zie onderwerp D in het plan en latere rapporten); de landmarks MEV, MAV en MRV zijn expertmening. [Waarschijnlijk voor de richting, Gok voor de getallen per spier]

Slots per patroon. Wger en Liftosaur laten de gebruiker slots vullen, geen van beide kiest het. In `Echte vervangers bij ruilen in Forge.md` staat al een familie-gedachte. Een slot dat een patroon (bijvoorbeeld "knie dominant, unilateraal") vraagt in plaats van een oefening is mijn afleiding; het is geen vaste regel in de bronnen. [Gok]

Rotatie. JuggernautAI adviseert het tegenovergestelde: houd de hoofdoefening vast, wissel alleen bij gebrek aan materiaal. Hevy en Alpha Progression laten handmatig ruilen. De literatuur over variatie staat in onderwerp C (Kassiano 2022 en andere; zie `Echte vervangers bij ruilen in Forge.md`). Automatische rotatie met regel zag ik nergens. [Waarschijnlijk]

Gebruikersvoorkeur en uitsluiting (blacklist). Fitbod met Recommend More, Less, Exclude; Hevy met uitsluiten en blessure-instelling; wger niet. Dit is een gewone ontwerpkeuze met bijna geen onderbouwing nodig (de gebruiker beslist), en de eis is wel dat de regel nooit stil iets weglaat. [Zeker dat het gangbaar is; geen bewijs nodig]

Materiaalfilter. Overal (Fitbod, Hevy, Alpha Progression, workout.lol, Liftosaur). Een gewone eis, geen onderbouwing nodig. [Zeker]

Spieroverlap als vervangerscore. Liftosaur (puntenscore), Fitbod (zelfde spieren plus materiaal, volgens een samenvatting). De gewichten zijn nergens onderbouwd, wel de richting (greep verandert bijspieren, hoek verandert spierdelen, zie bestaand onderzoek). [Waarschijnlijk]

Deload en progressie. Hevy elke zes weken met 40 procent minder gewicht; RP bij MRV of prestatiescore 4. Wat de wetenschap zegt staat in onderwerp F. De getallen van de apps zijn productkeuzes. [Gok]

Gevoel als invoer. RP (pomp en spierpijn), JuggernautAI (slaap, stemming, energie, spierpijn voor de training), Dr. Muscle (hoe zwaar de set voelde). Het is wijdverbreid, maar geen studie liet voor deze vormen zien dat ze het resultaat verbeteren. Zie ook `RIR en RPE in krachtapps.md`. [Waarschijnlijk dat het gangbaar is; Gok dat het werkt]

## 7. Alleen marketing

- "Gepersonaliseerd door AI", "machine intelligence", "23 wetenschappelijk bewezen principes", "vier engines" en "muscle-building score": claims zonder methode, zonder bron en zonder toetsing. [Zeker dat er geen methode bij staat]
- "Miljoenen gelogde trainingen" bij Fitbod: een bedrijfsclaim, niet onafhankelijk na te gaan.
- Een herstelpercentage als getal met één decimaal of een kleur: het getal is een model, geen meting, en geen app laat zien hoe zeker het is.

## 8. Voorstellen voor een deterministisch ontwerp (geen besluit)

Dit zijn ideeën als voorstel voor engine-regels, in lijn met de werkafspraken (voorstel met Akkoord, elk signaal instelbaar, het doel blijft het doel).

1. Eerst harde filters, dan score. Filter op materiaal, tijd, uitsluitingen van de gebruiker en pijn of beperkingen; alles wat overblijft krijgt een score. Zo kan een herstelsignaal nooit een filter omzeilen. Reden: zo doen Hevy (uitsluiten, blessure-instelling), UFIT (beperkingen als harde filters) en Fitbod (materiaalfilter). [Gok, gangbaar ontwerp]
2. Het slot vraagt een rol, geen oefening. Een dagslot noemt een patroon en een doelspier (bijvoorbeeld "knie dominant, unilateraal"). De generator kiest uit oefeningen die dat vervullen. De familie en nuance uit `Echte vervangers bij ruilen in Forge.md` geven de volgorde van vervangers. [Gok]
3. Een tekort per spier in de week als eerste sorteersleutel. Tel gewogen sets per spier (fractioneel tellen, zoals KR-10 al doet) en kies eerst voor de spier die het verst onder zijn instelbare weekdoel zit. Dit is de eenvoudigste vorm van het "volumedoel" dat RP, Hevy en JuggernautAI allemaal gebruiken. Het doel in sets komt uit het onderzoek over volume (onderwerp D), niet uit de landmarks van een enkele auteur. [Waarschijnlijk voor de richting, Gok voor de drempels]
4. Beenvermoeidheid als rem, niet als blokkade. Gebruik de bestaande beenindex om het aantal zware beensets in een slot te beperken of een lichtere familie te kiezen, volgens de les uit het wger-issue (een herstelsignaal dat training blokkeert leidt tot een vicieuze cirkel). Een vaste herstelcurve per spier is in deze bronnen een keuze van de maker; ASCEND heeft al een eigen model (`Betrouwbaarheid beenvermoeidheid-index.md`) en hoeft er geen tweede naast te zetten. [Gok]
5. Rotatie met een rem op wisselen. Houd de hoofdoefening in het slot gelijk binnen een blok, wissel alleen hulpoefeningen, en alleen bij stagnatie, pijn of ontbrekend materiaal; dat past bij JuggernautAI en bij het onderzoek in onderwerp C. De intervallen komen uit dat onderwerp. [Gok voor de regel, Waarschijnlijk voor de richting]
6. Elke keuze krijgt één regel reden, zoals `Echte vervangers bij ruilen in Forge.md` al vraagt ("Zelfde beweging, met dumbbells"; "Je bovenbeen is nog vermoeid, daarom een lichtere variant"). Geen enkele app die ik las legt de reden uit, dus dit is waar ASCEND beter kan. [Gok]
7. Gelijke stand breken met een vaste volgorde, nooit met toeval. De generator moet bij dezelfde invoer dezelfde uitvoer geven. Het patent van Fit Intuition kiest willekeurig; dat past niet bij een deterministische planner die je kunt naspelen. [Gok, eigen eis]
8. Instelbaar met standaard en één zin uitleg: het weekdoel per spier, de drempel waarbij een spier "nog vermoeid" heet, de beenrem, de wisselinterval, uitsluitingen. Zo staat het in de werkafspraken.
9. Neem geen code of getallen over van AGPL-projecten (Liftosaur, wger). Ideeën mogen, formules en gewichten zelf bedenken en onderbouwen met onderwerp D tot F. [Gok, praktische lezing]

## 9. Afsluiting

**Wat het onderzoek zegt.** Open-source projecten kiezen oefeningen nauwelijks automatisch: ze filteren op materiaal en rangschikken vervangers op spieroverlap (Liftosaur met een handgemaakte puntenweging onder AGPL-3.0), groeperen varianten (wger, exercemus) en laten de gebruiker de slots vullen. Een herstelpercentage per spier is een product van Fitbod en een Taiwanees patent (US 11,413,501); de curve is overal een keuze van de maker, bij Fitbod een bedrijfsclaim. Het volumedoel per spier is gangbaar en grotendeels onderbouwd als richting, maar MEV, MAV en MRV zijn expertmening van Israetel. Voor rotatie is het openbare advies: houd de hoofdoefening vast (JuggernautAI). Een patent op het vervangen van een oefening vanwege herstel vond ik niet. Voor algoritmische planning bestaat bijna geen toetsing in studies.

**Wat het betekent voor de app.** Een generator met eerst harde filters (materiaal, tijd, uitsluitingen, pijn), dan een rol per slot, dan een weektekort per spier als sorteersleutel, met beenvermoeidheid als rem en niet als blokkade, rotatie alleen van hulpoefeningen bij stagnatie, pijn of ontbrekend materiaal, een vaste volgorde bij gelijke stand en een korte reden bij elke keuze. Alles instelbaar, elke wissel een voorstel met Akkoord. Geen code of getallen overnemen uit AGPL-projecten; de overlapweging en de drempels zijn eigen keuzes, onderbouwd met de andere onderwerpen van het diepteonderzoek.

**Wat nog onzeker is.** Of een herstelsignaal per spier de generator beter maakt dan een weekdoel plus de bestaande beenindex: geen bron toetst dat. Of een patent (met name US 11,413,501, status actief) in de weg zit voor een herstelmodel; ik heb de volledige claims niet kunnen lezen en dit is geen juridisch oordeel. De werking van Fitbod en Hevy Trainer, omdat hun pagina's mij 403 gaven en ik op zoeksamenvattingen steunde. De gewichten in de Liftosaur-score, omdat de code via een samenvatter kwam. Vaste programma's als GZCLP en nSuns, Boostcamp-programma's en de Juggernaut-methode op papier: niet onderzocht door een opgebruikt zoekbudget. De methode van de Aalborg-scriptie en van het sportoverzicht op arXiv: niet gelezen. Strong: geen openbare uitleg gevonden. Bij pijn of klachten is een arts of fysiotherapeut de plek, geen generator.

## Bronnen

Open source:

- Liftosaur (AGPL-3.0): https://github.com/astashov/liftosaur
- Liftosaur, exercise.ts (gelezen via samenvatter): https://raw.githubusercontent.com/astashov/liftosaur/master/src/models/exercise.ts
- Liftosaur, blog over minder herhaling in programma's (geen rotatiealgoritme): https://liftosaur.com/blog/posts/make-new-liftosaur-programs-less-repetetive
- wger (AGPL-3.0-or-later, CC-BY-SA-4.0, data per oefening): https://github.com/wger-project/wger
- wger, Exercise-model: https://raw.githubusercontent.com/wger-project/wger/master/wger/exercises/models/base.py
- wger, slotregel: https://raw.githubusercontent.com/wger-project/wger/master/wger/manager/models/slot_entry.py
- wger, issue 1564 (dynamische workouts): https://www.github.com/wger-project/wger/issues/1564
- free-exercise-db (Unlicense): https://github.com/yuhonas/free-exercise-db
- exercemus/exercises (MIT, per oefening een eigen licentie): https://github.com/exercemus/exercises
- workout.lol (MIT): https://github.com/Vincenius/workout-lol
- workout.cool (MIT volgens README): https://github.com/Snouzy/workout-cool
- "jim", issue 834 (voorstel, licentie onbekend): https://github.com/traxon99/jim/issues/834

Commerciële apps, openbare uitleg:

- Fitbod, spierherstel (alleen via zoeksamenvatting): https://help.fitbod.me/hc/en-us/articles/360006269014-Muscle-Recovery
- Fitbod, hoe een training wordt gemaakt (alleen via zoeksamenvatting): https://help.fitbod.me/hc/en-us/articles/360004429814-How-Fitbod-Creates-Your-Workout
- Fitbod, blog over spierherstel (alleen via zoeksamenvatting): https://fitbod.me/blog/muscle-recovery/
- Hevy Trainer, uitleg (alleen via zoeksamenvatting): https://help.hevyapp.com/hc/en-us/articles/38385724273047-Hevy-Trainer-Explained-How-It-Builds-Your-Workout-Program
- Hevy, plangenerator (zelf gelezen): https://www.hevyapp.com/features/workout-plan-generator/
- JTS, ruilen: https://help.jtsstrength.com/en/articles/4-should-i-swap-exercises
- JTS, individualisering: https://help.jtsstrength.com/en/articles/3-how-juggernautai-is-individualized-to-you
- RP Strength, volume landmarks: https://rpstrength.com/blogs/articles/training-volume-landmarks-muscle-growth
- RP Strength, wetenschapspagina: https://rpstrength.com/pages/science
- JEFIT, blog (alleen via zoeksamenvatting): https://www.jefit.com/blog/best-fitness-apps-tracking-volume-sets-recovery-2026
- Dr. Muscle, App Store (alleen via zoeksamenvatting): https://apps.apple.com/ca/app/dr-muscle-ai-personal-trainer/id1073943857
- Alpha Progression (alleen via zoeksamenvatting): https://alphaprogression.com/en

Patenten:

- US 11,413,501 B2, J MEX Inc: https://patents.google.com/patent/US11413501B2/en
- US 9,345,947 B2, Harris en Harris: https://patents.google.com/patent/US9345947B2/en
- US 9,901,778 B2, Fit Intuition LLC: https://patents.google.com/patent/US9901778B2/en
- US 2014/0212857 A1, HybridMedia LLC: https://patents.google.com/patent/US20140212857A1/en
- US 2011/0281249 A1, Gain Fitness Inc.: https://patents.google.com/patent/US20110281249
- US 7,063,644 B2, Activ Trax (alleen via zoeksamenvatting): https://patents.google.com/patent/US7063644B2/en

Literatuur:

- Su, Chiang en Chih 2014, UFIT, Sensors: https://pmc.ncbi.nlm.nih.gov/articles/PMC4003957
- Jones e.a. 2016, genetic-based algorithm, Biology of Sport (alleen samenvatting): https://pubmed.ncbi.nlm.nih.gov/27274104/
- Schoenfeld e.a. 2016, frequentie en hypertrofie, Sports Medicine (alleen via zoeksamenvatting; de pagina zelf wilde niet laden): https://pubmed.ncbi.nlm.nih.gov/27102172/
- Gezondheidsaanbevelingssystemen, overzicht (alleen via zoeksamenvatting): https://arxiv.org/pdf/2007.13058
- Sportaanbevelingssystemen, overzicht (pdf niet leesbaar): https://arxiv.org/pdf/2312.03785
- Aalborg University, scriptie (te groot om te openen): https://projekter.aau.dk/projekter/files/335100378/THESIS.pdf

Eigen stukken waarop dit voortbouwt: `Echte vervangers bij ruilen in Forge.md`, `RIR en RPE in krachtapps.md`, `Spierindex opzet.md`, `Spierbelasting en beenvermoeidheid.md`, `Betrouwbaarheid beenvermoeidheid-index.md`, `Uitleg bij oefeningen en open bronnen.md` en `Forge diepteonderzoek plan 2026-12-01.md`.
