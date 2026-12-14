# Slaappatroon en doeltijd: wanneer korte slaap een patroon is, en hoe je een ver doel eerlijk meldt

Onderzoeksrapport, 14 december 2026. Geschreven vanuit de rol van sportwetenschapper (Scout). Het gaat over een recreatieve sporter die traint voor een 10 km, een meerdaagse bergtocht met rugzak en kracht, met een horloge dat via een generieke adapter slaapduur levert en soms een slaapscore. Het rapport gaat niet over een bepaalde persoon. Status: voorstel. In `src/` is niets veranderd.

Dit rapport bouwt voort op wat er al staat en spreekt het niet tegen:

- *Aanvullend onderzoek GR5 voorbereiding*, sectie Slaap en regel C1 (korte nacht onder 6 uur; gemiddeld onder 7 uur over 7 dagen is een oranje signaal), met Craven 2022, Walsh 2021, Milewski 2014 en Johnston 2020.
- *Pijn spierpijn en vermoeidheid melden*: de ochtendvraag over slaap, en de regel dat bij één negatief signaal een harde training liefst 's ochtends gaat.
- *Alcohol en herstel*: één nacht hoort niet in het gemiddelde te slaan (WELLNESS-ROBUST, NIGHT-EXCLUDE), nooit tellen of zeuren.
- *Kansen met gegevens*, kans H: slaap tegenover je eigen prestatie, slaapscore niet gebruiken, Chinoy 2021 over horloges.
- Besluit `2026-10-25-korte-nacht-vragen.md`: onder 4 uur of onder de helft van het eigen gemiddelde vraagt de app of het klopte, en een nacht die "niet goed gemeten" is telt niet mee.
- *Loopgegevens en vooruitgang*, *Tussendoel hardloopwedstrijd*, *Klaar voor je doel logisch per doel* en `src/data/goalGrowth.ts`: groei 0,3 tot 0,8% per week (midden 0,55%), Riegel tot en met de halve marathon, testspreiding ongeveer 3,4% bij recreanten.
- Besluit `2026-10-28-klaar-voor-je-doel-snelheid.md`: de kaart oordeelt niet over het doel, "het doel blijft het doel", en één Liever niet op TARGET-TIME geldt voor elke volgende test tot de doeltijd zelf verandert.

Sterkte van het bewijs, zoals in de andere rapporten: **sterk** (meta-analyses of meerdere consistente gecontroleerde studies), **matig** (een enkele goede studie, een grote cohort of een review van kleine studies), **zwak** (klein, observationeel, of alleen via een samenvatting gelezen), **expert** (consensus of praktijk zonder uitkomstdata) en **afgeleid** (eigen redenering of berekening). Waar ik een bron niet in dit onderzoek opnieuw gelezen heb maar uit eerdere kennis noem, staat dat erbij.

Dit is geen medisch advies. Wie structureel slecht slaapt, snurkt met ademstops, overdag in slaap valt of wekenlang moe is zonder verklaring, hoort bij de huisarts, niet bij een trainingsapp.

## 1. In het kort

**Slaap als patroon.** Eén korte nacht is goed onderzocht (Craven 2022: ongeveer 7,6% minder prestatie de dag erna) en staat al in regel C1. Een patroon van weken is minder goed onderzocht, maar wijst dezelfde kant op en is sluipender: wie twee weken 6 uur per nacht slaapt, presteert op aandachtstaken net zo slecht als na een of twee hele nachten zonder slaap, en merkt dat zelf nauwelijks (Van Dongen 2003). Bij duursporters ging gemiddeld minder dan 7 uur slaap in de twee weken ervoor samen met ongeveer anderhalf keer zoveel nieuwe blessures (Johnston 2020), en bij gezonde volwassenen ging minder dan 6 uur per nacht, gemeten over een week, samen met ruim vier keer zoveel kans op verkoudheid na blootstelling aan het virus (Prather 2015). Beide zijn observationeel en klein. De drempels in studies zijn bijna altijd 6 en 7 uur, en de vensters 7 of 14 dagen. Hoeveel training je moet terugschalen bij chronisch korte slaap is **niet onderzocht**.

**Wat de app ermee kan.** Een patroon herkennen over 14 nachten, met minstens 10 gemeten nachten, en dat als feit tonen in de weekterugblik en op Je stand, niet elke ochtend. Een slaapdoel alleen als keuze van de gebruiker, geformuleerd als nachten per week boven een eigen grens, zonder score, zonder slaapfasen, zonder reeks die breekt. De literatuur over orthosomnie waarschuwt precies voor het dagelijks sturen op een horlogecijfer.

**Doeltijd.** Een 10 km-tijd uit een 5 km-test heeft een onzekerheid van ruwweg 3 tot 4% (ongeveer 2 minuten op een uur), vooral door de dag-tot-dagspreiding van de test zelf. De groei van 0,3 tot 0,8% per week in de app past bij het onderzoek. Moeilijke, specifieke doelen werken beter dan "doe je best", maar alleen als ze binnen bereik liggen en er feedback is (Locke en Latham 2002). Een doel dat ver buiten bereik ligt, werkt niet beter en kan het plezier en het volhouden drukken. Het eerlijke antwoord is niet vaker herinneren, maar op een paar vaste momenten één feitelijke zin, en verder zwijgen. Een bandbreedte of een A, B en C naast het eigen doel is een redelijk alternatief voor het doel aanpassen, maar het bewijs ervoor is zwak tot expert.

## 2. Slaap als patroon

### 2.1 Wat structureel kort slapen doet

**Hoeveel slaap een volwassene nodig heeft.** De gezamenlijke consensus van de Amerikaanse slaapverenigingen (AASM en SRS) zegt: volwassenen van 18 tot 60 jaar horen regelmatig 7 uur of meer per nacht te slapen; meer dan 9 uur kan passen bij jonge volwassenen, bij herstel van slaaptekort en bij ziekte ([Watson e.a. 2015](https://pmc.ncbi.nlm.nih.gov/articles/PMC4434546/)) (bewijs: expert, een panel van 15 deskundigen met een formele stemmethode op basis van de literatuur). Het getal 7 is dus een gezondheidsgrens voor de algemene bevolking, geen prestatiegrens voor sporters. De BJSM-consensus voor sporters zegt dat de behoefte per persoon verschilt en dat je beter individualiseert dan vasthoudt aan 7 tot 9 uur ([Walsh e.a. 2021](https://www.sportgeneeskunde.com/wp-content/uploads/Br-J-Sports-Med-2021-Walsh-consensus-statement-sleep-and-the-athlete.pdf)) (bewijs: expert; staat al in *Aanvullend onderzoek GR5 voorbereiding*).

**Prestatie bij kort slapen over meerdere nachten.**

- Negen getrainde fietsers en triatleten sliepen drie nachten met 30% minder tijd in bed, gewoon, of 30% meer. Met minder slaap ging de tijdrit nacht na nacht verder achteruit; met gewone of extra slaap bleef hij gelijk. De auteurs zien het verschil vooral in hoe zwaar dezelfde inspanning voelde ([Roberts e.a. 2019, Medicine and Science in Sports and Exercise](https://pubmed.ncbi.nlm.nih.gov/31246714/)) (bewijs: zwak tot matig, negen mensen, gecontroleerd). De ongeveer 3% winst bij extra slaap komt uit het persbericht van de universiteit ([Deakin](https://www.deakin.edu.au/about-deakin/news-and-media-releases/articles/more-sleep-secret-weapon-to-elite-cycling-performance-deakin-study)), niet uit de samenvatting, dus ruw. In gewone woorden: drie korte nachten op rij stapelen zich op, en de inspanning voelt zwaarder lang voordat je echt minder kunt.
- Twee weken lang 6 uur per nacht gaf bij gezonde volwassenen een oplopend tekort op aandacht en reactietijd, na twee weken even groot als na een of twee nachten helemaal niet slapen. De deelnemers schatten hun eigen slaperigheid na een paar dagen niet meer slechter in, terwijl de prestatie bleef dalen ([Van Dongen e.a. 2003, Sleep](https://pubmed.ncbi.nlm.nih.gov/12683469/)) (bewijs: matig tot sterk voor het principe; niet opnieuw gelezen in dit onderzoek, geen sporters, geen lichamelijke prestatie gemeten). Dit is de kern van waarom een patroon telt: je voelt het minder dan het er is. Voor de app betekent het dat het gevoel 's ochtends ("Slaap: Gewoon") een patroon kan missen dat het horloge wel ziet (afgeleid).
- De oudere review van Fullagar e.a. noemt de effecten op kort, maximaal werk wisselend en die op langer submaximaal werk en op hoe zwaar het voelt consistenter ([Fullagar e.a. 2015, Sports Medicine](https://pubmed.ncbi.nlm.nih.gov/25315456/)) (bewijs: matig; niet opnieuw gelezen). Dat past bij Roberts en bij Craven: duur en tocht voelen het eerder dan een korte krachtset.

**Herstel en aanpassing aan training.** Hier is het bewijs het dunst.

- Dattilo e.a. stelden in 2011 dat slaaptekort via meer cortisol en minder testosteron en groeihormoon het spierherstel remt ([Dattilo e.a. 2011, Medical Hypotheses](https://pubmed.ncbi.nlm.nih.gov/21550729/)) (bewijs: zwak, het is een hypothese, geen studie; niet opnieuw gelezen).
- Eén nacht zonder slaap verlaagde bij jonge volwassenen de spiereiwitaanmaak de dag erna met ongeveer 18% ([Lamon e.a. 2021, Physiological Reports](https://pubmed.ncbi.nlm.nih.gov/33400856/)) (bewijs: zwak, kleine studie, één hele nacht wakker, geen gewone korte nacht; niet opnieuw gelezen).
- Een studie die meet of weken van 6 uur slapen de winst van een trainingsblok (VO2max, 10 km-tijd, kracht) kleiner maakt bij recreanten, vond ik niet. Dat de training minder aanslaat is aannemelijk, maar niet gemeten (bewijs: geen).

**Blessures.**

- Bij 95 duursporters (lopen, triatlon, zwemmen, fietsen, roeien) die een jaar gevolgd werden, ging gemiddeld minder dan 7 uur slaap per dag in de 14 dagen ervoor samen met een hogere kans op een nieuwe blessure (hazard ratio 1,51; in gewone woorden ongeveer anderhalf keer zoveel kans per tijdseenheid), en meer dan 7 uur met een lagere kans (0,63) ([Johnston e.a. 2020, Journal of Science and Medicine in Sport](https://livrepository.liverpool.ac.uk/3068968/)) (bewijs: zwak tot matig; observationeel, klein, slaap wekelijks opgegeven en waarschijnlijk zelf gerapporteerd). Let op: in de samenvatting staat het betrouwbaarheidsinterval van de 1,51 omgekeerd afgedrukt ("2,02 tot 1,13"); waarschijnlijk is 1,13 tot 2,02 bedoeld, maar dat kon ik niet in de volledige tekst controleren. Het eerdere rapport noemde Johnston "minder dan 7 uur in de voorgaande week"; volgens de samenvatting is het verband gevonden met een vertraging van 14 dagen. Dat is een kleine verfijning, geen tegenspraak: de studie keek naar 7 en 14 dagen en het slaapverband staat bij 14.
- Bij adolescente sporters ging minder dan 8 uur slaap samen met ongeveer 1,7 keer zoveel blessures ([Milewski e.a. 2014](https://pubmed.ncbi.nlm.nih.gov/25028798/)) (bewijs: matig, alleen jongeren; staat al in het eerdere rapport).
- In geen van deze studies is bewezen dat de slaap de blessure veroorzaakte. Wie veel traint, veel werkt of gestrest is, slaapt korter en raakt vaker geblesseerd (afgeleid).

**Ziekte.** Bij 164 gezonde volwassenen die een week een bewegingsmeter droegen en daarna een verkoudheidsvirus in de neus kregen, werd wie gemiddeld minder dan 5 uur sliep (kansverhouding 4,5) of 5 tot 6 uur (4,2) vaker verkouden dan wie meer dan 7 uur sliep. Hoe onrustig de slaap was, maakte niet uit ([Prather e.a. 2015, Sleep](https://pmc.ncbi.nlm.nih.gov/articles/PMC4531398)) (bewijs: matig; gecontroleerde blootstelling, gemeten slaap, maar klein en met zeer brede onzekerheid: de ondergrens ligt rond 1,1). In gewone woorden: onder 6 uur, als weekgemiddelde, is de grens waar het risico op een verkoudheid duidelijk oploopt; tussen 6 en 7 uur is het verschil kleiner en niet zeker. Het aantal 164 heb ik uit eerdere kennis; de samenvatting die ik las noemde het niet.

### 2.2 Drempels en vensters in de studies

Wat de studies echt gebruiken, samengevat:

- **7 uur**: algemene gezondheidsgrens (Watson 2015), blessuregrens bij duursporters als gemiddelde over 14 dagen (Johnston 2020).
- **6 uur**: grens voor één korte nacht met prestatieverlies (Craven 2022, 6 uur of minder), grens voor ziekterisico als weekgemiddelde (Prather 2015), en de dosis in de studie naar opstapelend tekort (Van Dongen 2003, 14 dagen).
- **8 uur**: alleen bij adolescenten (Milewski 2014).
- **Vensters**: 3 nachten (Roberts 2019), 7 nachten (Prather 2015; Johnston 7 dagen zonder verband voor slaap), 14 nachten (Johnston 2020, Van Dongen 2003).

Regel C1 gebruikt 6 uur voor één nacht en 7 uur als gemiddelde over 7 dagen. Dat blijft kloppen. Wat ontbreekt is een tweede, rustiger venster van 14 nachten, waarop de blessure- en de tekortstudies zich baseren, en een telling van korte nachten (onder 6 uur), omdat een gemiddelde van 6 uur 50 heel verschillend kan zijn: zeven nachten van 6 uur 50, of vier van 8 uur en drie van 5 uur 15 (afgeleid).

### 2.3 Regelmaat en slaapschuld

**Regelmaat.** In de UK Biobank droegen 60.977 mensen een week een bewegingsmeter. Wie regelmatiger sliep (dezelfde tijden van slapen en wakker zijn van dag tot dag, gemeten als Sleep Regularity Index), had in de bijna acht jaar daarna 20 tot 48% minder kans om te overlijden, en regelmaat voorspelde dat beter dan slaapduur ([Windred e.a. 2024, Sleep](https://pmc.ncbi.nlm.nih.gov/articles/PMC10782501)) (bewijs: matig; zeer groot, maar observationeel, één meetweek, een weinig diverse groep, en het gaat om sterfte, niet om sport). Een tweede analyse in dezelfde database vond een verband dat niet rechtlijnig is ([Cribb e.a., eLife](https://elifesciences.org/articles/88359)) (bewijs: matig). Voor sportprestatie, herstel of blessures heb ik geen studie naar regelmaat gevonden (bewijs: geen). In gewone woorden: regelmatig slapen is voor de gezondheid op lange termijn waarschijnlijk minstens zo belangrijk als lang slapen, maar of het je 10 km sneller maakt is niet bekend.

Hoeveel nachten je nodig hebt om regelmaat te meten: Windred gebruikte zeven dagen. Methodologisch werk raadt minstens een week aan en liever twee, omdat het weekend anders zwaar weegt (bewijs: zwak; uit eerdere kennis van het werk van Fischer, Klerman en Phillips 2021, niet opnieuw gelezen). Een horloge meet het begin en eind van de slaap beter dan de fasen (zie 2.4), dus regelmaat is in principe uit de horlogegegevens te halen, als de adapter begin- en eindtijd levert en niet alleen minuten (afgeleid; of de huidige adapter dat doet, heb ik niet gecontroleerd).

**Slaapschuld.** Dat een tekort zich opstapelt is goed onderbouwd (Van Dongen 2003). Dat je het in het weekend volledig inhaalt niet: in een gecontroleerde studie hielp uitslapen in het weekend niet tegen de nadelige stofwisselingseffecten van een werkweek met te weinig slaap ([Depner e.a. 2019, Current Biology](https://pubmed.ncbi.nlm.nih.gov/30827911/)) (bewijs: matig; niet opnieuw gelezen, stofwisseling, geen prestatie). Bij avonturenracers bleef na de race een week lang een slaaptekort bestaan, terwijl ze zich al eerder hersteld voelden (bron in *Trainingswetenschap*) (bewijs: zwak). Een getal voor "zoveel uur schuld is zoveel procent minder prestatie" bestaat niet. Een app die een slaapschuld in uren optelt, suggereert een precisie die er niet is (afgeleid).

### 2.4 Hoe betrouwbaar is horlogeslaap

- **Duur gaat redelijk, fasen en wakker liggen slecht.** Apparaten met een versnellingsmeter en een hartslagsensor herkennen slaap tegenover wakker in ongeveer 90% van de tijdvakken, maar slaapfasen veel minder goed; wakker liggen wordt structureel slecht herkend ([overzicht van studies, Sleep Advances 2025](https://academic.oup.com/sleepadvances/article/6/2/zpaf021/8090472)) (bewijs: matig). Dit klopt met Chinoy e.a. 2021 uit *Kansen met gegevens*.
- **Garmin specifiek.** In een vergelijking met de laboratoriummeting bij 53 jonge volwassenen schatte een Garmin Vivosmart 4 de totale slaap gemiddeld 42 minuten te lang, met een spreiding per persoon van ongeveer 78 minuten; de Oura-ring 14 minuten te kort met een spreiding van 41 minuten ([Kainec e.a. 2024, Sensors](https://pmc.ncbi.nlm.nih.gov/articles/PMC10820351/)) (bewijs: zwak tot matig; één nacht per persoon, een ouder Garmin-model, geen Forerunner). Alle apparaten overschatten de slaap bij weinig wakker liggen en onderschatten hem bij veel wakker liggen. Nachten onder 4,5 uur zaten niet in de analyse.

Wat dat betekent (afgeleid):

- Een horloge dat 6 uur 50 zegt, kan bij een Garmin best 6 uur 10 echte slaap zijn. De grens van 7 uur op het horloge is dus eerder te mild dan te streng. Dat pleit ervoor geen strengere grens dan 7 uur te gebruiken: de app moet niet strenger zijn dan zijn meetinstrument.
- De toevallige fout per nacht is groot (ruwweg een uur), maar middelt uit: over 7 nachten is die ongeveer gedeeld door de wortel van 7, dus rond de 25 tot 30 minuten, en over 14 nachten rond de 20 minuten. De vaste afwijking van het merk middelt niet uit. Een patroon over 14 nachten is dus veel betrouwbaarder dan één nacht, en vergelijken met je eigen gemiddelde is betrouwbaarder dan met een vaste grens.
- Slaapfasen en slaapscore horen niet in een regel. Dat zei *Kansen met gegevens* al voor de slaapscore; het geldt ook voor diepe slaap en REM.

### 2.5 Wat werkt aan slaapverbetering, en wat een app mag

**Slaapverlenging.** Een systematische review van tien studies bij sporters vond slaapverlenging (langer in bed, of een dutje) het meest effectief; slaaphygiëne, dutjes en hersteltrucs na de training gaven wisselende resultaten ([Bonnar e.a. 2018, Sports Medicine](https://pubmed.ncbi.nlm.nih.gov/29352373/)) (bewijs: matig, kleine studies, vooral jonge teamsporters; alleen via samenvattingen gelezen). Een herziening uit 2023 kwam tot hetzelfde: meer slaap, 's nachts of als dutje, werkt het best, maar studies van hoge kwaliteit zijn schaars ([Sports Medicine Open 2023](https://link.springer.com/article/10.1186/s40798-023-00599-z)) (bewijs: matig). Het bekendste voorbeeld: elf basketballers die vijf tot zeven weken streefden naar 10 uur in bed, sprintten sneller en scoorden beter op vrije worpen ([Mah e.a. 2011, Sleep](https://pubmed.ncbi.nlm.nih.gov/21731144/)) (bewijs: zwak, klein, geen controlegroep; niet opnieuw gelezen).

**Vaste tijden.** Een vaste opstaantijd is een kern van slaaphygiëne en van de behandeling van slapeloosheid. Voor sporters is het effect op prestatie niet apart gemeten (bewijs: expert). Het past bij de regelmaatstudies (Windred 2024).

**Cafeïne.** 400 mg cafeïne (ongeveer vier koppen koffie) zes uur voor het slapen verkortte de slaap met ruim een uur ([Drake e.a. 2013, Journal of Clinical Sleep Medicine](https://pubmed.ncbi.nlm.nih.gov/24235903/)) (bewijs: matig; niet opnieuw gelezen). Een meta-analyse uit 2023 (Gardiner e.a., Sleep Medicine Reviews) kwam op gemiddeld ongeveer 45 minuten minder slaap en raadde aan een kop koffie ruim 8 uur voor het slapen te stoppen (bewijs: matig tot sterk; uit eerdere kennis, niet opnieuw gelezen). Dit past bij regel C9 uit het eerdere rapport (geen cafeïnegel na de middag).

**Schermen en licht.** Lezen op een tablet met licht voor het slapen vertraagde in een laboratoriumstudie de melatonine en het inslapen een beetje (Chang e.a. 2015, PNAS; uit eerdere kennis). Het effect in het gewone leven is klein en wisselend (bewijs: zwak). Geen regel waard.

**Algemene slaaphygiëne.** Losse adviezen (donker, koel, geen zwaar eten laat, geen alcohol laat) hebben elk weinig bewijs als ze alleen gegeven worden; ze helpen vooral als onderdeel van een behandeling (bewijs: expert tot zwak). Bij echte slapeloosheid is cognitieve gedragstherapie de behandeling, en dat is werk voor een huisarts of slaapdeskundige, niet voor ASCEND.

**Orthosomnie.** Baron e.a. beschreven drie patiënten die zo gefixeerd raakten op de cijfers van hun slaaptracker dat hun slapeloosheid erger werd; ze bleven langer in bed liggen om het cijfer omhoog te krijgen, wat precies tegen de behandeling van slapeloosheid ingaat ([Baron e.a. 2017, Journal of Clinical Sleep Medicine](https://pubmed.ncbi.nlm.nih.gov/27855740/)) (bewijs: zwak, drie gevallen; het is geen erkende diagnose en het bewijs is dun). De auteurs wijzen er ook op dat trackers slaapfasen niet betrouwbaar herkennen. In gewone woorden: voor de meeste mensen is een slaapcijfer onschuldig, maar voor wie al piekert over slaap kan een dagelijks cijfer met een oordeel het erger maken.

**Kan een app een slaapdoel zinvol maken?** Ja, onder voorwaarden (afgeleid uit het bovenstaande en uit 3.2 over doelen):

- Het doel is een keuze van de gebruiker, standaard uit. De app stelt het niet zelf in en herinnert er niet aan.
- Het doel gaat over een week, niet over een nacht: "5 van 7 nachten minstens 7 uur" of "gemiddeld 7 uur". Een weekdoel laat ruimte voor een korte nacht, waardoor één nacht geen falen is.
- De grens komt uit de gebruiker zelf of uit 7 uur, niet uit een score. Geen slaapfasen, geen slaapscore, geen reeks die breekt, geen dagelijkse melding.
- Het advies, als het er al is, gaat over gedrag dat bewezen helpt en veilig is: een vaste opstaantijd, eerder naar bed als je moe bent, cafeïne vroeg op de dag. Niet "blijf langer in bed liggen" als het slapen zelf niet lukt; dat is wat Baron als schadelijk zag bij slapeloosheid.
- Bij aanwijzingen voor een slaapprobleem (vaak wakker, lang wakker liggen, overdag in slaap vallen) één zin dat een huisarts daarvoor is, en geen trainingsadvies.

### 2.6 Hoeveel training terugschalen bij chronisch korte slaap

Dit is **niet onderzocht**. Ik vond geen studie die bij weken van korte slaap een percentage minder volume of intensiteit voorschrijft en de uitkomst meet. De BJSM-consensus (Walsh 2021) adviseert slaap te bewaken en te individualiseren, maar geeft geen getal voor de trainingslast (bewijs: expert).

Wat wel bekend is, en waar een regel op kan rusten (afgeleid):

- De effecten zitten vooral in hoe zwaar het voelt en in lang, submaximaal werk (Roberts 2019, Fullagar 2015), en een harde sessie lijdt meer later op de dag (Craven 2022). Rustig werk wordt minder geraakt dan intensief werk.
- De blessure- en ziektesignalen zijn verbanden, geen oorzaak, en het effect per persoon is onbekend.
- Rustig aeroob werk en wandelen dragen het meeste bij aan het fundament van beide doelen en kosten het minste herstel.

Een voorzichtige, eerlijke vertaling: bij een patroon niet het volume terugschalen, maar de intensiteit beschermen. Concreet een voorstel met Akkoord om in de komende week één harde sessie te vervangen door een rustige versie of één zware beenset te laten vallen, en geen sprong in volume die week. Elk getal daarin (één sessie, één week) is een eigen aanname.

## 3. Doeltijd

### 3.1 Hoe nauwkeurig is een voorspelde 10 km-tijd

**De formule.** Riegel (tijd maal de verhouding van de afstanden tot de macht 1,06) was bij 2.303 recreatieve lopers goed gekalibreerd voor de 10 km en de halve marathon ([Vickers en Vertosick 2016](https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509/)) (bewijs: matig; staat al in *Tussendoel hardloopwedstrijd*). Bij nalezen: de studie rekende met een exponent van 1,07 en noemt 1,05 tot 1,06 voor recreatieve mannen van 40 tot 70 en 1,08 voor de elite. Ze geeft voor de 10 km alleen een kalibratietoets, geen foutmarge in minuten of procenten. Een gepubliceerde foutmarge voor 5 naar 10 km, met Riegel of met VDOT, heb ik niet gevonden (bewijs: geen).

**De onzekerheid, opgebouwd (afgeleid).**

- De test zelf: een 5 km-tijdrit van een recreant varieert ongeveer 3,4% tussen twee keer (*Tussendoel hardloopwedstrijd*, één studie, zwak).
- De exponent: bij een verdubbeling van de afstand geeft 1,05 een 10 km die 3,5% langzamer per km is dan de 5 km, en 1,08 een 10 km die 5,7% langzamer is. Rond 1,06 is dat plus of min ongeveer 1,4%. Of iemand meer een snelheids- of een duurtype is, bepaalt waar hij zit.
- Samen ruwweg plus of min 3,5 tot 4%. Bij een verwachte 10 km van 55 minuten is dat ongeveer 2 minuten naar beide kanten. Dan zijn warmte, wind, parcours en hoe goed de test gelopen werd nog niet meegeteld.
- Twee of drie tests verkleinen de testspreiding; de app noemt twee tests binnen 3,5% al "gelijk". Na drie tests is de band rond de 2 tot 3%.

**Hoe snel recreanten verbeteren.** Dit staat al in *Klaar voor je doel logisch per doel* en `goalGrowth.ts`: 0,3 tot 0,8% per week, midden 0,55%, afgeleid uit Muñoz 2014 (3,5 tot 5% in 10 weken), Nuuttila 2022 en Daniels (één VDOT-punt per vier tot zes weken). Ik heb dat niet opnieuw onderzocht. Wat dat in 12 tot 20 weken betekent (afgeleid, lineair):

- 12 weken: 3,6 tot 9,6%, midden 6,6%. Van 55:00 naar ongeveer 49:40 tot 53:00, midden 51:20.
- 20 weken: 6 tot 16%, midden 11%. Van 55:00 naar ongeveer 46:10 tot 51:40, midden 49:00.

Een kanttekening die er nog niet staat: groei is in werkelijkheid niet lineair. Wie net begint, gaat in de eerste weken sneller en daarna langzamer. Over 20 weken is de bovenkant van de band (16%) daarom optimistisch; de bestaande grens van hoogstens 15% tot de wedstrijd in `racePaces.ts` vangt dat op (afgeleid). De onzekerheid van de test (plus of min 2 minuten) is in de eerste weken groter dan de groei van een maand; pas na ongeveer twee maanden steekt de groei boven de testruis uit.

### 3.2 Doelen stellen, ver weg liggende doelen en motivatie

**Moeilijk en specifiek werkt, binnen grenzen.** De doelstellingstheorie vat 35 jaar onderzoek samen: moeilijke, specifieke doelen leiden tot betere prestaties dan "doe je best", zolang de persoon zich aan het doel verbonden voelt, het vermogen heeft om het te halen en feedback krijgt over de voortgang. Bij doelen die het vermogen te boven gaan, vlakt het voordeel af ([Locke en Latham 2002, American Psychologist](https://pubmed.ncbi.nlm.nih.gov/12237980/)) (bewijs: sterk voor het hoofdeffect in werk en laboratorium; niet opnieuw gelezen in dit onderzoek, en minder onderzocht in recreatieve sport). In gewone woorden: een doel van 45 minuten bij een verwachte 55 is specifiek en moeilijk, en kan werken als motor, maar alleen zolang de loper gelooft dat hij er in de buurt kan komen.

**Feedback over voortgang helpt.** Een meta-analyse van 138 experimenten vond dat het bijhouden van voortgang naar een doel de kans om het te halen vergroot, en meer als de voortgang zichtbaar wordt vastgelegd ([Harkin e.a. 2016, Psychological Bulletin](https://pubmed.ncbi.nlm.nih.gov/26479070/)) (bewijs: sterk voor het principe; niet opnieuw gelezen). Dat pleit voor de bestaande meter en band op de kaart: feedback op voortgang, geen herinnering aan het gat.

**Open doelen.** Bij een wandelsessie gaven open doelen ("kijk hoe ver je komt") minder druk en meer zin om het nog eens te doen dan specifieke doelen, maar een studie over een week vond het omgekeerde voor plezier, en bij een denktaak presteerden specifieke doelen beter ([overzicht van de studies van Swann en collega's](https://research.leedstrinity.ac.uk/en/publications/comparing-the-effects-of-goal-types-in-a-walking-session-with-hea/)) (bewijs: zwak, wisselend, kleine studies). Geen basis om het doel van de gebruiker te vervangen door een open doel.

**Loslaten van een onhaalbaar doel.** Wie een onhaalbaar doel kan loslaten en zich op een nieuw zinvol doel kan richten, rapporteert meer welzijn en minder stress ([Wrosch e.a. 2003, Personality and Social Psychology Bulletin](https://pubmed.ncbi.nlm.nih.gov/15018681/)) (bewijs: matig; observationeel, gaat over levensdoelen, niet over sport). Het werkt alleen als de persoon het zelf doet. Een app die steeds het loslaten aankaart, doet het tegenovergestelde van wat dit onderzoek beschrijft.

**Autonomie.** De zelfdeterminatietheorie stelt dat motivatie het langst houdt als iemand zich vrij voelt in zijn keuzes, en dat sturende, controlerende feedback de motivatie van binnenuit ondermijnt ([Ryan en Deci 2000, American Psychologist](https://pubmed.ncbi.nlm.nih.gov/11392867/)) (bewijs: sterk voor het principe; niet opnieuw gelezen). Dit is de theoretische grond onder "het doel blijft het doel".

**Hoe vaak mag een app herinneren?** Daar bestaat geen studie over, niet voor hardloopapps en niet in het algemeen (bewijs: geen). Wat uit het bovenstaande volgt (afgeleid): feedback over voortgang helpt; een herhaalde boodschap dat het doel te ver is, is geen feedback maar controle, en raakt zowel de verbondenheid met het doel (Locke en Latham) als de autonomie (Ryan en Deci). Informatie is alleen nieuw als er iets veranderd is.

### 3.3 Een eerlijke, niet-zeurende manier om een groot gat te melden

Wat er al gebouwd en besloten is, en blijft: de kaart toont steeds het droge feit en de band op wedstrijddag, zonder oordeel; TARGET-TIME vraagt één keer, en één Liever niet geldt tot de doeltijd verandert. Daarbinnen stel ik vier momenten voor om één zin te zeggen en verder te zwijgen. Allemaal afgeleid, geen van alle getoetst.

1. **Bij het instellen of wijzigen van de doeltijd.** Eén zin met de verwachte tijd en de band, zoals de kaart al doet. Dit is het moment dat de gebruiker zelf het onderwerp opent.
2. **Na een nieuwe test, alleen als hij echt iets nieuws zegt.** Dat is als de verwachte tijd meer verschuift dan de testruis (meer dan 3,5%, het getal dat de app al voor "gelijk" gebruikt), of als het doel van buiten de band binnen de band valt. Goed nieuws mag altijd. Een test die gelijk is aan de vorige, levert geen nieuwe zin over het gat op.
3. **Eén keer halverwege de resterende tijd, alleen als het gat nog buiten de band ligt.** Dit is het laatste moment waarop een andere wedstrijdtactiek of een tussenstap nog verschil maakt. Dit raakt het besluit over TARGET-TIME: als het de vorm van een voorstel krijgt, valt het onder de Liever niet die daar al geldt. Mijn advies: geen voorstel, maar een feitelijke regel in de debrief van de test die het dichtst bij dat moment valt, en alleen als de eigenaar dit apart goedkeurt.
4. **Bij het begin van het wedstrijdblok (8 weken ervoor) en in de wedstrijdweek,** niet over het doel maar over het tempo: het tempoplan voor de dag zelf hoort op de verwachte tijd te staan, niet op een doeltijd die 15% sneller is. Een veel te snelle start op een 10 km kost tijd in de tweede helft (bewijs: expert, gangbare coachpraktijk; ik heb hier geen studie voor opgezocht). Dit is geen oordeel over het doel, maar een veiligheidsnet voor de wedstrijd zelf.

Wanneer zwijgen: na een slechte training, op de ochtendkaart, in een melding, na een korte nacht, na Liever niet zonder nieuwe test, en nooit vaker dan één zin over het gat per vier weken (eigen aanname). Nooit de woorden "onrealistisch", "te ambitieus" of "haalbaar" over het doel zelf; dat is al besloten.

### 3.4 Het alternatief voor het doel aanpassen: tussenstap of A, B en C

**A, B en C.** Veel coaches laten een loper drie doelen kiezen: een droomdoel (A), een realistisch doel (B) en een minimum (C, bijvoorbeeld "uitlopen zonder te wandelen" of "onder een bepaalde tijd"). Dat is gangbare praktijk, maar ik vond geen studie die het bij lopers toetst (bewijs: expert). Het dichtst in de buurt komt onderzoek naar doelen als bandbreedte ("2 tot 4 kilo afvallen"): een band geeft de haalbaarheid van de onderkant en de uitdaging van de bovenkant, en maakte dat mensen vaker opnieuw aan het doel begonnen (Scott en Nowlis 2013, Journal of Consumer Research; bewijs: zwak, consumentenonderzoek en gewichtsverlies, uit eerdere kennis, niet opnieuw gelezen). Het past ook bij Locke en Latham: het A-doel blijft moeilijk en specifiek, het B-doel houdt de verbondenheid levend als A uit beeld raakt.

**Tussenstap.** Een tussenwedstrijd of tussentijd op weg naar het grote doel, zoals *Tussendoel hardloopwedstrijd* al voor de GR5 doet. Ook dit is coachpraktijk (bewijs: expert) en past bij feedback op voortgang (Harkin 2016).

**Hoe het in ASCEND kan zonder het doel te raken (afgeleid).** Het doel van de gebruiker blijft het A-doel en de meter rekent ertegen, zoals besloten. De band op wedstrijddag bestaat al; zijn midden is in feite een B en zijn bovenkant (de langzame kant) een C. Die kunnen als feit benoemd worden ("Bij deze groei: rond 51 minuten, en vrijwel zeker onder 54") zonder dat er iets verandert. Een eigen B- of C-doel invullen is een keuze voor de gebruiker, nooit een voorstel van de app.

## 4. Wat dit voor ASCEND betekent

Alles hieronder is een voorstel voor een engine-regel, geen besluit. Getallen die ik zelf kies, staan er als eigen aanname bij.

**1. SLEEP-PATTERN, een patroon over 14 nachten.** Naast regel C1 (één nacht onder 6 uur, en het 7-daagse gemiddelde onder 7 uur als oranje signaal) een rustiger patroon: over de laatste 14 nachten, met minstens 10 gemeten nachten, een gemiddelde onder 7 uur, of 4 of meer nachten onder 6 uur in de laatste 7. Nachten die "niet goed gemeten" zijn of uitgezet, tellen niet mee (besluit korte nacht, NIGHT-EXCLUDE). Het patroon verschijnt als feit in de weekterugblik en op Je stand ("De laatste twee weken gemiddeld 6 u 35, 4 nachten onder 6 uur"), niet elke ochtend. Bewijssterkte: matig voor de grenzen 6 en 7 uur en de vensters van 7 en 14 dagen (Johnston, Prather, Van Dongen); afgeleid voor de 10 nachten en de 4 van 7.

**2. Bij een patroon de intensiteit beschermen, niet het volume.** Een voorstel met Akkoord voor de komende week: één harde sessie als rustige of korte versie, of één zware beenset minder, en geen volumesprong. Rustig lopen, wandelen en de lange duurloop blijven staan. Bewijssterkte: afgeleid. Er bestaat geen studie die zegt hoeveel je moet terugschalen; elk getal hier is een eigen aanname.

**3. Geen strengere grens dan 7 uur, en geen slaapfasen of slaapscore.** Een Garmin schat de slaap eerder te lang dan te kort, en fasen worden slecht herkend. Bewijssterkte: matig (Kainec 2024, overzicht 2025, Chinoy 2021).

**4. Regelmaat alleen als feit, later.** Als de adapter begin- en eindtijd van de slaap levert, kan de app de spreiding van de opstaantijd over 14 dagen tonen in de weekterugblik. Geen regel, geen invloed op de planning. Bewijssterkte: matig voor gezondheid op lange termijn, geen bewijs voor sportprestatie.

**5. Slaapdoel alleen op verzoek.** Een instelling "Slaapdoel", standaard uit, met als vorm "X van 7 nachten minstens Y uur" (advies 5 van 7 en 7 uur). Eén regel per week, geen melding, geen reeks, geen score, geen fasen, en bij klachten een verwijzing naar de huisarts. Bewijssterkte: expert tot afgeleid; het risico van orthosomnie is zwak onderbouwd maar reëel genoeg om voorzichtig te zijn.

**6. Doeltijd: de band als onzekerheid tonen.** Een verwachte tijd uit één test als plus of min ongeveer 3,5 tot 4% (ongeveer 2 minuten op een uur), smaller na twee of drie tests. De groeiband van 0,3 tot 0,8% per week blijft. Bewijssterkte: afgeleid uit matig tot zwak bewijs voor testspreiding en exponent.

**7. GAP-MOMENTS, vier momenten en verder zwijgen.** Een zin over het gat alleen bij het instellen of wijzigen van de doeltijd, na een test die meer dan 3,5% verschuift of het doel binnen de band brengt, eventueel één keer halverwege (alleen na apart besluit, omdat het raakt aan de Liever niet op TARGET-TIME), en het tempoplan op de verwachte tijd vanaf het wedstrijdblok. Nooit vaker dan één keer per vier weken, nooit op de ochtendkaart of in een melding. Bewijssterkte: sterk voor het principe dat feedback helpt en controle schaadt (Locke en Latham, Harkin, Ryan en Deci); afgeleid voor de momenten zelf.

**8. A, B en C als feit, niet als voorstel.** De band op wedstrijddag benoemen als "rond" (midden) en "vrijwel zeker onder" (langzame kant), en de gebruiker de keuze geven zelf een B- of C-doel te noteren. Het doel blijft het doel. Bewijssterkte: expert, met zwak steunbewijs uit onderzoek naar bandbreedtedoelen.

**Wat dit onderzoek zegt.** Korte slaap als patroon gaat samen met meer blessures (onder 7 uur over 14 dagen, ongeveer anderhalf keer zoveel), meer verkoudheid (onder 6 uur als weekgemiddelde, ruim vier keer zoveel kans) en een opstapelend tekort dat je zelf onderschat; prestatie lijdt vooral in lang werk en in hoe zwaar het voelt. Slaapverlenging is de best onderbouwde ingreep, regelmaat is belangrijk voor de gezondheid maar niet onderzocht voor prestatie, en horloges meten duur redelijk en fasen slecht. Een 10 km-voorspelling uit een test heeft ongeveer 2 minuten onzekerheid op een uur, en moeilijke doelen helpen alleen als ze binnen bereik voelen en er feedback is.

**Wat het betekent voor de app.** Een patroon over 14 nachten als feit in de week, niet elke ochtend; bij een patroon de intensiteit beschermen via een voorstel; een slaapdoel alleen als de gebruiker het wil, per week, zonder score. Bij de doeltijd de band als onzekerheid tonen, op vier vaste momenten één zin zeggen en verder zwijgen, en de band benoemen als rond en vrijwel zeker, zonder het doel te raken.

**Wat nog onzeker is, en wat niet onderzocht kon worden.**

- Hoeveel trainingslast je moet terugschalen bij chronisch korte slaap: geen studie gevonden.
- Of weken van korte slaap de winst van een trainingsblok verkleinen bij recreanten: niet gemeten.
- Of slaapregelmaat sportprestatie of blessures beïnvloedt: niet gevonden.
- Een foutmarge voor Riegel of VDOT van 5 naar 10 km: niet gepubliceerd gevonden; mijn band is een opbouw uit testspreiding en exponent.
- Hoe vaak een app mag herinneren aan een ver doel: geen studie, alleen afgeleid uit algemene motivatietheorie.
- A, B en C bij lopers: geen studie, alleen praktijk.
- De validiteit van een Forerunner voor slaapduur: alleen een ouder Garmin-model, één nacht per persoon.
- Johnston 2020: betrouwbaarheidsinterval in de samenvatting omgekeerd afgedrukt, volledige tekst niet gelezen; slaap waarschijnlijk zelf opgegeven.
- Niet opnieuw gelezen in dit onderzoek, genoemd uit eerdere kennis: Van Dongen 2003, Fullagar 2015, Dattilo 2011, Lamon 2021, Mah 2011, Depner 2019, Drake 2013, Gardiner 2023, Chang 2015, Fischer 2021, Locke en Latham 2002, Harkin 2016, Ryan en Deci 2000, Scott en Nowlis 2013. De richting daarvan is breed bekend; de exacte getallen horen gecontroleerd te worden voor ze in een uitlegtekst komen.
- Of de huidige adapter begin- en eindtijd van de slaap levert (nodig voor regelmaat): niet gecontroleerd in `src/`.

## Bronnen

Slaap:

- Watson e.a. 2015, aanbevolen slaapduur voor volwassenen, AASM en SRS: https://pmc.ncbi.nlm.nih.gov/articles/PMC4434546/
- Walsh e.a. 2021, slaap en de sporter, BJSM-consensus: https://www.sportgeneeskunde.com/wp-content/uploads/Br-J-Sports-Med-2021-Walsh-consensus-statement-sleep-and-the-athlete.pdf
- Craven e.a. 2022, acuut slaapverlies en prestatie, Sports Medicine: https://link.springer.com/article/10.1007/s40279-022-01706-y
- Johnston e.a. 2020, gezondheidsklachten en slaap en nieuwe blessures bij duursporters, JSAMS: https://livrepository.liverpool.ac.uk/3068968/
- Milewski e.a. 2014, chronisch slaaptekort en blessures bij adolescente sporters: https://pubmed.ncbi.nlm.nih.gov/25028798/
- Roberts e.a. 2019, slaapverlenging en slaaprestrictie bij duursporters, MSSE: https://pubmed.ncbi.nlm.nih.gov/31246714/
- Deakin University, persbericht over Roberts 2019: https://www.deakin.edu.au/about-deakin/news-and-media-releases/articles/more-sleep-secret-weapon-to-elite-cycling-performance-deakin-study
- Prather e.a. 2015, gemeten slaap en vatbaarheid voor verkoudheid, Sleep: https://pmc.ncbi.nlm.nih.gov/articles/PMC4531398
- Windred e.a. 2024, slaapregelmaat en sterfte, Sleep: https://pmc.ncbi.nlm.nih.gov/articles/PMC10782501
- Cribb e.a., slaapregelmaat en sterfte in de UK Biobank, eLife: https://elifesciences.org/articles/88359
- Bonnar e.a. 2018, slaapinterventies bij sporters, Sports Medicine: https://pubmed.ncbi.nlm.nih.gov/29352373/
- Systematische review slaapinterventies bij sporters, Sports Medicine Open 2023: https://link.springer.com/article/10.1186/s40798-023-00599-z
- Kainec e.a. 2024, vijf slaaptrackers tegen polysomnografie, Sensors: https://pmc.ncbi.nlm.nih.gov/articles/PMC10820351/
- Validatie van nieuwere wearables, Sleep Advances 2025: https://academic.oup.com/sleepadvances/article/6/2/zpaf021/8090472
- Chinoy e.a. 2021, slaaptrackers tegen polysomnografie, Sleep: https://doi.org/10.1093/sleep/zsaa291
- Baron e.a. 2017, orthosomnie, Journal of Clinical Sleep Medicine: https://pubmed.ncbi.nlm.nih.gov/27855740/

Niet opnieuw gelezen in dit onderzoek (uit eerdere kennis):

- Van Dongen e.a. 2003, opstapelend slaaptekort, Sleep: https://pubmed.ncbi.nlm.nih.gov/12683469/
- Fullagar e.a. 2015, slaap en sportprestatie, Sports Medicine: https://pubmed.ncbi.nlm.nih.gov/25315456/
- Dattilo e.a. 2011, slaap en spierherstel, Medical Hypotheses: https://pubmed.ncbi.nlm.nih.gov/21550729/
- Lamon e.a. 2021, één nacht zonder slaap en spiereiwitaanmaak, Physiological Reports: https://pubmed.ncbi.nlm.nih.gov/33400856/
- Mah e.a. 2011, slaapverlenging bij basketballers, Sleep: https://pubmed.ncbi.nlm.nih.gov/21731144/
- Depner e.a. 2019, inhaalslaap in het weekend, Current Biology: https://pubmed.ncbi.nlm.nih.gov/30827911/
- Drake e.a. 2013, cafeïne 0, 3 of 6 uur voor het slapen, Journal of Clinical Sleep Medicine: https://pubmed.ncbi.nlm.nih.gov/24235903/
- Gardiner e.a. 2023, cafeïne en slaap, meta-analyse, Sleep Medicine Reviews (via de titel).
- Chang e.a. 2015, lezen op een scherm voor het slapen, PNAS (via de titel).
- Fischer, Klerman en Phillips 2021, het meten van slaapregelmaat, Sleep (via de titel).

Doeltijd en doelen:

- Vickers en Vertosick 2016, racetijden van recreatieve lopers: https://pmc.ncbi.nlm.nih.gov/articles/PMC5000509/
- Overzicht van studies naar open en specifieke doelen (Swann en collega's): https://research.leedstrinity.ac.uk/en/publications/comparing-the-effects-of-goal-types-in-a-walking-session-with-hea/
- Wrosch e.a. 2003, loslaten van onhaalbare doelen, Personality and Social Psychology Bulletin: https://pubmed.ncbi.nlm.nih.gov/15018681/
- Locke en Latham 2002, doelstellingstheorie, American Psychologist (niet opnieuw gelezen): https://pubmed.ncbi.nlm.nih.gov/12237980/
- Harkin e.a. 2016, voortgang bijhouden en doelen halen, Psychological Bulletin (niet opnieuw gelezen): https://pubmed.ncbi.nlm.nih.gov/26479070/
- Ryan en Deci 2000, zelfdeterminatietheorie, American Psychologist (niet opnieuw gelezen): https://pubmed.ncbi.nlm.nih.gov/11392867/
- Scott en Nowlis 2013, doelen als bandbreedte, Journal of Consumer Research (via de titel, niet opnieuw gelezen).

Eigen rapporten en besluiten waarop dit voortbouwt: *Aanvullend onderzoek GR5 voorbereiding* (regel C1, C9), *Pijn spierpijn en vermoeidheid melden*, *Alcohol en herstel*, *Kansen met gegevens* (kans H), *Opbouw hardlopen*, *Loopgegevens en vooruitgang*, *Tussendoel hardloopwedstrijd*, *Klaar voor je doel logisch per doel*, *Trainingswetenschap*, `src/data/goalGrowth.ts`, besluiten `2026-10-25-korte-nacht-vragen.md` en `2026-10-28-klaar-voor-je-doel-snelheid.md`.
