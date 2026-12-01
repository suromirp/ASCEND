# Forge spierkaart heupscharnier (1 december 2026)

Bijlage bij `Forge diepteonderzoek plan 2026-12-01.md`, onderwerp A2 (heup, hamstring), voor I-240. Het is achtergrond voor een ontwerp, geen besluit. Elk advies hieronder is een voorstel voor een engine-regel. Geen medisch advies: bij pijn of klachten naar een arts of fysiotherapeut.

## Inleiding: de algemene regels die ik vond

Wat de app nu doet: `primary` telt 1, `secondary` 0,5. Dat is grof. Het bewijs ondersteunt een fijnere trap (1, 0,5, 0,25), vooral omdat veel "secondary" spieren in een heupscharnier vooral stilstaand werken (isometrisch) en daardoor weinig groeiprikkel krijgen.

Algemene bevindingen:

- De hamstrings zijn geen eenheid. Ze bestaan uit vier delen: biceps femoris lange kop (BFlh), biceps femoris korte kop (BFsh), semitendinosus (ST) en semimembranosus (SM). Alleen BFlh, ST en SM kruisen de heup en de knie. BFsh kruist alleen de knie. Daardoor groeit elk deel anders per oefening ([H1], [H3], [H4]) [Zeker dat het verschilt, voor de exacte getallen Waarschijnlijk].
- Kniebuigers (leg curl, Nordic) en heupstrekkers (RDL, back extension) trainen de hamstrings op andere plekken. Heupstrekkers geven in het gemeten bewijs meer groei van BFlh dan de Nordic ([H2]). Dat is een voorstel om beide in een hamstringweek te mengen, niet om ze als gelijk te tellen [Waarschijnlijk].
- Een leg curl waarbij de heup gebogen is (zittend) laat de hamstrings in een langere stand werken en geeft meer groei dan liggend ([H1]) [Waarschijnlijk, één goede MRI-studie, 20 mensen, ongetraind].
- Voor de bil is de lengte van de spier minder beslissend dan gedacht: hip thrust (bil kort bovenaan) en squat (bil lang onderin) gaven in negen weken evenveel bilgroei ([H5]) [Waarschijnlijk, één MRI-studie, ongetraind]. Eén andere studie bij goed getrainde vrouwen vond meer bilgroei na squat dan na hip thrust, maar dat rapport is in een latere review als te summier beschreven aangemerkt ([H6]) [Gok].
- EMG zegt hoeveel een spier aanstaat tijdens één set. Het voorspelt groei niet betrouwbaar ([H8]; ook [H5]: hip thrust gaf meer bil-EMG, maar niet meer bilgroei). Ik gebruik EMG hieronder alleen om te zien welke spier meedoet, nooit als bewijs voor meer groei.
- Eén ding ontbreekt vrijwel overal: gemeten groei voor de deelspieren bij deadlift, trap bar, sumo, single leg RDL, frog pump, superman en weighted GHD. Daar staat "geen meting" en is de toekenning anatomisch afgeleid.
- Spierschade: excentrisch werk aan lange spierlengte (Nordic, zware RDL, eerste keer) geeft de meeste spierpijn en krachtverlies; een tweede sessie veel minder (herhaalde-belastingseffect) ([H15], [H1]). Voor deadlift en RDL vond ik geen eigen meting van beenvermoeidheid; `Spierbelasting en beenvermoeidheid.md` behandelt de benen breder.
- Anatomie en kinesiologie (Neumann, Kendall) heb ik niet zelf kunnen raadplegen. Alles wat "anatomisch afgeleid" heet, is mijn eigen afleiding uit de bekende werking van de spieren, zonder verwijzing naar een bladzijde.

Gewichten in dit rapport: 1 is drijver, 0,5 duidelijke helper, 0,25 kleine helper of vooral stilstaand werkend.

## Per oefening

### deadlift (Conventional Deadlift)

- Spieren: glutes 1 (gluteus maximus), hamstrings 0,5 (BFlh, ST, SM), lower_back 0,5 (erector spinae, vooral stilstaand), quadriceps 0,5, hip_adductors 0,25 (adductor magnus helpt de heup strekken), traps 0,25, forearms 0,25, core 0,25, lats 0,25 (houdt de stang dicht).
- Regio: geen meting.
- Lengte: bil en hamstrings werken het zwaarst vlak boven de vloer, een middenstand tot lange stand (heup en knie gebogen). Rug werkt vooral stilstaand.
- Beweging: heupscharnier met veel kniebuiging, sagittaal vlak, bilateraal, axiale belasting ja (zwaar, stang aan de armen), stabiliteitseis laag tot middel, excentrisch weinig (stang kan gedropt worden, vaak geen echte excentrische fase), spierschade laag tot middel maar systemische vermoeidheid groot [Gok].
- Bewijs: anatomisch afgeleid [Gok]. EMG per spier bestaat voor sumo versus conventioneel ([H12]) maar vergelijkt vooral die twee onderling.
- Bronnen: [H12], [H13].
- Afwijking van de app: hamstrings van 1 naar 0,5 (de knie is tijdens de trek gebogen, de hamstrings veranderen weinig van lengte, dus minder prikkel dan bij RDL) [Gok]. lower_back van 1 naar 0,5 voor spiergroei, al blijft de vermoeidheidskost hoog. Traps, forearms, core, lats van 0,5 naar 0,25. hip_adductors 0,25 toegevoegd. Vermoeidheidskost en groeiprikkel zouden in de engine apart moeten kunnen staan.

### romanian-deadlift (Barbell Romanian Deadlift)

- Spieren: hamstrings 1 (BFlh, ST, SM), glutes 1, lower_back 0,5 (stilstaand), hip_adductors 0,25 (adductor magnus), forearms 0,25, traps 0,25.
- Regio: geen meting voor de RDL zelf. Voor heupstrekken op 45 graden (de beweging lijkt erop) is meer groei van BFlh gemeten dan na Nordic ([H2]); zie ook back-extension.
- Lengte: zwaarste punt onderin, hamstrings en bil lang (heup gebogen, knieën vrijwel recht).
- Beweging: heupscharnier, sagittaal, bilateraal, axiale belasting ja, stabiliteitseis laag, excentrisch nadruk matig tot hoog (langzaam zakken), verwachte spierschade en beenvermoeidheid middel tot hoog, vooral de eerste weken [Gok]. Een kleine RCT bij ongetrainden: 7,0 procent hamstringgroei na stiff-leg deadlift, 11,4 procent na Nordic (3D-echo, groot spreidingsbereik) ([H9]).
- Bewijs: EMG (RDL activeert bil en BFlh sterk; bil vergelijkbaar met hip thrust, [H13], [H11]); groei alleen ongetraind, met echo ([H9]). [Waarschijnlijk] dat hamstrings en bil groeien, [Gok] voor hoeveel.
- Bronnen: [H2], [H9], [H11], [H13], [H16].
- Afwijking van de app: forearms en traps van 0,5 naar 0,25. Verder geen: 1 en 1 klopt.

### trap-bar-deadlift (Trap Bar Deadlift)

- Spieren: quadriceps 0,5 tot 1, glutes 1, hamstrings 0,5, lower_back 0,5, traps 0,25, forearms 0,25.
- Regio: geen meting.
- Lengte: zwaarste punt laag, middenstand tot lange stand bil en quadriceps.
- Beweging: meer knie- en minder heupbuiging dan deadlift (rechter romp, stang op heuphoogte, dus kleinere heupkracht en grotere knieën), sagittaal, bilateraal, axiale belasting ja, stabiliteitseis laag, excentrisch weinig, spierschade laag tot middel [Gok].
- Bewijs: anatomisch afgeleid [Gok]. Een vergelijkende biomechanische studie met trapbar heb ik niet gevonden.
- Bronnen: geen directe.
- Afwijking van de app: hamstrings van 1 naar 0,5; quadriceps blijft 1 maar met een kanttekening dat dit ongemeten is (liever 0,5 als de app hem vooral als deadlift telt).

### dumbbell-rdl (Dumbbell Romanian Deadlift)

- Als romanian-deadlift. Verschil: lichtere maximale last (grip en dumbbells), daardoor minder vermoeidheid in de rug; stabiliteitseis laag; forearms 0,25.
- Bewijs, afwijking: zie romanian-deadlift, afwijking alleen forearms naar 0,25. [Waarschijnlijk]

### single-leg-rdl (Single Leg Romanian Deadlift)

- Spieren: hamstrings 1, glutes 1 (maximus), hip_abductors 0,5 (gluteus medius, houdt het bekken recht), lower_back 0,25, core 0,25.
- Regio: geen meting.
- Lengte: onderin hamstrings en bil lang.
- Beweging: heupscharnier, sagittaal met een anti-rotatie eis in het horizontale vlak, unilateraal, axiale belasting licht tot ja (kleine last), stabiliteitseis hoog, excentrisch nadruk matig, spierschade middel maar de maximale last is laag, dus de beenvermoeidheid blijft beperkt [Gok].
- Bewijs: anatomisch afgeleid [Gok]; een EMG of groeistudie voor deze oefening heb ik niet gevonden.
- Bronnen: geen directe; voor de heupstrekking zie [H2], [H9].
- Afwijking van de app: core van 0,5 naar 0,25; hip_abductors 0,5 klopt als stabilisator. Let op: de oefening is evenwichtsbeperkt, dus de last blijft laag en het volume per spier wordt eerder door balans dan door de spier begrensd.

### hip-thrust (Barbell Hip Thrust)

- Spieren: glutes 1 (maximus), hamstrings 0,25, quadriceps 0,25 (knie vrijwel stilstaand), core 0,25, hip_adductors 0,25 (adductor magnus als heupstrekker, geen meting).
- Regio: bil, bij 9 weken training in alle drie de meetplaatsen (boven, midden, onder) ongeveer gelijk aan squat, bij geen verschil tussen de groepen (verschil minder dan 2 cm2 met grote spreiding) ([H5]). Hamstrings en gluteus medius groeiden in beide groepen nauwelijks.
- Lengte: zwaarste punt bovenaan, bil kort. Dat is het tegenovergestelde van RDL en squat, en toch evenveel groei ([H5]); lange stand is voor de bil dus geen voorwaarde.
- Beweging: heupstrekking, sagittaal, bilateraal, axiale belasting ja maar de last gaat over de heupen en niet de ruggengraat, stabiliteitseis laag, excentrisch nadruk laag (korte beweging, weinig rek), spierschade laag, beenvermoeidheid laag [Gok].
- Bewijs: gemeten, MRI, ongetraind, 9 weken ([H5]) [Waarschijnlijk]. EMG: meer bilactiviteit dan squat ([H7], [H5]), maar dat voorspelde de groei niet ([H5], [H8]). Een tegenstrijdige studie bij getrainde vrouwen vond meer bilgroei na squat (9,4 tegen 3,7 procent dikte) ([H6]) [Gok, summiere methode].
- Bronnen: [H5], [H6], [H7], [H8], [H13].
- Afwijking van de app: hamstrings van 0,5 naar 0,25 (kniehoek rond 90 graden, de hamstrings werken vooral stilstaand; ook de MRI toont bijna geen hamstringgroei, [H5]). Quadriceps van 0,5 naar 0,25. Core van 0,5 naar 0,25.

### glute-bridge, dumbbell-glute-bridge, barbell-glute-bridge (de bilbrug)

- Als hip-thrust met deze verschillen: schouders op de vloer in plaats van op een bank, daardoor kleiner bewegingsbereik en bil iets minder lang; zwaarste punt bovenaan.
- Barbell versus hip thrust: bij tien mensen gaf de barbell glute bridge meer EMG in de bovenste en onderste bil dan de hip thrust ([H14]), maar EMG voorspelt groei niet ([H8]) [Gok voor groei].
- Beweging: bilateraal; glute-bridge met lichaamsgewicht kan unilateraal (eenbenig, stabiliteitseis middel). Axiale belasting ja alleen bij de stang; dumbbell: licht. Beenvermoeidheid laag.
- Bewijs: EMG ([H14]), verder afgeleid van hip thrust [Waarschijnlijk].
- Afwijking van de app: hamstrings en core van 0,5 naar 0,25. De app geeft glute-bridge al een lagere wegingsfactor (0,6), wat bij een bodyweight bilbrug klopt.

### dumbbell-frog-pump (Dumbbell Frog Pump)

- Als bilbrug met de voetzolen tegen elkaar en de knieën open: heup naar buiten gedraaid en gebogen. Glutes 1, hip_abductors 0,25, core 0,25, hip_adductors 0,25.
- Regio: geen meting. EMG voor de frog pump heb ik niet gevonden.
- Lengte: zwaarste punt bovenaan, bil kort; bereik klein, veel herhalingen.
- Beweging: heupstrekking met uitwendige rotatie, bilateraal, geen axiale belasting, stabiliteitseis laag, spierschade laag [Gok].
- Bewijs: anatomisch afgeleid [Gok].
- Bronnen: geen directe.
- Afwijking van de app: hip_abductors en core van 0,5 naar 0,25.

### back-extension (Back Extension) en weighted-roman-chair-back-extension

- Spieren: lower_back 0,5 tot 1 (erector spinae, hangt af van hoeveel de rug zelf beweegt), glutes 1, hamstrings 1 als het een heupscharnier is (BFlh voorop, ST, SM), 0,5 bij een rugstrek. Gewicht heupen: gluteus maximus.
- Regio: bij 10 weken heupstrekken op 45 graden groeide BFlh meer dan na Nordic ([H2]); de fMRI-meting liet bij heupstrekken BFlh, ST en SM meer aanstaan dan BFsh ([H3]). Voor bil en rug geen meting.
- Lengte: zwaarste punt onderin (hamstrings en bil lang), met een afnemende last naar boven. Op een 45 graden stoel blijft het bovenste deel beperkt (bijna recht staan).
- Beweging: heupscharnier met mogelijke rugbeweging, sagittaal, bilateraal, axiale belasting licht (de bovenlichaamslast hangt aan de heup), stabiliteitseis laag, excentrisch matig, spierschade laag tot middel, beenvermoeidheid laag [Gok].
- Bewijs: gemeten voor hamstrings ([H2]) [Waarschijnlijk]; EMG: de 45-graden back extension gaf bij 15 getrainde vrouwen de hoogste bil en BF-activatie van drie heup-oefeningen, de erector spinae verschilde niet ([H11]).
- Bronnen: [H2], [H3], [H11].
- Afwijking van de app: hamstrings van 0,5 naar 1 voor een heupscharnier-uitvoering (de enige met gemeten groei van BFlh); lower_back van 1 naar 0,5 als de rug recht blijft. Dit kan een uitvoeringsvlag in de engine worden: scharnier of rugstrek. Het gewogen kopie (weighted-roman-chair-back-extension) telt gelijk.

### weighted-ghd-hip-hinge (Weighted Glute Ham Developer Hip Hinge)

- Een back extension op de GHD met meer bewegingsbereik en gewicht tegen de borst. Als back-extension met deze verschillen: groter bereik, daardoor langer in lange stand; stabiliteitseis laag; meestal lagere last.
- Spieren: hamstrings 1, glutes 1, lower_back 0,5.
- Bewijs: anatomisch afgeleid uit [H2] en [H11], [Waarschijnlijk].
- Afwijking van de app: lower_back wordt secondary 0,5 en blijft zo; geen verandering.

### nordic-curl (Nordic Hamstring Curl)

- Spieren: hamstrings 1 (vooral ST en BFsh, [H3]), glutes 0,25 (heup blijft gestrekt, de bil houdt vast), calves 0,25 (gastrocnemius kruist de knie en helpt), lower_back 0,25.
- Regio: bij 10 weken groeiden ST sterker dan BFlh (BFlh minder dan na heupstrekken, [H2]); bij een tweede studie van 48 mannen was de groei van de Nordic 11 procent voor de hele hamstrings en 5 procent voor BFlh, tegen 18 en 19 procent bij een machine met gebogen heup ([H4]). Dus: de Nordic laat BFlh weinig groeien [Waarschijnlijk]. Daarnaast verlengt de Nordic de vezels van BFlh (23 tot 24 procent na 6 weken in één studie, [H10]).
- Lengte: zwaarste punt als de romp bijna horizontaal is, de hamstrings lang bij de knie en kort tot middel bij de heup. Dit is dus een lange stand over de knie maar niet over de heup, wat de beperkte BFlh-groei kan verklaren ([H4]) [Gok voor het mechanisme].
- Beweging: kniebuiging (excentrisch), sagittaal, bilateraal, axiale belasting nee, stabiliteitseis middel (lichaam gestrekt houden), excentrische nadruk zeer hoog, spierschade en spierpijn hoog bij de eerste sessies: bij 13 getrainde mannen daalde de excentrische hamstringkracht tot dag 3 en de spierpijn piekte op dag 2, na een tweede sessie vier weken later veel minder ([H15]). Plan de eerste weken laag en 48 tot 72 uur rust voor zware beenwerk.
- Bewijs: gemeten, MRI ([H2], [H4]) en echo ([H9]), EMG/fMRI ([H3]). [Zeker] dat het hamstrings traint en dat de groeiverdeling anders is dan bij heupstrekken; [Waarschijnlijk] voor de getallen.
- Bronnen: [H2], [H3], [H4], [H9], [H10], [H15].
- Afwijking van de app: glutes van 0,5 naar 0,25; calves van 0,5 naar 0,25. Vermoeidheidskost hoger dan de leg curl: apart label in de engine.

### lying-leg-curl (Lying Leg Curl)

- Spieren: hamstrings 1, calves 0,25 (gastrocnemius).
- Regio: na 12 weken (twee keer per week, 5 sets van 10 herhalingen op 70 procent van de 1RM) groeide de hele hamstringgroep 9,3 procent: BFlh 6,5, BFsh ongeveer 9, ST 19,3, SM 3,6 procent ([H1]). ST groeit dus het meest, SM en BFlh het minst. Regionaal: BFlh proximaal +8,7 en distaal +5,4 procent, ST proximaal +21,1 en distaal +17,0 ([H1]).
- Lengte: zwaarste punt bij een gebogen knie met een bijna gestrekte heup: hamstrings kort tot middel over de heup, middel over de knie.
- Beweging: kniebuiging, sagittaal, bilateraal, axiale belasting nee, stabiliteitseis laag, excentrisch nadruk laag tot middel, spierschade laag (in een eerste eccentrische test wel groot bij ongetrainden: krachtverlies 24 procent na 24 uur, maar dat was een bewust zware eccentrische opdracht), beenvermoeidheid laag [Zeker voor de richting, Gok voor de gewone training].
- Bewijs: gemeten, MRI, 20 ongetrainde volwassenen, per been vergeleken ([H1]) [Waarschijnlijk].
- Bronnen: [H1].
- Afwijking van de app: calves van 0,5 naar 0,25. Geen verdere.

### seated-leg-curl (Seated Hamstring Curl) en seated-single-leg-curl

- Als lying-leg-curl met dit verschil: de heup is 90 graden gebogen, daardoor staan BFlh, ST en SM lang. Groei na 12 weken: hele hamstrings +14,1 procent (tegen 9,3 liggend), BFlh +14,4 (tegen 6,5), ST +23,6 (tegen 19,3), SM +8,2 (tegen 3,6); BFsh geen verschil (+10 tegen +9) ([H1]). BFlh proximaal +20,8, distaal +10,7 procent ([H1]).
- Lengte: lang over de heup, middel over de knie.
- Beweging: kniebuiging, unilateraal bij seated-single-leg-curl (stabiliteitseis laag, gelijk aan bilateraal), axiale belasting nee, spierschade laag [Gok]; het verschil in spierschade tussen zittend en liggend was in dezelfde studie niet te meten ([H1]).
- Bewijs: gemeten, MRI ([H1]) [Waarschijnlijk].
- Afwijking van de app: calves van 0,5 naar 0,25. Voor kniebuigers wijst het bewijs voor hamstringgroei op zittend boven liggend: een voorstel voor een engine-regel "kies voor de hamstringprikkel liever een zittende leg curl" en als dat niet kan de liggende.

### sumo-deadlift (Sumo Deadlift)

- Spieren: glutes 1, hip_adductors 0,5 (adductor magnus helpt de heup strekken), hamstrings 0,5, quadriceps 0,5 (meer dan conventioneel), lower_back 0,25 (romp rechter), traps 0,25, forearms 0,25, core 0,25.
- Regio: geen meting.
- Lengte: zwaarste punt laag, bil en adductoren middel tot lang.
- Beweging: heupscharnier met brede stand en uitwendige rotatie, frontaal en sagittaal vlak, bilateraal, axiale belasting ja, stabiliteitseis laag, excentrisch weinig, vermoeidheid hoog maar iets lager voor de rug dan conventioneel [Gok].
- Bewijs: EMG bij 13 voetballers: quadriceps (vastus) en tibialis anterior meer actief bij sumo, mediale gastrocnemius meer bij conventioneel ([H12]); een driedimensionale analyse vond geen verschil in heupmoment ([H19]). Over adductoren staat in wat ik zag niets; dat deel is anatomisch afgeleid [Gok].
- Bronnen: [H12], [H19].
- Afwijking van de app: hip_adductors van 1 naar 0,5 (geen enkele bron zet de adductor als drijver van de sumo); hamstrings van 1 naar 0,5; lower_back van 0,5 naar 0,25. Traps, forearms, core van 0,5 naar 0,25.

### glute-ham-raise (Glute Ham Raise)

- Spieren: hamstrings 1 (kniebuiging plus een heupstrekking tijdens het omhoogkomen), glutes 0,5, calves 0,25, lower_back 0,25.
- Regio: geen meting. De GHR lijkt op de Nordic voor de knie, maar de heup werkt anders (op het GHD-toestel is de heup in lange stand en strekt hij mee); of dit de BFlh-groei verbetert is niet gemeten.
- Lengte: zwaarste punt onderin, hamstrings lang over knie en heup. Waarschijnlijk meer dan de Nordic.
- Beweging: kniebuiging plus heupstrekking in een gesloten keten, sagittaal, bilateraal, axiale belasting nee, stabiliteitseis middel, excentrisch nadruk hoog, spierschade hoog, vergelijkbaar met de Nordic [Gok].
- Bewijs: anatomisch afgeleid [Gok]; EMG en groei voor de GHR zelf niet gevonden.
- Bronnen: geen directe; voor de vergelijking met Nordic zie [H2], [H3], [H4].
- Afwijking van de app: lower_back van 0,5 naar 0,25; calves naar 0,25.

### superman (Superman)

- Spieren: lower_back 1 (stilstaand), glutes 0,5, upper_back 0,25 (schouderblad-spieren), hamstrings 0,25.
- Regio: geen meting.
- Lengte: zwaarste punt bovenaan, spieren kort; hoofdzakelijk stilstaande hold.
- Beweging: rug- en heupstrekking, sagittaal, bilateraal, axiale belasting nee, stabiliteitseis laag, excentrisch geen, spierschade en beenvermoeidheid laag [Gok]. De last is het gewicht van armen en benen, dus de groeiprikkel is voor getrainde mensen laag.
- Bewijs: anatomisch afgeleid [Gok]; geen studie gevonden.
- Bronnen: geen.
- Afwijking van de app: glutes van 1 naar 0,5. De weging 0,3 die de app al geeft, past hierbij.

## Bronnen

Per bron: wat ik zelf zag. "Samenvatting" betekent alleen de samenvatting of een samenvattend zoekresultaat; ik heb geen volledige tekst gelezen tenzij vermeld.

- [H1] Maeo S, Huang M, Wu Y, Sakurai H, Kusagawa Y, Sugiyama T, Kanehisa H, Isaka T. Greater Hamstrings Muscle Hypertrophy but Similar Damage Protection after Training at Long versus Short Muscle Lengths. Med Sci Sports Exerc 2021;53(4):825-837 (online 2020). DOI 10.1249/MSS.0000000000002523. Volledige tekst via PMC7969179 gelezen (getallen per spier en hoek).
- [H2] Bourne MN, Duhig SJ, Timmins RG, Williams MD, Opar DA, Al Najjar A, Kerr GK, Shield AJ. Impact of the Nordic hamstring and hip extension exercises on hamstring architecture and morphology: implications for injury prevention. Br J Sports Med 2017;51(5):469-477. DOI 10.1136/bjsports-2016-096130. Alleen samenvatting en secundaire samenvattingen gezien; de volledige tekst en de per-spier percentages niet. Een secundair zoekresultaat meldde ook meer SM- en BFsh-effecten (niet geverifieerd, niet gebruikt).
- [H3] Bourne MN, Williams MD, Opar DA, Al Najjar A, Kerr GK, Shield AJ. Impact of exercise selection on hamstring muscle activation. Br J Sports Med 2017;51(13):1021-1028. DOI 10.1136/bjsports-2015-095739. Alleen samenvatting en secundaire samenvattingen gezien. Auteurslijst volgens mijn geheugen, niet geverifieerd.
- [H4] Maeo S e.a. Hamstrings Hypertrophy Is Specific to the Training Exercise: Nordic Hamstring versus Lengthened State Eccentric Training. Med Sci Sports Exerc 2024;56(10):1893-1905. DOI 10.1249/MSS.0000000000003490. Alleen samenvatting (via zoekresultaat); de volledige tekst staat open op PMC en White Rose, niet zelf gelezen.
- [H5] Plotkin DL, Rodas MA, Vigotsky AD e.a. Hip thrust and back squat training elicit similar gluteus muscle hypertrophy and transfer similarly to the deadlift. Front Physiol 2023;14:1279170. DOI 10.3389/fphys.2023.1279170. Volledige tekst via PMC10593473 gelezen (op 5 kB na); er staat een latere correctie bij het artikel die ik niet heb gelezen.
- [H6] Barbalho M e.a. Back Squat vs. Hip Thrust Resistance-training Programs in Well-trained Women. Int J Sports Med 2020;41(5):306-310. DOI 10.1055/a-1082-1126. Alleen samenvatting via zoekresultaat; de website van de uitgever was niet leesbaar. Volledige auteurslijst niet geverifieerd. De kritiek op de methode is overgenomen uit een review uit 2025 (Krause Neto e.a., Front Physiol, DOI 10.3389/fphys.2025.1542334), die ik alleen als zoekresultaat zag.
- [H7] Contreras B, Vigotsky AD, Schoenfeld BJ, Beardsley C, Cronin J. A Comparison of Gluteus Maximus, Biceps Femoris, and Vastus Lateralis Electromyographic Activity in the Back Squat and Barbell Hip Thrust Exercises. J Appl Biomech 2015;31(6):452-458. DOI 10.1123/jab.2014-0301. Titel en tijdschrift geverifieerd; auteurs en bladzijden uit geheugen, niet geverifieerd; alleen samenvatting.
- [H8] Vigotsky AD, Halperin I, Lehman GJ, Trajano GS, Vieira TM. Interpreting Signal Amplitudes in Surface Electromyography Studies in Sport and Rehabilitation Sciences. Front Physiol 2017;8:985 (verschenen januari 2018). DOI 10.3389/fphys.2017.00985. Open toegang, alleen samenvatting en zoekresultaat gezien.
- [H9] Morin T e.a. Minimal Role of Hamstring Hypertrophy in Strength Transfer Between Nordic Hamstring and Stiff-Leg Deadlift... J Strength Cond Res 2025. DOI 10.1519/jsc.0000000000005159 (voorloper als preprint: DOI 10.1101/2024.12.17.24319207). Titel afgekapt in de bron, alleen samenvatting; DOI uit Crossref, de inhoud niet verder gecontroleerd.
- [H10] Presland JD, Timmins RG, Bourne MN, Williams MD, Opar DA. The effect of Nordic hamstring exercise training volume on biceps femoris long head architectural adaptation. Scand J Med Sci Sports 2018;28(7):1775-1783. DOI 10.1111/sms.13085. Alleen samenvatting (via zoekresultaat); het is een architectuurstudie, geen MRI-volume.
- [H11] Andersen V, Pedersen H, Fimland MS, Shaw M, Solstad TEJ, Stien N, Cumming KT, Saeterbakken AH. Comparison of Muscle Activity in Three Single-Joint, Hip Extension Exercises in Resistance-Trained Women. J Sports Sci Med 2021;20(2):181-187. DOI 10.52082/jssm.2021.181. Samenvatting via PMC8057707 gezien.
- [H12] Escamilla RF, Francisco AC, Kayes AV, Speer KP, Moorman CT. An electromyographic analysis of sumo and conventional style deadlifts. Med Sci Sports Exerc 2002;34(4):682-688. DOI 10.1097/00005768-200204000-00019. Alleen samenvatting.
- [H13] Delgado J e.a. Comparison Between Back Squat, Romanian Deadlift, and Barbell Hip Thrust for Leg and Hip Muscle Activities During Hip Extension. J Strength Cond Res 2019. DOI 10.1519/jsc.0000000000003290. Titel en DOI uit Crossref; resultaat alleen uit een zoeksamenvatting.
- [H14] Kennedy D e.a. Electromyographic differences of the gluteus maximus, gluteus medius, biceps femoris, and vastus lateralis between the barbell hip thrust and barbell glute bridge. Sports Biomech 2022. DOI 10.1080/14763141.2022.2074875. Alleen samenvatting.
- [H15] Coratella G e.a. Studie naar de eerste en tweede Nordic-sessie (krachtverlies en spierpijn), 13 getrainde mannen. Int J Sports Med 2025;46(10):759-767. DOI 10.1055/a-2595-3622 (uit de webadres). Titel en auteurs niet kunnen controleren omdat de uitgeverspagina geblokkeerd was; alleen de samenvatting uit een zoekresultaat.
- [H16] Ono T, Higashihara A, Fukubayashi T. Hamstring functions during hip-extension exercise assessed with electromyography and magnetic resonance imaging. Res Sports Med 2011;19(1):42-52. Geen DOI gevonden. Alleen secundaire samenvattingen gezien.
- [H19] Escamilla RF, Francisco AC, Fleisig GS, Barrentine SW, Welch CM, Kayes AV, Speer KP, Andrews JR. A three-dimensional biomechanical analysis of sumo and conventional style deadlifts. Med Sci Sports Exerc 2000;32(7):1265-1275. Alleen samenvatting; auteurslijst na de eerste auteur uit geheugen, niet geverifieerd.

Ook gezien maar niet gebruikt voor beweringen: Collazo García e.a. (J Strength Cond Res 2020, DOI 10.1519/jsc.0000000000002859, hip thrust varianten EMG), Messer e.a. (J Orthop Sports Phys Ther 2018, DOI 10.2519/jospt.2018.7748, fMRI heupstrekken tegen Nordic bij vrouwen), McCurdy e.a. (J Strength Cond Res 2018, DOI 10.1519/jsc.0000000000001893).

## Niet gevonden of twijfelachtig

- Kubo: ik vond geen Kubo-studie over een heupscharnier die ik kon verifiëren. Niet gebruikt.
- Gemeten groei voor deadlift, trap bar, sumo, single leg RDL, frog pump, superman, GHR en weighted GHD: niet gevonden. Alleen de MRI-studies voor leg curls, Nordic, heupstrekken op 45 graden en hip thrust zijn echte groeimetingen.
- Een directe MRI-studie van RDL of stiff-leg deadlift: niet gevonden. Alleen de kleine echo-RCT ([H9]) en een voorlopig rapport over bilgroei met stiff-leg deadlift en hip thrust (Research Square, preprint, één meetplaats): niet gebruikt.
- Bourne 2017 per-spier percentages en de beweringen over SM en BFsh uit secundaire samenvattingen: niet geverifieerd.
- Barbalho 2020 (squat boven hip thrust): tegenstrijdig met Plotkin; de samenvatting vermeldt geen meetmethode die ik kon controleren. Daarom [Gok].
- Presland 2018 en anderen meten vezellengte, niet spiervolume: gebruik niet als bewijs voor "meer groei".
- Neumann en Kendall: boeken die ik niet heb kunnen raadplegen; de anatomische afleidingen (bijvoorbeeld adductor magnus als heupstrekker, gastrocnemius als knie-buiger) zijn algemene anatomie zonder paginaverwijzing.
- Een proefschrift (Clayton, QUT, over RDL-varianten met fMRI en EMG) bestaat volgens de catalogus, maar de tekst was niet toegankelijk (403).
- Frog pump EMG: niet gevonden.
- Vermoeidheid en spierschade van deadlift, RDL, sumo en hip thrust: geen directe meting gevonden; de classificaties "laag, middel, hoog" zijn anatomische en praktische afleidingen [Gok].
- Regionale groei van de bil (boven, midden, onder) per oefening: alleen de vergelijking hip thrust tegen squat ([H5]) gevonden, zonder verschil.
- PubMed en Thieme waren voor de bot geblokkeerd; sommige citaten (auteurs, bladzijden) komen daardoor uit zoeksamenvattingen en Crossref.

## Samenvatting in drie delen

Wat het onderzoek zegt: de hamstrings groeien per deel anders per oefening. Zittend leg curl geeft meer groei dan liggend, heupstrekken meer BFlh-groei dan de Nordic, en de Nordic vooral ST. Voor de bil geeft hip thrust evenveel groei als squat. EMG voorspelt groei niet.

Wat het betekent voor de app: splits de toekenning in 1, 0,5 en 0,25; verlaag stilstaande helpers (hamstrings bij hip thrust en bilbrug, core, traps, forearms, calves, adductoren bij sumo) naar 0,25 of 0,5; zet de hamstrings bij heupscharnier-back-extension op 1; hou vermoeidheidskost los van groeiprikkel; kies bij kniebuigers voor zittend boven liggend. Alles als voorstel voor een engine-regel, niet als besluit.

Wat nog onzeker is: bijna alle gemeten groeistudies zijn klein (20 tot 48 mensen), met ongetrainden, en 9 tot 12 weken. Voor deadlift, trap bar, sumo, single leg RDL, GHR, frog pump en superman is er geen groeimeting. Beenvermoeidheid per scharnier is niet gemeten.
