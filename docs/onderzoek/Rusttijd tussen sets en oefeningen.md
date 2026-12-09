# Rusttijd tussen sets en tussen oefeningen

Onderzoek bij I-335, 8 december 2026. Rol: Scout, sportwetenschap. Nog niets gebouwd; dit is een voorstel voor het gesprek met de eigenaar.

Zekerheid staat bij elke bewering, met dezelfde woorden als in de andere Forge-rapporten: [Zeker] (meerdere consistente studies of een richtlijn, of zelf in de code gelezen), [Waarschijnlijk] (een review of een paar kleine studies die dezelfde kant op wijzen), [Gok] (eigen afleiding, expertmening of een rekenvoorbeeld). Waar ik alleen een samenvatting las, staat dat erbij.

## 1. Wat er al stond

Dit onderwerp is niet nieuw in de repo. Ik herhaal het niet, ik bouw erop voort.

- `Forge volume frequentie en onderhoud 2026-12-01.md`, hoofdstuk 7, bespreekt Schoenfeld 2016, Singer 2024 en Grgic 2018 en vat samen: voor spiergroei is meer dan ongeveer 90 seconden niet nodig, voor zware kracht liever 2 tot 3 minuten. Het geeft ook de rekensom van ongeveer 3 minuten per zware set.
- `Forge pijn materiaal en tijd 2026-12-01.md`, hoofdstuk 4, geeft de regel voor weinig tijd: rust verkorten als laatste stap, nooit onder 1 minuut en niet onder 2 minuten bij zware samengestelde oefeningen voor een getrainde gebruiker (Iversen 2021).
- `RIR en RPE in krachtapps.md` zegt dat herhalingen over opeenvolgende sets meer dalen bij zware lasten en sets dicht bij falen (Willardson), en meldt uitdrukkelijk dat er geen bruikbare getallen gevonden zijn voor de rust tussen twee oefeningen.
- `Warming up voor krachttraining.md` en besluit `2026-10-23-opwarmen-per-spiergroep.md`: na de laatste opwarmset 60 tot 90 seconden rust.
- Besluit `2026-10-26-kracht-vermoeidheid-en-grove-stap.md`: de daling per set wordt per oefening geleerd uit je eigen sets, juist omdat rust, last en oefening die daling bepalen.

## 2. Wat de app nu doet

Zelf gelezen in `src/engine/forgeWorkout.ts` (functies `estimatedRest`, `restFor`, `tickRow`) en `src/engine/strengthSettings.ts`. [Zeker]

- De rust na een werkset is een schatting per oefening: 3 minuten voor een samengestelde oefening met de stang bij 8 herhalingen of minder; 2,5 minuut voor een andere samengestelde oefening bij 6 of minder; 2 minuten voor de overige samengestelde oefeningen; 1,5 minuut voor een geïsoleerde oefening; 1 minuut voor kuit, scheen, core en heup (abductie, adductie). De barbell hip thrust valt onder heupscharnier en krijgt dus 3 minuten bij zwaar werk.
- Volgorde van voorrang: je eigen rusttijd per oefening (`restSeconds`), dan de rust uit een geïmporteerd programma, dan de schatting.
- Na de laatste opwarmset: 90 seconden na een opbouw, 60 na één aanloopset, nooit langer dan de eigen rust van de oefening.
- De timer start op het moment dat je de set afvinkt. Ombouwen, schijven wisselen en naar het volgende toestel lopen vallen dus binnen de rust.
- Tussen twee oefeningen: na de laatste werkset van een oefening loopt de timer met de rust van die oefening, dus van de oefening die je net af hebt, niet van de volgende. Na de allerlaatste set van de training geen timer. Er is een instelling voor een eigen klank als de rust eindigt en er een nieuwe oefening volgt.
- De signalen (geluid, trillen, vooraankondiging) zijn instelbaar in de groep Training.

De vraag van de eigenaar gaat dus niet over een leeg terrein, maar over de vraag of deze getallen kloppen en wat er bij het wisselen van oefening moet gebeuren.

## 3. Wat het onderzoek zegt

### 3.1 Rust en spiergroei

- Grgic, Lazinica, Mikulic, Krieger en Schoenfeld (2017, European Journal of Sport Science 17(8), blz. 983 tot 993, DOI 10.1080/17461391.2017.1340524): systematisch overzicht van zes studies, korte rust (60 seconden of minder) tegen lange rust (meer dan 60 seconden). Beide werken voor spiergroei; bij getrainde mensen met gevoelige metingen is er een mogelijk voordeel voor langere rust. [Waarschijnlijk], samenvatting gelezen.
- Schoenfeld e.a. (2016, al besproken in het volumerapport): 3 minuten gaf meer groei van de voorkant van het bovenbeen dan 1 minuut bij getrainde mannen. Voor de armen was het verschil niet significant. [Waarschijnlijk], één kleine studie.
- Singer e.a. (2024, Frontiers in Sports and Active Living 6, DOI 10.3389/fspor.2024.1429789, volledige tekst gelezen): Bayesiaanse meta-analyse van 9 studies met in totaal ongeveer 185 deelnemers (mijn optelsom uit hun tabel), waarvan 6 studies met ongetrainde mensen. Langer dan 60 seconden tegen 60 of korter: voor de arm een gestandaardiseerd verschil van 0,13, voor het bovenbeen 0,17, voor het hele lichaam min 0,08, en bij alle drie valt nul binnen de onzekerheid. In gewone woorden: langer rusten geeft hooguit een klein voordeel voor groei, eerder in de benen dan in de armen, en boven ongeveer 90 seconden zien ze geen verschil meer. De auteurs vinden dat het oude advies van 30 tot 90 seconden voor spiergroei herzien moet worden en zeggen dat de rust zou moeten afhangen van de soort oefening, maar ze hebben dat niet per oefeningsoort kunnen toetsen. [Waarschijnlijk]
- Longo e.a. (2022, Journal of Strength and Conditioning Research 36(6), blz. 1554 tot 1559, PubMed 35622106): 28 mensen, 10 weken beenstrekken op één been op 80% van hun maximum, 1 tegen 3 minuten rust. Met 3 minuten groeide de quadriceps ongeveer 13%, met 1 minuut ongeveer 7%. Maar wie met 1 minuut rust extra sets deed tot hetzelfde totale volume (gewicht maal herhalingen), groeide net zo veel als met 3 minuten. Kracht steeg in alle groepen gelijk. In gewone woorden: korte rust is niet slecht op zich; hij kost herhalingen, en die verloren herhalingen kosten groei. [Waarschijnlijk], één kleine studie, alleen samenvatting gelezen.

Wat ik daaruit afleid: voor spiergroei is de rust vooral een middel om genoeg goede herhalingen te halen. Wie kort rust en extra sets doet, haalt hetzelfde; wie kort rust en evenveel sets doet, krijgt iets minder. [Waarschijnlijk] voor de richting.

### 3.2 Rust en kracht

- Grgic e.a. (2018, Sports Medicine 48(1), al besproken): voor getrainde mensen lijkt meer dan 2 minuten nodig voor maximale krachtwinst, voor ongetrainden volstaat 60 tot 120 seconden. [Waarschijnlijk]
- De Salles e.a. (2009, Sports Medicine 39(9), blz. 765 tot 777, PubMed 19691365): overzicht van 35 studies. Bij lasten tussen 50 en 90% van je maximum geeft 3 tot 5 minuten rust meer herhalingen over meerdere sets, en op langere termijn meer krachtwinst, toegeschreven aan meer en zwaarder werk. [Waarschijnlijk], samenvatting gelezen.
- ACSM 2009 (Ratamess e.a., DOI 10.1249/MSS.0b013e3181915670): voor zware sets van 1 tot 6 herhalingsmaximum 3 tot 5 minuten, voor 6 tot 12 herhalingsmaximum 1 tot 2 minuten. [Zeker] dat dit het advies van toen was, samenvatting gelezen.
- ACSM 2026 (Currier e.a., Medicine and Science in Sports and Exercise 58(4), blz. 851 tot 872, DOI 10.1249/MSS.0000000000003897, volledige tekst deels gelezen): een overzicht van overzichten. Voor kracht vinden ze geen effect van korte (onder 1 minuut) tegen lange rust (twee reviews, bewijskwaliteit 63% van het maximum). Voor spiergroei is het effect onbepaald (vier reviews, 44%). Ze noemen dat oudere richtlijnen 2 tot 3 minuten adviseerden, maar herhalen dat advies niet. [Zeker] dat de nieuwste richtlijn geen rusttijd voorschrijft.

In gewone woorden: de nieuwste richtlijn zegt dat de rusttijd veel minder uitmaakt dan sets, zwaarte en inzet. Studies die het verschil wel vinden, vinden het vooral bij zware samengestelde oefeningen en getrainde mensen, en via het aantal herhalingen dat je haalt. Er is dus geen tegenspraak tussen Grgic en ACSM 2026; ze kijken met een andere lens. [Waarschijnlijk]

### 3.3 Groot en samengesteld tegenover klein en geïsoleerd

- Senna e.a. (2016, Journal of Strength and Conditioning Research 30(3), blz. 710 tot 716): 5 sets op een 3RM-last met 1, 2, 3 en 5 minuten rust. Voor de vlinder op de machine (één gewricht) was 2 minuten genoeg om de herhalingen stabiel te houden, voor bankdrukken met de stang (samengesteld) 3 tot 5 minuten. [Waarschijnlijk], één studie, samenvatting gelezen.
- Senna e.a. (2011, Journal of Strength and Conditioning Research 25(11), PubMed 21993029): met 1, 3 en 5 minuten gedroegen samengestelde en geïsoleerde oefeningen zich vergelijkbaar, en langere rust gaf bij beide meer herhalingen. [Gok] voor wat dit precies zegt; ik kon alleen een korte samenvatting lezen.
- Willardson (2006, Journal of Strength and Conditioning Research 20(4), blz. 978 tot 984, PubMed 17194236): de last is de belangrijkste bepaler van de rust bij krachttraining. Volgens een bron die hem citeert noemt hij 3 tot 5 minuten voor zware krachtsets. [Waarschijnlijk] voor de richting, het getal uit een tweede hand.
- Singer 2024 noemt de complexiteit van een oefening als reden om de rust per oefening te laten verschillen, zonder het te kunnen toetsen. [Gok] als bewijs, wel een zinnige redenering.

Wat ik daaruit afleid: hoe meer spiermassa en hoe zwaarder de last, hoe langer de rust die nodig is om de volgende set even goed te doen. De verdeling die de app nu heeft (zwaar met de stang 3 minuten, samengesteld 2 tot 2,5, geïsoleerd 1,5) past bij Senna 2016 en ACSM 2009. [Waarschijnlijk]

### 3.4 Core, kuiten en kleine spieren

Voor de rust tussen sets van core-oefeningen (plank, ab wheel, Pallof press) vond ik geen studie die rusttijden vergelijkt. Studies met planks gebruiken meestal 1 minuut tussen sets als protocolkeuze, niet als uitkomst. Een studie met een rugstrekkertest (Biering-Sørensen) vond dat 3, 6 en zelfs 9 minuten niet genoeg waren om een maximale houding volledig te herhalen; dat gaat over volledige uitputting en past niet op gewone core-sets. [Gok] dat 1 minuut voor core genoeg is; het is gangbare praktijk, geen bewijs.

Voor kuit en scheen vond ik niets specifieks. Het past bij de richting van Senna 2016 (één gewricht, minder massa, sneller herstel), maar bij een zware kuitset met weinig herhalingen (`Forge doel lopen en bergen 2026-12-03.md` kiest voor kuiten bewust zware krachtsets) ligt 90 seconden meer voor de hand dan 60. [Gok]

### 3.5 Tussen oefeningen

Hier is het bewijs het dunst, zoals het RIR-rapport al vaststelde.

- Miranda e.a. (2009, Journal of Sports Science and Medicine 8, blz. 388 en verder): 12 getrainde mannen, vijf bovenlichaamoefeningen, 3 sets op een 8RM-last. Met 3 minuten tussen sets en tussen oefeningen haalden ze bij elke oefening meer volume dan met 1 minuut. [Waarschijnlijk], samenvatting gelezen.
- Senna e.a. (2009, Journal of Sports Science and Medicine 8(2), blz. 197 tot 202, volledige tekst): 14 getrainde mannen, drie oefeningen voor boven of onder, 10RM tot falen, 2 of 5 minuten tussen sets en oefeningen. Met 5 minuten 81 tegen 67 herhalingen in totaal voor de benen, 84 tegen 71 voor boven. De oefeningen aan het eind van de training leden het meest onder korte rust. De auteurs zeggen zelf dat hun opzet de rust tussen oefeningen niet los van de rust tussen sets meet. [Waarschijnlijk]
- Matos e.a. (2021, Journal of Strength and Conditioning Research 35(6), blz. 1628 tot 1635, PubMed 34027921): een reeks borst- of rugoefeningen, 3 sets op 8RM, 60, 90 of 120 seconden tussen sets en oefeningen. Met 120 seconden hielden ze hun herhalingen het best vast. [Waarschijnlijk], samenvatting gelezen.
- De volgorde-studies uit het RIR-rapport (Simão 2012, Spreuwenberg 2006, Soares 2016) laten zien dat een oefening die na andere oefeningen voor dezelfde spieren komt, minder herhalingen haalt, ook met normale rust. [Waarschijnlijk]
- Voor uithoudingswerk in een circuit wordt in overzichten 30 seconden tussen oefeningen voor andere spiergroepen genoemd en ongeveer 3 minuten tussen oefeningen voor dezelfde spiergroepen. Dat is een praktijkadvies, geen getoetste uitkomst. [Gok]

Wat ik daaruit afleid: wat telt bij een wissel is of de volgende oefening dezelfde spieren vraagt. Bankdrukken gevolgd door schuin drukken vraagt dezelfde rust als een set binnen bankdrukken. Een beenpers gevolgd door een lat pulldown vraagt dat niet: de rugspieren zijn fris, alleen ademhaling en hartslag moeten even zakken. De app gebruikt nu de rust van de vorige oefening, terwijl de vraag is wat de volgende oefening nodig heeft. [Gok] voor de regel, maar hij volgt direct uit het mechanisme dat al deze studies laten zien.

### 3.6 Zelf je rust kiezen

- Ibbott e.a. (2019, International Journal of Sports Physiology and Performance): 16 krachtsporters, squat 5 sets van 5. Zelf gekozen rust gaf dezelfde prestatie als vast 3 of 5 minuten; de sporters varieerden hun rust uit zichzelf. Een tweede studie van dezelfde groep (Perceptual and Motor Skills 2019) vond dat de zelfgekozen rust redelijk stabiel was van sessie tot sessie. [Waarschijnlijk], samenvattingen gelezen.
- Alonso-Aubin e.a. (2024, Journal of Functional Morphology and Kinesiology 9(4), artikel 200, volledige tekst): 13 getrainde mannen, squat 5 sets van 4 op 80%. Zelf gekozen rust (begon rond 97 seconden en liep op per set) tegen vast 2 minuten: geen verschil in snelheid, snelheidsverlies of zwaarte. Klein en eenmalig. [Waarschijnlijk]
- Een andere studie met getrainde mensen op 10RM vond dat zij hun rust eerder te lang dan te kort kozen (ongeveer 3,7 tegen 2,4 minuten) zonder betere prestatie. [Gok], alleen via een zoekresultaat gezien, auteurs niet nagelopen.
- Silva e.a. (2018, Sports 6(4), artikel 134, volledige tekst): 415 sportschoolbezoekers in Brazilië. Van wie de rust bijhield, rustte bijna 9 op de 10 een minuut of korter. [Zeker] voor wat ze zeiden te doen, het is zelfrapportage.

Wat ik daaruit afleid: een timer is vooral nuttig als ondergrens, zodat je niet te vroeg begint. Langer rusten schaadt de prestatie niet, het kost alleen tijd. Getrainde mensen voelen zelf goed aan wanneer ze klaar zijn. [Waarschijnlijk]

### 3.7 Verschillen tussen mensen

- Ratamess e.a. (2012, Journal of Strength and Conditioning Research): bij bankdrukken op 75% verloren vrouwen minder herhalingen bij korte rust dan mannen, en sterkere mannen meer dan minder sterke. De auteurs suggereren dat korte rust bij vrouwen vaker volstaat. [Waarschijnlijk], één studie, samenvatting gelezen.
- Villanueva, Lane en Schroeder (2015, European Journal of Applied Physiology 115(2), blz. 295 tot 308): bij oudere mannen gaf korte rust over 8 weken goede of betere resultaten dan lange rust. [Waarschijnlijk], samenvatting gelezen.
- Grgic 2018: ongetrainden hebben minder rust nodig dan getrainden.

Wat ik daaruit afleid: hoe sterker en hoe zwaarder, hoe meer rust; het verschil tussen mensen is groter dan dat een vaste regel per geslacht of leeftijd het netjes vangt. Een eigen waarde per oefening, die de app al heeft, is de betere knop dan een regel per persoonsgroep. [Gok]

### 3.8 Gewicht wisselen en ombouwen

Hier vond ik geen onderzoek. Wat volgt is redenering. [Gok]

- Binnen een oefening: de timer start bij het afvinken, dus schijven wisselen voor een lichtere terugset of een zwaardere topset valt binnen de rust. Bij een stang kost dat ongeveer 20 tot 40 seconden, bij een toestel met een pen een paar seconden (eigen schatting, niet gemeten). Bij 2 tot 3 minuten rust is dat een klein deel. Extra seconden toevoegen voor het wisselen is niet nodig: rust is ook rust als je schijven sjouwt, al is het geen volledige rust.
- Een oefening met één been of één arm (split squat, eenarmige roei): de ene kant rust terwijl de andere werkt. De rust begint als beide kanten klaar zijn, zoals de app nu ook doet bij het afvinken. Geen extra regel nodig.
- Tussen oefeningen: ombouwen (een rek op hoogte zetten, een bank verstellen, naar een ander toestel lopen) kost meer tijd, maar valt ook binnen de timer. Bij een wissel naar andere spieren betekent dat dat je vaak al klaar bent als je opgebouwd hebt. Bij een wissel naar dezelfde spieren komen er opwarmsets, en die zijn zelf de overgang: na de laatste opwarmset geldt al 60 tot 90 seconden.
- Een rekenvoorbeeld voor de tijd: wie na elke oefening de volle rust van een zware stangoefening (3 minuten) afwacht terwijl de volgende oefening andere spieren vraagt, verliest bij vijf oefeningen ongeveer 4 tot 6 minuten per training. Dat is niet veel, maar het is tijd zonder nut.

## 4. Voorstel voor engine-regels

Alleen voorstellen. Elke keuze instelbaar, advies als standaard, volgens CLAUDE.md.

R1. Rust tussen werksets houdt de huidige schatting, met één bijstelling.
Zware samengestelde oefening met de stang, 8 herhalingen of minder: 3:00. Andere samengestelde oefening: 2:30 bij 6 herhalingen of minder, anders 2:00. Geïsoleerde oefening: 1:30. Core, heup (abductie, adductie) en scheen: 1:00. Bijstelling: kuit bij 8 herhalingen of minder 1:30 in plaats van 1:00, omdat de kuitsets voor lopen en bergen bewust zwaar zijn. [Waarschijnlijk] voor de indeling naar grootte en zwaarte (Senna 2016, ACSM 2009, Grgic 2018), [Gok] voor de precieze grenzen en voor de kuitregel.

R2. Rust bij een wissel van oefening volgt de volgende oefening, niet de vorige.
Deelt de volgende oefening een hoofdspier met wat je net deed: de werkrust van de volgende oefening, of korter als er opwarmsets komen (die hebben hun eigen rust). Deelt hij geen hoofdspier: een korte wisselrust van 1:30 na een zware samengestelde oefening en 1:00 na de rest. De hoofdspieren staan al in de spierkaart (`doneBefore` gebruikt ze voor het opwarmen), dus er is geen nieuwe indeling nodig. [Gok] voor de regel en de getallen; de richting volgt uit Senna 2009, Miranda 2009 en de volgorde-studies.

R3. De timer is een ondergrens, geen opdracht.
Het signaal zegt dat je kunt beginnen. Langer rusten is nooit fout en de app zegt daar niets over. [Waarschijnlijk] (Ibbott 2019, Alonso-Aubin 2024, ACSM 2026).

R4. Geen extra tijd voor ombouwen of gewicht wisselen.
De timer start bij het afvinken en het ombouwen valt erbinnen. [Gok]

R5. Bij weinig tijd blijft de bestaande volgorde uit het tijdrapport gelden.
Rust verkorten is de laatste stap, nooit onder 1:00 en niet onder 2:00 bij zware samengestelde oefeningen. Korte rust kost herhalingen; wie korter rust, krijgt dezelfde prikkel alleen met meer sets (Longo 2022). [Waarschijnlijk]

R6. Een eigen rust per oefening blijft voorgaan op alles, ook op R2.
Wie voor een oefening zelf een tijd heeft gekozen, krijgt die tijd, ook als eerste rust na een wissel. [Gok] voor de keuze; het past bij hoe de app nu al werkt.

R7. Leren uit je eigen rust: alleen tonen, niet zelf aanpassen.
Uit de tijden van het afvinken is je echte rust per oefening af te lezen. Een mogelijk latere stap is dat de app bij een groot en stabiel verschil een voorstel doet ("Je rust bij deze oefening meestal 2:30; zal ik dat je rusttijd maken?"). Nooit stil. Kanttekening: wie alle sets in één keer afvinkt, geeft geen bruikbare tijden. [Gok]

Wat dit doet met het leren van vermoeidheid per set (besluit 26 oktober): dat getal is geleerd met de rust die je echt nam. Verandert de rust flink, dan klopt het geleerde getal een tijd minder goed; de krimp naar 3% en het doorleren vangen dat op. Geen extra regel nodig. [Gok]

## 5. Advies: voorschrijven of instelbaar

Allebei, en grotendeels zoals het nu is. De app schrijft per oefening een rusttijd voor als standaard en je kunt hem per oefening en in grote lijnen zelf instellen.

Waarom voorschrijven: zonder voorschrift rust bijna iedereen kort (Silva 2018) en verliest daardoor herhalingen bij zware oefeningen (de Salles 2009, Senna 2009). Een standaard per oefening beschermt de kwaliteit van de zware sets.

Waarom instelbaar: de nieuwste richtlijn ziet weinig verschil (ACSM 2026), getrainde mensen kiezen hun rust goed zelf (Ibbott 2019), en mensen verschillen (Ratamess 2012, Villanueva 2015). Een harde opdracht past daar niet bij.

Concreet voorstel voor instellingen, in de groep Training onder In de sportschool:

- Rusttijd (bestaat per oefening; nieuw als algemene keuze): Advies, per oefening geschat (standaard); Korter, ongeveer een kwart minder, nooit onder 1:00 en niet onder 2:00 bij zware stangoefeningen; Langer, ongeveer een kwart meer. Uitleg in één zin: "Zwaar en samengesteld rust langer dan klein en geïsoleerd; langer rusten mag altijd."
- Rust bij een nieuwe oefening (nieuw): Volgens de volgende oefening (standaard, R2); Zoals de vorige oefening (het gedrag van nu); Geen timer. Uitleg: "Gaat de volgende oefening over andere spieren, dan is een korte pauze genoeg."
- Eigen rust per oefening: blijft zoals nu, in het menu van de oefening, en wint altijd.
- Rust na het opwarmen: blijft vast op 90 en 60 seconden (besluit 23 oktober).

Standaardwaarden samengevat in zinnen: 3 minuten voor zwaar werk met de stang, 2 tot 2,5 minuut voor andere samengestelde oefeningen, 1,5 minuut voor geïsoleerde oefeningen en zware kuitsets, 1 minuut voor core, heup en scheen, en bij een wissel naar andere spieren 1 tot 1,5 minuut.

Dit is geen wijziging van de planning, alleen van de timer in een training, dus geen voorstel met Akkoord nodig. Het blijft wel een keuze die de eigenaar maakt.

## 6. Wat het onderzoek zegt, wat het betekent voor de app, wat nog onzeker is

Wat het onderzoek zegt. Langere rust geeft meer herhalingen per set, vooral bij zware en samengestelde oefeningen en bij getrainde mensen. Voor kracht lijkt meer dan 2 minuten zinvol bij zwaar werk (Grgic 2018, de Salles 2009), voor spiergroei geeft rust boven ongeveer 90 seconden geen aantoonbare extra winst (Singer 2024), en korte rust werkt even goed als je de verloren herhalingen terugwint met extra sets (Longo 2022). De nieuwste richtlijn (ACSM 2026) vindt de rusttijd geen bepalende factor en schrijft hem niet voor. Geïsoleerde oefeningen herstellen sneller dan samengestelde (Senna 2016). Over de rust tussen oefeningen is weinig apart onderzocht; wat er is, laat zien dat korte rust vooral de latere oefeningen in een training raakt (Senna 2009).

Wat het betekent voor de app. De huidige rusttijden per oefening kloppen in grote lijnen met het onderzoek en kunnen blijven. Twee dingen zijn het overwegen waard: bij een wissel de rust laten afhangen van de volgende oefening en of die dezelfde spieren vraagt, en zware kuitsets 1,5 minuut geven. Daarnaast een algemene keuze Korter, Advies of Langer naast de rust per oefening, en de timer uitdrukkelijk als ondergrens tonen. Niets hiervan raakt de planning of de historie.

Wat nog onzeker is. Er is geen studie die de rust tussen oefeningen los van de rust tussen sets meet, dus R2 is een afleiding. Voor core en kuit zijn er geen vergelijkende studies; de getallen daar zijn gangbare praktijk. Bijna alle studies gaan over jonge mannen, veel over ongetrainden, en meten één sessie of een paar weken. De invloed van ombouwen en gewicht wisselen is niet onderzocht. Of leren uit je eigen afvinktijden betrouwbaar genoeg is, kan pas blijken met echte trainingen; dat heb ik niet nagekeken in de gegevens van de gebruiker.

Bij pijn of klachten tijdens of na het trainen is een andere rusttijd geen oplossing: ga dan naar een huisarts of fysiotherapeut.

## Bronnen

- Grgic J, Lazinica B, Mikulic P, Krieger JW, Schoenfeld BJ. The effects of short versus long inter-set rest intervals in resistance training on measures of muscle hypertrophy: a systematic review. Eur J Sport Sci 2017;17(8):983-993. https://doi.org/10.1080/17461391.2017.1340524
- Grgic J, Schoenfeld BJ, Skrepnik M, Davies TB, Mikulic P. Effects of Rest Interval Duration in Resistance Training on Measures of Muscular Strength: A Systematic Review. Sports Med 2018;48(1):137-151. https://doi.org/10.1007/s40279-017-0788-x
- Schoenfeld BJ, Pope ZK, Benik FM, e.a. Longer Interset Rest Periods Enhance Muscle Strength and Hypertrophy in Resistance-Trained Men. J Strength Cond Res 2016;30(7):1805-1812. https://doi.org/10.1519/jsc.0000000000001272
- Singer A, Wolf M, Generoso L, e.a. Give it a rest: a systematic review with Bayesian meta-analysis on the effect of inter-set rest interval duration on muscle hypertrophy. Front Sports Act Living 2024;6. https://pmc.ncbi.nlm.nih.gov/articles/PMC11349676/
- Longo AR e.a. Volume Load Rather Than Resting Interval Influences Muscle Hypertrophy During High-Intensity Resistance Training. J Strength Cond Res 2022;36(6):1554-1559. https://pubmed.ncbi.nlm.nih.gov/35622106/
- de Salles BF e.a. Rest interval between sets in strength training. Sports Med 2009;39(9):765-777. https://pubmed.ncbi.nlm.nih.gov/19691365/
- Willardson JM. A brief review: factors affecting the length of the rest interval between resistance exercise sets. J Strength Cond Res 2006;20(4):978-984. https://pubmed.ncbi.nlm.nih.gov/17194236/
- Senna G e.a. Effect of different interset rest intervals on performance of single and multijoint exercises with near-maximal loads. J Strength Cond Res 2016;30(3):710-716. https://read.qxmd.com/read/26907842
- Senna G e.a. The effect of rest interval length on multi and single-joint exercise performance and perceived exertion. J Strength Cond Res 2011;25(11):3157-3162. https://pubmed.ncbi.nlm.nih.gov/21993029/
- Senna G, Salles BF, Prestes J, Mello RA, Simão R. Influence of two different rest interval lengths in resistance training sessions for upper and lower body. J Sports Sci Med 2009;8(2):197-202. https://pmc.ncbi.nlm.nih.gov/articles/PMC3761475
- Miranda H e.a. Effect of rest interval length on the volume completed during upper body resistance exercise. J Sports Sci Med 2009;8(3):388 en verder. https://www.jssm.org/jssm-08-388.xml-abst
- Matos F, Ferreira B, Guedes J, Saavedra F, Reis VM e.a. Over de rust tussen sets en oefeningen in een reeks bovenlichaamoefeningen (exacte titel niet nagelopen). J Strength Cond Res 2021;35(6):1628-1635. https://pubmed.ncbi.nlm.nih.gov/34027921/
- Ratamess NA e.a. The effects of rest interval length on acute bench press performance: the influence of gender and muscle strength. J Strength Cond Res 2012. https://stars.library.ucf.edu/scopus2010/4301
- Villanueva MG, Lane CJ, Schroeder ET. Short rest interval lengths between sets optimally enhance body composition and performance with 8 weeks of strength resistance training in older men. Eur J Appl Physiol 2015;115(2):295-308. https://doi.org/10.1007/s00421-014-3014-7
- Ibbott P, Ball N, Welvaert M, Thompson KG. The effect of self-paced and prescribed interset rest strategies on performance in strength training. Int J Sports Physiol Perform 2019. https://researchprofiles.canberra.edu.au/en/publications/the-effect-of-self-paced-and-prescribed-inter-set-rest-strategies/
- Ibbott P, Ball N, Welvaert M, Thompson KG. Variability and impact of self-selected interset rest periods during experienced strength training. Percept Mot Skills 2019. https://researchprofiles.canberra.edu.au/en/publications/variability-and-impact-of-self-selected-interset-rest-periods-dur/
- Alonso-Aubin DA, Hernández-Lougedo J, Cavero-Haro A, Martínez-Guardado I. Acute effect of fixed vs. self-selected rest interval between sets on physiological and performance-related responses. J Funct Morphol Kinesiol 2024;9(4):200. https://pmc.ncbi.nlm.nih.gov/articles/PMC11503322/
- Silva W, Viana R, Santos D, Vancini R, Andrade M, de Lira C. Profiling rest intervals between sets and associated factors in resistance training participants. Sports 2018;6(4):134. https://pmc.ncbi.nlm.nih.gov/articles/PMC6316470/
- Ratamess NA, Alvar BA, Evetoch TK, e.a. (ACSM). Progression models in resistance training for healthy adults. Med Sci Sports Exerc 2009;41(3):687-708. https://pubmed.ncbi.nlm.nih.gov/19204579/
- Currier BS, D'Souza AC, Fiatarone Singh MA, e.a. (ACSM). Resistance Training Prescription for Muscle Function, Hypertrophy, and Physical Performance in Healthy Adults: An Overview of Reviews. Med Sci Sports Exerc 2026;58(4):851-872. https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823
