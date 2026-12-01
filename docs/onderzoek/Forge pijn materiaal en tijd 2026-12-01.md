# Forge: vervangen bij pijn, bij weinig materiaal en bij weinig tijd

Onderzoek voor onderwerp H van `Forge diepteonderzoek plan 2026-12-01.md` en voor I-240 (een deterministische generator kiest per dagslot krachtoefeningen, met pijn, materiaal en tijd als randvoorwaarde; wissels alleen als voorstel). Scout, 1 december 2026. Dit is achtergrond voor een ontwerp, geen besluit en geen medisch advies. Bij pijn of klachten hoort de gebruiker bij een arts of fysiotherapeut.

Het bouwt voort op twee rapporten en herhaalt ze niet. `Pijn spierpijn en vermoeidheid melden.md` regelt wat de app vraagt (pijnscore 1 tot 10, ochtendscore, rode vlaggen) en hoe de planning reageert op pijn in een pees, gewricht of bot. `Echte vervangers bij ruilen in Forge.md` regelt wanneer twee oefeningen elkaars echte vervanger zijn (familie, nuance, afstand). Hier staat wat daar ontbrak: welke kenmerken van een oefening een pijnlijke structuur ontzien, welke vervanger de spierprikkel houdt bij weinig materiaal, en wat je schrapt bij weinig tijd.

Bewijslabels: **[Zeker]** is meerdere consistente studies of een meta-analyse van goede kwaliteit, voor gezonde volwassenen. **[Waarschijnlijk]** is een enkele goede studie, een richtlijn of een review met beperkingen. **[Gok]** is klinische praktijk, redenering van mij of een aanname zonder directe toetsing. Wat ik alleen via een samenvatting zag, staat onderaan onder "Alleen samenvatting of preprint" en is in de tekst gemarkeerd met (samenvatting).

Een beperking vooraf: mijn zoekbudget raakte op voordat ik alles had nagelopen. Voor schouder (Cools), pijnvrije isometrie bij pezen (Rio), hypertrofie met elastiek en de pols heb ik daarom geen eigen bron kunnen vinden. Die gaten staan expliciet bij "Wat nog onzeker is".

## Kort antwoord

Pijn tijdens training hoeft geen reden om te stoppen. Bij chronische pijn in het bewegingsapparaat gaf oefenen met pijn tot ongeveer 5 van 10 op korte termijn iets minder pijn dan pijnvrij oefenen, en op lange termijn geen verschil. Dat geldt voor behandelde patiënten en niet voor een recreant die zichzelf een rem geeft (Smith e.a. 2017). De app doet dus het best wat het pijnmonitoringsmodel doet: de score en de ochtend erna sturen, en pas bij een hogere score, bij een stijgende score of bij een rode vlag de oefening veranderen of weglaten.

Een vervanger bij pijn is een oefening die dezelfde spier traint en de pijnlijke belasting ontwijkt. Welke belasting dat is, hangt per gewricht af van een paar meetbare kenmerken. Voor de knie is dat vooral de kniehoek, en daar zijn echte metingen. Voor schouder, rug, elleboog en pols is er nauwelijks gemeten gewrichtsbelasting per oefening; dat blijft klinische praktijk en in de app dus een voorstel met voorbehoud.

Bij weinig materiaal blijft de spiergroei vrijwel gelijk zolang de reeksen dicht bij falen eindigen en de last niet erg laag is. Voor kracht (zwaar tillen) is een zware last wel beter. Bij weinig tijd houdt de volgorde: eerst één samengestelde oefening per beweging, dan de spiergroep met het grootste setgat, dan supersets van twee oefeningen die elkaar niet in de weg zitten, en pas dan minder sets per oefening.

## 1. Pijn tijdens training

### Het pijnmonitoringsmodel en wat ervan bewezen is

Het model komt uit onderzoek bij peesklachten en kniepijn. De bestaande kaart noemt de drempels al. Wat ik hier zelf heb nagelopen:

- Silbernagel e.a. 2007: 38 mensen met een achillespeesklacht, willekeurig verdeeld over twee groepen van 19. Beide groepen deden hetzelfde oefenprogramma voor de pees. Eén groep bleef lopen en springen volgens het pijnmonitoringsmodel, de andere stopte zes weken met die activiteiten. Er was geen verschil in herstel: de VISA-A-score (een vragenlijst voor de achillespees, 100 is gezond) steeg van 57 naar 85 in de groep die doorging en van 57 naar 91 in de groep die rustte, na 12 maanden. De conclusie is dat doorgaan met gecontroleerde pijn geen schade deed ([DOI 10.1177/0363546506298279](https://doi.org/10.1177/0363546506298279)). [Waarschijnlijk] voor de achillespees, één kleine studie. De samenvatting noemt de pijndrempels zelf niet; die staan in het volledige artikel en de handout, die ik hier niet gelezen heb.
- Thomeé 1997: 40 vrouwen van 15 tot 28 met patellofemorale pijn kregen 12 weken lang uitleg en een opbouwend programma met een pijnmonitoringssysteem. Na 12 maanden sportte 85 procent zonder pijn. Er was geen groep zonder pijnmonitoring, en de auteur noemt zelf spontaan herstel als mogelijke verklaring ([DOI 10.1093/ptj/77.12.1690](https://doi.org/10.1093/ptj/77.12.1690)). [Gok] voor de waarde van het model zelf; het laat alleen zien dat het veilig bleek.
- Smith e.a. 2017: meta-analyse van negen artikelen uit zeven gerandomiseerde studies met 385 deelnemers met chronische pijn (lage rug, schouder, achillespees, hielpees onder de voet). De studies lieten pijn toe tot 5 van 10 (Holmgren, Maenhout, Silbernagel) of tot 50 mm op een schaal van 100 (Aasa), met de verwachting dat de pijn de volgende ochtend of sessie weer gezakt was. Op korte termijn (tot drie maanden) gaf oefenen met pijn iets minder pijn: effectgrootte -0,27, 95 procent betrouwbaarheidsinterval -0,54 tot -0,05, wat klein is. Op functie en op pijn op lange termijn was er geen verschil. Ze concluderen dat pijn tijdens therapeutische oefeningen geen barrière hoeft te zijn ([DOI 10.1136/bjsports-2016-097383](https://doi.org/10.1136/bjsports-2016-097383); [volledige tekst](https://pmc.ncbi.nlm.nih.gov/articles/PMC5739826)). [Waarschijnlijk], met voorbehoud: de tekst en de samenvatting spreken elkaar tegen over de middellange termijn (tekst: -0,59 en significant; samenvatting: geen verschil), het bewijs was laag tot zeer laag van kwaliteit, geen enkele studie blindeerde de deelnemers, en de pijnprogramma's gebruikten ook zwaardere lasten, dus het effect is niet aan de pijn alleen toe te schrijven. Geen enkele studie mat de pijn die mensen tijdens het oefenen echt hadden.

Wat dit zegt over de grens van 3 of 5 van 10: de hogere grens (5) heeft een bron, de lagere (3) heeft er in wat ik zag geen. De bestaande kaart gebruikt 2 als veilig en 5 als bovengrens; dat past bij de bronnen. Een grens van 3 voor een recreant zonder begeleiding is een voorzichtigere keuze van de app en geen bewezen drempel. [Gok]

### Waar het model niet voor geldt

Het is getest bij mensen met een bestaande peesklacht of kniepijn, onder behandeling. Het is niet getest als preventie bij gezonde recreanten, niet bij botpijn en niet bij pijn die geen pees of gewricht is. De bestaande kaart zegt dat al; ik herhaal het omdat de generator er vanaf nu oefeningen mee schrapt.

### Wanneer stoppen en verwijzen

De rode vlaggen (botpijn die erger wordt, plotselinge scherpe pijn met een knap, donkere urine, doof gevoel in het zitvlak met plas- of ontlastingsproblemen of krachtverlies in een been) staan in `Pijn spierpijn en vermoeidheid melden.md` met bronnen; ik heb ze hier niet opnieuw geverifieerd. Voor krachttraining voeg ik alleen toe, als voorstel:

- Pijn die tijdens een set toeneemt van reeks naar reeks, of een score boven 5, betekent de oefening niet afmaken (afgeleid uit het model; [Gok]).
- Een ochtendscore die twee dagen na elkaar hoger is dan de dag ervoor, of dezelfde plek die na 2 tot 3 weken niet beter is, betekent een melding "laat het nakijken door een huisarts of fysiotherapeut". Dat volgt het bestaande rapport (expertopinie).
- Alles wat naar zenuwen wijst (uitstraling, doof gevoel, krachtverlies) of naar een gewricht dat blokkeert of doorzakt, is verwijzen, geen vervangen. [Gok, maar het volgt uit de bestaande rode vlaggen]

## 2. Vervangen bij pijn: welke kenmerken tellen

### Het principe

Een vervanger bij pijn moet twee dingen doen die in spanning staan. Hij moet de spier blijven trainen (anders verlies je de prikkel), en hij moet de pijnlijke structuur minder belasten. Dat kan alleen als de oefening een kenmerk heeft dat de belasting van die structuur verandert. De kenmerken die in de bronnen terugkomen zijn: de hoek van het gewricht waarin de grootste last valt, de richting van de beweging (boven het hoofd of niet), of de last door de wervelkolom gaat, hoe zwaar de greep is, en of er gesprongen of geremd wordt.

Alleen voor de knie is er in wat ik las echt gemeten wat er per hoek gebeurt. De rest is praktijk. Ik geef elk gewricht daarom met het label dat erbij hoort.

### Knie, voorkant (patellofemoraal)

Gemeten: bij de squat en de leg press nemen de kracht achter de knieschijf (de patellofemorale druk) en de druk op het gewricht toe naarmate de knie verder buigt. Escamilla e.a. mat 10 ervaren mannen en zag dat de squat hogere patellofemorale en PCL-krachten gaf dan de leg press, dat de voetstand niet uitmaakte, en dat alle krachten met de kniebuiging stegen. De auteurs zeggen dat trainen binnen 0 tot 50 graden buiging past bij wie de kniekrachten klein wil houden, en dat de squat voorzichtig gebruikt moet worden bij patellofemorale klachten, vooral bij diepere buiging ([Escamilla e.a. 2001, DOI 10.1097/00005768-200109000-00020](https://doi.org/10.1097/00005768-200109000-00020)). [Waarschijnlijk], 10 mannen zonder klachten, dus het zegt hoe de belasting verdeeld is, niet hoe een pijnlijke knie reageert.

Het beeld is niet eenvoudig omkeerbaar. In het overzicht van Escamilla uit 2023 geeft zittend been strekken (open keten) de grootste druk op de knieschijf tussen ongeveer 15 en 57 graden, terwijl squat en leg press de grootste druk bij 85 tot 95 graden geven. Een brede stand in de squat gaf meer druk in het bereik 21 tot 79 graden, en een smalle voetstand in de leg press meer in 19 tot 91 graden. Bij de uitvalspas geeft een lange pas meer druk bij 10 tot 40 graden en een korte pas meer bij 50 tot 100 graden; de zijwaartse uitval geeft meer druk bij 40 tot 100 graden dan de voorwaartse ([Escamilla 2023, IJSPT 18(1)](https://pmc.ncbi.nlm.nih.gov/articles/PMC9897005)). [Waarschijnlijk], een overzichtsartikel van één auteursgroep dat meest zelf gemeten data samenvat.

Wat de richtlijn zegt: de Amerikaanse richtlijn voor patellofemorale pijn (Willy e.a. 2019) noemt training van bil en bovenbeen als de belangrijkste behandeling, met veel herhalingen (bijvoorbeeld 3 reeksen van 30 of meer, drie keer per week, voor zover te verdragen), en stelt dat belaste en onbelaste oefeningen even goed werken. Pijn bij squatten past bij de diagnose ([richtlijn DOI 10.2519/jospt.2019.0302](https://doi.org/10.2519/jospt.2019.0302); lezing via [AFP-samenvatting](https://www.aafp.org/pubs/afp/issues/2020/1001/p442.html), (samenvatting)). Een overzicht dat de oefenstudies bekeek zag dat die studies meestal diepe squats en uitvalspassen vermeden, en de auteurs raden af dieper dan 90 graden te belasten bij revalidatie, terwijl de evidence voor squat en uitvalspas zelf ontbreekt (Wood e.a. 2016, congresabstract, (samenvatting)). Dat spreekt de richtlijn niet echt tegen: de richtlijn zegt dat squat een optie is, en het overzicht zegt dat niemand het onderzocht heeft. Hartmann e.a. concluderen uit 164 artikelen dat diep squatten (voor gezonde mensen) de passieve weefsels niet extra belast en dat realistische schattingen van kniekrachten voorbij 50 graden ontbreken ([DOI 10.1007/s40279-013-0073-6](https://doi.org/10.1007/s40279-013-0073-6)). [Waarschijnlijk] voor gezonde mensen, niet toepasbaar op iemand met pijn.

Vervangregel voor de knie (voorstel, [Gok] voor de keuze van oefeningen, [Waarschijnlijk] voor de hoekgedachte):
- Pijn van de knie voor, bij diepe buiging: de oefening blijft maar het bereik wordt kleiner (tot ongeveer 50 graden buiging, zoals Escamilla aangeeft), of vervang door een oefening waarin de knie weinig buigt: heupdominante oefeningen (Romanian deadlift, hip thrust, liggend of zittend been buigen). Dat die de knie minder belasten volgt uit de hoekgedachte; ik zag geen studie die het per oefening bij pijn toetste.
- Pijn bij het zittend been strekken, hoger in het bereik (15 tot 57 graden): niet vervangen door een andere strekkende oefening met laag bereik, maar door een oefening met diepere buiging in een kleiner pijnvrij bereik, of door heupdominant werk. [Gok]
- Pijn op één punt onder de knieschijf, groter bij springen of snelle remming: dat is het beeld van een patellapees (Malliaras e.a. 2015, [DOI 10.2519/jospt.2015.5987](https://doi.org/10.2519/jospt.2015.5987), samenvatting). Dan geen sprongen of explosieve oefeningen op dat been, en een rustige, gecontroleerde belasting van het bovenbeen blijft meestal mogelijk volgens het pijnmonitoringsmodel. [Gok] voor het schrappen van sprongen, uit de samenvatting van het artikel.

### Schouder (pijn bij werk boven schouderhoogte, impingement-achtig)

Gemeten: ik vond geen studie die per krachtoefening de belasting op de schouderstructuren meet en een vervanger aanwijst. De Nederlandse richtlijn voor subacromiaal pijnsyndroom (bijgewerkt in 2026) adviseert in het werk het bewegen binnen het comfortabele bereik, het beperken van reiken, voorwaarts heffen en zijwaarts heffen boven schouderhoogte, en een geleidelijke opbouw van draagkracht van de cuff. Een pijndrempel of oefenprotocol geeft ze niet, en ze stelt dat bewijs voor de vorm van oefentherapie ontbreekt ([Lambers Heerspink e.a. 2026, DOI 10.2340/17453674.2026.45365](https://pmc.ncbi.nlm.nih.gov/articles/PMC12908218/)). [Waarschijnlijk] dat boven schouderhoogte werken de klacht kan prikkelen; [Gok] dat dit voor krachtoefeningen precies zo uitpakt. Van Cools heb ik geen bron kunnen vinden in dit onderzoek (zoekbudget).

Vervangregel (voorstel, [Gok]):
- Pijn bij een persoefening boven het hoofd: vervang door een duw- of trekbeweging onder schouderhoogte met dezelfde spier (schuine bank met lage helling, dumbbell-pers met neutrale greep op een lage hoek, zijwaarts heffen tot schouderhoogte). Dit is klinische praktijk, geen gemeten uitkomst.
- Pijn bij de bodem van een dip of een brede bankdrukgreep: zelfde familie met een smallere greep of een kleiner bereik, of een machine met aanpasbaar bereik. [Gok]

Brede bankdrukken en dips als schouderrisico noem ik op geheugen uit het veld; Kolber e.a. 2010 beschrijft schouderletsels bij krachttraining ([DOI 10.1519/JSC.0b013e3181dc4330](https://doi.org/10.1519/JSC.0b013e3181dc4330), (samenvatting)) maar ik las niet welke oefeningen het noemt.

### Onderrug (axiale belasting)

Gemeten: niet per oefening voor mensen met pijn. Hartmann e.a. (zie boven) concluderen dat diepe squats de wervelkolom en passieve weefsels niet extra schaden bij gezonde mensen met goede techniek. Voor pijn zegt de Cochrane-review van Hayden e.a. (249 studies, 24.486 deelnemers) dat oefentherapie bij chronische lage rugpijn waarschijnlijk werkt tegen geen behandeling, maar dat het verschil met andere behandelingen klein is en dat het bewijs weinig zeker is ([DOI 10.1002/14651858.CD009790.pub2](https://doi.org/10.1002/14651858.CD009790.pub2), (samenvatting)). Het zegt niet welke oefening bij welke pijn past. [Waarschijnlijk] dat bewegen helpt, [Gok] voor het kiezen van een oefening.

Vervangregel (voorstel, [Gok]): bij rugpijn is de last op de romp (stang op de schouders, deadlift van de grond, voorovergebogen roeien met een stang) het kenmerk dat een vervanger weglaat. Vervangers houden dezelfde spier en nemen de last van de wervelkolom weg: leg press voor squat, borstondersteund roeien voor voorovergebogen roeien, zittend persen voor staand persen, hip thrust of back extension met lage last voor deadlift. Het is dezelfde logica als de bestaande kaart bij romp: een oefening die de romp ondersteunt is een "echte vervanger" voor de spier, niet voor de beweging.

### Elleboog en pols

Gemeten: niet per oefening. De Amerikaanse richtlijn voor lateraal elleboogpijn (Lucado e.a. 2022, 28 aanbevelingen, mensen van 18 tot 65) bestaat; wat ik las was alleen een fragment dat schouder- en schouderbladtraining naast polsstrekspiertraining toestaat (graad C) ([DOI 10.2519/jospt.2022.0302](https://doi.org/10.2519/jospt.2022.0302), (samenvatting)). Coombes e.a. 2015 stellen dat één aanpak niet voor iedereen werkt en dat 83 tot 90 procent van de patiënten in gerandomiseerde studies met afwachten significant verbeterde ([DOI 10.2519/jospt.2015.5841](https://doi.org/10.2519/jospt.2015.5841), (samenvatting)). [Waarschijnlijk] dat veel klachten vanzelf bijtrekken; dat zegt niets over krachtoefeningen.

Vervangregel (voorstel, [Gok]): het kenmerk is de greep, niet de gewrichtshoek. Bij elleboogpijn zwaar grijpen of curlen met een recht stang vervangen door een toestel of kabel, riemen (straps), een neutrale greep (hammer) of een EZ-stang, zodat de onderarm minder werkt. Voor pols: een neutrale greep en een kleinere polshoek (push-up handles in plaats van vlak op de grond, dumbbells in plaats van een stang). Ik vond geen bron voor de pols.

### Vier regels voor de generator, over alle gewrichten

1. Een oefening krijgt per gewricht één of meer kenmerken: knie diep, knie open keten bij uitgestrekt, schouder boven schouderhoogte, romp axiaal belast, greep zwaar, polsstrekking, sprongbelasting. Dit is een tweede kaart naast familie en nuance uit het ruilrapport. [Gok] voor de indeling, [Waarschijnlijk] voor de kniehoeken.
2. Een vervanger bij pijn deelt minstens één hoofdspier met de oorspronkelijke oefening en heeft het kenmerk van de pijnplek niet.
3. Kan dat niet (er is geen vervanger zonder dat kenmerk), dan laat de generator de spier voor die dag weg en zegt het, in plaats van een oefening te kiezen die de plek wel raakt.
4. De wissel is een voorstel met Akkoord, nooit stil. Dit volgt de CLAUDE.md-regel dat alles wat de planning inhoudelijk verandert een voorstel is.

## 3. Beperkt materiaal

### Wat het onderzoek over lasten zegt

- ACSM 2026 (overzicht van 137 systematische reviews) vond dat de spiergroei niet verschilde tussen lasten van 30 tot 100 procent van het maximum; dat kracht beter werd met lasten van 80 procent of meer; dat machines en vrije gewichten niet consistent verschilden; en dat training met elastiek, thuis en in circuit beter was dan niets. Falen bleek niet nodig: het stand stelt reeksen dicht bij falen voor, ongeveer 2 tot 3 herhalingen over ([Currier e.a. 2026, DOI 10.1249/MSS.0000000000003897](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823)). [Zeker] dat de spiergroei weinig van de last afhangt, [Waarschijnlijk] voor de rest; het is een overzicht van reviews bij gezonde volwassenen en beoordeelt geen studies afzonderlijk.
- Schoenfeld e.a. 2017: 21 studies, alle reeksen tot falen, laag (60 procent of minder) tegen hoog (meer dan 60 procent): 1RM-kracht ging meer omhoog met hoge lasten, spiergroei was gelijk ([DOI 10.1519/JSC.0000000000002200](https://doi.org/10.1519/JSC.0000000000002200)). [Zeker] voor gezonde volwassenen die tot falen gaan.
- Lopez e.a. 2021: 28 studies met 747 volwassenen, alleen reeksen tot falen. Spiergroei verschilde niet tussen lage, matige en hoge last; kracht werd beter met matig en hoog dan met laag ([DOI 10.1249/mss.0000000000002585](https://doi.org/10.1249/mss.0000000000002585)). [Zeker]. Let op: de opdracht noemt Lopez 2021 voor bandweerstand; dat klopt niet. Lopez 2021 gaat over lasten, en de review over elastiek is van Lopes e.a. 2019 (zie onder).
- Lasevicius e.a. 2018: bij gelijk volume gaven alle intensiteiten winst, maar 20 procent van het maximum was suboptimaal, en alleen 80 procent was beter voor kracht en doorsnede dan de lage lasten ([DOI 10.1080/17461391.2018.1450898](https://doi.org/10.1080/17461391.2018.1450898), (samenvatting)). [Waarschijnlijk]. Er is dus een ondergrens: heel licht (rond 20 procent) is niet gelijkwaardig.
- Refalo e.a. 2023: 15 studies. Trainen tot momentaan falen gaf geen voordeel voor spiergroei boven niet falen (effect 0,12, interval -0,13 tot 0,37); de nabijheid van falen is lastig te meten ([DOI 10.1007/s40279-022-01784-y](https://doi.org/10.1007/s40279-022-01784-y), (samenvatting)). [Waarschijnlijk]. Dit past bij ACSM 2026: "dichtbij falen" hoeft niet "tot falen".

### Elastiek en lichaamsgewicht

- Elastiek: Lopes e.a. 2019, acht gerandomiseerde studies met 224 deelnemers van 15 tot 88 jaar: elastische weerstand gaf evenveel krachtwinst als gewone weerstand, bij arm en been. Het bewijs is laag van kwaliteit, de belasting is moeilijk te sturen, en ze rapporteert niets over spiergroei; de getallen voor de arm in de samenvatting en het resultaat verschillen (-0,011 tegen -0,11) ([DOI 10.1177/2050312119831116](https://doi.org/10.1177/2050312119831116)). [Waarschijnlijk] voor kracht, [Gok] voor spiergroei met elastiek: ik vond er in dit onderzoek geen eigen bron voor, alleen het ACSM-resultaat dat elastiek beter is dan niets.
- Lichaamsgewicht: Kikuchi en Nakazato 2017, twee groepen van 9 jonge mannen, 8 weken: bankdrukken op 40 procent van het maximum gaf evenveel winst in borst en triceps als een push-up op een aangepaste stand (op de knieën) met dezelfde last ([DOI 10.1016/j.jesf.2017.06.003](https://doi.org/10.1016/j.jesf.2017.06.003), (samenvatting)). [Gok] voor wie niet getraind is of een andere groep is. Het bestaande ruilrapport noemt ook Calatayud e.a. 2015 voor de push-up. Voor de benen schrijven Iversen e.a. dat het bewijs voor lichaamsgewicht-training voor het onderlichaam schaars is ([DOI 10.1007/s40279-021-01490-1](https://pmc.ncbi.nlm.nih.gov/articles/PMC8449772)). [Waarschijnlijk] dat het schaars is.

### Vervangregels bij materiaal

Per situatie: wat blijft, wat verandert. Alle regels zijn voorstellen voor de engine.

- Alleen dumbbells (hotel, thuis): zelfde beweging, andere uitrusting is een echte vervanger (zie ruilrapport; ACSM 2026: uitrusting maakt niet consistent uit). De last is de beperking, niet de beweging. Houdt de zwaarste dumbbell de reeks onder ongeveer 30 herhalingen, dan werkt het; wordt de reeks langer, dan maakt de app de beweging moeilijker met één been of één arm, een pauze onderin of een traag neerwaartse fase. [Waarschijnlijk] voor de regel dat licht tot dichtbij falen werkt (Schoenfeld 2017, Lopez 2021), [Gok] voor de getallen als drempel en voor de moeilijker-makers; die zijn klinische praktijk.
- Alleen lichaamsgewicht: push-up in de juiste stand voor de doelreps (op de knieën als het te zwaar is, voeten verhoogd als het te licht is), lunges en split squats, calf raises op één been, Spanish squat, hip thrust op één been, en een inverted row of een deur- of tafelroei voor trekken. Dit zijn bestaande oefeningen in de lijst. De keuze van de stand is [Gok], Kikuchi geeft er een kleine steun voor.
- Elastiek: elastiek is een vervanger voor kabel en machine. Het geeft de grootste weerstand aan het einde van de beweging (dat is wat elastiek doet; ik las dit niet als bron). [Gok] voor gelijke spiergroei, [Waarschijnlijk] voor gelijke kracht.
- Geen enkele last en geen elastiek (bivak, tocht): isometrie en lichaamsgewicht, en de rugzak als last. Voor deze situatie vond ik geen onderzoek. [Gok]. De regel hoort bij de mountain muscles-logica: op een tocht traint het lopen met een rugzak al benen en rug, dus bovenlichaam met lichaamsgewicht en een kort schema is de realistische vervanger.

### Wat de generator niet mag doen

- Niet voorstellen "doe dezelfde zware last" als de dumbbells maar 20 kilo wegen: vervang niet door een zwaarder gewicht dan er is. De generator weet uit het gymprofiel wat er is.
- Niet de reeks tot falen laten gaan als standaard; ACSM 2026 en Refalo geven geen voordeel van falen, en bij pijn of een nieuwe oefening is dichtbij falen veiliger. [Waarschijnlijk]

## 4. Beperkte tijd

### Wat gemeten is

- Iversen e.a. 2021 (verhalend overzicht, geen systematische review): kies samengestelde oefeningen op twee benen, met een beenpersoefening, een trekoefening en een duwoefening voor het bovenlichaam. Doe minstens 4 sets per spiergroep per week met herhalingen van 6 tot 15 (15 tot 40 bij falen). Supersets, dropsets en rest-pause halveren ongeveer de trainingstijd bij gelijk volume, maar zijn waarschijnlijk beter voor spiergroei dan voor maximale kracht. Rust: ongeveer 1 tot 2 minuten voor ongetrainden, minstens 2 minuten voor getrainden. Er is maar één langetermijnstudie over supersets (15 getrainde mannen, 8 weken), de meeste studies gingen over ongetrainden of recreanten, en de auteurs noemen sommige verklaringen speculatief ([DOI 10.1007/s40279-021-01490-1](https://pmc.ncbi.nlm.nih.gov/articles/PMC8449772)). [Waarschijnlijk], expertoverzicht, niet door ACSM bekrachtigd. Dat is de beste bron voor het minimale effectieve programma die ik vond.
- ACSM 2026: kracht verbetert met 2 tot 3 sets per oefening en minstens twee sessies per week; spiergroei wordt beter met minstens 10 sets per spiergroep per week, met afnemende winst voorbij ongeveer 18 tot 20; het stand noemt "minimale doses" kansrijk maar stelt dat het bewijs beperkt is ([Currier e.a. 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823)). [Zeker] voor het bestaan van een dosis-reactie bij sets; [Waarschijnlijk] voor de grenzen. Het verschil tussen "minstens 4" (Iversen) en "minstens 10" (ACSM) is geen tegenspraak: 4 is het minimum voor onderhoud en enige winst, 10 voor optimale spiergroei.
- Supersets en gepaarde sets: Robbins e.a. 2010 is een kort overzicht, geen eigen onderzoek; het concludeert dat gepaarde agonist-antagonist-sets weinig voor de acute prestatie doen maar een tijdbesparende methode voor kracht en vermogen kunnen zijn ([DOI 10.1519/jsc.0b013e3181f00bfc](https://doi.org/10.1519/jsc.0b013e3181f00bfc), (samenvatting)). Weakley e.a. 2017: 14 rugbyspelers deden bij gelijk volume en gelijke intensiteit een traditionele, superset- en tri-setstructuur. Supersets en tri-sets waren efficiënter, maar gaven hogere lactaatwaarden, hogere CK (een enzym dat bij spierschade stijgt) na 24 uur, en de sprongkracht was na 24 uur nog mogelijk verlaagd; de auteurs adviseren extra herstel ([DOI 10.1007/s00421-017-3680-3](https://doi.org/10.1007/s00421-017-3680-3), (samenvatting)). [Waarschijnlijk]. Het is een acute studie met 14 spelers, dus het zegt wat er in een sessie en de dag erna gebeurt, niet wat het over weken doet.
- Minder sets met meer inzet: Refalo 2023 en ACSM 2026 geven samen dat falen niet nodig is, en dat een reserve van ongeveer 2 tot 3 herhalingen volstaat ([Refalo, DOI 10.1007/s40279-022-01784-y](https://doi.org/10.1007/s40279-022-01784-y), (samenvatting)). ACSM zegt zelf dat er te weinig bewijs is voor een exacte waarde. [Waarschijnlijk].

### Prioriteitsvolgorde bij weinig tijd (voorstel)

Dit is een volgorde waarop de generator oefeningen en sets behoudt als het tijdslot krimpt. Elke stap vervalt alleen als de tijd het vraagt.

1. **Eén samengestelde oefening per bewegingsfamilie.** Een beenpers- of kniepatroon (squat, leg press of split squat), een trekpatroon, een duwpatroon, en, als het schema dat vraagt, een heupscharnier. Dit is wat Iversen aanbeveelt. Een samengestelde oefening raakt meerdere spieren per set, dus het levert de meeste prikkel per minuut. [Waarschijnlijk]
2. **De spiergroep met het grootste setgat in de week.** Eerst wat onder het minimum van 4 sets per week zit, daarna wat onder het doel van 10 zit. Dit is de bestaande logica van ASCEND ("een oefening die een spier met te weinig sets bedient", in `forgeWorkout.test.ts`) en past bij Iversen en ACSM. [Waarschijnlijk]
3. **Bergspieren en de missie van de gebruiker.** Bij gelijke stand telt wat voor de tocht of het doel nodig is (de bestaande voorkeur voor bergspieren in `swapOptions`). Dat is een ASCEND-keuze, geen bewijs. [Gok]
4. **Sets verlagen tot 2 per oefening**, niet tot 1. ACSM noemt 2 tot 3 sets voor kracht. Voor spiergroei geeft elke set toevoeging nog winst tot ongeveer 10 sets per week, dus minder sets per oefening betekent dat de week minder geeft; de app zegt dat. [Waarschijnlijk]
5. **Supersets van twee oefeningen die elkaar niet storen**: een duw met een trek, of boven- en onderlichaam. Niet twee oefeningen die dezelfde spier of dezelfde pijnplek belasten, en niet twee zware oefeningen die veel techniek vragen (Iversen: meer vermoeidheid kan de prestatie op een zware samengestelde oefening verlagen). Dit halveert de tijd bij gelijk volume. [Waarschijnlijk] voor tijdswinst, [Gok] voor de volgorde van de stappen.
6. **Rust verkorten, niet onder 1 minuut en niet onder 2 minuten bij zware samengestelde oefeningen voor een getrainde gebruiker.** Volgt Iversen. [Waarschijnlijk]
7. **Wat als eerste vervalt:** losse isolatieoefeningen voor kleine spieren (biceps, triceps, zijwaarts heffen) bij een gebrek aan tijd, als die spier al via samengestelde oefeningen genoeg sets heeft; dan pas de tweede set van de hoofdoefeningen. [Gok]

Een vuistregel voor het minimale programma, uit Iversen en ACSM: 3 oefeningen (been, trek, duw), 2 sets elk, 6 tot 15 herhalingen met 2 tot 3 in reserve, twee keer per week, geeft per spiergroep ongeveer 4 sets per week. Dat is het onderhoudsniveau en het voor tijd het absolute minimum. [Waarschijnlijk] als ondergrens; ACSM zegt dat het bewijs voor minimale doses beperkt is.

### Pijn en tijd samen

Als pijn een oefening schrapt, kiest de generator volgens stap 1 en 2 een andere oefening voor dezelfde spier, op de beste vervanger zonder het pijnkenmerk. Zit het tijdslot dan nog krap, dan gaat de volgorde van boven door. Een supersetpaar wordt nooit gevormd met een oefening die de pijnplek belast. [Gok]

## 5. Planners en richtlijnen

- ACSM 2026 gaat over gezonde volwassenen. Het geeft geen vervangregels bij pijn en zegt dat de resultaten alleen voor gezonde volwassenen gelden; het noemt veiligheid in het algemeen (geen toename van ernstige bijwerkingen bij ruim 38.000 deelnemers) maar adviseert falen niet voor sommige groepen (ouderen) ([Currier e.a. 2026](https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823)). ACSM 2009 (Ratamess e.a., [DOI 10.1249/MSS.0b013e3181915670](https://doi.org/10.1249/MSS.0b013e3181915670), (samenvatting)) noemt progressie, specificiteit en variatie als beginselen en frequenties van 2 tot 3 dagen voor beginners tot 4 tot 5 voor gevorderden. Beide zeggen niets over pijn, materiaal of tijd als randvoorwaarde. [Zeker] dat ze daarover zwijgen.
- NSCA: het handboek heb ik niet gelezen en ik noem geen uitspraken ervan. [Niet beoordeeld]
- Hoe commerciële apps en open-source planners vervangers kiezen valt onder onderwerp G en is niet hier onderzocht. Wat het bestaande ruilrapport zegt (JuggernautAI raadt aan om niet elke week te ruilen, "de dichtstbijzijnde variant" op reis) is daar uit een helppagina gehaald; ik heb dat hier niet opnieuw nagelopen.
- De Amerikaanse en Nederlandse richtlijnen voor schouder, knie en elleboog (Willy 2019, Lambers Heerspink 2026, Lucado 2022) richten zich op behandeling door een zorgverlener, niet op een app die zelf oefeningen kiest. Ze geven geen regels die een app kan overnemen om een oefening te vervangen. [Zeker voor wat ik las; Lucado alleen in fragmenten]

Conclusie voor het ontwerp: een deterministische generator die rekening houdt met pijn, materiaal en tijd is, voor zover ik vond, niet beschreven in richtlijnen. De regels hier zijn dus een eigen ontwerp op basis van de losse bouwstenen, geen toepassing van een vastgelegde methode.

## 6. Voorgestelde engine-regels

Alleen voorstellen. Elke regel moet instelbaar zijn volgens CLAUDE.md, met advies als standaard.

Pijn:
- P1. Pijnscore van de plek 0 tot 2 en de ochtend erna 0 tot 2: geen wissel, de oefening blijft. [Waarschijnlijk]
- P2. Score 3 tot 5, niet erger tijdens de set en de ochtend erna niet hoger dan de ochtend ervoor: de oefening mag blijven. De generator biedt als voorstel een ontziende variant aan (kleiner bereik, lichtere last, zelfde familie zonder het pijnkenmerk). Akkoord vereist. [Waarschijnlijk] voor 5 als grens (Smith 2017), [Gok] voor het aanbieden.
- P3. Score boven 5, erger tijdens de set, of ochtend 2 punten hoger: de oefening wordt vervangen door de beste vervanger zonder het pijnkenmerk, of de spier valt die dag weg. Bij herhaling (twee keer in 14 dagen dezelfde plek): voorstel de melding naar Blessures, en na 2 tot 3 weken zonder verbetering de verwijzing naar een huisarts of fysiotherapeut (bestaand rapport, expertopinie).
- P4. Rode vlag of zenuwklachten: geen vervanging, alleen verwijzing, en de oefeningen die de plek belasten verdwijnen uit het schema tot de gebruiker het opheft. [Zeker voor het principe; de vlaggen zelf staan in het bestaande rapport]
- P5. Het pijnkenmerk komt uit een tweede kaart naast familie en nuance: knie diep, knie open keten bij uitgestrekt, schouder boven hoofd, romp axiaal, greep zwaar, pols strekking, sprong. Alleen de knie heeft hierbij gemeten hoeken. [Gok] voor de rest.

Materiaal:
- M1. Het gymprofiel bepaalt wat kan. Zonder stang geen stangoefening (bestaande regel).
- M2. Zelfde familie, andere uitrusting, is een echte vervanger (ruilrapport; ACSM 2026). [Zeker] dat uitrusting weinig uitmaakt voor spiergroei bij gezonde volwassenen.
- M3. Kan de zwaarste beschikbare last de reeks niet onder een bovengrens houden (voorstel: ongeveer 30 herhalingen), dan biedt de generator een moeilijker-maker aan: één been of één arm, pauze onderin of trage neerwaartse fase. [Gok] voor de grens.
- M4. Lichaamsgewicht en elastiek zijn vervangers voor kracht en, met voorbehoud, voor spiergroei; de app belooft geen gelijke spiergroei. [Waarschijnlijk] voor kracht met elastiek, [Gok] voor groei.
- M5. Bij een tocht of bivak: kort schema met lichaamsgewicht, geen zware vervanger. [Gok]

Tijd:
- T1. De prioriteitsvolgorde hierboven (samengesteld per familie, setgat, bergspieren, 2 sets, supersets, rust). [Waarschijnlijk] voor de eerste vier stappen, [Gok] voor de volgorde.
- T2. Een superset wordt alleen voorgesteld als twee oefeningen verschillende spieren belasten, geen pijnplek delen, en niet beide zwaar en technisch zijn. [Waarschijnlijk]
- T3. Minimum: 4 sets per spiergroep per week, meer als de tijd het toelaat tot 10. De generator toont wat de week geeft in gewone woorden. [Waarschijnlijk]
- T4. Nabij falen (2 tot 3 in reserve) is de standaard, niet falen. [Waarschijnlijk]

## 7. Grens naar arts of fysiotherapeut

De app doet geen diagnose en schrijft geen revalidatie voor. Wat de app mag: pijn registreren, een oefening die de gemelde plek belast vervangen of weglaten (als voorstel) en zeggen wanneer het tijd is voor een zorgverlener. De vervangers hierboven zijn trainingskeuzes, geen behandeling.

Verwijzen (naar huisarts, sportarts of fysiotherapeut), in lijn met het bestaande rapport:
- Rode vlaggen van het bestaande rapport (botpijn die erger wordt, knap met zwelling, donkere urine na extreme spierpijn, zenuwklachten).
- Pijn boven 5, of erger tijdens het oefenen, die na 2 tot 3 dagen niet zakt.
- Dezelfde plek niet beter na 2 tot 3 weken, of een ochtendscore die drie ochtenden stijgt.
- Een gewricht dat blokkeert, doorzakt of dikker wordt.

De bronnen voor de pijnmonitoringsstudies zijn onder behandeling uitgevoerd. Dat het in een studie veilig bleek, betekent niet dat het veilig is zonder begeleiding. [Waarschijnlijk]; ik heb niet nagelezen wie de deelnemers begeleidde.

## Wat het onderzoek zegt

Oefenen met pijn tot ongeveer 5 van 10 gaf bij behandelde patiënten met chronische pijn op korte termijn iets minder pijn en op lange termijn geen verschil, en doorlopen met pijnmonitoring bleek veilig bij achillesklachten en kniepijn. Voor spiergroei maakt de last weinig uit vanaf ongeveer 30 procent van het maximum, zolang de reeks dicht bij falen eindigt; voor maximale kracht is zwaarder beter. Uitrusting maakt niet consistent uit. Elastiek geeft evenveel krachtwinst als gewone weerstand, met laag bewijs. Bij weinig tijd halveren supersets de tijd bij gelijk volume, kosten ze wel meer herstel, en volstaan ongeveer 4 sets per spiergroep per week om te behouden en 10 voor optimale groei. Alleen de knie heeft gemeten gewrichtsbelasting per oefening en hoek; de rest is klinische praktijk.

## Wat het betekent voor de app

De generator kan pijn, materiaal en tijd als drie aparte filters op het ruilrapport leggen. Pijn werkt met een tweede kaart per oefening (pijnkenmerken), een vervanger die de spier houdt zonder het kenmerk, en een voorstel met Akkoord. Materiaal werkt met het gymprofiel en een moeilijker-maker als de last te licht is. Tijd werkt met een vaste volgorde waarin samengestelde oefeningen en het setgat voorgaan en supersets pas daarna komen. De app zegt per wissel waarom, belooft niets over genezing en verwijst bij hoge pijn, rode vlaggen of geen verbetering naar een zorgverlener.

## Wat nog onzeker is

- Bij schouder, rug, elleboog en pols is geen gemeten gewrichtsbelasting per oefening gevonden. De vervangregels daar zijn klinische praktijk en mijn redenering ([Gok]). Cools, Rio (isometrie tegen pijn bij pezen), een studie over hypertrofie met elastiek en een bron over de pols heb ik niet kunnen opzoeken (zoekbudget op), dus ze ontbreken hier en kunnen in een vervolgronde.
- De drempel van 3 tegenover 5 van 10 is niet onderscheiden; alleen 5 heeft een bron.
- Smith 2017 is gemengd van kwaliteit, de samenvatting en de tekst spreken elkaar op één punt tegen, en de studies zijn onder behandeling gedaan.
- Wood 2016 en Willy 2019 geven geen eensluidend beeld over squatten bij kniepijn: de richtlijn noemt het een optie, het overzicht raadt het diepe bereik af omdat onderzoek ontbreekt.
- De getallen voor materiaal (ongeveer 30 herhalingen als grens, "licht" vanaf 30 procent) zijn deels mijn vertaling van ACSM en Schoenfeld; Lasevicius zegt dat 20 procent suboptimaal was.
- Supersetvoordelen komen uit korte, kleine studies bij getrainde mannen; Iversen vond één langetermijnstudie.
- Voor een tocht of bivak bestaat geen direct onderzoek.
- De meeste studies gaan over jonge mannen; voor vrouwen, beginners en ouderen is het minder zeker.
- NSCA en de handleidingen van planners heb ik niet nagelezen.

## Bronnen

Ik heb deze bronnen zelf opgezocht en de samenvatting of volledige tekst gelezen, behalve waar het onder "Alleen samenvatting of preprint" staat.

- Smith e.a. 2017, Should exercises be painful in the management of chronic musculoskeletal pain? Br J Sports Med 51(23):1679-1687. DOI 10.1136/bjsports-2016-097383. Volledige tekst: https://pmc.ncbi.nlm.nih.gov/articles/PMC5739826
- Silbernagel e.a. 2007, Continued sports activity, using a pain-monitoring model, during rehabilitation in patients with Achilles tendinopathy. Am J Sports Med 35(6):897-906. DOI 10.1177/0363546506298279
- Thomeé 1997, A comprehensive treatment approach for patellofemoral pain syndrome in young women. Phys Ther 77(12):1690-1703. DOI 10.1093/ptj/77.12.1690
- Escamilla e.a. 2001, Effects of technique variations on knee biomechanics during the squat and leg press. Med Sci Sports Exerc 33(9):1552-1566. DOI 10.1097/00005768-200109000-00020
- Escamilla 2023, My top five concepts for selecting lower extremity exercises for cruciate ligament and patellofemoral rehabilitation. Int J Sports Phys Ther 18(1):14-25. https://pmc.ncbi.nlm.nih.gov/articles/PMC9897005
- Hartmann, Wirth, Klusemann 2013, Analysis of the load on the knee joint and vertebral column with changes in squatting depth and weight load. Sports Med 43(10):993-1008. DOI 10.1007/s40279-013-0073-6
- Lambers Heerspink e.a. 2026, Update of guideline for diagnosis and treatment of subacromial pain syndrome, part 1. Acta Orthop 97:91-98. DOI 10.2340/17453674.2026.45365. https://pmc.ncbi.nlm.nih.gov/articles/PMC12908218/
- Schoenfeld, Grgic, Ogborn, Krieger 2017, Strength and hypertrophy adaptations between low- vs. high-load resistance training. J Strength Cond Res 31(12):3508-3523. DOI 10.1519/JSC.0000000000002200
- Lopez e.a. 2021, Resistance training load effects on muscle hypertrophy and strength gain: systematic review and network meta-analysis. Med Sci Sports Exerc 53(6):1206-1216. DOI 10.1249/mss.0000000000002585
- Lopes e.a. 2019, Effects of training with elastic resistance versus conventional resistance on muscular strength. SAGE Open Med. DOI 10.1177/2050312119831116. https://pmc.ncbi.nlm.nih.gov/articles/PMC6383082
- Currier e.a. 2026, ACSM position stand: resistance training prescription for muscle function, hypertrophy and physical performance in healthy adults. Med Sci Sports Exerc 58(4):851-872. DOI 10.1249/MSS.0000000000003897. https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823 (eerste 100.000 tekens gelezen, de rest niet)
- Iversen, Norum, Schoenfeld, Fimland 2021, No time to lift? Designing time-efficient training programs for strength and hypertrophy. Sports Med 51(10):2079-2095. DOI 10.1007/s40279-021-01490-1. https://pmc.ncbi.nlm.nih.gov/articles/PMC8449772 (eerste 100.000 tekens gelezen)
- Robbins, Young, Behm, Payne 2010, Agonist-antagonist paired set resistance training: a brief review. J Strength Cond Res. DOI 10.1519/jsc.0b013e3181f00bfc (samenvatting; dit is een review, geen eigen studie)

## Alleen samenvatting of preprint

Van deze bronnen zag ik alleen de samenvatting, een zoekresultaat of een secundaire samenvatting. Controleer de cijfers voor je ze overneemt.

- Willy e.a. 2019, Patellofemoral pain clinical practice guidelines. J Orthop Sports Phys Ther 49(9):CPG1-CPG95. DOI 10.2519/jospt.2019.0302. Aanbevelingen gelezen via AFP: https://www.aafp.org/pubs/afp/issues/2020/1001/p442.html; volledige tekst gaf een 403.
- Wood, Metcalfe, Dodge, Templeton-Ward 2016, Are squats and lunges safe in the rehabilitation of patients with patellofemoral pain? Orthop J Sports Med 4(2 suppl). Congresabstract. https://pmc.ncbi.nlm.nih.gov/articles/PMC4901792
- Malliaras, Cook, Purdam, Rio 2015, Patellar tendinopathy: clinical diagnosis, load management. J Orthop Sports Phys Ther 45(11):887-898. DOI 10.2519/jospt.2015.5987
- Hayden e.a. 2021, Exercise therapy for chronic low back pain. Cochrane Database Syst Rev 9:CD009790. DOI 10.1002/14651858.CD009790.pub2
- Lucado e.a. 2022, Lateral elbow pain and muscle function impairments. J Orthop Sports Phys Ther 52(12):CPG1-CPG111. DOI 10.2519/jospt.2022.0302 (alleen een fragment gezien)
- Coombes, Bisset, Vicenzino 2015, Management of lateral elbow tendinopathy: one size does not fit all. J Orthop Sports Phys Ther 45(11):938-949. DOI 10.2519/jospt.2015.5841
- Kolber e.a. 2010, Shoulder injuries attributed to resistance training: a brief review. J Strength Cond Res 24(6):1696-1704. DOI 10.1519/JSC.0b013e3181dc4330
- Lasevicius e.a. 2018, Effects of different intensities of resistance training with equated volume load. Eur J Sport Sci 18(6):772-780. DOI 10.1080/17461391.2018.1450898
- Refalo e.a. 2023, Influence of resistance training proximity-to-failure on skeletal muscle hypertrophy. Sports Med 53(3):649-665. DOI 10.1007/s40279-022-01784-y
- Kikuchi, Nakazato 2017, Low-load bench press and push-up induce similar muscle hypertrophy and strength gain. J Exerc Sci Fit 15(1):37-42. DOI 10.1016/j.jesf.2017.06.003
- Weakley e.a. 2017, The effects of traditional, superset, and tri-set resistance training structures. Eur J Appl Physiol 117:1877-1889. DOI 10.1007/s00421-017-3680-3
- Ratamess e.a. 2009, ACSM position stand: progression models in resistance training for healthy adults. Med Sci Sports Exerc 41(3):687-708. DOI 10.1249/MSS.0b013e3181915670
- Diercks e.a. 2014, Guideline for diagnosis and treatment of subacromial pain syndrome. Acta Orthop 85(3):314-322. DOI 10.3109/17453674.2014.920991 (alleen in het zoekresultaat gezien; niet in de tekst gebruikt, vervangen door de update van 2026)

Geen preprints gebruikt. MacroFactor is niet als bron gebruikt.
