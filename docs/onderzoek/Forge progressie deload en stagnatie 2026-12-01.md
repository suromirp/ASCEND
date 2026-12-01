# Forge: progressie, autoregulatie, deload en stagnatie

Onderzoeksverslag, 1 december 2026, Scout progressie, onderwerp F van `Forge diepteonderzoek plan 2026-12-01.md`. Aanleiding: I-240, een deterministische generator die oefeningen kiest en wissels voorstelt, waarbij stagnatie een mogelijke reden is om te wisselen. Er is geen code geschreven en niets in `src/` aangeraakt. Alles hieronder is een voorstel voor engine-regels, geen besluit.

Dit bouwt voort op `Kracht loggen en progressie.md` (KR-1 tot KR-12, Epley, Halperin, Hickmott), `RIR en RPE in krachtapps.md` (aangenomen sets, bouwvoorstel) en `notities/Aanvullend onderzoek GR5 voorbereiding/kracht_programma.md` (Bell 2023 en Coleman 2024 kort). Wat daar staat herhaal ik niet; ik heb het nagelezen waar het de nieuwe regels raakt, en waar ik iets anders zag staat dat bij Correcties.

Labels: [Zeker] is meerdere goede studies of een meta-analyse met eenduidige uitkomst. [Waarschijnlijk] is één studie, of afgeleid uit goed bewijs. [Gok] is expertmening, praktijk van programma's of mijn eigen afleiding. Geen medisch advies: pijn of klachten bij een oefening zijn geen reden om door te progresseren, maar om te stoppen en bij aanhouden een arts of fysiotherapeut te raadplegen.

Hoe ik heb gelezen, eerlijk vooraf: alle bronnen zijn via een tool opgehaald die de pagina samenvat. Volledige tekst (of het grootste deel ervan) kreeg ik van Helms 2016, Helms 2018, Bell 2023, Coleman 2024 en Hickmott 2022 (de eerste helft). De rest las ik als samenvatting uit Europe PMC of een instellingsrepository; die staan onder Alleen samenvatting of preprint. De getallen zijn dus zoals de samenvatting ze meldt; de coördinator kan ze met de DOI nalopen.

## 1. Kort

- Sturen op RIR of RPE geeft minstens dezelfde krachtwinst als vaste percentages, en misschien iets meer. Het verschil is klein en in geen enkele studie of meta-analyse duidelijk significant. Dubbele progressie (eerst herhalingen, dan gewicht) en gewicht ophogen geven bij getrainde mensen ongeveer hetzelfde.
- Een geschatte maximumkracht per training is rumoerig. Zelfs een echte 1RM-test heeft een dag-tot-dagspreiding van mediaan ongeveer 4%. Een e1RM uit een set met geschatte RIR heeft er bovenop de RIR-fout van ongeveer één herhaling, dus ruwweg 3%. De huidige plateau-drempel in KR-9 (vier trainingen, 1%) ligt onder die ruis. Voorstel: zes trainingen en een vergelijking van drie tegen drie, met een marge van 3%.
- De open-source programma's definiëren een stall niet met een trend, maar met gemiste doelen: een of drie mislukte trainingen op hetzelfde gewicht. Eerst een andere herhalingenschema of kleinere stap, dan een reset van 10 tot 15%. Geen van de programma's die ik las wisselt de oefening als stall-reactie.
- Voor deload bestaat expertconsensus (Bell 2023: volume omlaag, intensiteit mag blijven, op schema of naar gevoel) maar geen uitkomstbewijs voor een vaste frequentie. De enige gecontroleerde studie (Coleman 2024) liet geen voordeel zien van een week volledig niets doen. Een week met veel minder volume is niet onderzocht.
- Een korte pauze kost weinig. Een week volledig vrij gaf in Coleman geen krachtverlies, alleen minder winst dan doortrainen. Drie weken pauze tussen blokken gaf in Ogasawara 2013 op termijn dezelfde spiergroei als doortrainen. Na een bergweek is het probleem vooral vermoeidheid, geen detraining.
- Er is geen studie die vergelijkt of je bij stagnatie beter kunt deloaden of wisselen. Die keuze is expertmening; hoofdstuk 7 geeft een beslisregel die daar eerlijk over is.

## 2. Progressiemodellen: wat is vergeleken

### Percentage tegen RPE of RIR

- **Helms e.a. 2018** (Frontiers in Physiology, 21 getrainde mannen, 8 weken, squat en bankdrukken 3 keer per week, gelijke sets en herhalingen): beide groepen werden duidelijk sterker. Squat plus 13,9 kg (percentage) tegen plus 17,1 kg (RPE); bankdrukken plus 9,6 tegen plus 10,7 kg. Het verschil was niet significant; de effectgrootte bij de squat was 0,50 ten gunste van RPE. Spiergroei (spierdikte) was gelijk. De auteurs noemen het zelf een voorzichtige bevinding. [Waarschijnlijk, één kleine studie] https://doi.org/10.3389/fphys.2018.00247
- **Graham en Cleather 2021** (JSCR, online 2019, 31 getrainde mannen, 12 weken, squat twee keer per week): sturen op RIR gaf meer winst dan vaste percentages van de 1RM van vooraf: voorste squat plus 11,7% tegen plus 8,3%, achterste squat plus 10,8% tegen plus 7,1%. Een kanttekening die de samenvatting zelf geeft: de RIR-groep trainde gemiddeld op een hogere intensiteit (ongeveer 83% tegen 80%), omdat vaste percentages niet meegroeiden met de kracht. Het voordeel is dus deels dat de percentagegroep te licht werd. [Waarschijnlijk] https://doi.org/10.1519/JSC.0000000000003164
- **Hickmott e.a. 2022** (Sports Medicine Open, meta-analyse, 8 studies naar gewichtssturing, 6 in de krachtanalyse): alle zelfsturende methodes samen plus 2,07 kg op de 1RM ten opzichte van vaste percentages (betrouwbaarheidsinterval min 0,32 tot plus 4,46, niet significant). Alleen RIR of RPE: plus 3,15 kg (interval min 0,14 tot plus 6,45, net niet significant). Stangsnelheid: plus 0,88 kg (niet significant). In gewone woorden: zelfsturing is niet slechter, en waarschijnlijk iets beter, maar met zo weinig studies is het niet te bewijzen. [Waarschijnlijk] https://doi.org/10.1186/s40798-021-00404-9
- **Bao e.a. 2026** (Frontiers in Physiology, netwerk-meta-analyse, 27 studies, 694 deelnemers, alleen squat en sprong): voor de squat-1RM waren APRE (effect 0,59), stangsnelheid (0,41) en variabele weerstand (0,62) beter dan percentages, RPE-sturing niet (0,12, niet significant). Dit is een recente samenvatting die ik niet in volle tekst zag, en de studies zijn vooral van sporters. Het botst niet met Hickmott (ook daar is RPE klein en niet significant), maar nuanceert het verhaal dat RPE-sturing duidelijk wint. [Gok tot Waarschijnlijk, alleen samenvatting] https://doi.org/10.3389/fphys.2026.1823323

### APRE (sets-gestuurd, op basis van herhalingen in een set)

- **Mann e.a. 2010** (JSCR, 23 American-footballspelers van de universiteit, 6 weken voorseizoen): APRE gaf meer winst dan lineaire periodisering bij bankdrukken en geschatte squat-1RM, en meer herhalingen op een vast gewicht. Kleine groep, één team, één seizoen, en de samenvatting geeft de eenheden verwarrend weer (newton voor wat pond lijkt). Het schema zelf (hoe de volgende set wordt bijgesteld) kan ik uit de samenvatting niet afleiden, dus daar zeg ik niets over. [Gok tot Waarschijnlijk, alleen samenvatting] https://doi.org/10.1519/jsc.0b013e3181def4a6

### Stangsnelheid (velocity)

- Hickmott vond voor snelheidssturing geen duidelijk voordeel (plus 0,88 kg, niet significant). **Shattock en Tee 2022** (JSCR, 20 amateur-rugbyspelers, crossover van twee blokken van 6 weken) vonden wel meer winst met snelheid dan met RPE: squat plus 7,5% tegen plus 3,5%, bankdrukken plus 7,7% tegen plus 3,8%. Eén kleine studie bij sporters. [Gok tot Waarschijnlijk, alleen samenvatting] https://doi.org/10.1519/JSC.0000000000003530
- Voor ASCEND is dit grotendeels niet bruikbaar: er is geen snelheidsmeter, en een telefooncamera is hier niet onderzocht door mij. Ik laat velocity buiten de generator.

### Overzichten

- **Greig e.a. 2020** (Sports Medicine) is geen vergelijking maar een begripsstudie: onderzoek naar autoregulatie gebruikt termen als aanpassing, gereedheid en vermoeidheid door elkaar, en de auteurs stellen een kader voor. Het levert geen drempels. [Zeker voor wat het is] https://doi.org/10.1007/s40279-020-01330-8
- **Helms e.a. 2020** (Journal of Human Kinetics, overzicht van 90 studies): RIR-gebaseerde RPE en stangsnelheid worden als praktisch en betrouwbaar beschreven, met "voorlopig" nut. Geen drempels. [Waarschijnlijk, alleen samenvatting] https://doi.org/10.2478/hukin-2020-0011
- **Helms e.a. 2016** (Strength and Conditioning Journal, praktijkartikel, volledige tekst gelezen): verlaag het gewicht als je de doelherhalingen niet haalt, verhoog als sets eindigen met meer dan één over; beginners baseren progressie niet alleen op RIR tot hun schatting getoetst is. Het artikel zegt zelf dat de omrekentabel geen absolute omrekening is en geeft geen regel voor wanneer je gewicht toevoegt. [Gok, expertmening] https://doi.org/10.1519/SSC.0000000000000218

### Dubbele progressie en gewicht tegen herhalingen

- **Plotkin e.a. 2022** (PeerJ, 43 getrainde volwassenen, 8 weken beenoefeningen): gewicht ophogen tegen herhalingen ophogen gaf bijna hetzelfde. Kracht op een dynamische test: plus 2,0 kg voor gewicht (onzeker, interval min 2,4 tot plus 7,8); rectus femoris iets meer groei voor herhalingen (2,8 mm, onzeker). Conclusie van de auteurs: beide zijn bruikbaar. Dit steunt dubbele progressie als gewone vorm, met gewicht als voorkeur voor kracht maar geen verplichting. [Waarschijnlijk, één studie] https://doi.org/10.7717/peerj.14142
- Dubbele progressie als programma-regel: Liftosaur heeft een ingebouwde `dp` (voorbeeld in hun documentatie: herhalingen van 8 naar 12, daarna 5 lb erbij en terug naar 8). Over mislukken zegt de documentatie bij `dp` niets. [Gok, praktijk van een programma] https://www.liftosaur.com/doc/liftoscript

### Wat dit betekent in gewone woorden

Elk van de modellen werkt. Het bewijs dat het ene duidelijk beter is dan het andere ontbreekt. Wat de modellen verschilt is hoe goed ze meebewegen met een slechte of goede dag, en dat is precies wat het huidige model van Forge doet (KR-1 tot KR-5). Dus geen reden om van model te wisselen.

## 3. Stagnatie herkennen: hoeveel ruis zit er in een e1RM

### Wat de meetfout is

- **Echte 1RM-test, dag tot dag.** Grgic e.a. 2020 (systematisch overzicht, 32 studies, 1.595 deelnemers): de intraclass-correlatie (hoe goed twee dagen dezelfde rangorde geven) was mediaan 0,97, maar de variatiecoëfficiënt (de spreiding van dezelfde persoon op twee dagen) was mediaan 4,2% met een bereik van 0,5% tot 12,1%. In gewone woorden: een gemeten maximum is betrouwbaar als je mensen wilt rangschikken, maar dezelfde persoon wijkt gemiddeld ongeveer 4% af van zichzelf. [Zeker] https://doi.org/10.1186/s40798-020-00260-z
- **RIR-schatting.** Halperin e.a. 2022: mensen schatten gemiddeld 0,95 herhaling te weinig over (interval 0,17 tot 1,73); de spreiding tussen mensen was ongeveer 1,45 herhaling; beter dicht bij falen, bij 12 herhalingen of minder en in latere sets; trainingsstatus en boven- of onderlichaam maakten niet uit. [Waarschijnlijk] https://doi.org/10.1007/s40279-021-01559-x
- **Herhalingen bij een percentage.** Nuzzo e.a. 2024 (952 tests, 7.289 mensen, 269 studies): het aantal herhalingen bij een gegeven percentage verschilt sterk per oefening en persoon. Dat is spreiding tussen mensen, geen dag-tot-dagruis, maar het zegt dat een percentagetabel geen vast antwoord geeft. [Zeker voor het patroon] https://doi.org/10.1007/s40279-023-01937-7
- **Mijn afleiding (Gok, rekenwerk).** Met Epley is één herhaling ongeveer 3% van de geschatte kracht (zie KR-1). Een RIR-fout van 0,95 herhaling is dan ongeveer 3%, en een spreiding van 1,45 herhaling ongeveer 4,4%. Direct bij falen is de fout kleiner (een kleine bankdrukstudie die ik niet zelf las vond 0,65, zie het eerdere rapport). Ruwweg is de ruis van één trainingswaarde dus 2 tot 5%, in dezelfde orde als de 4% van een echte test. Een winst van 1 of 2% in één training is niet van ruis te onderscheiden.
- **Wat het gladstrijken doet (Gok, rekenwerk).** Een voortschrijdend gemiddelde dat een deel k van de afstand opschuift (KR-3) vermindert de spreiding van de ruis met een factor wortel uit k gedeeld door (2 min k). Bij k = 0,5 is dat 0,58. Van 2 tot 5% ruis blijft dan ongeveer 1,2 tot 2,9% over. De gladgestreken waarde is dus rustiger, maar een verschil van 1% over vier trainingen zit er nog steeds onder.
- **Drie tegen drie (Gok, rekenwerk).** Het gemiddelde van drie ruwe trainingswaarden heeft een spreiding van ongeveer 0,58 maal de ruis. Het verschil tussen twee zulke gemiddelden heeft ongeveer 0,82 maal de ruis, dus 1,6 tot 4,1%. Een verschil kleiner dan ongeveer 3% is dus niet te onderscheiden van niets.

### Hoe snel moet je vooruitgang zien

- Ter vergelijking: in Coleman 2024 (getrainde volwassenen met minstens een jaar ervaring, hoog volume) steeg de squat-1RM in 9 weken van ongeveer 93 naar 106 kg (deload-groep) en van 96 naar 112 kg (doortrainen), dus ongeveer 14 tot 17% in negen weken, zo'n 1,5 tot 2% per week (eigen berekening uit hun getallen). Dat is een jonge, nog groeiende groep. Een getrainde recreant die al langer traint groeit trager; ik heb geen bron voor een verwachte winst per week bij langer getrainden gevonden. [Waarschijnlijk voor deze groep, Gok voor anderen]
- Gevolg: bij iemand die nog snel groeit komt een echte stagnatie van drie weken zonder winst al vrij duidelijk boven de ruis uit. Bij iemand die langzaam groeit niet. De drempel moet dus langer zijn voor wie langer traint, of de detector moet op iets anders letten dan de e1RM (zie volgende hoofdstuk).

## 4. Hoe open-source programma's een stall definiëren

Gelezen: openbare programma-pagina's van Liftosaur (code AGPL-3.0, de programmateksten zelf heb ik niet op licentie gecontroleerd) en de helppagina's van StrongLifts. Het zijn herschrijvingen in Liftosaur van bekende programma's; de oorspronkelijke posts (GZCLP, nSuns) en het boek van 5/3/1 las ik niet. Er is niets gekopieerd; alleen de ideeën zijn gebruikt. Geen reverse engineering.

- **GZCLP** (zoals Liftosaur het weergeeft, https://www.liftosaur.com/programs/gzclp). Hoofdoefeningen (T1): na een mislukte training blijft het gewicht gelijk en gaat het schema van 5 sets van 3 naar 6 van 2 naar 10 van 1. Na de laatste mislukking: opnieuw een 5RM testen en vanaf stap 1 beginnen, of terug naar 90% (de tekst zegt 10% lager, de code in het programma rekent 85%; de pagina spreekt zichzelf dus tegen). Tweede oefening (T2): 3 van 10, dan 3 van 8, dan 3 van 6; daarna terug naar het gewicht van stap 1 plus een vaste verhoging. Hulpoefeningen (T3): 3 van 15 met een laatste set zo ver mogelijk, gewicht erbij pas vanaf 25 herhalingen, geen regel voor mislukken. Stall is hier dus één mislukte training en het eerste antwoord is een ander herhalingenschema.
- **StrongLifts 5x5** (https://stronglifts.com/5x5/failure/ en https://stronglifts.com/5x5/plateau/). Mislukt 5 van 5: herhaal het gewicht de volgende keer. Na drie keer mislukken op hetzelfde gewicht: stoppen met proberen en ongeveer 10% lichter terugbouwen. Daarna kleinere sprongen (2,5 lb of minder per stap). De pagina geeft zelf geen eenduidig aantal (op één plek "nog één keer proberen", op een andere drie keer) en geen formele plateau-definitie: "zolang je gewicht kunt toevoegen, ga door". Een plateau binnen zes weken wijst volgens de pagina op een startfout; 8 tot 12 weken zonder stall is normaal bij goede startgewichten. Stallt één oefening: alleen die resetten. Stallen meerdere: het hele programma resetten.
- **nSuns** (Liftosaur: https://www.liftosaur.com/programs/nsuns). Winst per week hangt af van de herhalingen op de laatste hoofdset: 0 of 1 herhaling: geen verhoging; 2 tot 3: plus 5 lb; 4 tot 5: plus 10 lb; 6 of meer: plus 15 lb. Haal je "consequent maar één herhaling" of faal je erop, dan 10% van de 1RM af en opnieuw opbouwen. Er is geen vaste deloadweek.
- **5/3/1** (Liftosaur-versie, https://www.liftosaur.com/programs/the531bbb). Na elke cyclus van drie weken (vóór de deload) plus 5 lb op bovenlichaamoefeningen en plus 10 lb op squat en deadlift. Haal je de minimale herhalingen van de laatste set een hele cyclus niet, dan 10 tot 15% van het trainingsgewicht af. Wat Wendler zelf in zijn boeken schrijft, heb ik niet gelezen.
- **Liftosaur-scripts** (https://www.liftosaur.com/doc/liftoscript). `lp` kent een gewichtsverhoging na N geslaagde trainingen en een optionele verlaging na N mislukte; `dp` is dubbele progressie; `sum` verhoogt als het totaal aantal herhalingen over alle sets boven een drempel komt. Een ingebouwde deload is er niet; je zet progressie uit voor een bepaalde week. Het getoonde StrongLifts-voorbeeld telt mislukkingen in een teller en verlaagt na meer dan twee.

### Wat daaruit volgt

- Alle programma's definiëren een stall op een gemist doel (herhalingen of reps op de topset), niet op een geschatte kracht. Dat is slim: het is niet rumoerig.
- De getallen die terugkomen: stall na 1 tot 3 mislukte trainingen op hetzelfde gewicht; reset 10% (StrongLifts, nSuns, GZCLP volgens de tekst), 10 tot 15% (5/3/1), 15% (GZCLP volgens de code).
- Volgorde van reacties: eerst ander herhalingenschema of kleinere stap, dan reset. Wisselen van oefening kwam in de gelezen pagina's niet voor als stall-reactie. [Gok: praktijk van programma's, zonder uitkomstdata, en alleen de pagina's die ik las]

## 5. Deload: nut, vorm, frequentie

### Wat is onderzocht

- **Bell e.a. 2023** (Sports Medicine Open, Delphi-studie, 21 trainers in de laatste ronde van 34 begonnen, volledige tekst grotendeels gelezen). Consensus (minstens 70% eens) onder andere: een deload mag in elke mesocyclus; volume gaat omlaag (via minder sets, herhalingen of trainingsdagen, 100%); intensiteit mag gelijk blijven als het volume daalt (95,2%); een deload mag vooraf gepland of naar gevoel (beide 100%); een deload mag elke week als je lichamelijk en geestelijk vermoeid bent, onafhankelijk van de week in het blok (100%); meestal in de laatste week van een blok (95,2%) of de eerste van een nieuw blok (75%); en het verlaagt waarschijnlijk het risico op overreaching (95,2%) en blessures (100%). Geen consensus over een aantal weken. De auteurs noemen het zelf trainersmening, geen experiment. [Gok, expertmening, maar sterke consensus] https://doi.org/10.1186/s40798-023-00633-0
- **Bell e.a. 2022** (Frontiers in Sports and Active Living, kwalitatief, 18 trainers, gemiddeld 10,9 jaar ervaring): een deload duurde typisch 5 tot 7 dagen en kwam elke 4 tot 6 weken, met grote verschillen. [Gok, praktijk] https://doi.org/10.3389/fspor.2022.1073223
- **Coleman e.a. 2024** (PeerJ, gerandomiseerd, 39 afgerond van 50: 18 deload en 21 doortrainen, getraind minstens een jaar, 9 weken, ongeveer 90 sets per week): de deloadgroep deed in week 5 helemaal geen krachttraining (wel mocht conditie). Spiergroei, uithoudingsvermogen en sprongkracht verschilden niet. Doortrainen gaf meer krachtwinst in de benen: isometrische knie-extensie plus 20,2 tegen plus 3,0 N·m (verschil min 14,4, waarschijnlijkheid 92% dat doortrainen beter was) en squat-1RM plus 16,4 tegen plus 13,0 kg (verschil min 3,6, waarschijnlijkheid 85%). Gereedheid-om-te-trainen werd niet beter, de deloadgroep meldde meer spierpijn en minder motivatie. Beperkingen van de auteurs: alleen jongere getrainde volwassenen, kort, hoog volume, de squat op de Smith-machine was niet voor iedereen bekend, en alleen één geplande deload van een volledige stop is getest, geen verlaagd volume. De studie is gefinancierd door een commercieel trainingsbedrijf en twee auteurs melden belangen. [Waarschijnlijk, één studie] https://doi.org/10.7717/peerj.16777
- **Travis e.a. 2020** en **Winwood e.a. 2026** (taper voor wedstrijden, krachtdriekamp en gewichtheffen): hoewel dit taper en geen deload is, laat het zien wat atleten in de praktijk doen: ongeveer 40 tot 45% minder volume, ongeveer 5 tot 9 dagen, en piekintensiteit 2 tot 3 weken voor de wedstrijd. Zelfgerapporteerd, geen uitkomstbewijs. [Gok, alleen samenvatting] https://doi.org/10.3390/sports8090125 en https://doi.org/10.1007/s40279-026-02500-w
- **Bickel e.a. 2011** (zie ook het eerdere rapport): na 16 weken training hield een derde of een negende van het volume de spiergroei van jongere volwassenen 32 weken vast (bij ouderen niet); een deel van het krachtbehoud gold ook bij helemaal stoppen. Dit is bewijs dat minder volume met gelijke zwaarte volstaat om te behouden. [Waarschijnlijk, alleen samenvatting; de samenvatting meldt 70 deelnemers van jong en oud samen, het eerdere rapport noemde 39 jonge deelnemers, dat kon ik niet bevestigen] PMID 21131862, https://pubmed.ncbi.nlm.nih.gov/21131862/

### Wat niet is onderzocht

- Een verlaagd-volume-deload tegen doortrainen (Coleman noemt dit zelf als gat).
- Deload bij mensen die met bergtochten en lopen combineren.
- Een vaste frequentie (4, 6 of 8 weken). Geen studie vergelijkt dat. [Zeker dat het niet is onderzocht, voor zover ik vond]
- Deload tegen wissel van oefening bij stagnatie. Geen studie.

### Wanneer deload, wanneer wissel

Dit is expertmening, afgeleid uit de aard van de twee ingrepen (Gok):
- Een deload verandert de belasting op het hele lichaam en haalt vermoeidheid weg. Het past als meerdere oefeningen tegelijk terugvallen en er tekenen van vermoeidheid zijn (slecht slapen, weinig zin, spierpijn die blijft), of na een zware periode zoals een bergweek. Bell: vermoeidheid is de trigger, niet de weekdatum (100% consensus).
- Een wissel verandert één bewegingspatroon. Het past als één oefening stagneert terwijl de rest gewoon groeit, als er pijn is op één gewricht (dan eerst arts of fysiotherapeut, zie de grens hieronder), of als het saai wordt. Of een wissel tegen stagnatie helpt, is onderwerp C; hier heb ik daar geen uitkomstbewijs voor gezien.
- Een vuistregel die uit deze twee volgt: telt het aantal stallende hoofdoefeningen met verschillend patroon in dezelfde twee weken twee of meer, dan is het waarschijnlijk systemisch (herstel); is het er één, dan is het waarschijnlijk lokaal (oefening). Dit is mijn eigen afleiding.

## 6. Detraining en pauze

- **Bosquet e.a. 2013** (Scandinavian Journal of Medicine and Science in Sports, meta-analyse van 103 studies): stoppen met krachttraining verlaagt alle krachtmaten, en het verlies groeit met de duur van de pauze. Submaximale kracht effect min 0,62, maximale kracht min 0,46, vermogen min 0,20 (standaard effectgroottes, in gewone woorden: matig tot klein, kracht meer dan vermogen). Groter bij mensen boven de 65 en, voor maximale kracht en vermogen, bij inactieven dan bij recreatieve sporters. De samenvatting geeft geen cijfers per aantal weken en niets over herstel bij hervatten. [Zeker voor de richting en de dosis-respons, geen getal voor 1 tot 3 weken] https://doi.org/10.1111/sms.12047
- **Ogasawara e.a. 2013** (European Journal of Applied Physiology, 14 jonge mannen, bankdrukken 3 keer per week op 75% van de 1RM, 24 weken): één groep trainde 24 weken door, de andere drie blokken van 6 weken training met telkens 3 weken niets. Na de eerste 6 weken waren de gewonnen spierdoorsnede en kracht gelijk. De groep met pauzes won in het tweede blok meer dan de doortrainende groep (die vertraagde) en eindigde met vergelijkbare totale winst. De conclusie van de auteurs: periodieke blokken met drie weken pauze geven ongeveer dezelfde spiergroei als 24 weken doortrainen. Kanttekeningen: 14 mensen, alleen bankdrukken, jonge mannen, geen percentages in de samenvatting. [Waarschijnlijk, alleen samenvatting] https://doi.org/10.1007/s00421-012-2511-9
- **Coleman 2024** (zie boven): een week volledig vrij midden in een programma gaf geen daling van spiergroei, uithoudingsvermogen of sprongkracht en een kleine achterstand in krachtwinst ten opzichte van doortrainen; de krachtmaten van de deloadgroep stegen nog wel (squat plus 13 kg). In gewone woorden: een week eraf kost weinig tot niets aan wat je al had.
- **Bickel 2011**: de krachtwinst bleef grotendeels behouden, ook zonder training, en met een derde van het volume bleef bij jonge volwassenen ook de spiermassa behouden. [Waarschijnlijk, alleen samenvatting]
- **Grgic 2022** (meta-analyse bij ouderen, pauzes van 12 tot 52 weken): bij 12 tot 24 weken geen significant verlies aan spiermassa, bij 31 tot 52 weken wel. Dit gaat over ouderen en veel langere pauzes en is hier alleen context. [Waarschijnlijk, alleen samenvatting] https://doi.org/10.3390/ijerph192114048
- **Hwang 2017** (de studie bij getrainde mannen over twee weken na stoppen die in de vraag stond) heb ik niet kunnen vinden onder die titel, auteur en jaar in Europe PMC, en kan daarom niet worden geciteerd. Ook Pritchard 2015 (taper) vond ik niet; ik heb in plaats daarvan Travis 2020 en Winwood 2026 gelezen.

### Wat daaruit volgt

- Voor één tot drie weken pauze is er geen studie met een getal per week die ik kon verifiëren. De richting is: kort weinig verlies, daarna meer, sneller bij ouderen en inactieven. [Waarschijnlijk voor de richting, Gok voor elk getal per week]
- Het bestaande model in `strengthModel.ts` doet al iets in die geest: na 21 dagen zonder oefening telt de eerste training als nieuw beginpunt met k = 0,7, en na 28 dagen telt het voorstel met 5% minder kracht. In de code staat dat tot ongeveer vier weken weinig kracht verloren gaat (Bosquet 2013). In de samenvatting die ik las staat dat getal niet; de bron steunt "het verlies groeit met de duur", niet de grens van vier weken. Die grens is dus een keuze (zie Correcties).
- Een bergweek is geen detraining maar vermoeidheid, vooral in de benen (spierschade, voorraad, slaap). Dat vang je met de bestaande regels voor zware benen (KR-3 derde punt, KR-8), niet met een pauzeregel.

## 7. Voorstel voor deterministische regels

Alle regels zijn voorstellen, nog geen besluiten, en alle drempels zijn te toetsen op eigen trainingsdata met de stille vergelijking uit het eerdere rapport. Ik noem de regels PD (progressie en deload) om ze niet te verwarren met KR.

### PD-1 Wat telt als winst in één training

Per hoofdoefening telt een training als winst als aan een van deze drie voorwaarden is voldaan:
- het werkgewicht is hoger dan de vorige keer en de herhalingen vallen binnen het bereik;
- bij gelijk gewicht is er minstens één herhaling meer op de topset en de gemelde RIR is gelijk of lager dan het doel;
- de e1RM van de training is minstens 3% hoger dan het gemiddelde van de drie trainingen ervoor.

Waarom: de eerste twee zijn hoe StrongLifts, Liftosaur-dp en onze eigen KR-4 winst zien, en ze zijn niet rumoerig. De derde vangt winst die de eerste twee missen (bijvoorbeeld een ander gewicht in het bereik) en gebruikt een marge boven de ruis (hoofdstuk 3). Expertmening: de 3% is mijn afleiding uit de ruis, niet uit een studie. [Gok]

### PD-2 Stagnatie

Een stagnatiesignaal voor een hoofdoefening (voorstel met Akkoord, nooit stil) alleen als alles geldt:
- minstens drie opeenvolgende trainingen van die oefening zonder winst (PD-1);
- minstens zes trainingen van die oefening in de laatste acht weken, waarvan op de topset een gemeten RIR (niet aangenomen) voor minstens de helft;
- geen zware-benenverklaring: voor een beenoefening geen "zwaar" of "flink" op de beenindex of een tocht of lange loop in de 48 uur ervoor bij die trainingen (KR-3);
- geen pauze van meer dan 14 dagen binnen die drie trainingen;
- de oefening staat niet in een fase waarin gelijk blijven het doel is (GR5-fases, wedstrijdblok, behouden, KR-9);
- er is geen pijnmelding op die oefening of gewricht in die periode. Bij pijn is het antwoord geen progressieregel: stoppen of ontlasten, en bij klachten die aanhouden een arts of fysiotherapeut.

Waarom drie en zes: drie sluit aan bij de drie mislukte trainingen van StrongLifts, bij een Liftosaur-`lp` die na N mislukkingen verlaagt en bij de rekenkunde van drie tegen drie (hoofdstuk 3); zes trainingen in acht weken zijn nodig om het verschil tussen drie en drie te kunnen berekenen. Dit vervangt de huidige KR-9 (vier trainingen, 1%), die onder de ruis zit. Expertmening: alle getallen. [Gok]

### PD-3 Reactie op stagnatie, in volgorde

Elke stap is een voorstel dat de gebruiker kan weigeren ("Liever niet") en elke stap geeft de volgende pas na weer drie trainingen zonder winst:
1. Kleinere stap of herhalingen eerst, als de gewichtstap groter is dan 1,5 herhaling (KR-6; StrongLifts: 2,5 lb of minder). Dit gebeurt al deels vanzelf.
2. Ander herhalingenbereik voor een fase van vier tot zes trainingen (GZCLP: 5 van 3, 6 van 2, 10 van 1 of 3 van 10, 8, 6; KR-9: 6 tot 8 naar 8 tot 12).
3. Een reset van 10% op de geschatte kracht, daarna opbouwen met de gewone stappen (StrongLifts, nSuns en GZCLP-tekst: 10%; 5/3/1: 10 tot 15%).
4. Pas als stap 3 binnen zes weken weer stagneert, of als de gebruiker daar zelf om vraagt (pijn, verveling): een wissel binnen hetzelfde bewegingspatroon als voorstel, met uitleg. Hier is geen stall-bewijs voor; de gelezen programma's doen het niet. [Gok]

### PD-4 Deload of wissel

- Zijn er twee of meer hoofdoefeningen met verschillend patroon die in dezelfde twee weken PD-2 raken, of is er daarnaast een bestaand vermoeidheidssignaal van de app, dan is het voorstel een lichte week, geen wissel. Is er al een rustweek gepland binnen twee weken (`engine/restWeek.ts`), dan wordt die niet verdubbeld maar naar voren gehaald.
- Is het één oefening, dan PD-3.
- Een lichte week (vorm uit Bell 2023 en het eerdere rapport KR-11): ongeveer 40 tot 50% minder sets, gewicht gelijk of ongeveer 5 tot 10% lichter, RIR een of twee hoger dan normaal, de dagen blijven staan, geen volledige stop. Waarom geen volledige stop: Coleman 2024 liet bij volledige stop geen voordeel zien. Waarom 40 tot 50%: Bell (volume omlaag, 100%), Winwood 2026 (ongeveer 40 tot 45% bij tapers, zelfgerapporteerd) en de eerdere notities. [Gok]
- Een vaste deload elke vierde week is niet nodig als de gebruiker niet vermoeid is. Bell: "naar gevoel" is evengoed. Wat ASCEND als standaard doet (rustweken in de planning) blijft zoals het is.

### PD-5 Na een pauze

- Tot en met 14 dagen: geen aanpassing van gewicht. De eerste training telt als normaal; geen stap omhoog op de eerste training erna (KR-5 regelt dat al deels). [Waarschijnlijk, qua richting; Gok qua grens]
- 15 tot en met 28 dagen: gewicht op de gladgestreken waarde van voor de pauze, topset met een RIR meer dan normaal als ijkset, en nog geen stap omhoog. Dat sluit aan bij `K_AFTER_BREAK` na 21 dagen. [Gok]
- Meer dan 28 dagen: bestaande regel (5% lichter beginnen). Blijft een keuze; ik kan de grens van vier weken uit de bron die in de code genoemd wordt niet bevestigen. [Gok]
- Na een bergweek: geen detraining-regel maar de zware-benenregel van KR-3 en KR-8. Een slechte eerste beendag erna is vermoeidheid; tel die niet mee voor PD-2.

### Wat is expertmening in deze regels

Alle drempels. Waar de regel steunt op onderzoek: dat sturen op RIR minstens even goed is als percentages (Hickmott, Helms, Graham); dat gewicht en herhalingen ophogen even goed werkt (Plotkin); dat een deload met alleen stoppen geen krachtvoordeel gaf (Coleman); dat een kleine hoeveelheid training behoudt (Bickel); dat pauze-effecten met de duur groeien (Bosquet). Wat niet op uitkomstonderzoek steunt: elk aantal trainingen of weken, elk percentage reset, de keuze tussen deload en wissel, en de ruisafleiding.

## 8. Correcties op eerdere rapporten

- `kracht_programma.md` zegt over Bell 2023 dat 81% het eens was dat de intensiteit hoog kan blijven. In de tekst die ik las was het 95,2% dat de intensiteit gelijk mag blijven als het volume daalt; 81% hoorde bij de stelling dat vermoeidheid samenhangt met trainingsintensiteit.
- `Kracht loggen en progressie.md` noemt Bickel met 39 jonge deelnemers. De samenvatting die ik las zegt 70 deelnemers van jong en oud samen; het aantal jonge deelnemers staat daar niet in.
- KR-9 (vier trainingen, 1%) zit onder de ruis van de e1RM; zie PD-2. Het eerdere rapport zei zelf al dat er geen gevalideerde drempel is.
- De code in `strengthModel.ts` schrijft de "weinig verlies tot vier weken" toe aan Bosquet 2013. De samenvatting die ik las bevestigt dat niet.

## Wat het onderzoek zegt

Sturen op RIR of RPE geeft minstens dezelfde krachtwinst als vaste percentages, en misschien een klein voordeel; gewicht of herhalingen ophogen werkt ongeveer even goed. Een geschat maximum heeft per training ruwweg 2 tot 5% ruis (een echte 1RM-test al 4%), dus winst van een paar procent is pas na meerdere trainingen te zien. De open-source programma's herkennen een stall aan één tot drie gemiste trainingen op hetzelfde gewicht, en reageren met een ander herhalingenschema of kleinere stap en daarna een reset van 10 tot 15%, niet met een wissel. Deloads rusten op expertconsensus (volume omlaag, intensiteit mag blijven, naar gevoel of op schema), en de enige gecontroleerde studie liet geen voordeel zien van een week volledig stoppen. Korte pauzes kosten weinig kracht; het verlies groeit met de duur.

## Wat het betekent voor de app

De generator kan stagnatie deterministisch herkennen met PD-2 (drie trainingen zonder winst, minstens zes in acht weken, met uitsluitingen voor zware benen, pauze, behouden-fases en pijn). De reactie is een ladder (PD-3): kleinere stap, ander bereik, reset van 10%, pas daarna een wissel als voorstel met Akkoord. Een deload (lichte week) past bij stagnatie op meerdere oefeningen tegelijk plus een vermoeidheidssignaal, een wissel bij stagnatie op één oefening (PD-4). KR-9 kan worden vervangen door PD-2. Na een pauze van twee tot vier weken is een voorzichtige eerste training genoeg (PD-5). Alles blijft een voorstel; het doel verandert nooit zonder dat de eigenaar het vraagt.

## Wat onzeker is

- Of de drempels (drie trainingen, zes in acht weken, 3%, 10% reset, 40 tot 50% minder volume) goed werken. Ze komen uit programma's, expertmening en eigen rekenwerk, niet uit een studie. Te toetsen op de eigen trainingen met de stille vergelijking.
- De ruis van de e1RM bij de eigenaar is niet gemeten. 2 tot 5% is een afleiding uit Halperin, Grgic en Epley, geen meting; echte e1RM-dag-tot-dagstudies met RIR vond ik niet.
- Of een wissel stagnatie oplost: geen bewijs gezien (onderwerp C).
- Of een lichte week met minder volume beter werkt dan doortrainen: niet onderzocht; Coleman testte alleen een volledige stop bij jonge getrainden, met een commerciële financier.
- Het getal per week voor detraining van 1 tot 3 weken: geen verifieerbare bron gevonden; Hwang 2017 en Pritchard 2015 niet terug te vinden.
- De volledige details van APRE (Mann 2010) en van de oorspronkelijke posts van GZCLP en nSuns en van Wendlers boeken: niet gelezen.
- Bao 2026 (netwerk-meta-analyse) las ik alleen als samenvatting; het is een recente publicatie.
- Of bovenstaande ook geldt voor wie traint voor bergwandelen en veel loopt: de studies zijn gedaan bij jonge, getrainde mensen en sporters.

## Bronnen

Alle DOI's zijn opgezocht via Europe PMC of de uitgeverspagina in december 2026.

- Helms ER, Byrnes RK, Cooke DM e.a. 2018. RPE vs. Percentage 1RM Loading in Periodized Programs Matched for Sets and Repetitions. Frontiers in Physiology 9:247. https://doi.org/10.3389/fphys.2018.00247 (volledige tekst gelezen via PMC5877330)
- Helms ER, Cronin J, Storey A, Zourdos MC. 2016. Application of the Repetitions in Reserve-Based Rating of Perceived Exertion Scale for Resistance Training. Strength and Conditioning Journal 38(4):42 tot 49. https://doi.org/10.1519/SSC.0000000000000218 (volledige tekst gelezen via PMC4961270)
- Hickmott LM, Chilibeck PD, Shaw KA, Butcher SJ. 2022. The Effect of Load and Volume Autoregulation on Muscular Strength and Hypertrophy. Sports Medicine Open. https://doi.org/10.1186/s40798-021-00404-9 (eerste helft van de tekst gelezen)
- Graham T, Cleather DJ. 2021 (online 2019). Autoregulation by repetitions in reserve leads to greater improvements in strength over a 12-week training program than fixed loading. JSCR. https://doi.org/10.1519/JSC.0000000000003164
- Plotkin D, Coleman M, Van Every D e.a. 2022. Progressive overload without progressing load? PeerJ 10:e14142. https://doi.org/10.7717/peerj.14142
- Bell L, Strafford BW, Coleman M, Androulakis Korakakis P, Nolan D. 2023. Integrating Deloading into Strength and Physique Sports Training Programmes: An International Delphi Consensus Approach. Sports Medicine Open 9:87. https://doi.org/10.1186/s40798-023-00633-0 (grootste deel gelezen via PMC10511399)
- Coleman M, Burke R, Augustin F e.a. 2024. Gaining more from doing less? The effects of a one-week deload period during supervised resistance training on muscular adaptations. PeerJ 12:e16777. https://doi.org/10.7717/peerj.16777 (grootste deel gelezen via PMC10809978)
- Grgic J, Lazinica B, Schoenfeld BJ, Pedisic Z. 2020. Test-Retest Reliability of the One-Repetition Maximum (1RM) Strength Assessment: a Systematic Review. Sports Medicine Open 6:31. https://doi.org/10.1186/s40798-020-00260-z
- Halperin I, Malleron T, Har-Nir I e.a. 2022. Accuracy in Predicting Repetitions to Task Failure in Resistance Exercise. Sports Medicine 52:377 tot 390. https://doi.org/10.1007/s40279-021-01559-x
- Nuzzo JL, Pinto MD, Nosaka K, Steele J. 2024. Maximal Number of Repetitions at Percentages of the One Repetition Maximum. Sports Medicine 54:303 tot 321. https://doi.org/10.1007/s40279-023-01937-7
- Bosquet L, Berryman N, Dupuy O e.a. 2013. Effect of training cessation on muscular performance: a meta-analysis. Scand J Med Sci Sports 23:e140 tot e149. https://doi.org/10.1111/sms.12047
- Ogasawara R, Yasuda T, Ishii N, Abe T. 2013. Comparison of muscle hypertrophy following 6-month of continuous and periodic strength training. Eur J Appl Physiol 113:975 tot 985. https://doi.org/10.1007/s00421-012-2511-9
- Open-source: Liftosaur, https://github.com/astashov/liftosaur (AGPL-3.0, code); programmapagina's https://www.liftosaur.com/programs/gzclp, https://www.liftosaur.com/programs/nsuns, https://www.liftosaur.com/programs/the531bbb; documentatie https://www.liftosaur.com/doc/liftoscript
- StrongLifts, https://stronglifts.com/5x5/failure/ en https://stronglifts.com/5x5/plateau/ (openbare helppagina's; alleen ideeën)

## Alleen samenvatting of preprint

Geen preprints gebruikt. Alleen de samenvatting (abstract via Europe PMC of een instellingsrepository) zag ik van:
- Mann JB, Thyfault JP, Ivey PA, Sayers SP. 2010. APRE tegen lineaire periodisering bij universiteitssporters. JSCR. https://doi.org/10.1519/jsc.0b013e3181def4a6 (PMID 20543732). De samenvatting geeft eenheden die niet kloppen, dus de absolute getallen laat ik buiten beschouwing.
- Greig L, Stephens Hemingway BH, Aspe RR e.a. 2020. Autoregulation in Resistance Training: Addressing the Inconsistencies. Sports Medicine 50:1873 tot 1887. https://doi.org/10.1007/s40279-020-01330-8
- Shattock K, Tee JC. 2022. Autoregulation in Resistance Training: A Comparison of Subjective Versus Objective Methods. JSCR. https://doi.org/10.1519/JSC.0000000000003530
- Bao J, Liu X, Huang Y e.a. 2026. Relative effectiveness of different resistance training modalities on lower-body strength and explosive power: a systematic review and network meta-analysis. Frontiers in Physiology 17. https://doi.org/10.3389/fphys.2026.1823323
- Helms ER, Kwan K, Sousa CA e.a. 2020. Methods for Regulating and Monitoring Resistance Training. J Hum Kinet 74:23 tot 42. https://doi.org/10.2478/hukin-2020-0011
- Bell L, Nolan D, Immonen V e.a. 2022. "You can't shoot another bullet until you've reloaded the gun". Front Sports Act Living 4:1073223. https://doi.org/10.3389/fspor.2022.1073223
- Travis SK, Mujika I, Gentles JA, Stone MH, Bazyler CD. 2020. Tapering and Peaking Maximal Strength for Powerlifting Performance: A Review. Sports 8(9):125. https://doi.org/10.3390/sports8090125
- Winwood PW, Travis SK, Barnes MJ, Keogh JWL, Pritchard HJ. 2026. Tapering and Peaking in the Weight Lifting Sports: A Systematic Review of Athletes' Self-Reported Strategies. Sports Medicine 56(12):3099 tot 3123. https://doi.org/10.1007/s40279-026-02500-w
- Bickel e.a. 2011, onderhoudsdosis bij jongere en oudere volwassenen (16 weken training, daarna 32 weken een derde, een negende of niets). PMID 21131862, https://pubmed.ncbi.nlm.nih.gov/21131862/ (titel, tijdschrift en auteurs niet opnieuw geverifieerd; alleen de samenvatting via Europe PMC)
- Grgic J. 2022. Use It or Lose It? A Meta-Analysis on the Effects of Resistance Training Cessation (Detraining) on Muscle Size in Older Adults. Int J Environ Res Public Health 19:14048. https://doi.org/10.3390/ijerph192114048
- Espinosa-Retamal M e.a. 2026. Inter-Individual Variability in Repetitions to Failure Across Relative Loads During the Prone Bench Pull in Highly Trained Rowers. J Funct Morphol Kinesiol 11(4). https://doi.org/10.3390/jfmk11040429 (alleen genoemd als zoekresultaat, niet gebruikt voor een regel)

Niet gevonden en daarom niet geciteerd: Hwang 2017 (training cessation bij getrainde mannen), Pritchard 2015 (taper), een studie naar dag-tot-dagruis van een geschatte 1RM uit sets met RIR, en een studie die deload met wissel vergelijkt. De oorspronkelijke posts van GZCLP en nSuns, het boek van 5/3/1, de Liftoscript-documentatie voorbij het eerste deel (126.756 tekens waarvan 100.000 gelezen) en de resterende tekst van Hickmott en Bell 2023 las ik niet.
