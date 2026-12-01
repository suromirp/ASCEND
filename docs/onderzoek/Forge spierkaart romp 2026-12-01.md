# Forge spierkaart romp en statische calisthenics (1 december 2026)

Bijlage bij `Forge diepteonderzoek plan 2026-12-01.md`, onderwerp A, familie romp en calisthenics aan de stang (I-240). Achtergrond voor een ontwerp, geen besluit. Alle gewichten hieronder zijn voorstellen voor een engine-regel. De app telt nu primary als 1 en secondary als 0,5 (`src/data/exercises.ts`); 0,25 bestaat daar nog niet.

## Inleiding en algemene regels

Wat het onderzoek in het kort laat zien:

- Voor deze oefeningen is er vrijwel alleen EMG (spieractiviteit gemeten met plakkers op de huid). Een EMG-getal in procenten betekent: hoeveel van de maximale activiteit die iemand in een proeftest kon halen. 40 procent is dus iets minder dan de helft van wat die spier maximaal kan. Het zegt iets over hoe hard de spier op dat moment werkt, niet hoeveel hij groeit [R12].
- EMG voorspelt groei niet. Vigotsky en collega's schrijven dat er geen langetermijnstudies zijn die laten zien dat huid-EMG hypertrofie voorspelt, dat groei ook zonder activatie kan optreden, en dat het vergelijken van EMG tussen verschillende spieren of oefeningen dubbelzinnig is zolang spierlengte en snelheid niet gelijk zijn [R12] [Zeker, als waarschuwing]. Elk EMG-label hieronder is dus een aanwijzing voor "werkt deze spier hier mee", niet voor "groeit hij hier van".
- Gemeten groei van de buikspieren zelf is schaars. Negen inactieve vrouwen die 36 weken Pilates deden (twee keer per week) kregen met MRI gemeten 21 procent meer volume van de rectus abdominis en 8 procent van de schuine en dwarse buikspier aan de dominante kant, zonder controlegroep [R13] [Waarschijnlijk, kleine groep]. Professionele tennissers hebben 58 procent meer rectus abdominis dan inactieve controles, maar dat is een vergelijking tussen groepen en bewijst niet dat training dit veroorzaakt [R14] [Waarschijnlijk]. Geen studie die ik vond mat groei per oefening uit deze lijst.
- Vispute 2011 gaat over buikvet, niet over spiergroei. Na zes weken buikoefeningen (zeven oefeningen, twee keer 10, vijf dagen per week) veranderde het vet niet; de uithouding en kracht van de buik namen wel toe [R15]. Het is dus geen bron voor groei en ook niet voor een vetregel. Kubo, Ikezoe en Teixeira over groei van de rectus abdominis kon ik niet vinden (zie het laatste kopje).
- Regio: de enige directe vergelijking die ik vond is een masterscriptie (geen tijdschrift) met negen weken boven- of onderbuikoefeningen; die vond geen regionaal verschil in groei [R20, alleen via een zoeksamenvatting gezien]. Acuut, met echo, verdikt de bovenste rectus abdominis het meest bij een crunch en de onderste bij een beenheffing, bij 15 mensen [R16]. Dat is activatie in één training, geen groei.
- Spierlengte: voor romp en houdingen is er geen gemeten groei per lengte. Alle uitspraken over de lengte waarop het zwaarste punt valt zijn afgeleid uit de bewegingsleer en dus [Gok] tenzij anders gezegd.
- Houdingen (plank, L-sit, front lever): ze tellen voor spiervolume zodra de spier serieus belast wordt; ze tellen vooral voor vaardigheid zodra de oefening vooral hoek, balans en pezen traint. Een bruikbare drempel uit Ekstrom: onder ongeveer 45 procent van de maximale activiteit noemen zij een oefening geschikt voor uithouding en stabiliteit, erboven voor kracht [R6]. Dat is hun eigen keuze, geen bewezen grens. Voorstel voor de engine: laat houdingen die lichter zijn dan dat (plank, dead bug) voor een halve set tellen, zwaardere houdingen voor een hele [Gok].
- Wat de app nu mist: er is geen groep voor heupbuigers (iliopsoas, rectus femoris, sartorius, TFL). Bij beenheffingen, sit-ups en de L-sit doen die veel werk [R10]. Dat is een ontwerpkeuze buiten dit rapport; hieronder noem ik ze waar ze meetellen.
- Pijn of klachten in rug, schouder of heup: arts of fysiotherapeut. Dit is geen medisch advies.

Betekenis van de labels: [Zeker] meerdere goede studies of een overzicht; [Waarschijnlijk] één studie of afgeleid uit goed bewijs; [Gok] bewegingsleer of praktijk zonder eigen meting.

## Per oefening

### plank (Plank)
- Spieren: core 1 (rectus abdominis, obliquus externus en internus, transversus). Lage onderrug laag, bij de gewone plank rond 11 procent van het maximum (het hoogst, 20 procent, bij een eenzijdige plank in lussen) [R4]. Voorstel: geen extra groepen. Schouderspieren (serratus, voorste delta) werken mee, maar dat zijn kleine stabilisatoren zonder groep in de app.
- Regio: geen meting.
- Lengte: rectus abdominis werkt isometrisch rond middenlengte, de buikwand wordt niet verkort of rekt [Gok]. Een langere hefboom met de ellebogen verder naar voren maakt de plank zwaarder (praktijk, hier niet getoetst).
- Beweging: anti-extensie, statisch, geen gewrichtsbeweging, sagittaal vlak, geen axiale belasting, matige stabiliteitseis (steun op de onderarmen).
- Bewijs: EMG. Ekstrom vond voor de steun op ellebogen en tenen minder dan 45 procent van het maximum [R6, alleen samenvatting]. Calatayud vond in 20 studenten geen verschil in rectus abdominis en externe schuine buikspier tussen vier plankvarianten [R4]. [Waarschijnlijk] voor "buik werkt, niet hard". Telt als uithouding en stabiliteit, niet als sterke prikkel voor groei, en dus voor een halve set.
- Bronnen: [R4] [R6] [R12]
- Afwijking van de app: geen voor de groep. Wel het voorstel om de plank halve-set-gewicht te geven in het volume.

### side-plank (Side Plank)
- Spieren: core 1 (obliquus externus en internus, quadratus lumborum, transversus). Heupabductoren 0,5 (gluteus medius van het onderste been). Lage onderrug 0,25 voor de quadratus lumborum, als die onder lower_back valt.
- Regio: geen meting.
- Lengte: obliquus externus en quadratus lumborum werken isometrisch rond middenlengte, de heup mag niet zakken [Gok].
- Beweging: anti-lateroflexie, statisch, frontaal vlak, geen axiale belasting, matige stabiliteitseis (steun op één arm en de voeten).
- Bewijs: Ekstrom schrijft dat de zijsteun (side bridge) het gluteus medius en de externe schuine buikspier kan versterken [R6, alleen samenvatting] [Waarschijnlijk]. Kavcic, Grenier en McGill rangschikten acht stabilisatieoefeningen op stabiliteit, activatie en drukbelasting van de wervelkolom; ik zag alleen de samenvatting zonder uitkomst per oefening, dus ik kan de zijsteun daaruit niet kwantificeren [R11]. De rol van de quadratus lumborum is [Gok] uit de bewegingsleer.
- Bronnen: [R6] [R11]
- Afwijking van de app: lower_back 0,25 erbij is optioneel; de rest klopt.

### dead-bug (Dead Bug)
- Spieren: core 1 (rectus abdominis, externe schuine buikspier; de diepe transversus is met huid-EMG niet te meten). Heupbuigers werken mee bij de beenbeweging, zonder groep.
- Regio: geen meting.
- Lengte: de buik werkt rond middenlengte, de onderrug blijft plat tegen de vloer [Gok].
- Beweging: anti-extensie met arm en been die langs het vlak bewegen, sagittaal, geen axiale belasting, lage stabiliteitseis (liggend).
- Bewijs: EMG bij twaalf gezonde volwassenen; geen spier kwam boven 41 procent van het maximum, en de auteurs concluderen dat dit waarschijnlijk te laag is om de spieren van gezonde mensen sterker te maken [R9] [Waarschijnlijk]. Dit is een bewegingsbeheersing en warming-upoefening. Telt dus als vaardigheid en stabiliteit, niet als groeiprikkel; halve set of minder.
- Bronnen: [R9] [R6]
- Afwijking van de app: geen voor de groep; voorstel om het volume voor groei laag te wegen.

### hanging-leg-raise (Hanging Leg Raise)
- Spieren: core 1 (vooral onderste rectus abdominis, interne schuine buikspier). Onderarmen 0,5 (grip, 0,5 in de app). Lats 0,25 (schouderstabilisatie in de hang). Heupbuigers (iliopsoas, rectus femoris) zijn de drijver van het optillen maar hebben geen groep; quadriceps 0,25 als stand-in voor de rectus femoris.
- Regio: geen meting van groei. Acuut, met echo, verdikt de onderste rectus abdominis het meest bij een beenheffing [R16] [Waarschijnlijk, 15 deelnemers].
- Lengte: bovenaan in korte stand van buik en heupbuigers (bekken kantelt achterover); het zwaarste punt voor de heupbuigers is het horizontale been, daar is de hefboom het langst [Gok].
- Beweging: flexie van de heup en bekken, met achterwaartse bekkenkanteling, sagittaal vlak, geen axiale belasting, matige stabiliteitseis (zwaaien tegengaan).
- Bewijs: EMG. De hangende knie-optrekking met banden gaf de hoogste activiteit voor rectus abdominis (boven en onder), interne schuine buikspier en lats, en ook voor de externe schuine buikspier [R1, alleen samenvatting]. Andersson mat 38 oefeningen: heupbuigers werken sterk bij alle oefeningen met heupflexie, en beenheffingen over beide benen activeren de buik [R10]. De rechte-benen-versie is niet apart gemeten; de koppeling met knie-optrekking is [Gok].
- Bronnen: [R1] [R10] [R16]
- Afwijking van de app: lats 0,25 en quadriceps 0,25 (voor de rectus femoris) erbij, of een nieuwe groep heupbuigers. Het verschil met de app is klein.

### cable-crunch (Cable Crunch)
- Spieren: core 1 (rectus abdominis, interne en externe schuine buikspier). Heupbuigers kleine hulp; de knieling houdt het bekken vast, dus weinig.
- Regio: geen meting van groei. Een crunch verdikt acuut vooral de bovenste rectus abdominis [R16] [Waarschijnlijk, 15 deelnemers].
- Lengte: de last is het zwaarst als de buik is ingekort en de romp ver naar voren gerold is; het begin (romp lang) is lichter [Gok]. Een kabel houdt de weerstand op de korte stand hoog, wat anders is dan bij een gewone crunch.
- Beweging: flexie van de romp, sagittaal, de last zit vooraan op het hoofd of de schouders (lichte axiale druk), lage stabiliteitseis (knielend, kabel).
- Bewijs: ik vond geen EMG van de kabelcrunch zelf. Bij een gewone crunch met last steeg de activatie van de buik met de last en lag het hoogst bij 100 procent van het maximum dat ze één keer konden tillen; verschillen tussen 20 en 40 procent waren er niet [R18, 13 deelnemers] [Waarschijnlijk, voor "meer last geeft meer activatie"]. De oefening is dus progressief te belasten, wat de planken en de dead bug niet zijn.
- Bronnen: [R18] [R16] [R12]
- Afwijking van de app: geen.

### machine-torso-rotation (Machine Torso Rotation)
- Spieren: core 1 (externe schuine buikspier aan de ene kant, interne aan de andere; rectus abdominis in kleine mate).
- Regio: geen meting.
- Lengte: de schuine buikspieren zijn bij de beginstand in rotatie lang en korten in tegen de last [Gok].
- Beweging: rotatie van de romp, transversaal vlak, belasting via de machine, geen axiale last, lage stabiliteitseis (zittend of knielend, vastgezet).
- Bewijs: ik vond geen EMG-studie van deze machine. De toekenning is anatomisch afgeleid [Gok]. Het enige wat ik vond over draaiende tegenover tegenhoudende kabeloefeningen is een conferentiesamenvatting met vier proefpersonen, die dat de draaiende variant diepe schuine buikspier meer aanspreekt dan de tegenhoudende, zonder richting per spier [R17]. Te klein om op te bouwen.
- Bronnen: [R17]
- Afwijking van de app: geen.

### pallof-press (Pallof Press)
- Spieren: core 1 (externe en interne schuine buikspier, transversus, rectus abdominis). Heupabductoren 0,25 in plaats van 0,5 (stabilisatie van het standbeen). Delen van de borst en voorste delta duwen de handen weg, zonder noemenswaardige belasting.
- Regio: geen meting.
- Lengte: de schuine buikspieren werken isometrisch rond middenlengte; de last wil de romp draaien, ze houden hem tegen [Gok].
- Beweging: anti-rotatie, bijna statisch, transversaal vlak, geen axiale belasting, matige stabiliteitseis (staan met kabel, kan in halve knieling).
- Bewijs: slechts één conferentiesamenvatting over de Pallof-variant, met vier onderzoekers als proefpersoon [R17]. Het is geen bewijs voor de omvang. De hele toekenning is [Gok], afgeleid uit het principe van anti-rotatie. Telt als bewegingsbeheersing met een lage tot matige prikkel; voor een gewone werkset zonder extra gewicht een halve set.
- Bronnen: [R17] [R12]
- Afwijking van de app: hip_abductors van 0,5 naar 0,25 of 0. Er is geen meting die 0,5 steunt.

### farmers-carry (Farmer's Carry)
- Spieren: onderarmen 1 (grip is meestal de beperking). Core 0,5 tot 1: bij twee halters eenzijdig minder, bij één halter (suitcase) meer. Traps 0,5 (schoudergordel omhoog en stabiel houden). Lage onderrug 0,5 (rugstrekkers en quadratus lumborum houden de romp rechtop). Heupabductoren 0,25 en bilspieren 0,25.
- Regio: geen meting.
- Lengte: alle werken isometrisch rond middenlengte onder lage rekking [Gok].
- Beweging: dragen, lopend, sagittaal en frontaal, axiale belasting aan de handen en de wervelkolom, hoge stabiliteitseis (de last wil de romp trekken en schommelen).
- Bewijs: McGill mat drie sterke mannen (strongmanwedstrijd) in zeven bewegingen; voor de farmer's walk en de suitcase carry zag hij een hoge activatie van romp en heup, en dat het dragen andere eigenschappen vraagt dan tillen. De quadratus lumborum compenseerde heupzwakte in het frontale vlak [R5, alleen samenvatting, drie deelnemers] [Waarschijnlijk voor de richting]. Hoeveel de traps groeien door dragen heeft niemand gemeten [Gok]. Een carry is dus vooral nuttig voor grip en rompstijfheid; hoeveel spiervolume het geeft is niet bekend.
- Bronnen: [R5] [R19]
- Afwijking van de app: de app geeft forearms, traps en core alle drie 1 en de heup 0,5. Voorstel: forearms 1, core 0,5, traps 0,5, lower_back 0,5, glutes en hip_abductors 0,25. Dat voorkomt dat één carry drie groepen volledig telt.

### tuck-l-sit (Tuck L-Sit)
- Spieren: core 1 (rectus abdominis, interne schuine buikspier). Triceps 0,5 (ellebogen gestrekt houden, lage stand). Lats 0,5 (de schouder omlaag duwen, schouderblad zakt). Voorste delta 0,25 en onderarmen 0,25 (de pols en grip van de steun). Heupbuigers zijn de hoofdwerkers, zonder groep. Quadriceps 0: de knieën zijn gebogen.
- Regio: geen meting.
- Lengte: triceps werkt kort en gestrekt (de steun op rechte armen); de buik en heupbuigers werken kort en isometrisch [Gok].
- Beweging: statische steun, flexie van de heup, schouderdepressie, sagittaal vlak, geen axiale belasting op de rug (de last gaat door de armen), hoge stabiliteitseis in de schoudergordel.
- Bewijs: ik vond geen EMG van de L-sit. De toekenning komt uit de bewegingsleer (de heup bij vaste knie, de schouder in depressie) en uit Andersson voor het feit dat heupflexie de heupbuigers sterk activeert [R10]. Alles [Gok]. Een L-sit is vooral een vaardigheid van steunkracht, buikcontrole en heupbuigerkracht. De 2025-meta-analyse in `Calisthenics in apps en wetenschap.md` zegt dat kracht taakspecifiek is, dus wie de L-sit wil, traint de L-sit. Voor spiervolume: tel hem pas mee bij holds van minimaal een stabiele 10 tot 30 seconden en niet bij een zware poging van twee seconden.
- Bronnen: [R10]
- Afwijking van de app: lats 0,5 erbij (schouderdepressie ontbreekt nu). De app geeft triceps, voorste delta en onderarmen 0,5; de delta en onderarmen kunnen 0,25.

### one-leg-l-sit (One-Leg L-Sit)
- Zelfde als tuck-l-sit; het verschil: één been gestrekt. Quadriceps 0,25 (knie van het gestrekte been, en de rectus femoris als heupbuiger). Hefboom groter, dus core iets zwaarder; blijft 1.
- Afwijking van de app: quadriceps 0,25 erbij (de app heeft 0); lats 0,5 erbij.

### l-sit (L-Sit)
- Zelfde als tuck-l-sit; het verschil: beide benen horizontaal en gestrekt. Quadriceps 0,5 (knieën gestrekt houden; de rectus femoris buigt de heup, de overige delen houden de knie vast); de app geeft ook 0,5. Heupbuigers werken hier het hardst.
- Afwijking van de app: lats 0,5 erbij; delta en onderarmen 0,25. De quadriceps 0,5 klopt in grootte, maar is een gok.

### tuck-front-lever (Tuck Front Lever)
- Spieren: lats 1 (schouderextensie, het lichaam houden). Core 0,5 bij de tuck (korte hefboom), 1 bij een lange hefboom. Bovenrug 0,5 (rhomboïden, onderste en middelste trapezius houden de schouderbladen terug en omlaag). Biceps 0,5 (ellebogen gestrekt houden, de bicepspees wordt hier ook zwaar belast). Onderarmen 0,5 (grip). Achterste delta 0,25. Triceps lange kop 0,25 (assisteert de schouderextensie) en borst (borstbeen deel van de pectoralis major) 0,25 [Gok].
- Regio: geen meting.
- Lengte: het zwaarste punt voor de lats is de horizontale stand met gestrekte armen boven het lichaam; de lats zijn dan ver uitgerekt tot middenlengte, de spier houdt de schouder op een van de moeilijkste hoeken in de beweging [Gok]. De buik werkt rond middenlengte isometrisch.
- Beweging: statische hang, schouderextensie tegen de zwaartekracht, anti-extensie voor de romp, sagittaal vlak, geen axiale belasting, hoge stabiliteitseis (hele lichaam in een rechte lijn).
- Bewijs: ik vond geen EMG van de front lever. De dichtstbijzijnde metingen: hangende en rollende oefeningen met een lange hefboom activeren lats en rectus abdominis hard (Power Wheel roll-out, hangende knie-optrekking) [R1] [R3], en een systematisch overzicht van ringelementen noemt de front lever niet in de samenvatting [R21]. De toekenning is dus anatomisch afgeleid [Gok]. Het natuurkundige gedeelte, dat een langere hefboom meer koppel vraagt, is [Waarschijnlijk]. De front lever is een vaardigheid met veel specifiek leren en geduld voor de pezen; het voegt voor de lats spiervolume toe pas op de zwaardere stappen, omdat de tuck met licht gewicht hoger in herhalingen of seconden blijft zonder spiervolume te halen.
- Bronnen: [R1] [R3] [R21] [R12]
- Afwijking van de app: de app geeft lats en core 1, en bovenrug, achterste delta, biceps en onderarmen 0,5. Voorstel: core 0,5 in de tuck en advanced tuck (korte hefboom) en 1 bij one-leg en straddle; achterste delta 0,25; triceps en borst 0,25 toevoegen is optioneel.

### advanced-tuck-front-lever (Advanced Tuck Front Lever)
- Zelfde als tuck-front-lever; het verschil: de heupen gestrekt, de knieën nog gebogen, de rug vlak. De hefboom is groter, dus de lats zijn zwaarder belast. Core 0,5 tot 1: voorstel 0,5 omdat de benen nog dicht bij het lichaam blijven.
- Afwijking van de app: core 0,5 in plaats van 1.

### one-leg-front-lever (One-Leg Front Lever)
- Zelfde als tuck-front-lever; het verschil: één been gestrekt, het andere gebogen. De hefboom is groot; core 1. Bil- en heupstrekkers (glutes 0,25) houden de heup gestrekt [Gok].
- Afwijking van de app: glutes 0,25 optioneel; verder geen.

### straddle-front-lever (Straddle Front Lever)
- Zelfde als tuck-front-lever; het verschil: beide benen gestrekt en gespreid. De hefboom is bijna volledig, dus het zwaarste deel van de serie voor lats en core. Heupadductoren en bilspieren houden de benen gespreid en gestrekt (hip_adductors 0,25, glutes 0,25) [Gok].
- Afwijking van de app: hip_adductors 0,25 en glutes 0,25 optioneel; verder geen.

### decline-weighted-sit-up (Decline Weighted Sit-Up)
- Spieren: core 1 (rectus abdominis, schuine buikspieren). Heupbuigers (iliopsoas, rectus femoris) werken zwaar mee omdat de voeten vastgezet zijn en de heup meebuigt; het zijn er meer dan bij een crunch. Quadriceps 0,25 voor de rectus femoris (de app geeft 0,5, dat is te veel omdat maar één van de vier koppen meewerkt).
- Regio: geen meting van groei. Een sit-up verdikt acuut alle vier de segmenten van de rectus abdominis, met een toenemende verdikking van boven naar beneden [R16] [Waarschijnlijk, 15 deelnemers, acute meting].
- Lengte: het zwaarste punt valt onderaan, waar de romp laag ligt en de buik lang is en de hefboom het langst; een helling maakt dat sterker [Gok].
- Beweging: flexie van romp en heup, sagittaal, de last op de borst of achter het hoofd, de heup is vastgezet, lage stabiliteitseis.
- Bewijs: EMG. Escamilla vond bij de bent-knee sit-up een hoge rectus femoris-activiteit, en waarschuwt dat dit lastig kan zijn bij rugklachten [R2] [R1]. Andersson: de heupbuigers worden sterk geactiveerd als de oefening heupflexie bevat, en bij sit-ups met heupflexie nam de buikactiviteit af naarmate de hoek groter werd [R10]. [Waarschijnlijk]. Bij rugklachten: arts of fysiotherapeut.
- Bronnen: [R1] [R2] [R10] [R16]
- Afwijking van de app: quadriceps van 0,5 naar 0,25.

### horizontal-cable-chop (Horizontal Cable Chop)
- Spieren: core 1 (schuine buikspieren, rectus abdominis). Heupabductoren 0,25 in plaats van 0,5; voorste en achterste delta 0,25 voor de armen die de kabel geleiden.
- Regio: geen meting.
- Lengte: de schuine buikspieren zijn bij de beginstand in rotatie lang en werken door tot de middenstand [Gok].
- Beweging: rotatie of anti-rotatie van de romp (naar keuze en tempo), transversaal vlak, geen axiale belasting, matige stabiliteitseis (staand of half geknield, kabel).
- Bewijs: ik vond geen EMG van de horizontale chop. Alles anatomisch afgeleid [Gok]. De Pallof-samenvatting [R17] raakt aan hetzelfde principe, maar is te klein.
- Bronnen: [R17]
- Afwijking van de app: hip_abductors van 0,5 naar 0,25; er is geen meting voor 0,5.

### ab-wheel-rollout (Ab Wheel Rollout)
- Spieren: core 1 (rectus abdominis, schuine buikspieren). Lats 0,5 (de arm gestrekt boven het hoofd houden en weer terugtrekken); borst 0,25 (Marchetti zag een hoge activiteit van de borstspier). Rugstrekkers: laag, onder 10 procent van het maximum bij de rollout op de bal [R3], dus 0.
- Regio: geen meting van groei. Acuut zijn de boven- en onderste rectus abdominis gezamenlijk hoog bij de roll-out [R1] [R3].
- Lengte: de rectus abdominis werkt isometrisch bij een vlakke rug, in de ver uitgerolde stand de buik wordt wat gerekt door de rugstrekking die hij tegenhoudt; het zwaarste punt is de uiterste stand [Gok]. De lats zijn dan ook het langst. Marchetti zag dat de rectus abdominis meer activiteit gaf bij de armen verder weg van neutraal: tussen neutraal, 90 en 150 graden steeg de activiteit bij elke stap significant [R8, acht mannen] [Waarschijnlijk].
- Beweging: anti-extensie, dynamisch, sagittaal vlak, de last is het lichaamsgewicht via de armen, geen axiale belasting, hoge stabiliteitseis (wiel, knielend).
- Bewijs: EMG. Escamilla 2006 (21 mensen): de Power Wheel (pike, knie-optrekking, roll-out) gaf de hoogste activiteit voor rectus abdominis, interne schuine buikspier en lats; de externe schuine buikspier ook [R1]. Escamilla 2010 (18 mensen, rollout op de bal): rollout en pike gaven de hoogste activiteit voor rectus abdominis, schuine buikspieren en lats, met de lage rugstrekkers en lage rectus femoris-activiteit [R3]. Marchetti (acht getrainde mannen): isometrisch gaf het wiel meer activiteit in de rectus abdominis en pectoralis major dan in lats en rugstrekkers [R8]. [Waarschijnlijk] dat dit de zwaarste standaard buikoefening in deze lijst is. Het wiel is ook een vaardigheid, maar de prikkel ligt hoog genoeg om voor spiervolume te tellen.
- Bronnen: [R1] [R3] [R8] [R12]
- Afwijking van de app: borst 0,25 erbij; lats 0,5 blijft (de twee Escamilla-studies en Marchetti verschillen over hoe sterk, daarom een gok op 0,5 en geen 1).

### barbell-rollout (Barbell Rollout)
- Zelfde als ab-wheel-rollout; het verschil: een stang met schijven in plaats van een wiel. De stang rolt minder gecontroleerd en vraagt meer schoudercontrole. Ik vond geen studie die stang en wiel vergelijkt, dus de gelijkstelling is [Gok]. Voor de belasting van de buik maakt het materiaal weinig uit; de uitgerolde afstand bepaalt het.
- Afwijking van de app: borst 0,25 erbij, als bij het wiel.

## Bronnen

Per bron staat of ik de volledige tekst of alleen de samenvatting zag. De samenvattingen kwamen via Europe PMC (REST-API) omdat PubMed het ophalen blokkeerde; PubMed-pagina's zelf kon ik niet openen.

- [R1] Escamilla RF, Babb E, DeWitt R, Jew P, Kelleher P, Burnham T, Busch J, D'Anna K, Mowbray R, Imamura RT. Electromyographic analysis of traditional and nontraditional abdominal exercises: implications for rehabilitation and training. Phys Ther 2006;86(5):656-671. DOI 10.1093/ptj/86.5.656, PMID 16649890. Alleen samenvatting gezien (21 deelnemers).
- [R2] Escamilla RF, McTaggart MS, Fricklas EJ, DeWitt R, Kelleher P, Taylor MK, Hreljac A, Moorman CT. An electromyographic analysis of commercial and common abdominal exercises: implications for rehabilitation and training. J Orthop Sports Phys Ther 2006;36(2):45-57. DOI 10.2519/jospt.2006.36.2.45, PMID 16494072. Alleen samenvatting gezien (14 deelnemers).
- [R3] Escamilla RF, Lewis C, Bell D, Bramblet G, Daffron J, Lambert S, Pecson A, Imamura R, Paulos L, Andrews JR. Core muscle activation during Swiss ball and traditional abdominal exercises. J Orthop Sports Phys Ther 2010;40(5):265-276. DOI 10.2519/jospt.2010.3073, PMID 20436242. Alleen samenvatting gezien (18 deelnemers).
- [R4] Calatayud J, Casaña J, Martín F, Jakobsen MD, Colado JC, Gargallo P, Juesas Á, Muñoz V, Andersen LL. Trunk muscle activity during different variations of the supine plank exercise. Musculoskelet Sci Pract 2017;28:54-58. DOI 10.1016/j.msksp.2017.01.011, PMID 28171779. Alleen samenvatting gezien.
- [R5] McGill SM, McDermott A, Fenwick CMJ. Comparison of different strongman events: trunk muscle activation and lumbar spine motion, load, and stiffness. J Strength Cond Res 2009;23(4):1148-1161. DOI 10.1519/JSC.0b013e318198f8f7, PMID 19528856. Alleen samenvatting gezien (drie deelnemers).
- [R6] Ekstrom RA, Donatelli RA, Carp KC. Electromyographic analysis of core trunk, hip, and thigh muscles during 9 rehabilitation exercises. J Orthop Sports Phys Ther 2007;37(12):754-762. DOI 10.2519/jospt.2007.2471, PMID 18560185. Alleen samenvatting gezien (30 deelnemers).
- [R8] Marchetti PH, Schoenfeld BJ, da Silva JJ, Guiselini MA, de Freitas FS, Pecoraro SL, Gomes WA, Lopes CR. Muscle activation pattern during isometric ab wheel rollout exercise in different shoulder angle-positions. MedicalExpress 2015;2(4):M150404. DOI 10.5935/MedicalExpress.2015.04.04. Alleen samenvatting gezien (acht deelnemers).
- [R9] Souza GM, Baker LL, Powers CM. Electromyographic activity of selected trunk muscles during dynamic spine stabilization exercises. Arch Phys Med Rehabil 2001;82(11):1551-1557. DOI 10.1053/apmr.2001.26082, PMID 11689975. Alleen samenvatting gezien (12 deelnemers).
- [R10] Andersson EA, Nilsson J, Ma Z, Thorstensson A. Abdominal and hip flexor muscle activation during various training exercises. Eur J Appl Physiol Occup Physiol 1997;75(2):115-123. DOI 10.1007/s004210050135, PMID 9118976. Alleen samenvatting gezien (zes mannen, 38 oefeningen).
- [R11] Kavcic N, Grenier S, McGill SM. Quantifying tissue loads and spine stability while performing commonly prescribed low back stabilization exercises. Spine 2004;29(20):2319-2329. DOI 10.1097/01.brs.0000142222.62203.67, PMID 15480148. Alleen de samenvatting zonder uitkomst per oefening.
- [R12] Vigotsky AD, Halperin I, Lehman GJ, Trajano GS, Vieira TM. Interpreting signal amplitudes in surface electromyography studies in sport and rehabilitation sciences. Front Physiol 2018;8:985. DOI 10.3389/fphys.2017.00985, PMID 29354060. Eerste 100.000 van de ongeveer 159.000 tekens van de volledige tekst gelezen (PMC5758546).
- [R13] Dorado C, Calbet JA, Lopez-Gordillo A, Alayon S, Sanchis-Moysi J. Marked effects of Pilates on the abdominal muscles: a longitudinal magnetic resonance imaging study. Med Sci Sports Exerc 2012;44(8):1589-1594. DOI 10.1249/mss.0b013e31824fb6ae, PMID 22357302. Alleen samenvatting gezien (negen vrouwen, geen controlegroep).
- [R14] Sanchis-Moysi J, Idoate F, Dorado C, Alayón S, Calbet JA. Large asymmetric hypertrophy of rectus abdominis muscle in professional tennis players. PLoS One 2010;5(12):e15858. DOI 10.1371/journal.pone.0015858, PMID 21209832. Alleen samenvatting gezien (acht spelers, zes controles).
- [R15] Vispute SS, Smith JD, LeCheminant JD, Hurley KS. The effect of abdominal exercise on abdominal fat. J Strength Cond Res 2011;25(9):2559-2564. DOI 10.1519/jsc.0b013e3181fb4a46. Alleen samenvatting gezien; gaat over vet, niet over spier.
- [R16] Gomirato AP, Grenier SG. Diagnostic ultrasound shows preferential activation of rectus abdominis segments with exercises targeting upper versus lower segments. Int J Exerc Sci 2023;16(1):1077-1086. DOI 10.70252/BZWN2771. Open toegang, samenvatting en resultaten via PMC10824285 gelezen (15 deelnemers).
- [R17] Stephens J, Bacon E, Evans C, Locke S, McCulloch R. Anti-rotational and rotational abdominal exercises and the concurrent muscle activation: a methodology study. Int J Exerc Sci Conf Proc 2021;8(9): artikel 12. URL https://digitalcommons.wku.edu/ijesab/vol8/iss9/12. Alleen conferentiesamenvatting, vier proefpersonen.
- [R18] Moraes AC, Pinto RS, Valamatos MJ, Pezarat-Correia PL, Okano AH, Santos PM, Cabri JM. EMG activation of abdominal muscles in the crunch exercise performed with different external loads. Phys Ther Sport 2009;10(2):57-62. DOI 10.1016/j.ptsp.2009.01.001, PMID 19376473. Alleen samenvatting gezien (13 deelnemers). De auteurslijst in de bron had een dubbele naam; ik gebruik de naam eenmaal.
- [R19] Morat T, Holzer D, Trumpf R. Trunk muscle activation during dynamic sling training exercises. Int J Exerc Sci 2019;12(1):590-601. DOI 10.70252/MONR8675, PMC6533092. Open toegang, samenvatting gezien (36 deelnemers). Alleen gebruikt als aanvullende context voor zijplank en buik in lussen; geen sleutelbron.
- [R20] Lessa FS. Masterscriptie, Universidade Federal de Minas Gerais, 2024 (regionale rectus abdominis-groei na boven- tegenover onderbuikoefeningen, negen weken, 36 getrainde vrouwen). URL https://repositorio.ufmg.br/handle/1843/80572. Alleen via een zoeksamenvatting gezien; de tekst is Portugees en ik heb hem niet geopend. Geen tijdschriftartikel.
- [R21] Malíř R, Chrudimský J, Šteffl M, Stastny P. A systematic review of dynamic, kinematic, and muscle activity during gymnastic still rings elements. Sports (Basel) 2023;11(3):50. DOI 10.3390/sports11030050, PMID 36976936. Alleen samenvatting gezien; noemt geen front lever of L-sit.

Lehman en McGill (2001, Phys Ther 81(5):1096-1101, DOI 10.1093/ptj/81.5.1096, PMID 11319934) over het verschil tussen boven- en onderste rectus abdominis heb ik alleen op titel en gegevens gecontroleerd; ik zag geen samenvatting en gebruik het niet voor een bewering.

## Niet gevonden of twijfelachtig

- Geen EMG-studie of groeimeting gevonden van de front lever (alle vier de stappen), de L-sit (alle drie), de kabelcrunch, de rompdraaimachine of de horizontale kabelchop. Die toekenningen zijn anatomisch afgeleid [Gok]. Ik heb gezocht op "front lever", "L-sit", "human flag" en gymnastiek met EMG; de enige treffers waren een overzicht van ringelementen zonder deze twee [R21].
- Calatayud 2017 over het ab-wiel: een Calatayud-studie van 2017 over planken (met ophanging) bestaat en is geverifieerd [R4]; een Calatayud-studie van 2017 met het ab-wiel vond ik niet. Een zoekresultaat sprak van een "suspended roll-out plank" in een Calatayud-studie in het American Journal of Physical Medicine and Rehabilitation uit 2017 over kernstabiliteit; die studie heb ik niet zelf kunnen openen, dus ik noem hem niet als bron.
- Cugliari en Boccia (2017, J Hum Kinet) over rollouts in lussen kwam alleen via een zoeksamenvatting naar voren; niet geverifieerd, niet gebruikt.
- Kubo, Ikezoe en Teixeira over groei van de rectus abdominis: niet gevonden. Ik heb zonder succes gezocht naar een training-onderzoek met MRI of echo naar buikgroei per oefening. Alleen Dorado (Pilates, MRI) en Sanchis-Moysi (tennis, MRI) gaan over groei van de buikspier [R13] [R14].
- Pallof-press, dead bug en machine-rotatie: EMG is dun (conferentiesamenvatting met vier mensen; een studie van 2001 met twaalf mensen). Het gewicht dat ik voorstel is een gok.
- McGill en zijn collega's hebben meer over de zijsteun en de dragen (bijvoorbeeld de Quantifying-studies over de quadratus lumborum). Ik heb die niet gevonden en gebruik alleen de strongmanstudie [R5] en de samenvatting van Kavcic [R11]. De rol van de quadratus lumborum in de zijplank is dus niet door een bron van mij gedekt.
- De Pilates-MRI heeft negen deelnemers zonder controlegroep; de tennisstudie is een vergelijking tussen groepen. Beide zijn zwak voor "deze oefening laat de buik groeien".
- Regionaal bewijs voor buikgroei is [Gok] tot een tijdschriftartikel met MRI of echo na training bestaat; de scriptie [R20] is niet beoordeeld.
- Of een houding als spiervolume mag tellen en voor hoeveel (de halve-set-regel hierboven) is mijn voorstel [Gok], geen onderzoeksuitkomst. Ekstrom's 45 procent is een keuze van die auteurs [R6].
- Lengte van het zwaarste punt: voor alle oefeningen een afleiding uit de bewegingsleer. Er is voor deze groep geen meting van meer groei op lange spierlengte.

## Wat het onderzoek zegt, wat het betekent voor de app, wat onzeker is

Wat het onderzoek zegt: de rollout (wiel, bal, Power Wheel), de hangende knie-optrekking en de zwaardere buikoefeningen geven de hoogste buikactiviteit; de plank en de dead bug blijven onder ongeveer 45 en 41 procent van het maximum. Dragen belast romp en grip op een andere manier dan tillen. EMG zegt niets betrouwbaars over groei. Voor groei van de buik zelf is er alleen MRI na Pilates en een vergelijking van tennissers.

Wat het betekent voor de app (voorstellen voor engine-regels, geen besluit): geef lichte houdingen (plank, dead bug, Pallof) een halve set in het volume; verlaag hip_abductors bij de Pallof en de chop naar 0,25 en quadriceps bij de decline sit-up naar 0,25; voeg lats 0,5 toe bij de L-sit-stappen en borst 0,25 bij de rollouts; laat de core bij de tuck en advanced tuck front lever op 0,5 staan; verdeel de farmer's carry over forearms 1, core 0,5, traps 0,5, lower_back 0,5; overweeg een groep heupbuigers, nu met quadriceps als noodoplossing.

Wat nog onzeker is: alles voor front lever, L-sit, kabelcrunch, rompdraaimachine en chop (geen meting); de gewichten van 0,25 en 0,5 zijn afgeleid, niet gemeten; en of houdingen spiervolume of vooral vaardigheid opbouwen.
