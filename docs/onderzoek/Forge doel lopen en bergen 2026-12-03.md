# Forge: het doel Lopen en bergen, stand en sets per spier (3 december 2026)

Scout lopen en bergen. Antwoord op open vraag 4 in `docs/ontwerp/Forge week per spier 2026-12-03.md` (in de opdracht vraag d genoemd): wat doet het doel van krachttraining "Lopen en bergen" met de stand per spier? Het voorstel in het ontwerp was: benen op kracht, kuiten op groei, bovenlichaam op onderhoud. Dit is achtergrond voor een ontwerp, geen besluit. Elk getal is een voorstel voor een advieswaarde die de gebruiker per spier kan overschrijven.

Geen medisch advies. Bij pijn of klachten: een arts of fysiotherapeut.

## Kort

- Benen op kracht klopt [Waarschijnlijk]. Zware krachttraining maakt lopers zuiniger en bergop komt het extra werk uit de heup en de knie.
- Kuiten op groei klopt niet helemaal. Het onderzoek wijst naar kracht: zwaar belasten, niet veel sets [Waarschijnlijk richting, Gok getal]. Het verschil in sets is klein (8 tegen 10), het verschil zit in de zwaarte en in het feit dat de kuit niet meezakt in een zware loopweek.
- Bovenlichaam op onderhoud klopt [Waarschijnlijk]. Extra massa boven de heup moet je meedragen en levert bij lopen niets op; 4 zware sets houden vast wat er is.
- Lopen en tochten tellen niet als sets, wel als herstelkost. Dat staat al in de regels S1, S2 en K1; dit rapport verandert daar niets aan.
- Tekst voor het blad, als voorstel: "Benen en kuiten op kracht, bovenlichaam op onderhoud."

## Hoe ik gewerkt heb

Eerst gelezen wat er al staat: `Forge lopen bergen en kracht 2026-12-01.md` (interferentie, uren tussen kracht en loop, bergspieren), `Forge volume frequentie en onderhoud 2026-12-01.md` (de drie standen en hun getallen), `Forge hoofdoefeningen en andere sport 2026-12-03.md` (S1 tot S5: sport telt als herstelkost, niet als sets), het ontwerp `Forge slim ontwerp 2026-12-02.md` (paragraaf 2 tot 5) en `src/engine/muscleBudget.ts`. Dat herhaal ik niet.

Nieuwe bronnen heb ik op 3 december 2026 opgezocht in Europe PMC (een openbare index van medische literatuur) en daar de samenvatting gelezen. Geen enkele studie las ik in volledige tekst. Van twee bronnen zag ik alleen de titel (via Crossref); die staan apart onderaan en dragen geen conclusie.

Labels: [Zeker] is een meta-analyse of meerdere goede studies die hetzelfde zeggen. [Waarschijnlijk] is één studie of een sterke afleiding. [Gok] is eigen invulling of praktijk. Bijna alle studies gaan over jonge, getrainde lopers of soldaten. Niemand heeft "sets per spier per week" onderzocht voor iemand die tot 10 km loopt en bergtochten met rugzak maakt. De standen volgen redelijk uit het onderzoek; de getallen zijn een vertaling naar de munt van Forge.

## Wat de munt nu kent

`muscleBudget.ts` rekent in fractionele harde sets per spier per week (de drijver van een oefening telt 1, een helper 0,5, een lichte helper 0,25). De standen: groei 10 (bandbreedte 6 tot 20), kracht 8, onderhoud 4 (tot 6 als de tijd het toelaat). Het minimum is 4 voor elke spier met een doel. Er zijn elf doelspieren en acht meelifters zonder eigen doel. Regel K1 zet quadriceps, hamstrings en bil op hoogstens 6 in een week met drie of meer beenzware duurdagen; kuit en tibialis vallen daar bewust buiten (K3).

Eén ding ontbreekt in de code: een bovengrens voor de stand kracht. Het volumeonderzoek in de repo noemt 3 tot 10 directe sets als bandbreedte en zegt dat boven ongeveer 10 de winst voor kracht klein is. Ik gebruik hieronder 10 als maximum voor kracht [Gok, uit Forge volume frequentie en onderhoud].

## Wat het onderzoek zegt

### 1. Zware kracht helpt lopers, zonder dat ze zwaarder worden

- Blagrove e.a. 2018 (Sports Medicine, [10.1007/s40279-017-0835-7](https://doi.org/10.1007/s40279-017-0835-7)): overzicht van 24 studies bij lopers met minstens zes maanden ervaring. De loopeconomie (hoeveel zuurstof een tempo kost) werd meestal 2 tot 8 procent beter, tijdritten van 1,5 tot 10 km meestal ook. Lichaamssamenstelling veranderde niet. Advies: twee tot drie krachtsessies per week. [Zeker] voor de richting, [Waarschijnlijk] voor de grootte, want niet elke studie vond het.
- Llanos-Lagos e.a. 2024 (Sports Medicine, [10.1007/s40279-023-01978-y](https://doi.org/10.1007/s40279-023-01978-y)): meta-analyse bij 652 lopers, programma's van 6 tot 24 weken, één tot vier sessies per week. Zware lasten (80 procent van het maximum of meer) gaven een kleine verbetering van de loopeconomie (effectgrootte 0,27), zwaar gecombineerd met sprongwerk een matige (0,43), sprongwerk alleen een kleine bij tempo's tot 12 km per uur (0,31). Lichtere lasten (40 tot 79 procent) en isometrisch werk gaven geen aantoonbare verbetering. [Zeker] dat de zwaarte ertoe doet. Dit is de kern van het antwoord: voor een loper is de stand kracht (zwaar, weinig herhalingen) de werkzame vorm, niet de stand groei (matige last, veel sets).
- Rønnestad en Mujika 2014 (Scandinavian Journal of Medicine and Science in Sports, [10.1111/sms.12104](https://doi.org/10.1111/sms.12104)): overzicht; zware of explosieve kracht naast duurtraining verbetert loopeconomie en loopprestatie. Als verklaring noemen ze onder meer stijvere pezen en een betere aansturing. [Waarschijnlijk], verhalend overzicht.
- Lauersen e.a. 2018 (British Journal of Sports Medicine, [10.1136/bjsports-2018-099078](https://doi.org/10.1136/bjsports-2018-099078)): zes gerandomiseerde studies, 7738 sporters van 12 tot 40 jaar. Krachttraining verlaagde het risico op een blessure tot ongeveer een derde (relatief risico 0,34), en meer krachtvolume gaf minder blessures. [Waarschijnlijk] voor deze gebruiker: de studies gaan vooral over teamsport en jonge sporters, niet over lopers of wandelaars.

### 2. Bergop en bergaf: welke spieren

- Roberts en Belliveau 2005 (Journal of Experimental Biology, [10.1242/jeb.01555](https://doi.org/10.1242/jeb.01555)): bij hardlopen op 6 en 12 graden helling kwam vrijwel al het extra werk uit de heup; knie en enkel deden op elke helling ongeveer hetzelfde. [Waarschijnlijk], kleine labstudie.
- Franz en Kram 2012 (Gait and Posture, [10.1016/j.gaitpost.2011.08.025](https://doi.org/10.1016/j.gaitpost.2011.08.025)): tien mensen wandelden op hellingen tot 9 graden. Bergop steeg de spieractiviteit van de heupstrekkers het meest (hamstring tot 635 procent van vlak, grote bilspier 345 procent), dan de kniestrekkers (binnenste dijspier 366 procent) en het minst de kuit (136 tot 175 procent). Bergaf steeg alleen de activiteit van de kniestrekkers (246 tot 310 procent). [Waarschijnlijk], spieractiviteit is geen kracht en zegt niets over training.
- Dalen kost de quadriceps dagen herstel en went na herhaling (Bontemps 2020, al in de repo). Met rugzak werken dijspier en kuit harder (Simpson 2011, al in de repo).

Samen: bil en hamstring dragen het klimmen, de quadriceps het dalen en het klimmen, de kuit het lopen op vlak en licht hellend terrein. Alle vier horen bij het doel. [Waarschijnlijk]

### 3. De kuit: kracht, niet groei

- Dorn e.a. 2012 (Journal of Experimental Biology, [10.1242/jeb.064527](https://doi.org/10.1242/jeb.064527)): model op meetdata van negen lopers. Tot 7 meter per seconde leveren soleus en gastrocnemius de grootste bijdrage aan het dragen van het lichaam en dus aan de paslengte. Dat is elk tempo van een recreatieve loper. Past bij Hamner 2010 (al in de repo). [Waarschijnlijk], simulatie.
- Albracht en Arampatzis 2013 (European Journal of Applied Physiology, [10.1007/s00421-012-2585-4](https://doi.org/10.1007/s00421-012-2585-4)): 13 lopers trainden 14 weken alleen de kuit, zwaar. Kuitkracht plus ongeveer 7 procent, stijfheid van de achillespees plus ongeveer 16 procent, zuurstofverbruik bij lopen min ongeveer 4 procent; de controlegroep veranderde niet. [Waarschijnlijk], één kleine studie. Hoe zwaar de last precies was staat niet in de samenvatting.
- Bohm e.a. 2015 (Sports Medicine Open, [10.1186/s40798-015-0009-9](https://doi.org/10.1186/s40798-015-0009-9)): meta-analyse van 27 studies naar pezen (achilles en knieschijf). Een pees wordt stijver door training, en hoeveel hangt af van de zwaarte van de last, niet van het soort spiercontractie. Langer dan 12 weken leek beter. [Zeker] dat zwaarte de sleutel is.
- Devita e.a. 2016 (Medicine and Science in Sports and Exercise, [10.1249/mss.0000000000000744](https://doi.org/10.1249/mss.0000000000000744)): 110 lopers van 18 tot 60 jaar. Met de jaren nemen het moment en het vermogen rond de enkel af, heup en knie niet. De kuit is dus de schakel die bij lopers het eerst inlevert. [Waarschijnlijk], dwarsdoorsnede, geen trainingsstudie.
- Myers en Steudel 1985 (Journal of Experimental Biology, [10.1242/jeb.116.1.363](https://doi.org/10.1242/jeb.116.1.363)): massa aan het been kost bij lopen meer energie dan dezelfde massa bij het zwaartepunt, en meer naarmate ze lager aan het been zit. [Waarschijnlijk], proef met gewichten, niet met spier. Dat een dikkere kuit meetbaar trager maakt is een [Gok]; het is wel een reden om kuitmassa niet als doel te nemen.

Samen: wat een loper van de kuit wil is kracht en een stijve pees, en die komen van zware last. De stand groei (10 sets of meer, matige last) mikt op massa en dat is hier niet het doel. De stand kracht past beter: 8 sets, zwaar, door de volle beweging, staand (gastrocnemius, Kinoshita 2023 in de repo) en met gebogen knie (soleus). [Waarschijnlijk richting, Gok getal]

Twee eerlijke kanttekeningen. Eén: in de praktijk groeit een kuit ook van zwaar werk, dus de twee standen liggen dicht bij elkaar. Twee: er is geen studie die 8 tegen 10 kuitsets vergelijkt bij lopers. Wie de kuit toch op groei zet, doet niets fout zolang de last zwaar blijft.

### 4. Bovenlichaam: onderhoud volstaat

- Teunissen e.a. 2007 (Journal of Experimental Biology, [10.1242/jeb.004481](https://doi.org/10.1242/jeb.004481)): tien lopers met lood om het middel. Het energieverbruik steeg iets meer dan evenredig met het extra gewicht. Elke kilo die niet helpt bij het afzetten kost dus ruim zijn deel. [Zeker] als natuurkunde, [Waarschijnlijk] voor de precieze verhouding. Bergop geldt het sterker, want je tilt elke kilo omhoog.
- De armen leveren bij hardlopen minder dan 1 procent van de voortstuwing (Hamner 2010, al in de repo). [Waarschijnlijk]
- Knapik e.a. 2012 (Journal of Strength and Conditioning Research, [10.1519/jsc.0b013e3182429853](https://doi.org/10.1519/jsc.0b013e3182429853)): tien studies naar lopen met een zware rugzak. Krachttraining samen met duurtraining, minstens drie keer per week, gaf grote verbeteringen; met oplopend rugzaklopen erbij nog grotere (1,7 standaardafwijkingen). Kracht alleen of duur alleen deed minder en wisselend. [Waarschijnlijk], soldaten met zware lasten. Het zegt dat het bovenlichaam niet weg mag vallen, niet dat het veel sets nodig heeft; de grootste winst komt van het dragen zelf.
- Na twee uur lopen met 25 kg waren ook romp en schouder minder sterk (Blacker 2010, al in de repo). [Waarschijnlijk]
- Onderhoud is goedkoop: één sessie per week met één set per oefening hield kracht en massa bij jongeren tot 32 weken vast, zolang de last even zwaar bleef (Spiering e.a. 2021, [10.1519/jsc.0000000000003964](https://doi.org/10.1519/jsc.0000000000003964); Bickel e.a. 2011, [10.1249/mss.0b013e318207c15d](https://doi.org/10.1249/mss.0b013e318207c15d)). Ouderen (60 tot 75 jaar) hadden meer nodig om massa te houden. [Waarschijnlijk]

Samen: groei van borst, rug, schouders en armen dient dit doel niet en kost gewicht. Vier zware sets per spier houden vast wat er is. De bovenrug draagt de rugzak en mag als eerste naar 6 als er tijd over is. [Waarschijnlijk voor onderhoud, Gok voor de bovenrug eerst]

Kanttekening voor beginners: 4 sets per week is ook het laagste aantal waarbij een ongetrainde spier nog vooruitgaat (Iversen 2021, in de repo). Onderhoud betekent voor een beginner dus langzaam beter worden, niet stilstaan. [Waarschijnlijk]

### 5. Telt lopen als belasting voor benen en kuiten

Als sets: nee. Lopen is duizenden lichte herhalingen, geen harde set, en het maakt de spier niet groter of maximaal sterker (S1 in Forge hoofdoefeningen en andere sport). Lopen naast kracht kost ook geen spiermassa of maximale kracht (Schumann 2022, in de repo). [Zeker]

Als herstelkost: ja. Dat regelt de app al zonder sets te tellen:

- Drie of meer beenzware duurdagen in een week zetten quadriceps, hamstrings en bil op hoogstens 6 (K1). Voor iemand die vooral loopt en tochten maakt zal dat vaak gelden. In de praktijk is het beendoel dus 8 in een rustige week en 6 in een zware. [Waarschijnlijk richting, Gok grens]
- Minder dan 4 hoeft niet en mag ook niet lager: één krachtsessie per week hield bij profvoetballers twaalf weken lang de kracht vast, één per twee weken niet (Rønnestad e.a. 2011, [10.1519/jsc.0b013e31822dcd96](https://doi.org/10.1519/jsc.0b013e31822dcd96); 14 spelers). Het minimum van 4 past in één sessie. [Waarschijnlijk]
- De kuit zakt niet mee in een zware loopweek. Lopen belast de kuit het meest van alle spieren, maar de prikkel waar pees en kracht op reageren is de zwaarte, en die levert lopen niet in de vorm die telt (Bohm 2015, Llanos-Lagos 2024: licht werk gaf geen winst). Wel geldt dezelfde afstand als voor de beendag: geen zwaar kuitwerk op de dag voor een harde loop of een tocht. [Gok voor die afstand, afgeleid uit K2]
- De plaats in de week en de uren ertussen staan in Forge lopen bergen en kracht (48 uur, 72 na dalen, 6 uur op dezelfde dag) en veranderen hier niet.

Lopen verlaagt het krachtdoel dus alleen via K1. Het verhoogt geen doel en vult geen balk.

## Het advies per spier

Getallen zijn fractionele harde sets per week: minimum, doel, maximum. Het maximum is de grens waarboven het advies geen winst meer verwacht, geen verbod.

Doelspieren:

- Quadriceps: kracht. Minimum 4, doel 8, maximum 10. In een week met drie of meer beenzware duurdagen doel 6 (K1). Draagt het dalen en de rugzak; trage afdaling in step-downs hoort erbij. [Waarschijnlijk stand, Gok getal]
- Hamstrings: kracht. Minimum 4, doel 8, maximum 10. Zware loopweek 6. Werkt bergop het hardst mee (Franz en Kram). [Waarschijnlijk stand, Gok getal]
- Bilspieren: kracht. Minimum 4, doel 8, maximum 10. Zware loopweek 6. Bron van het klimwerk (Roberts en Belliveau). [Waarschijnlijk stand, Gok getal]
- Kuiten: kracht, niet groei. Minimum 4, doel 8, maximum 10. Zakt niet in een zware loopweek. Zwaar, volle beweging, staand en met gebogen knie. [Waarschijnlijk richting, Gok getal]
- Borst: onderhoud. Minimum 4, doel 4, maximum 6. [Waarschijnlijk]
- Lats: onderhoud. Minimum 4, doel 4, maximum 6. [Waarschijnlijk]
- Bovenrug: onderhoud. Minimum 4, doel 4, maximum 6; de eerste die naar 6 gaat als er tijd over is, vanwege de rugzak. [Waarschijnlijk stand, Gok voor de voorrang]
- Delts zij: onderhoud. Minimum 4, doel 4, maximum 6. [Waarschijnlijk]
- Delts achter: onderhoud. Minimum 4, doel 4, maximum 6. [Waarschijnlijk]
- Biceps: onderhoud. Minimum 4, doel 4, maximum 6. Komt grotendeels al uit trekoefeningen. [Waarschijnlijk]
- Triceps: onderhoud. Minimum 4, doel 4, maximum 6. Komt grotendeels al uit drukoefeningen; stokken op een tocht vragen duurkracht, geen massa. [Waarschijnlijk stand, Gok voor de stokken]

Meelifters (nu zonder eigen doel):

- Tibialis: wordt doelspier met 2 (K3). Minimum 0, doel 2, maximum 4. Geen studie gevonden die een getal draagt. [Gok]
- Heupabductoren: geen eigen doel. Eenbenig werk (step-up, step-down, split squat) belast ze mee. Of losse abductietraining lopers beschermt heb ik niet kunnen vaststellen; mijn zoekopdracht gaf geen bruikbare studie. [Gok]
- Adductoren: geen eigen doel. [Gok]
- Onderrug: geen eigen doel; krijgt werk uit het heupscharnier dat voor hamstrings en bil al op 8 staat. [Gok]
- Core: geen eigen doel in sets. De romp wordt moe van een rugzak (Blacker 2010), maar er is geen bron die zegt hoeveel harde sets dat vraagt, en de bestaande rompoefeningen in de bergblokken blijven. [Gok]
- Delts voor: geen eigen doel; krijgen genoeg uit het drukken voor borst op onderhoud. [Gok]
- Onderarmen: geen eigen doel. [Gok]
- Monnikskap: geen eigen doel; draagt de schouderbanden, krijgt werk uit roeien en het heupscharnier. [Gok]

Past het in de tijd: mijn rekensom op de oefeningen in de lijst komt voor dit advies uit op ongeveer 24 tot 30 werksets per week, omdat samengestelde oefeningen meerdere spieren tegelijk vullen. Dat zijn twee trainingen van 45 tot 60 minuten (regel B5). In een zware loopweek, met de benen op 6, past het in twee keer 45 minuten. [Gok]

## Wat afwijkt van het voorstel

1. Kuiten op kracht in plaats van groei. In sets 8 in plaats van 10; het echte verschil is zwaardere last en lagere herhalingen. De regel dat de kuit bij een loop- of bergdoel nooit onder 4 komt (K3) blijft.
2. De tekst onder de keuze. Het ontwerp heeft op regel 185 "Benen op kracht, de rest op onderhoud." en bij open vraag 4 "benen op kracht, kuiten op groei, bovenlichaam op onderhoud". Voorstel voor beide: "Benen en kuiten op kracht, bovenlichaam op onderhoud."
3. Tibialis krijgt bij dit doel 2 en wordt daarmee doelspier. Dat staat al in K3 maar niet in het voorstel van het ontwerp.
4. Niet afwijkend, wel nieuw vastgelegd: de benen staan op 8 maar zakken via K1 vaak naar 6. Het scherm moet dat laten zien als gevolg van de loopweek, niet als een lager doel. Het ontwerp doet dat al in paragraaf 6.
5. Een bovengrens voor de stand kracht (10) bestaat niet in `BUDGET_ADVICE`. Als de bouwer een maximum per stand nodig heeft, is 10 het voorstel.

## Wat het betekent voor de app

- Het doel Lopen en bergen wordt een vaste set standen: quadriceps, hamstrings, bilspieren en kuiten op kracht; de zeven doelspieren van het bovenlichaam op onderhoud; tibialis op 2. `referenceTargets` kan dit al aan, want het neemt per spier een stand of een getal.
- Niets nieuws nodig voor lopen: K1 en de bestaande afstanden doen het werk.
- Bij krappe tijd gaat de bovenrug als laatste van 6 naar 4 en de benen en kuiten blijven staan. Dat is een keuze in de volgorde van inkorten, geen nieuwe regel. [Gok]
- Alles blijft per spier te overschrijven, zoals het ontwerp al zegt.

## Wat nog onzeker is

- Geen enkele studie vergelijkt sets per spier per week bij recreatieve lopers of bergwandelaars. De standen staan redelijk, de getallen 8, 4 en 2 zijn een vertaling.
- De loopstudies meten prestatie op de baan of de band, bij getrainde lopers. Of dezelfde winst geldt voor iemand die rustig tot 10 km loopt is aannemelijk, niet gemeten. De winst van zware kracht was groter bij hogere snelheden en fittere lopers (Llanos-Lagos), dus voor een rustige loper mogelijk kleiner.
- Voor bergwandelen met rugzak is er geen trainingsstudie bij wandelaars; Knapik gaat over soldaten met zwaardere lasten.
- De kuitstudie van Albracht is één studie met 13 mensen. De keuze voor kracht boven groei rust op die studie plus de peesliteratuur; het is een richting, geen bewezen verschil.
- Heupabductoren, core en tibialis: geen bron gevonden die een getal draagt. Ze blijven een gok.
- Ouderen hebben meer nodig om massa te houden (Bickel). Voor een gebruiker boven de 60 is 4 op het bovenlichaam mogelijk te weinig; 6 is dan het veiliger advies. [Gok]
- Geen bron zegt of zwaar kuitwerk een dag voor een harde loop schaadt; de afstand is afgeleid.

## Bronnen (nieuw hier)

Van al deze bronnen las ik de samenvatting in Europe PMC.

- Blagrove RC, Howatson G, Hayes PR. Effects of strength training on the physiological determinants of middle- and long-distance running performance: a systematic review. Sports Med 2018. https://doi.org/10.1007/s40279-017-0835-7
- Llanos-Lagos C e.a. Effect of strength training programs in middle- and long-distance runners' economy at different running speeds: a systematic review with meta-analysis. Sports Med 2024. https://doi.org/10.1007/s40279-023-01978-y
- Rønnestad BR, Mujika I. Optimizing strength training for running and cycling endurance performance: a review. Scand J Med Sci Sports 2014. https://doi.org/10.1111/sms.12104
- Lauersen JB, Andersen TE, Andersen LB. Strength training as superior, dose-dependent and safe prevention of acute and overuse sports injuries. Br J Sports Med 2018. https://doi.org/10.1136/bjsports-2018-099078
- Roberts TJ, Belliveau RA. Sources of mechanical power for uphill running in humans. J Exp Biol 2005. https://doi.org/10.1242/jeb.01555
- Franz JR, Kram R. The effects of grade and speed on leg muscle activations during walking. Gait Posture 2012. https://doi.org/10.1016/j.gaitpost.2011.08.025
- Dorn TW, Schache AG, Pandy MG. Muscular strategy shift in human running: dependence of running speed on hip and ankle muscle performance. J Exp Biol 2012. https://doi.org/10.1242/jeb.064527
- Albracht K, Arampatzis A. Exercise-induced changes in triceps surae tendon stiffness and muscle strength affect running economy in humans. Eur J Appl Physiol 2013. https://doi.org/10.1007/s00421-012-2585-4
- Bohm S, Mersmann F, Arampatzis A. Human tendon adaptation in response to mechanical loading: a systematic review and meta-analysis of exercise intervention studies on healthy adults. Sports Med Open 2015. https://doi.org/10.1186/s40798-015-0009-9
- Devita P e.a. The relationships between age and running biomechanics. Med Sci Sports Exerc 2016. https://doi.org/10.1249/mss.0000000000000744
- Myers MJ, Steudel K. Effect of limb mass and its distribution on the energetic cost of running. J Exp Biol 1985. https://doi.org/10.1242/jeb.116.1.363
- Teunissen LP, Grabowski A, Kram R. Effects of independently altering body weight and body mass on the metabolic cost of running. J Exp Biol 2007. https://doi.org/10.1242/jeb.004481
- Knapik JJ e.a. A systematic review of the effects of physical training on load carriage performance. J Strength Cond Res 2012. https://doi.org/10.1519/jsc.0b013e3182429853
- Rønnestad BR, Nymark BS, Raastad T. Effects of in-season strength maintenance training frequency in professional soccer players. J Strength Cond Res 2011. https://doi.org/10.1519/jsc.0b013e31822dcd96

Al in de repo en hier hergebruikt: Schumann 2022, Bontemps 2020, Blacker 2010, Simpson 2011, Hamner 2010, Kinoshita 2023, Iversen 2021, Bickel 2011 (https://doi.org/10.1249/mss.0b013e318207c15d) en Spiering 2021 (https://doi.org/10.1519/jsc.0000000000003964); van die laatste twee las ik de samenvatting opnieuw.

## Alleen de titel gezien, niet gebruikt voor een conclusie

- Beattie K e.a. The effect of strength training on performance indicators in distance runners. J Strength Cond Res 2017. https://doi.org/10.1519/JSC.0000000000001464. Bestaat volgens Crossref; de samenvatting kon ik niet openen.
- Een overzicht van heupkracht en loopblessures heb ik gezocht en niet gevonden; dat is geen bewijs dat het niet bestaat.
