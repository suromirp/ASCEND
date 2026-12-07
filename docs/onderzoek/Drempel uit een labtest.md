# Drempel uit een labtest

Kort, voor de eigenaar:

- Een labtest meet geen drempel, hij meet een lactaatcurve. Welk getal daaruit "de drempel" heet, hangt af van de methode die het lab kiest, en die keuze scheelt bij dezelfde curve gauw 10 tot 15 slagen.
- Vraag het lab daarom om de ruwe waarden per stap en om de naam van de methode, voor LT1 en voor LT2 apart. Met alleen "je drempel is 165" kan niemand iets.
- Je drempel uit ASCEND hoort ongeveer gelijk te zijn aan LT2 volgens een methode als modified Dmax of 4 mmol. Vergelijkt iemand hem met 2 mmol of met LT1, dan lijkt ASCEND 10 slagen te hoog terwijl ze twee verschillende dingen meten.
- Herhaalbaar is een labtest ongeveer even goed als jouw testloop: een paar slagen. Wat het lab echt toevoegt is je eerste drempel (LT1), en daarmee de bovenkant van zone 2. Daar zit nu de grootste onzekerheid van ASCEND, ongeveer 8 slagen per persoon.
- Je hebt gelijk over trends. Tempo bij zone 2, je tempo's en je belasting blijven juist als de drempel een paar slagen naast zit. De minuten per zone en het oordeel "te hard" niet.
- Je manager heeft deels gelijk: de bovenkant van zone 2 kan bij jou een paar slagen te hoog liggen. Dat is precies wat de labtest oplost.
- Voorstel: de labwaarde wordt in ASCEND een eigen anker met voorrang, LT1 legt de bovenkant van zone 2, en een testloop in dezelfde week geeft een persoonlijke correctie voor je volgende testlopen. Alles via een voorstel met Akkoord.

Datum: 7 december 2026
Door: Scout Drempel en labtest (I-326)
Status: onderzoek en voorstel. In `src/` is niets veranderd. Er staat geen persoonsgegeven in dit bestand, geen naam van een lab of testlocatie; elk rekenvoorbeeld is nagemaakt.

Dit is geen medisch advies. Een labtest gaat tot uitputting. Wie pijn op de borst, duizeligheid of een hartslag heeft die zonder reden veel hoger ligt dan gewoon, stopt en gaat naar een arts. Een keuring of ECG vooraf is een vraag voor de arts of het lab, niet voor ASCEND.

## Hoe ik gewerkt heb en hoe zeker iets is

Dit onderzoek bouwt voort op `Drempel en submaximale test.md` (16 november). Wat daar staat herhaal ik niet: de twee drempels en hun spreiding bij recreatieve lopers (Nuuttila 2025), de hartslagdrift op drempeltempo (Vobejda 2013), de test van 30 minuten (McGehee 2005), de factor 0,98, de ruis van één test, de pols tegen de borstband, DFA alpha 1, de korte test en het stilstaan van de drempelhartslag over een seizoen (Foster 1999, Lucía 2000). Ik verwijs ernaar als "het onderzoek van 16 november".

Gelezen in de repo: `CLAUDE.md`, `docs/visie/Trainingswetenschap.md`, de onderzoeken `Drempel en submaximale test.md`, `Tempo bij zone 2, stabiele stukken.md`, `Loopgegevens en vooruitgang.md`, `RPE bij een testloop.md`, de besluiten `2026-11-17-drempel-uit-je-tests.md`, `2026-11-29-tijd-per-zone.md` en `2026-11-09-stem-van-ascend.md`, en de code zoals hij nu rekent: `engine/thresholdEstimate.ts`, `engine/zoneUpdate.ts`, `engine/heartRateZones.ts`, `engine/aerobicTrend.ts`, `engine/racePaces.ts`, `engine/watchHeartRate.ts`, `engine/standing.ts#intensityMix`, `engine/shortTest.ts` (kop), `models/zoneAnswer.ts`, de instellingen in `settingsDefs/planning.ts`, de uitleg in `settingsDefs/uitleg/lichaam.ts` en `uitleg/planning.ts`, en het veld Drempel in `LichaamSheets.tsx`.

Ik beoordeel de gebouwde versie van 18 november (I-79, stap 1 tot 3), niet de stand van 16 november: per test de laatste 20 minuten keer 0,98 of 1,00, alleen met borstband en bij 24 tot 40 minuten, samen het midden van de laatste drie geldige tests binnen 12 maanden, een voorstel bij 3 slagen verschil, en de korte wekelijkse test die nooit iets aan de zones verandert. Stap 4 (praattest, eigen rustige grens) en stap 5 (test van 30 minuten) zijn niet gebouwd.

Van Heuberger 2018, Pallarés 2016 en Cerezuela-Espejo 2018 las ik de volledige tekst via een hulpmiddel dat de tekst voor mij doorzocht. Van Grant 2002, Roecker 2003 en de studies van Carter las ik de samenvatting. Van Kuipers 2003, Jamnick 2018, Jones en Doust 1996, Miller 2019, Denis 2021, Bonaventura 2015, Forsyth en Farrally 2000 en Mujika en Padilla 2000 zag ik alleen de samenvatting via een zoekresultaat; dat staat er dan bij.

Bewijs: sterk (meta-analyse of meerdere goede studies), matig (één goede studie of een review van kleine), zwak (klein, tegenstrijdig, of alleen een samenvatting gezien), expert (zonder toets). Van mezelf: zeker (gelezen in code of tekst), afgeleid (mijn redenering of rekensom), gok (een getal zonder bron, na te kijken op echte gegevens).

## 1. Wat een labtest echt meet

### Twee soorten labtest

Een lactaattest is een oplopende test op de loopband: elke paar minuten gaat de band sneller, aan het eind van elke stap prikt iemand een druppel bloed uit je oorlel of vingertop en meet het lactaat. Je hartslag en je zwaarte worden per stap genoteerd. Uit die punten ontstaat een curve: lang vlak, dan steeds steiler.

Een spiroergometrie meet je ademgas, adem voor adem: hoeveel zuurstof je opneemt en hoeveel koolzuur je uitblaast. Daaruit komen twee knikken. VT1 is het punt waar je ademhaling voor het eerst sneller oploopt dan je zuurstofgebruik, VT2 (ook RCP genoemd) het punt waar je ook het koolzuur niet meer bijhoudt. Vaak volgt de band dan een snelle helling, elke minuut sneller, tot je stopt; dan komt er ook een VO2max uit.

Gemiddeld liggen ze dicht bij elkaar. LT1 valt ongeveer samen met VT1, bij getrainde fietsers (Pallarés 2016) en bij getrainde lopers (Cerezuela-Espejo 2018: verschil 0,3 km/u) (bewijs: matig). Maar per persoon niet: bij 19 recreatieve lopers waren de verschillen tussen de lactaat- en de ademdrempels gemiddeld klein en per persoon zo groot dat de auteurs zeggen dat je ze niet door elkaar mag gebruiken om training voor te schrijven ([Denis e.a. 2021](https://researchprofiles.herts.ac.uk/en/publications/commonly-used-metabolic-thresholds-agreement-and-occurrences-amon/)) (bewijs: zwak tot matig, alleen de samenvatting gezien).

En een belangrijke val: VT2 is niet de drempel die ASCEND bedoelt. Bij 22 getrainde lopers op een snelle helling (stappen van 1 minuut) lag VT2 op 15,8 km/u en 91 tot 93 procent van de maximale hartslag, het hoogste lactaatevenwicht (MLSS, wat je ongeveer een uur volhoudt) op 13,5 km/u en 85 tot 87 procent ([Cerezuela-Espejo e.a. 2018](https://www.frontiersin.org/article/10.3389/fphys.2018.01320/full)) (bewijs: matig; getrainde mannen). Bij fietsers hetzelfde beeld: VT2 304 watt, het evenwicht 255 watt ([Pallarés e.a. 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5033582/)) (bewijs: matig). In slagen is dat 6 procent van je maximum, bij een maximum van 188 ongeveer 11 slagen (afgeleid). Een VT2 uit een snelle helling ligt dus boven je drempelhartslag, niet erop.

### Protocol: stapduur en stapgrootte

De vorm van de test verandert de uitkomst, vooral het tempo.

- Bij 8 goed getrainde lopers lag het tempo bij 4 mmol met stappen van 6 minuten op 12,9 km/u en met stappen van 3 minuten op 14,4 km/u. De ademdrempel en de hoogste hartslag veranderden niet met de stapduur. De auteurs raden stappen van minstens 6 minuten aan voor lactaat ([Kuipers e.a. 2003](https://cris.maastrichtuniversity.nl/en/publications/effects-of-stage-duration-in-incremental-running-tests-on-physiol)) (bewijs: zwak tot matig, klein, samenvatting gezien).
- Bij 17 fietsers met vijf stapduren (1 tot 10 minuten) presteerden de meeste klassieke methodes slecht tegen het echte evenwicht; modified Dmax uit stappen van 4 minuten kwam het dichtst bij, en VO2max en drempel zijn volgens de auteurs niet goed uit één test te halen ([Jamnick e.a. 2018](https://doi.org/10.1371/journal.pone.0199794)) (bewijs: matig, samenvatting gezien).
- Een review zegt hetzelfde: kortere stappen leggen de drempel bij een hoger tempo ([Bentley e.a. 2007](https://pubmed.ncbi.nlm.nih.gov/17595153/)) (bewijs: matig).

Wat dat voor de hartslag betekent (afgeleid): op elke stap loopt de hartslag nog na. Na 3 minuten is hij bijna bij (zie het onderzoek van 16 november), maar op en boven de drempel loopt hij daarna door. De hartslag aan het eind van een stap van 3 tot 4 minuten is dus lager dan die na een halfuur op hetzelfde tempo. Daarom ligt de hartslag bij LT2 uit een stappentest een paar slagen onder de hartslag van een halfuur voluit, en daarom trekt ASCEND er 2 procent af.

Gangbaar bij een lactaattest voor lopers is (expert, protocollen uit de studies hierboven): 3 tot 5 minuten per stap, 0,5 tot 1 km/u per stap, beginnen ruim onder je rustige tempo, zes tot tien stappen, en een loopband op 1 procent helling.

### Welke lactaatdrempel: een rekenvoorbeeld

Er zijn meer dan 25 methodes (Faude 2009, in het onderzoek van 16 november). De gangbare, met de definities zoals Heuberger en Pallarés ze gebruiken ([Heuberger e.a. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6235347/); Pallarés 2016):

- LT1, eerste stijging: het punt waar lactaat voor het eerst duidelijk boven je rustwaarde uitkomt, op het oog of als rustwaarde plus 0,5 mmol.
- Vaste 2 mmol: het tempo waar de curve 2 mmol haalt. In het oude Duitse model de "aerobe drempel".
- Rustwaarde plus 1 mmol: bij lopers het dichtst bij het lactaatevenwicht in Cerezuela-Espejo 2018.
- Dmax: trek een lijn van het eerste naar het laatste punt; de drempel is het punt van de curve dat het verst van die lijn ligt.
- Modified Dmax: hetzelfde, maar de lijn begint bij het punt vóór de eerste stijging van minstens 0,4 mmol.
- Vaste 4 mmol (OBLA): het tempo waar de curve 4 mmol haalt.

Een nagemaakte loper, stappen van 4 minuten, elke stap 1 km/u sneller, hartslag aan het eind van de stap:

- 6 km/u: lactaat 1,0, hartslag 136
- 7 km/u: 1,1, 144
- 8 km/u: 1,4, 152
- 9 km/u: 2,0, 160
- 10 km/u: 3,0, 168
- 11 km/u: 4,9, 176
- 12 km/u: 8,0, 184 (gestopt)

Wat de methodes dan zeggen (afgeleid, met de hand gerekend tussen de punten):

- LT1: tussen 7 en 8 km/u op het oog (hartslag 144 tot 152), of 8,25 km/u met rustwaarde plus 0,5 (hartslag 154). Alleen de keuze van de regel scheelt hier al 10 slagen.
- Vaste 2 mmol: 9,0 km/u, hartslag 160.
- Rustwaarde plus 1 mmol: 9,05 km/u, hartslag 160.
- Dmax: ongeveer 9,7 km/u, hartslag ongeveer 166.
- Modified Dmax: ongeveer 10,2 km/u, hartslag ongeveer 170.
- Vaste 4 mmol: 10,5 km/u, hartslag 172.

Dezelfde curve geeft dus voor "de tweede drempel" iets tussen 160 en 172 slagen en tussen 9 en 10,5 km/u (6:40 tot 5:43 per km). In echte studies is het net zo: bij 48 fietsers lagen de acht methodes tussen 228 en 303 watt ([Heuberger e.a. 2018](https://pmc.ncbi.nlm.nih.gov/articles/PMC6235347/)) (bewijs: matig tot sterk), en bij 27 lopers gaf 4 mmol bij de minder getrainden een ander getal dan de andere methodes ([zoekresultaat, MDPI Medicina 2021](https://mdpi.com/1648-9144/57/10/1117)) (bewijs: zwak). Vaste waarden als 2 en 4 mmol houden geen rekening met de persoon: bij wie veel lactaat maakt komt 4 mmol te vroeg, bij wie weinig maakt te laat (Faude 2009) (bewijs: matig).

Welke methode komt het dichtst bij wat ASCEND bedoelt (het hoogste evenwicht, ongeveer een uur vol te houden)? Bij fietsers modified Dmax uit stappen van 4 minuten (Jamnick 2018; Heuberger 2018: het meest herhaalbaar en het best voorspellend voor een tijdrit van 45 minuten, met 4 mmol als eenvoudig alternatief), bij lopers rustwaarde plus 1 mmol (Cerezuela-Espejo 2018) (bewijs: matig, en de twee spreken elkaar deels tegen; in mijn voorbeeld liggen die twee 10 slagen uit elkaar). Dat is de eerlijke stand: er is geen methode die bij elke loper het evenwicht raakt.

### Hoe herhaalbaar een labtest is

- Tempo of vermogen bij de drempels: 3 tot 4 procent van test tot test bij fietsers (Pallarés 2016, behalve Dmax met 10 procent), 1,2 tot 3,5 procent bij getrainde lopers (Cerezuela-Espejo 2018), 3,4 tot 8,1 procent over vijf tests in acht weken bij 48 fietsers (Heuberger 2018) (bewijs: matig tot sterk).
- Bij 36 jonge volwassenen op de loopband, stappen van 4 minuten, was het tempo bij de drempel goed herhaalbaar bij wie redelijk fit was (samenhang 0,94) en slecht bij wie ongetraind was (0,36). Voor een echte verandering was 1,6 km/u nodig. De hartslag en de zwaarte bij de drempel kwamen tussen de twee tests slecht overeen ([Grant e.a. 2002](https://www.springermedicine.com/reproducibility-of-the-blood-lactate-threshold-4-mmol-l-1-marker/21063558)) (bewijs: matig, samenvatting gezien).
- De lactaatmeter zelf: draagbare meters zijn binnen één merk nauwkeurig genoeg, maar lezen lager dan een labapparaat, vooral bij hoge waarden ([Bonaventura e.a. 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4306774)) (bewijs: matig). Bloed uit de vingertop gaf bij lage waarden hogere getallen dan uit de oorlel (6,4 tegen 5,3 mmol) ([Forsyth en Farrally 2000](https://bjsm.bmj.com/content/34/1/35.info)) (bewijs: zwak, 9 roeiers). Een vaste grens als 2 of 4 mmol verschuift dus met de plek van de prik en het merk meter; een methode die naar de vorm van de curve kijkt (Dmax, rustwaarde plus 1) minder (afgeleid).
- De studies geven de herhaalbaarheid van de hartslag bij de drempel zelden in slagen. Mijn rekensom: 3 procent tempo is bij 10 km/u 0,3 km/u; de hartslag stijgt in het voorbeeld 8 slagen per km/u, dus 2,4 slagen; daar komt de gewone schommeling van de hartslag van dag tot dag bij, 2 tot 3 slagen (Lamberts 2004, in het onderzoek van 16 november). Samen ongeveer 3 tot 4 slagen (afgeleid).

Dat is de tweede ongemakkelijke waarheid van dit onderzoek: een labtest is voor de hartslag bij LT2 niet veel herhaalbaarder dan een goede testloop, die ook 3 tot 4 slagen schommelt. Het lab wint op iets anders: het geeft LT1, het geeft de hele curve (tempo bij elk lactaat) en het zegt welke definitie er gebruikt is.

### Loopband tegen buiten

- Op een vlakke loopband kost lopen ongeveer 4 procent minder energie dan buiten, omdat de luchtweerstand ontbreekt; 1 procent helling heft dat op bij tempo's van 10,5 tot 18 km/u ([Jones en Doust 1996](https://www.sponet.de/sponet/Record/4001902)) (bewijs: matig, kleine groep getrainde mannen, samenvatting gezien). Een drempeltempo van een vlakke band is buiten dus iets te snel.
- Een meta-analyse van 34 studies: op de loopband lagen hartslag en zwaarte hoger bij snellere en lager bij langzamere tempo's dan buiten; bij bijna maximale inspanning was de hartslag gelijk (verschil 0 slagen). Duurprestaties waren op de band slechter ([Miller e.a. 2019](https://pubmed.ncbi.nlm.nih.gov/30847825/)) (bewijs: matig tot sterk, samenvatting gezien). De hartslag bij LT2 van de band mag je dus buiten gebruiken; het tempo met een correctie.
- Warmte: een labruimte zonder genoeg luchtstroom laat je hartslag oplopen zoals buiten bij warm weer (in het onderzoek van 16 november: ongeveer 8 slagen bij 35 tegen 20 graden, Périard 2011). Een ventilator voor de band is gewoon; vraag of die er was (afgeleid).
- Hardlopen is niet fietsen en niet wandelen. Bij 371 mensen die op de band en op de fiets een drempeltest deden, hing de hartslag bij de drempel tussen de twee sporten niet samen; de auteurs zeggen dat je per sport moet testen ([Roecker e.a. 2003](https://pubmed.ncbi.nlm.nih.gov/12740734/)) (bewijs: matig). Een looptest geeft dus loopzones; voor bergop wandelen met rugzak is het een benadering (zie hoofdstuk 4).

### Wat je bij het lab vraagt en meeneemt

Voorbereiding, dezelfde regels als voor je testloop: 72 uur geen zware loop- of beendag, goed geslapen, niet ziek, je gewone koffie. Neem je eigen borstband mee, koppel hem over ANT+ aan je horloge, en neem de test op als loopbandloop met opslag op elke seconde. Dan heeft ASCEND later je eigen hartslagreeks van dezelfde sensor als bij je testlopen.

Vragen vooraf:

1. Welk protocol: helling van de band (liefst 1 procent), startsnelheid, stapgrootte, stapduur (liefst 3 tot 5 minuten), prik uit oorlel of vingertop, welke lactaatmeter.
2. Welke methode voor LT1 en welke voor LT2, met naam. Kunnen ze er ook modified Dmax of rustwaarde plus 1 mmol bij zetten, en 4 mmol ter vergelijking?
3. Meten ze ook ademgas? Dan VT1 en VT2 apart van LT1 en LT2, met de vorm van de test erbij (stappen of een snelle helling).
4. Loop je door tot je echt niet meer kunt? Dan is je hoogste hartslag in de laatste minuut een bruikbare maximale hartslag. Vraag of ze vinden dat het maximaal was.
5. Hoe warm was het, en stond er een ventilator?

Mee naar huis:

- Per stap: snelheid, helling, hartslag in de laatste 30 seconden, lactaat, en je zwaarte. Dat is de lactaatcurve; daarmee kan elke methode later opnieuw worden uitgerekend.
- Hartslag en tempo bij LT1 en bij LT2, met de naam van de methode.
- Je hoogste hartslag, en of die maximaal was.
- Het protocol (de vijf vragen hierboven).
- VT1 en VT2 en je VO2max als ze gemeten zijn, met de vorm van de test.

## 2. Is hoe ASCEND het nu doet goed?

Per keuze in de gebouwde code mijn oordeel: goed, goed genoeg, of verbeteren.

- De 5 km-test als veldtest. Goed genoeg, en voor jou goed. De 5 km duurt bij jou ongeveer een halfuur en is dan vrijwel de test van 30 minuten, de enige veldtest die tegen het lab getoetst is bij lopers (McGehee 2005: gemiddeld gelijk, per persoon 8 slagen standaardfout). De gebouwde poorten (borstband tijdens het teststuk, 24 tot 40 minuten, geen gat, geen stop) halen de slechte tests eruit. Warmte, ziekte, korte nacht en zwaarte 7 of lager zijn nog geen poort (besluit 17 november); dat blijft de zwakke kant. Het lab maakt deze test niet overbodig: hij levert je tempo's, en die hangen niet aan je hartslag.
- De factor 0,98. Goed genoeg zolang er geen labwaarde is; verbeteren zodra die er is. Hij is de gemiddelde afstand tussen een halfuur voluit en een stappentest, met een ruimte van 0,96 tot 1,00 (onderzoek van 16 november). Met een labtest en een testloop in dezelfde week ken je jouw eigen afstand, en dan is een gemiddelde niet meer nodig (hoofdstuk 4 en 5).
- Zonegrenzen als percentages van de drempel. Goed genoeg voor zone 3 en 4: die liggen rond LT2, en LT2 spreidt weinig tussen mensen (2,5 procent van de maximale hartslag, Nuuttila 2025). Verbeteren voor de bovenkant van zone 2: die hoort bij LT1, en LT1 spreidt twee keer zo breed. Een vast percentage van een anker legt de grenzen per persoon slecht (Jamnick 2020, Iannetta 2020, in het onderzoek van 16 november) (bewijs: matig tot sterk). Ook Garmin en intervals.icu doen het zo; ASCEND is hier niet slechter dan de rest, wel even grof.
- Eén getal voor alle zones. Verbeteren, zodra er een tweede getal is. Twee drempels zijn twee metingen; uit één kun je de ander alleen gemiddeld afleiden. Met een LT1 uit het lab hoort zone 2 daaraan te hangen.
- Zone 2 tot 89 procent van de drempel. Goed als gemiddelde: precies de verhouding tussen LT1 en LT2 bij 165 recreatieve lopers (80,7 gedeeld door 90,6 is 0,89). Per persoon wijkt die verhouding ongeveer 8 slagen af (afgeleid, 16 november). Je manager heeft hier waarschijnlijk een punt: bij ongeveer de helft van de lopers ligt de bovenkant van zone 2 dan een paar slagen te hoog. Of dat bij jou zo is, zegt de labtest.
- Een voorstel bij 3 slagen verschil. Goed genoeg nu de drempel het midden van drie tests volgt: de kans op een loos voorstel is dan ongeveer 7 procent (afgeleid, 16 november). Bij de eerste test, als er nog maar één is, is 3 slagen te weinig (39 tot 55 procent loze voorstellen); dat open punt uit het besluit van 17 november blijft. Met een labwaarde als anker hoort de grens hoger te liggen (hoofdstuk 5).
- Oude lopen opnieuw lezen met een nieuwe drempel. Goed. De zones worden pas bij het lezen toegepast (`hrTime`, `zone2Pieces`), zodat de logs zelf nooit veranderen; dat past bij "historie is append-only". En het is ook inhoudelijk juist: de hartslag bij de drempels verandert met training nauwelijks (Foster 1999, Lucía 2000), dus de beste schatting van vandaag is ook de beste schatting voor je lopen van vorige maand. Voor trends is het zelfs nodig: met één drempel over de hele reeks blijft de vergelijking eerlijk. Wel moet het voorstel zeggen dat je oude lopen meeschuiven: na een lagere drempel tellen er achteraf meer minuten "te hard".
- De marge van 5 slagen in het voorstel. Goed. Het is het beste wat een veldtest kan beloven; de labtest maakt hem voor LT2 nauwelijks kleiner (hoofdstuk 1).

## 3. Trends tegen absolute zones

De vraag is: wat verandert er aan een uitkomst als de drempel een paar slagen naast zit, en vooral, verandert het de richting of alleen het niveau?

Een uitkomst die een verschil in de tijd meet, met dezelfde drempel aan beide kanten, houdt zijn richting. Een uitkomst die een getal tegen een grens legt, verschuift als de grens verschuift. Dat is de kern (afgeleid).

Blijft juist:

- Je tempo's (`racePaces.ts`). Ze komen uit de tijd van je test (VDOT), niet uit je hartslag. Een drempel die naast zit raakt ze niet.
- Je belasting. Minuten maal zwaarte (`RPE bij een testloop.md`), geen hartslag.
- Tempo bij zone 2 (`aerobicTrend.ts`), als trend. Elke loop wordt omgerekend naar één vaste hartslag, het midden van zone 2, via de hartslagreserve. Zit de drempel 4 slagen te hoog, dan ligt die vaste hartslag ook ongeveer 3 slagen te hoog, en worden álle lopen met dezelfde factor omgerekend. Rekenvoorbeeld (nagemaakt, rusthartslag 50): drempel 174 geeft een vaste hartslag van 148, drempel 170 een van 145. Een loop op 6:30 per km bij 146 slagen wordt bij 174 omgerekend naar 6:24 en bij 170 naar 6:34. Het getal op de kaart schuift ongeveer 3 procent. Ging je in een maand 10 seconden per km vooruit, dan staat er bij de ene drempel 10 en bij de andere 10,3. De richting en de grootte blijven, alleen het niveau verschuift. Eén kanttekening: welke stukken "in zone 2" meetellen schuift aan de randen mee, dus er vallen een paar stukken in of uit. Dat geeft wat meer ruis, geen scheefheid, zolang de drempel over de hele reeks dezelfde is, en dat is hij omdat ASCEND alles opnieuw leest.
- De korte test (`shortTest.ts`). Vast tempo, je hartslag tegen je eigen midden; de drempel zit er niet in.
- Run in detail: hartslagdrift, efficiëntie en loopdynamiek vergelijken je met jezelf.

Blijft niet juist:

- De minuten per zone (`hrTime`, de zonebalk) en de verdeling rustig, middel en hard op Je stand (`intensityMix`). Een grens die 4 slagen verschuift, verplaatst alle minuten die binnen 4 slagen van die grens liggen. Rustig lopen gebeurt juist vlak onder de bovenkant van zone 2, dus juist daar is het effect groot.
- Het oordeel "te hard" (`standing.ts`: meer dan 55 procent van een rustige loop boven zone 2). Rekenvoorbeeld (nagemaakt): een rustige loop met een gemiddelde van 152 slagen en een spreiding van 4. Drempel 170 geeft een bovenkant van zone 2 van 151; dan zit 60 procent van de loop erboven, oordeel "te hard". Drempel 174 geeft 155; dan is het 23 procent, geen oordeel. Vier slagen verschil in de drempel draaien het oordeel om.
- De doelen op je horloge. Die sturen wat je echt loopt: een bovenkant die 4 slagen te hoog ligt, laat je elke rustige loop 4 slagen te hard lopen. Dit is de plek waar een te hoge drempel echt iets doet.
- De wandelzones (`walkHeartRate.ts`) en alles wat een getal tegen een zonegrens legt.

Wat dit zegt over het gesprek met je manager: allebei hebben jullie gelijk, over verschillende uitkomsten. Je trends en je tempo's zijn betrouwbaar, ook als de drempel een paar slagen naast zit. De minuten per zone, het oordeel "te hard" en het hartslagdoel op je horloge zijn zo goed als de bovenkant van zone 2, en die is nu de zwakste plek.

## 4. Hoe de drempel verandert met training

### Hartslag tegen tempo

- De hartslag bij LT1 en LT2 blijft over een seizoen vrijwel gelijk, terwijl het tempo of vermogen bij die drempels stijgt (Foster 1999, Lucía 2000, in het onderzoek van 16 november) (bewijs: matig; getrainde sporters).
- Het tempo verandert wel, en snel. Bij 16 mensen steeg in 6 weken training het tempo bij de lactaatdrempel van 11,2 naar 11,9 km/u en bij het lactaatevenwicht van 13,3 naar 13,9 km/u, ongeveer 5 procent ([Carter e.a. 1999](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:10622356%20AND%20SRC:MED&resultType=core&format=json)) (bewijs: matig, samenvatting gezien). In een andere groep van 23 studenten steeg de drempel in 6 weken 3 tot 4 procent ([Carter e.a. 2000](https://pubmed.ncbi.nlm.nih.gov/11053321/)) (bewijs: matig). Een blok van 3 weken is bij recreatieve lopers te kort om de drempel te verschuiven (Zinner 2018, geciteerd in [Nuuttila e.a. 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11889008)) (bewijs: zwak, tweedehands).
- Terug gaat ook snel. Na minder dan vier weken zonder genoeg prikkel zakt de drempel al; bij lang stoppen verder, al blijft hij bij wie lang getraind heeft boven ongetraind niveau ([Mujika en Padilla 2000](https://pubmed.ncbi.nlm.nih.gov/10966148/); [Mujika en Padilla 2001](https://pubmed.ncbi.nlm.nih.gov/11252068/)) (bewijs: matig, samenvatting gezien).
- Binnen één dag verandert er ook iets. Na 90 minuten rustig lopen lag bij 31 recreatieve lopers het tempo bij LT1 5 tot 6 procent lager en de hartslag bij LT1 6 tot 9 slagen hoger ([Nuuttila e.a. 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC11889008)) (bewijs: matig). Een frisse labwaarde is dus een ondergrens voor wat je lichaam na uren tocht doet, geen vaste grens.

Voor een recreatieve loper die ook bergtochten met rugzak doet (afgeleid, geen studie bij precies deze groep):

- Je tempo's bewegen in weken tot maanden. De testloop (elke paar maanden in het wedstrijdblok) volgt dat al.
- Je drempelhartslag beweegt nauwelijks. Een labwaarde blijft voor de hartslag lang bruikbaar, waarschijnlijk een jaar, tenzij er iets groots gebeurt.
- Bergtochten tellen voor je basis (hart, bloedvaten, uithouding), maar overdracht naar hardlopen is maar gedeeltelijk (Tanaka 1994, geciteerd in `Aanvullend onderzoek GR5 voorbereiding.md`), en de hartslag bij de drempel verschilt per sport (Roecker 2003). Een looptest geeft loopzones. Voor bergop met rugzak zijn ze een redelijke benadering; op hoogte en na uren liggen de grenzen in werkelijkheid lager voor de inspanning en hoger in slagen (drift).

### Wanneer een nieuwe labtest zinvol is

Voor je hartslagzones zelden (afgeleid):

- als de laatste labtest meer dan een jaar oud is en je zones voor jou nog tellen;
- na meer dan vier weken niet lopen, na een ziekte van meer dan een week of na een blessure met lang stilstaan, maar pas als je weer een paar weken gewoon traint;
- als je testlopen en je praattest stelselmatig iets anders zeggen dan je labwaarde (zie de regel in hoofdstuk 5);
- als er een medicijn bijkomt dat je hartslag remt of versnelt (vraag dat aan je arts).

Voor je tempo's is een labtest niet nodig: de testloop buiten doet dat, gratis en elke paar maanden.

### Een persoonlijke factor uit een labtest en een testloop

Het idee: loop in dezelfde week je labtest en een 5 km-test. Dan zie je hoe ver jouw halfuur voluit boven jouw LT2 uit het lab ligt. Gebruik dat getal voortaan in plaats van de 0,98 voor iedereen.

Wordt het nauwkeuriger? Een rekensom (afgeleid, alle getallen uit het onderzoek van 16 november en hoofdstuk 1):

- Tegen het lab zit een veldtest per persoon 8 slagen standaardfout naast (McGehee 2005). Daarin zit de ruis van de veldtest (ongeveer 3,5), de ruis van het lab (ongeveer 3,5) en een vaste afwijking per persoon. Die laatste is dan de wortel van 64 min 12 min 12, ongeveer 6 slagen.
- Zonder persoonlijke factor zit je volgende testloop dan ongeveer 7 slagen naast je labwaarde (6 vast, 3,5 ruis). Met het midden van drie tests ongeveer 6,5.
- Met een persoonlijke factor uit één paar is de vaste afwijking weg, maar de factor zelf heeft de ruis van één labtest en één testloop: ongeveer 5 slagen. Je volgende testloop zit dan ongeveer 6 slagen naast; met het midden van drie ongeveer 5,5.
- Met twee paren (twee labtests met elk een testloop) zakt de ruis van de factor naar ongeveer 3,5, en de fout naar ongeveer 4 tot 5.

Dus: ja, een persoonlijke factor helpt, maar weinig, een slag of twee. Het grootste deel van de winst zit niet in je drempelhartslag maar in de LT1 voor zone 2. Hoe stabiel zo'n factor is over maanden heeft niemand gemeten (geen bron gevonden). De grootste vaste component is waarschijnlijk jouw hartslagdrift, en die verschilt tussen mensen met een spreiding van 2,6 slagen (Vobejda 2013); dat zie ik als iets wat bij één persoon redelijk vast is (afgeleid). Wat hem doet verschuiven: warmte, vermoeidheid, een ander soort test, en of je je beter leert indelen. De factor hoort dus te verlopen, bijvoorbeeld na 12 maanden of bij een nieuwe labtest (gok).

Twee eisen om het eerlijk te houden: de testloop telt alleen als hij alle poorten haalt (borstband, 24 tot 40 minuten, geen stop), en de twee tests liggen hoogstens 14 dagen uit elkaar met minstens 72 uur ertussen (gok). Liever als verschil in slagen dan als factor: "jouw testloop ligt 5 slagen boven je labwaarde" is makkelijker te begrijpen dan "0,972", en tussen 160 en 190 slagen is het verschil tussen de twee rekenwijzen kleiner dan een slag (afgeleid).

## 5. Wat ASCEND ermee kan: voorstel voor engine-regels

Dit is een voorstel, geen besluit. Elke regel die je zones verandert gaat via een voorstel met Akkoord. De logs veranderen nooit. Zonder labwaarde rekent alles precies zoals nu, dus de golden scenario's bewegen niet. Alle namen zijn voorstellen.

### Regel 1. Een labwaarde is een eigen bron, naast de logs

- Een nieuwe lijst `labTests` naast de logs, zoals `zoneAnswers` en `strapWorn`: per labtest de datum, het protocol (helling, stapduur, stapgrootte), de methode voor LT1 en LT2 (een keuze uit een korte lijst plus "anders"), de hartslag en het tempo bij LT1 en LT2, de hoogste hartslag en of die maximaal was, en de punten van de curve als die er zijn. Optioneel en additief, dus een migratiestap zonder nieuw schemanummer, zoals bij `zoneAnswers`. Ingevoerd is ingevoerd: een fout getal corrigeer je met een nieuwe invoer die de oude vervangt, en de oude blijft zichtbaar in het verloop (append-only, terug te zetten).
- Waar je hem invult: in Instellingen, Lichaam, Hartslag, onder het veld Drempel, een rij "Labtest". Niet in het veld Drempel zelf, want dat is het getal dat geldt, niet de meting.
- Wat er gebeurt na invullen: een voorstel zoals nu, met per zone oud en nieuw, de bron ("Uit je labtest van 12 januari, LT2 volgens modified Dmax") en de marge.

### Regel 2. Welke labwaarde je drempel wordt

- LT2 uit lactaat met een methode die naar het evenwicht zoekt (modified Dmax, rustwaarde plus 1 mmol, of 4 mmol als niets anders er is): die hartslag wordt je drempel, zonder factor. De 0,98 is bedoeld om een halfuur voluit naar een stappentest te brengen; een stappentest hoeft dat niet meer.
- Vaste 2 mmol of een "aerobe drempel": dat is geen LT2. De app neemt hem niet als drempel en vraagt of er ook een LT2 is. Wel bruikbaar als LT1 als het lab hem zo noemt.
- Alleen VT2 uit ademgas: met stappen van 3 minuten of langer bruikbaar met de zin "uit je ademgas"; uit een snelle helling ligt hij vaak boven je drempel (Cerezuela-Espejo 2018). Dan geen voorstel en één zin waarom, en de vraag of er ook een lactaatwaarde is.
- Marge: 4 slagen bij een labwaarde, tegen 5 bij een testloop (gok; de herhaalbaarheid in slagen is niet gemeten, hoofdstuk 1).

### Regel 3. De labwaarde als anker in `combinedLthr`, niet als een van de drie

Drie mogelijkheden; mijn advies is de eerste.

1. Anker (advies). Zolang er een geldige labwaarde is (jonger dan 12 maanden, gok), is die je drempel. Je testlopen worden nog steeds uitgerekend, maar niet meer naast de labwaarde gestemd: ze worden met je persoonlijke correctie (regel 4) omgerekend naar dezelfde schaal en dienen als wachter (regel 5). Na 12 maanden, of na een geaccepteerde aanvechting, valt `combinedLthr` terug op het midden van je laatste drie testlopen, met de persoonlijke correctie zolang die geldig is.
2. Een van de drie. De labwaarde telt als één stem in het midden van drie. Niet doen: het mengt twee meetschalen (een halfuur voluit en een stappentest), en twee testlopen kunnen dan een labwaarde stil wegstemmen. Ook de uitleg "het midden van je laatste drie tests" klopt dan niet meer.
3. Vervangen voor altijd. Niet doen: een labwaarde veroudert, en een testloop blijft de enige meting die elke paar maanden terugkomt.

In code: `combinedLthr` blijft zoals hij is voor testlopen. Een nieuwe functie, bijvoorbeeld `activeLthr(lab, fieldCombined, offset, today)`, kiest de bron en geeft `{ lthr, low, high, source: 'lab' | 'field' | 'manual', basis }`. `zoneOffer` leest die. Niets nieuws op de logs.

### Regel 4. De persoonlijke correctie

- Wanneer: een geldige testloop (alle poorten van `lthrFromEffort`) die hoogstens 14 dagen voor of na de labtest ligt. Liggen er twee binnen dat venster, dan het gemiddelde.
- Wat: het verschil in slagen tussen de ruwe hartslag van de testloop (de laatste 20 minuten, zonder factor) en LT2 uit het lab. Voorbeeld (nagemaakt): testloop 177, lab 171, correctie 6 slagen. Een volgende testloop van 179 wordt dan 173, in plaats van 179 maal 0,98 is 175.
- Grenzen: alleen tussen 0 en 12 slagen (gok, uit de drift van Vobejda: 8,4 met een spreiding van 2,6, plus het verschil in definitie). Daarbuiten geen correctie en één zin waarom: één van de twee tests was waarschijnlijk geen goede meting.
- Duur: tot de volgende labtest, hoogstens 18 maanden (gok). Daarna weer de factor uit "Drempel uit je test".
- Via Akkoord: ja, want het verandert hoe toekomstige tests je zones zetten. Eén voorstel samen met de labwaarde: "Je testloop ligt bij jou 6 slagen boven je labwaarde. ASCEND rekent je volgende tests daarmee om."

### Regel 5. Wanneer een testloop een labwaarde mag aanvechten

- Het midden van minstens twee geldige testlopen na de labtest, omgerekend met de persoonlijke correctie (of met de factor als er geen is), wijkt 6 slagen of meer af van de labwaarde (gok). Rekensom: het verschil tussen het midden van twee nieuwe tests en de test van de correctie heeft een spreiding van ongeveer 4 slagen; boven 6 is de kans dat het ruis is ongeveer 8 procent naar één kant (afgeleid). Omdat de drempelhartslag met training nauwelijks verschuift, is een echte verschuiving van 6 slagen zeldzaam en heeft hij meestal een reden.
- Of: één geldige testloop na een stop van meer dan vier weken of een ziekte van meer dan een week, met een afwijking van 6 of meer. Dan geen voorstel maar de vraag of een nieuwe test of labtest zinvol is; je drempel blijft.
- Het voorstel zegt beide bronnen: "Je laatste twee tests wijzen op 166. Je labwaarde is 172." Met Akkoord wordt het midden van de testlopen je drempel en vervalt de labwaarde als anker; met Liever niet blijft de labwaarde, en dat antwoord geldt voor dit getal (`recordZoneAnswer`).
- De korte test vecht nooit iets aan; dat blijft zo.

### Regel 6. LT1 legt de bovenkant van zone 2, en wat er met stap 4 gebeurt

- Is er een LT1 uit het lab, dan wordt via een voorstel de bovenkant van zone 2 die hartslag in plaats van 89 procent van je drempel. Zone 3 begint daar. De onderkant van zone 2 blijft 81 procent van je drempel, behalve als zone 2 daardoor smaller dan 8 slagen wordt; dan schuift de onderkant mee naar LT1 min 8 (gok). Ligt LT1 boven 89 procent van je drempel, dan gaat het lab ook dan voor, met de zin dat je eerste drempel hoger ligt dan gemiddeld.
- Geeft het lab twee waarden voor LT1 (op het oog en rustwaarde plus 0,5), dan de lagere. Liever te langzaam dan te snel, het principe van de eigenaar van 17 november.
- Dit raakt `heartRateZones.ts` (een tweede anker naast `lthr`, bijvoorbeeld `lt1Hr` in `HeartRateSettings`) en alles wat zone 2 leest: het horloge (`watchHeartRate.ts` rekent al per zone in slagen en schrijft percentages van de drempel van intervals.icu, dus dat werkt), `aerobicTrend` (de vaste hartslag verschuift, de trend niet, hoofdstuk 3), `hrTime`, `intensityMix`, het oordeel "te hard". Elke workout op het horloge krijgt een nieuwe vingerafdruk; dat moet Sherpa vooraf tellen, zoals bij het besluit van 17 november.
- Stap 4 uit het onderzoek van 16 november (praattest, eigen rustige grens) wordt met een gemeten LT1 een controle in plaats van een bron. De praattest stelt geen eigen grens voor zolang er een LT1 uit het lab is. Wel mag hij één zin geven als hij stelselmatig anders zegt: "Praten ging de laatste vijf keer moeilijk boven 147. Je bovenkant van zone 2 is 151." Zonder labtest blijft stap 4 zoals voorgesteld.
- LT1 veroudert net als LT2: na 12 maanden een vraag, geen stille terugval.

### Regel 7. Het verloop van je drempel zichtbaar maken

- Een korte lijst bij Hartslag: elke drempel die gold, met datum en bron (testloop, drie tests, labtest, zelf ingevuld). Uit `zoneAnswers` en `labTests` samen te lezen; niets nieuws op de logs.
- De zones blijven bij het lezen toegepast met de drempel van nu, ook op oude lopen. Het voorstel zegt het erbij (hoofdstuk 2).

### Regel 8. Het tempo uit het lab

- Je tempo's blijven uit je testloop komen. Het tempo bij LT2 uit het lab is een controle: is de band vlak gezet, dan eerst ongeveer 4 procent trager rekenen (Jones en Doust 1996). Wijkt het daarna meer dan 5 procent af van je drempeltempo uit de testloop (gok), dan één zin, geen voorstel: "Je labtest legt je drempeltempo op 5:50. Je testloop op 5:35." Op de band en buiten liggen tempo's nooit precies gelijk (Miller 2019).

### Instellingen

Elk met advies als standaard en één zin, in `settingsDefs/planning.ts` of een nieuwe groep onder Lichaam:

- "Drempel uit je labtest": Labwaarde gaat voor (advies), "Een labtest legt je drempel vast tot je testlopen duidelijk iets anders zeggen." Of: Alleen ter vergelijking, "Je drempel blijft uit je testlopen komen; de labwaarde staat ernaast."
- "Bovenkant van zone 2": Uit je eerste drempel (advies, alleen als er een LT1 is), "Je eerste drempel uit het lab is persoonlijker dan een vast percentage." Of: 89 procent van je drempel.
- "Correctie voor je testloop": Aan (advies), "Je testloop wordt omgerekend met het verschil dat je labtest liet zien." Of: Uit, dan geldt Drempel uit je test.

### Randgevallen om te testen (nagemaakte data)

Een labtest zonder LT1; zonder LT2; met alleen 2 mmol; met alleen VT2 uit een snelle helling; een LT1 hoger dan 89 procent; een LT1 die zone 2 smaller dan 8 slagen maakt; een testloop 15 dagen na het lab; twee testlopen in het venster; een correctie van 14 slagen; een labwaarde van 13 maanden oud; een aanvechting met één test; Liever niet op de aanvechting en daarna een derde test; een labtest ingevoerd voor een oudere testloop; een tweede labtest die de eerste vervangt; een back-up zonder `labTests`; de volgorde van inlezen mag de uitkomst niet veranderen.

## 6. Hoe je het in de app beter begrijpt

### Wat de uitleg nu zegt, en wat ontbreekt

Nu (zeker, gelezen): de uitleg bij Drempel (`uitleg/lichaam.ts`, sleutel `hartslag`) zegt "De hartslag die je ongeveer een uur vol kunt houden. Garmin noemt hem lactaatdrempel (LTHR)", met Zelf (testloop met borstband, pas na Akkoord), Of uit Garmin, en Zonder (maximale hartslag). De uitleg bij Drempel uit je test zegt dat de factor een keuze is en geen meting; bij Zones bijwerken na een test staat "Een schatting ... Geen labtest." en "Drie tests samen". Bij Test zonder borstband staat de reden in één zin. Dat is eerlijk en goed.

Wat ontbreekt:

- Wat een zone is. Nergens staat in één zin wat een zone betekent.
- Dat het getal een schatting met een marge is, op de plek waar je het getal ziet. De marge staat alleen in het voorstel en in de uitleg van een andere instelling.
- Dat er twee drempels zijn, en dat zone 2 eigenlijk aan de eerste hangt. Daardoor lijkt elk getal uit een lab dat "drempel" heet tegen ASCEND in te gaan.
- Wat een labwaarde toevoegt, en waar je hem invult.
- Welke uitkomsten blijven kloppen als het getal een paar slagen naast zit. Dat is precies de vraag die je manager stelde.
- Waar de drempel nu vandaan komt (testloop, drie tests, Garmin, zelf, lab). Het veld toont alleen het getal.

### Voorbeeldzinnen, en waar ze horen

Instellingen, Lichaam, Hartslag, onder het veld Drempel (de uitkomst op het scherm, hoogstens 60 tekens):

- "174, waarschijnlijk tussen 169 en 179."
- "Uit je laatste drie tests."
- "Uit je labtest van 12 januari."
- "Zelf ingevuld."

De uitleg achter de i bij Drempel (sleutel `hartslag`), hoogstens drie punten:

- Kop: "De hartslag die je ongeveer een uur vol kunt houden. Een schatting, geen meting."
- Zones: "Een zone is een stuk hartslag waarin je lichaam ongeveer hetzelfde doet. Zone 2 is rustig: je kunt hele zinnen praten."
- Hoe zeker: "Met een borstband ongeveer 5 slagen erboven of eronder. Je trends kloppen ook dan; je minuten per zone schuiven mee."
- Labtest: "Een labtest meet twee drempels. De tweede is deze, de eerste legt de bovenkant van zone 2."

Bij de rij Labtest (nieuw, onder Drempel):

- Regel: "Vul in wat het lab meette. Eerst een voorstel."
- Uitleg achter de i: "Een lab geeft vaak meer drempels. ASCEND wil de tweede, uit lactaat, met de naam van de methode." Punten: "Neem mee: per stap snelheid, hartslag en lactaat." "Vaste 2 mmol is je eerste drempel, niet je tweede." "Je tempo's blijven uit je testloop komen."

Het voorstel na een labtest (blad met Akkoord en Liever niet):

- "Je labtest geeft 171. Nu staat er 174."
- "Zone 2 wordt 139 tot 150. Je eerste drempel is 150."
- "Ook je oude lopen worden met de nieuwe zones gelezen."
- "Eerst een voorstel, pas na Akkoord verandert er iets."

De persoonlijke correctie, in hetzelfde voorstel of los:

- "Je testloop ligt bij jou 6 slagen boven je labwaarde. ASCEND rekent je volgende tests daarmee om."
- Buiten de grenzen: "Je testloop en je labtest liggen 14 slagen uit elkaar. Te veel voor een correctie."

Na een testloop als er een labwaarde geldt (`zoneSteady`, één regel):

- "Je test wijst op 173. Je labwaarde 171 blijft."
- Aanvechting: "Je laatste twee tests wijzen op 166. Je labwaarde is 172. Het verschil is groter dan de ruis."

De kaart Tempo bij zone 2, achter de i (één punt erbij):

- "Zit je drempel een paar slagen naast, dan schuift dit getal iets. De richting blijft kloppen."

Je stand, de verdeling rustig en hard, achter de i:

- "Deze minuten hangen aan je zonegrenzen. Een paar slagen verschil verschuift ze."

Een labwaarde van een jaar oud (Hartslag, één regel):

- "Je labtest is een jaar oud. Je drempel komt weer uit je testlopen." met de tekstknop Begrepen.

Alle zinnen volgen de stem van 9 november: je en jij, het feit eerst, de bron erachter, geen uitroep, geen gedachtestreepje, de vaste zin bij een voorstel.

## Wat het onderzoek zegt

- Een labtest geeft een lactaatcurve. "De drempel" daaruit hangt af van de methode: bij dezelfde curve scheelt dat gauw 10 tot 15 slagen voor LT2 en tot 10 slagen voor LT1 (bewijs: matig tot sterk dat methodes verschillen; de grootte in slagen is afgeleid uit een nagemaakt voorbeeld).
- Het protocol telt mee: kortere stappen geven een hoger drempeltempo, een snelle helling een VT2 die boven het lactaatevenwicht ligt (bewijs: matig).
- Herhaalbaar is een labtest voor het tempo bij de drempel op 1 tot 8 procent; voor de hartslag bij LT2 is hij niet veel beter dan een goede testloop, ongeveer 3 tot 4 slagen (afgeleid; de studies geven het zelden in slagen, en bij ongetrainden is het slechter).
- Een vlakke loopband is ongeveer 4 procent makkelijker dan buiten; 1 procent helling heft dat op. De hartslag bij hoge inspanning is op de band en buiten gelijk (bewijs: matig).
- De hartslag bij de drempels verandert met training nauwelijks; het tempo wel, ongeveer 5 procent in 6 weken bij wie nog niet lang traint, en het zakt weer binnen een paar weken stoppen (bewijs: matig). Na 90 minuten rustig lopen ligt de hartslag bij LT1 6 tot 9 slagen hoger (bewijs: matig).
- Een persoonlijke correctie uit een labtest en een testloop in dezelfde week maakt een volgende testloop een slag of twee nauwkeuriger (afgeleid). Hoe stabiel die correctie is, is nooit gemeten.

## Wat het betekent voor de app

- Hoe ASCEND je drempelhartslag nu schat is goed genoeg, en voor iemand met een 5 km van ongeveer een halfuur goed. De zwakke plek is de bovenkant van zone 2, één vast percentage voor iedereen.
- Trends (Tempo bij zone 2, de korte test, run in detail), tempo's en belasting blijven juist als de drempel een paar slagen naast zit. Minuten per zone, het oordeel "te hard" en het hartslagdoel op je horloge niet.
- Voorstel: een labwaarde als eigen bron met voorrang en als anker naast `combinedLthr`, niet als een van de drie tests; LT1 uit het lab legt de bovenkant van zone 2; een persoonlijke correctie uit een testloop in dezelfde week; een testloop vecht een labwaarde pas aan bij 6 slagen verschil met minstens twee tests. Stap 4 (praattest) wordt met een gemeten LT1 een controle, geen bron. Alles via voorstel en Akkoord, niets op de logs, zonder labwaarde precies zoals nu.
- In de uitleg ontbreken: wat een zone is, de marge bij het getal, de twee drempels, waar de drempel vandaan komt, en welke uitkomsten een paar slagen verschil verdragen.
- Voor de eigenaar zelf: vraag het lab om de ruwe waarden per stap en de naam van de methode, neem je eigen borstband mee en neem de test op, en loop binnen 14 dagen, met 72 uur ertussen, een gewone testloop.

## Wat nog onzeker is

- Welke labmethode bij een recreatieve loper het lactaatevenwicht raakt. Bij fietsers modified Dmax, bij getrainde lopers rustwaarde plus 1 mmol; bij recreatieve lopers is het niet getoetst.
- De herhaalbaarheid van de hartslag bij LT1 en LT2 in slagen. Mijn 3 tot 4 slagen is een rekensom.
- Hoe stabiel een persoonlijke correctie over maanden is. Geen bron.
- Alle grenzen in hoofdstuk 5 zijn een gok: 12 maanden geldigheid, 14 dagen venster, 0 tot 12 slagen correctie, 18 maanden duur, 6 slagen voor een aanvechting, 4 slagen marge voor een labwaarde, zone 2 minstens 8 slagen breed, 5 procent tempoverschil. Ze horen na de eerste labtest en twee of drie testlopen te worden nagekeken.
- Hoe zones uit een looptest overgaan naar bergop wandelen met rugzak, op hoogte en na uren onderweg. Roecker 2003 zegt dat de hartslag bij de drempel per sport verschilt; voor wandelen met last vond ik niets.
- Of de bovenkant van zone 2 bij de eigenaar echt te hoog ligt. Dat zegt pas de labtest.

## Bronnen

Labprotocol, methodes en herhaalbaarheid:

- Heuberger e.a. 2018, herhaalbaarheid en voorspellende waarde van acht lactaatmethodes: https://pmc.ncbi.nlm.nih.gov/articles/PMC6235347/
- Pallarés e.a. 2016, ademdrempels en lactaatdrempels bij fietsers: https://pmc.ncbi.nlm.nih.gov/articles/PMC5033582/
- Cerezuela-Espejo e.a. 2018, lactaat- en ademdrempels bij lopers: https://www.frontiersin.org/article/10.3389/fphys.2018.01320/full
- Jamnick e.a. 2018, stapduur en methode tegen het lactaatevenwicht: https://doi.org/10.1371/journal.pone.0199794
- Kuipers e.a. 2003, stapduur bij een looptest: https://cris.maastrichtuniversity.nl/en/publications/effects-of-stage-duration-in-incremental-running-tests-on-physiol
- Bentley e.a. 2007, opbouw en analyse van een oplopende test: https://pubmed.ncbi.nlm.nih.gov/17595153/
- Grant e.a. 2002, herhaalbaarheid van lactaat, hartslag en zwaarte op de loopband: https://www.springermedicine.com/reproducibility-of-the-blood-lactate-threshold-4-mmol-l-1-marker/21063558
- Denis e.a. 2021, lactaat- en ademdrempels bij recreatieve lopers: https://researchprofiles.herts.ac.uk/en/publications/commonly-used-metabolic-thresholds-agreement-and-occurrences-amon/
- Methodes vergeleken bij 27 lopers (alleen zoekresultaat): https://mdpi.com/1648-9144/57/10/1117
- Bonaventura e.a. 2015, zes draagbare lactaatmeters: https://pmc.ncbi.nlm.nih.gov/articles/PMC4306774
- Forsyth en Farrally 2000, lactaat uit teen, oorlel en vingertop: https://bjsm.bmj.com/content/34/1/35.info

Loopband en sport:

- Jones en Doust 1996, 1 procent helling: https://www.sponet.de/sponet/Record/4001902
- Miller e.a. 2019, meta-analyse loopband tegen buiten: https://pubmed.ncbi.nlm.nih.gov/30847825/
- Roecker e.a. 2003, hartslag bij de drempel bij lopen en fietsen: https://pubmed.ncbi.nlm.nih.gov/12740734/

Training en verloop:

- Carter e.a. 1999, zes weken training en de drempel: https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=EXT_ID:10622356%20AND%20SRC:MED&resultType=core&format=json
- Carter e.a. 2000, zes weken training en zuurstofopname: https://pubmed.ncbi.nlm.nih.gov/11053321/
- Nuuttila e.a. 2024, 90 minuten rustig lopen en LT1: https://pmc.ncbi.nlm.nih.gov/articles/PMC11889008
- Mujika en Padilla 2000, stoppen met trainen, korte termijn: https://pubmed.ncbi.nlm.nih.gov/10966148/
- Mujika en Padilla 2001, stoppen met trainen, hart en stofwisseling: https://pubmed.ncbi.nlm.nih.gov/11252068/

Alles over de veldtest, de factor, de twee drempels bij recreatieve lopers, de drift, de pols en de borstband: `docs/onderzoek/Drempel en submaximale test.md` en de bronnen daar.
