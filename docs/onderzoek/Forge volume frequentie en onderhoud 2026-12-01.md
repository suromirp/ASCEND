# Forge: volume, frequentie, intensiteit, sessiegrens en onderhoud

Scout volume, frequentie en intensiteit, 1 december 2026. Onderwerp D uit `Forge diepteonderzoek plan 2026-12-01.md`, voor I-240 en I-238. Dit is achtergrond voor een ontwerp, geen besluit. Alles wat als regel klinkt is een voorstel voor een engine-regel.

Het bouwt voort op *Kracht loggen en progressie* (KR-1 tot KR-12, vooral KR-10 en KR-11), *Spierindex opzet* en `src/engine/muscleVolume.ts`. Wat daar al goed staat herhaal ik niet: de RIR-nauwkeurigheid (Halperin), opwarmsets, de k-waarden en de logica van de beenindex. Dit rapport verifieert de volumebronnen en vult aan wat de generator nodig heeft: een doel per spier, een plafond per sessie en een minimum om te behouden.

## Hoe ik gewerkt heb en wat dat betekent voor de labels

PubMed en Springer waren vanaf deze omgeving niet te openen (cookiemuur en doorverwijzing). Titel, tijdschrift, jaar en DOI heb ik daarom gecontroleerd via de Europe PMC-database (een openbare index van de medische literatuur), en de uitkomsten uit de samenvattingen (abstracts) daar. Geen enkele studie heb ik in volledige tekst gelezen. Dat maakt "sterk" bij een losse studie hier nooit mogelijk. De labels hebben deze betekenis: [Zeker] is een meta-analyse of meerdere consistente studies met een eenduidige samenvatting, [Waarschijnlijk] is een enkele studie of een afleiding uit goed bewijs, [Gok] is expertmening, praktijk of mijn eigen rekensom. Elke bron die ik noem heb ik zelf opgezocht en op bestaan gecontroleerd; wat alleen via een zoekresultaat of persbericht kwam, staat onder het laatste kopje.

## Drie correcties op wat er al in de repo staat

1. De getallen "ongeveer 2 directe sets per training voor kracht en ongeveer 11 fractionele voor spiergroei" staan in *Kracht loggen en progressie* bij Pelland. Ze horen bij een ander stuk werk: Remmert e.a. 2025, een aparte preprint over volume per sessie (DOI 10.51224/SRXIV.537, titel "Is There Too Much of a Good Thing? Meta-Regressions of the Effect of Per-Session Volume on Hypertrophy and Strength"). Pelland e.a. gaat over sets per week. Zie vraag 3.
2. Pelland e.a. is definitief verschenen in Sports Medicine 56(2), blz. 481 tot 505, jaargang 2026 (online 4 december 2025), DOI 10.1007/s40279-025-02344-w. "Pelland 2025" klopt als online jaar, "2026" als jaargang. Het is dezelfde studie als PMID 41343037.
3. Robinson e.a. over nabijheid tot falen is geen preprint van 2023 meer: het is Sports Medicine 54(9), blz. 2209 tot 2231, 2024, DOI 10.1007/s40279-024-02069-2. En Bickel e.a. 2011 had volgens de samenvatting 70 deelnemers, jong (20 tot 35 jaar) en oud (60 tot 75 jaar), niet "39 jonge deelnemers" zoals in *Kracht loggen en progressie* staat; waar dat getal vandaan komt kon ik niet vinden. Een "Remmert 2023" over volume per sessie bestaat niet voor zover ik kon vinden; de Remmert-artikelen uit 2023 gaan over de nauwkeurigheid van RIR-schattingen (DOI 10.1177/00315125231169868 en 10.1177/00315125231189098).

## 1. Dosis per spier per week

### Wat de studies zeggen

Schoenfeld, Ogborn en Krieger (2017, Journal of Sports Sciences, DOI 10.1080/02640414.2016.1210197) bundelden 15 studies met 34 groepen. Elke extra set per week per spier ging samen met een iets grotere toename van spiergrootte: 0,023 effectgrootte, ongeveer 0,37 procent extra groei per set. In gewone woorden: van 5 naar 15 sets per week is volgens dat model ongeveer 3,7 procent extra groei (mijn rekensom, en dat model is een rechte lijn, dus het kent geen afvlakking). Wie de groepen indeelde in minder dan 5, 5 tot 9 en 10 of meer sets per week, vond alleen een trend (p = 0,074). [Zeker] dat meer sets gemiddeld meer groei geven; [Waarschijnlijk] voor de precieze helling, want veel van die studies zijn klein en kort.

Baz-Valle e.a. (2022, Journal of Human Kinetics 81, DOI 10.2478/hukin-2022-0017) keken naar getrainde mannen van 18 tot 35 jaar. Ze namen 7 studies mee (6 in de berekening) en deelden in: laag (minder dan 12 sets per week), matig (12 tot 20) en hoog (meer dan 20). Matig en hoog verschilden niet voor de quadriceps en biceps; voor de triceps was hoog beter. Hun advies is 12 tot 20 sets per spiergroep per week om te groeien. [Waarschijnlijk]: weinig studies, één bevolking.

Pelland e.a. (2026, hierboven) is de grootste: 67 studies, 2.058 deelnemers (79 procent man, gemiddeld 25 jaar). Wat ik uit de samenvatting kon halen: meer wekelijks volume geeft meer groei en meer kracht, met afnemende meeropbrengst, en die afvlakking is bij kracht veel sterker dan bij spiergroei. De frequentie had voor spiergroei een te verwaarlozen effect, voor kracht wel een duidelijk positief effect, ook met afvlakking. [Zeker] voor de richting. De precieze getallen van de curven (bij hoeveel sets per week de winst afvlakt) heb ik niet kunnen lezen, omdat de volledige tekst niet open is. Ik geef er dus geen en baseer de bandbreedtes hieronder op de andere studies. Een zoekresultaat noemde "ongeveer 12 tot 20 sets" als punt van sterk afnemende winst, maar dat was een afgebroken fragment waarvan ik niet weet of het van Pelland zelf is; ik gebruik het niet.

Voor kracht: Ralston e.a. (2017, Sports Medicine, DOI 10.1007/s40279-017-0762-7) vonden in 9 studies dat veel sets per week iets meer kracht gaven dan weinig (effectgrootte 0,18, 95 procent betrouwbaarheidsinterval 0,06 tot 0,30), en dat een middelmatig aantal al bijna evenveel opleverde als veel (0,15 voor middel tegenover weinig). Schoenfeld e.a. (2019, Medicine and Science in Sports and Exercise, DOI 10.1249/mss.0000000000001764) gaven 34 getrainde mannen 8 weken lang 1, 3 of 5 sets per oefening: kracht verschilde niet tussen de groepen, spiergrootte wel in het voordeel van meer sets. Swinton e.a. (2024, Sports Medicine 54(6), PMC11239729; 295 studies) vonden dat de grootte van krachtwinst vooral door de zwaarte van de last (percentage van het maximum) bepaald werd en dat het aantal sets in het beste model wel meetelde maar niet de hoofdrol speelde. [Zeker] dat kracht veel minder volume nodig heeft dan groei; [Waarschijnlijk] voor de precieze aantallen.

### Wat dat in getallen geeft voor de generator

Alle sets zijn harde werksets, geteld volgens de bestaande regel (drijver 1, helper 0,5; zie vraag 2). De bandbreedtes zijn mijn afleiding uit de studies hierboven, geen uitkomst van één studie.

Minimum om vooruit te gaan, per spier per week: ongeveer 4 fractionele sets voor groei. Iversen e.a. (2021, zie vraag 7) noemen "minstens 4 sets per spiergroep per week" voor een tijdarme training. [Waarschijnlijk]. Onder dat aantal is er weinig bewijs dat je groeit, en dat is geen bewijs van het tegendeel.

Redelijk doel voor groei: 10 tot 14 fractionele sets per week, bandbreedte 6 tot 20. De 10 komt uit de grens in Schoenfeld 2017 en de al bestaande regel F1; de 12 tot 20 uit Baz-Valle. [Waarschijnlijk]. Boven ongeveer 16 tot 20 sets per week heb ik geen bewijs voor meer groei bij recreanten gevonden, en voor iemand die ook loopt en tochten maakt is de echte bovengrens bij de benen herstel, niet groei (zie *Spierindex opzet*). [Gok] voor die laatste redenering.

Redelijk doel voor kracht: 4 tot 8 directe sets per spier per week, verdeeld over twee sessies, bandbreedte 3 tot 10. Boven ongeveer 10 is de meeropbrengst voor kracht klein. [Waarschijnlijk] voor de richting (afvlakking is bij kracht sterker, Pelland; geen verschil tussen 1, 3 en 5 sets, Schoenfeld 2019); [Gok] voor de precieze getallen 4 tot 8, want ik kon de curve van Pelland niet lezen.

Waar het afvlakt: bij groei ruwweg tussen 12 en 20 sets per week, bij kracht eerder, rond 4 tot 10. [Waarschijnlijk] en [Gok] respectievelijk.

Voor wie: vooral jonge, getrainde of recreatieve mannen, 18 tot 35 jaar. Vrouwen zijn in Pelland ongeveer 21 procent van de deelnemers; ouderen en mensen met veel andere belasting (zoals lopen) zijn niet apart onderzocht. Dat de grenzen ook voor deze sporter gelden is een aanname.

## 2. Fractioneel tellen

Pelland e.a. testten drie manieren om "indirecte" sets mee te tellen. Een indirecte set is een set die een spier meebelast zonder dat hij de doelspier is (de triceps bij bankdrukken). De drie manieren: indirecte sets tellen voor 1 (volledig), voor 0,5 (fractioneel) of voor 0 (alleen directe sets). De fractionele manier paste het best bij de uitkomsten van de 67 studies en is daarom voor de hoofdmodellen gebruikt. [Zeker] dat 0,5 beter paste dan 1 en dan 0 in deze dataset; ik zag dat alleen in de samenvatting. Dit is de onderbouwing voor 1 voor de drijver en 0,5 voor de helper in `muscleVolume.ts`.

Wat dat niet bewijst: dat 0,5 de juiste waarde is voor elke helper in elke oefening. De drie varianten zijn de enige die getest zijn, voor zover ik in de samenvatting kon zien. Een tussenstap als 0,25 voor een kleine helper (een idee uit het plan van Forge) is niet getest. [Gok]. Ook is niet te zien hoe Pelland in elke studie koos welke spier "indirect" was; dat is een beoordeling per studie. In de praktijk zegt het: de ruwe telling van 1 of 0 is minder goed dan 0,5, en zolang er geen beter bewijs is, is 0,5 voor een duidelijke helper redelijk en 0 voor een stabilisator of een spier die nauwelijks meewerkt.

## 3. Sets per spier per sessie en het plafond

De enige studie die dit direct onderzoekt is Remmert e.a. 2025, een preprint (niet beoordeeld door vakgenoten) op SportRxiv, DOI 10.51224/SRXIV.537. Via een zoekresultaat en een persbericht van de Florida Atlantic University (EurekAlert 1086804) las ik: het verband tussen sets per sessie en winst was positief (100 procent kans op een positieve helling voor zowel kracht als groei), maar de winst vlakt af. Het punt waar de afvlakking begint ligt bij ongeveer 2 directe sets per sessie voor kracht en ongeveer 11 fractionele sets per sessie voor spiergroei. De auteurs waarschuwen dat er te weinig studies met zeer veel sets per sessie zijn om een echt optimum te noemen. De hoofdauteur raadt wie kracht wil aan liever kortere, vaker herhaalde sessies te doen dan meer sets in één sessie. Het is een "begint af te vlakken" en niet een "hierboven werkt niets meer". [Waarschijnlijk] voor de richting, [Gok] voor de precieze getallen, omdat ik de preprint zelf niet kon openen (403) en het geen peer review heeft gehad.

Wat dat betekent bij twee keer per week dezelfde spier (de vraag uit I-238). Het weekdoel is van de weekdoelen uit vraag 1. Verdeel het gelijk over de sessies: een doel van 12 fractionele sets wordt twee keer 6. Daarmee blijf je ruim onder het zachte plafond van 11 per sessie en dat wijst de preprint ook aan als de manier om kracht te krijgen. Voor spiergroei zegt Pelland dat de frequentie er bij gelijk volume niet toe doet (vraag 4); splitsen is dan dus niet nodig om te groeien, maar het houdt de sessies korter, de kwaliteit van de sets hoger en de belasting per dag lager. Dat laatste is een aanname, geen bewijs ([Gok]).

Voorstel voor een engine-regel (plafond per sessie, per spier, fractioneel geteld): zacht plafond 8 tot 10 voor groei (preprint noemt 11, ik neem een marge omdat de data bij hoge volumes dun is), en voor kracht 2 tot 4 directe sets per hoofdlift per sessie. Boven het zachte plafond voegt de generator geen sets meer toe aan dezelfde spier in dezelfde sessie, maar schuift ze naar een andere dag als dat past. [Gok] voor de marge.

## 4. Frequentie bij gelijk volume

Schoenfeld, Ogborn en Krieger (2016, Sports Medicine 46(11), DOI 10.1007/s40279-016-0543-8) vergeleken in 10 studies met gelijk weekvolume 1, 2 en 3 dagen per week. Twee keer per week gaf meer groei dan één keer (effectgrootte 0,49 tegenover 0,30). Of drie keer beter is dan twee bleef onduidelijk. [Waarschijnlijk]: kleine studies.

Schoenfeld, Grgic en Krieger (2019, Journal of Sports Sciences 37(11), DOI 10.1080/02640414.2018.1555906) herhaalden dat met 25 studies. Zodra het volume echt gelijk was, was er geen significant verschil tussen hoge en lage frequentie voor groei. Het advies is een frequentie te kiezen naar eigen voorkeur. Pelland e.a. (2026) bevestigt dat voor groei: te verwaarlozen effect van frequentie. Voor kracht is frequentie wel nuttig, met afvlakking. [Zeker] voor groei, [Waarschijnlijk] voor kracht (één meta-regressie).

De twee Schoenfeld-artikelen verschillen dus in conclusie; het latere en grotere artikel en Pelland wegen zwaarder. Voor de generator: twee keer per week per spier is de standaard voor kracht en voor spieren met een hoog weekdoel (omdat het per-sessie-plafond anders te snel bereikt wordt). Eén keer per week is voor groei en behoud prima als het volume gelijk blijft. Dat helpt bij de benen, waar vermoeidheid door lopen een extra reden is om de beenwerk te bundelen. [Waarschijnlijk].

## 5. Nabijheid tot falen en RIR

Robinson e.a. (2024, hierboven; reeks meta-regressies) vonden dat de nabijheid tot falen (geschat in herhalingen in reserve) vrijwel geen verband had met krachtwinst, en wel met spiergroei: dichter bij falen, meer groei. De auteurs noemen het exploratief en de RIR-schattingen onzeker. [Waarschijnlijk].

Refalo e.a. (2023, Sports Medicine 53(3), DOI 10.1007/s40279-022-01784-y; 15 studies): tot aan de laatste herhaling gaan (spierfalen) was niet beter dan stoppen eerder (effectgrootte 0,12, 95 procent interval min 0,13 tot 0,37). Het verschil tussen "set tot falen" en "niet tot falen" was triviaal (0,19, interval 0,00 tot 0,37). Dat past bij een verband dat niet rechtlijnig is: dichterbij helpt, maar het laatste stukje levert weinig. [Zeker].

Grgic e.a. (2022, Journal of Sport and Health Science 11(2), DOI 10.1016/j.jshs.2021.01.007; 15 studies, jonge volwassenen): kracht min 0,09 (interval min 0,22 tot 0,05) en groei 0,22 (interval min 0,11 tot 0,55), allebei niet significant. Bij getrainde mensen was falen wel iets beter voor groei (0,15, interval 0,03 tot 0,26). Als het volume niet gelijk gehouden werd, gaf niet tot falen meer kracht. [Zeker] dat het verschil klein is.

Refalo e.a. (2024, Journal of Sports Sciences 42(1), DOI 10.1080/02640414.2024.2321021): 18 getrainde deelnemers, 8 weken, twee sessies per week, benen per been willekeurig verdeeld. Been één trainde tot falen, been twee stopte bij ongeveer 2 herhalingen over (beenpers) en 1 over (beenstrekken). De dikte van de quadriceps nam in beide gevallen even veel toe (ongeveer 0,18 cm), terwijl de vermoeidheid (snelheidsverlies, herhalingsverlies) bij falen groter was. [Waarschijnlijk]: één kleine studie, maar sluit aan bij de meta-analyses.

Het bestaande rapport noemt het RIR-schatten (Halperin: gemiddeld ongeveer één herhaling te laag geschat). Daardoor is "2 over" in werkelijkheid vaak "1 over". Dat maakt de marge onder falen bijna gratis.

Voorstel voor een engine-regel: doel-RIR 1 tot 3 voor de meeste sets, bij zware beenlifts 2 tot 3, bij isolatie en machines 0 tot 2 op de laatste set. Spierfalen is nergens nodig. Een set met 5 of meer over telt niet als harde set (de huidige grens van `countsAsHardSet` is 4; dat is een praktische keuze en geen gevalideerde grens, [Gok]). Bij een bergblok of druk beenwerk hoger doel-RIR (2 tot 3). [Waarschijnlijk], afgeleid uit de bovenstaande studies en de extra vermoeidheid bij falen.

## 6. Onderhoudsdosis

Bickel, Cross en Bamman (2011, Medicine and Science in Sports and Exercise 43(7), DOI 10.1249/mss.0b013e318207c15d): 70 volwassenen (jong 20 tot 35 en oud 60 tot 75) trainden 16 weken driemaal per week, en kregen daarna 32 weken lang geen training of een onderhoudsdosis van een derde of een negende van de oorspronkelijke dosis. Bij de jonge deelnemers hielden beide onderhoudsdoses de spiergroei vast, de dosis van een derde gaf zelfs nog extra groei van de spiervezels. De kracht bleef in alle groepen grotendeels behouden, ook bij niet trainen, met een kleine daling aan het eind. Bij de ouderen hielden beide doses de spiervezelgroei niet vast; zij hebben een hogere dosis nodig, hoewel hun kracht wel bleef. [Waarschijnlijk]: één goed uitgevoerde studie, supervised, samenvatting gelezen. De exacte opbouw van "een negende" (sets en dagen) las ik niet in de samenvatting.

Spiering, Mujika, Sharp en Foulis (2021, Journal of Strength and Conditioning Research 35(5), DOI 10.1519/JSC.0000000000003964), een verhalend overzicht: bij jonge volwassenen blijven spiergrootte en kracht tot 32 weken behouden met één krachtsessie per week en één set per oefening, mits de relatieve zwaarte gelijk blijft. Voor ouderen is mogelijk tot twee sessies en 2 tot 3 sets per oefening nodig. Voor duur zijn 2 sessies per week of 33 tot 66 procent minder volume genoeg, als de hartslag gelijk blijft. De hoofdconclusie van de auteurs: intensiteit lijkt de sleutelvariabele. [Waarschijnlijk]: narratief overzicht, geen meta-analyse.

Iversen e.a. (2021, zie vraag 7) noemen minimaal 4 sets per spiergroep per week met 6 tot 15 herhalingen als ondergrens voor wie weinig tijd heeft. Dat is hoger dan het onderhoudsminimum hierboven (dat is één set per oefening, in één sessie) maar de twee beantwoorden een andere vraag: groei tegenover behoud.

Voorstel voor een engine-regel: onderhoudsdosis per spier 3 tot 4 fractionele harde sets per week in één sessie, zwaarte (last en doel-RIR) gelijk aan die van de laatste goede opbouwfase, niet lichter. Bij een drukke week of bergblok mag het volume naar ongeveer een derde van het opbouwvolume, de zwaarte niet. Dit sluit aan bij KR-11. Dat is een afleiding uit Bickel en Spiering, [Waarschijnlijk] voor jonge, getrainde volwassenen en [Gok] voor de precieze 3 tot 4. Voor vijftigplussers en ouder: hoger (twee sessies, 2 tot 3 sets per oefening), want de onderbouwing is daar anders. Lukt de behoudsdosis niet door een zware week, dan is een week zonder beenwerk geen drama: kracht blijft in Bickel zelfs bij niet trainen grotendeels behouden, spiervezelgrootte niet altijd.

## 7. Sessieduur, aantal oefeningen, rusttijd en supersets

Een grens op de duur van een sessie (bijvoorbeeld 45 tot 75 minuten) heb ik niet onderbouwd gevonden. Ik heb geen studie gezien die de sessieduur zelf als variabele onderzoekt en er een plafond uit haalt. Wat in de praktijk als grens wordt genoemd is expertmening en een afleiding uit de rusttijden. [Gok]. Het zinvolle plafond zit niet in de minuten maar in het aantal harde sets per spier per sessie (vraag 3), dat de duur indirect begrenst.

Rusttijd. Schoenfeld e.a. (2016, Journal of Strength and Conditioning Research 30(7), DOI 10.1519/jsc.0000000000001272): 21 getrainde mannen, 8 weken, 3 volledige trainingen per week, 7 oefeningen van 3 sets. Drie minuten rust gaf meer kracht (bankdrukken, squat) en meer dikte van de voorkant van het bovenbeen dan één minuut. [Waarschijnlijk]: één kleine studie. Singer e.a. (2024, Frontiers in Sports and Active Living 6, DOI 10.3389/fspor.2024.1429789): Bayesiaanse meta-analyse over 9 studies; rust langer dan 60 seconden geeft mogelijk een klein voordeel voor groei, boven 90 seconden geen aantoonbare extra winst; veel overlap en hoge heterogeniteit. [Waarschijnlijk]. Grgic e.a. (2018, Sports Medicine 48(1), DOI 10.1007/s40279-017-0788-x; 23 studies): getrainde mensen lijken meer dan 2 minuten rust nodig te hebben voor maximale kracht; bij ongetrainden volstaat 60 tot 120 seconden; ook korte rust (onder 60 seconden) geeft kracht. [Waarschijnlijk], systematisch overzicht zonder meta-analyse. In gewone woorden: voor groei is meer dan ongeveer 90 seconden niet nodig, voor zware kracht liever 2 tot 3 minuten.

Tijdsefficiëntie. Iversen, Norum, Schoenfeld en Fimland (2021, Sports Medicine 51(10), DOI 10.1007/s40279-021-01490-1): verhalend overzicht. Kies samengestelde, tweezijdige oefeningen over het volle bereik (een beenpers of squat, een trekoefening, een duwoefening), minstens 4 sets per spiergroep per week met 6 tot 15 herhalingen (tot 15 tot 40 als je tot falen gaat), beperk het opwarmen tot oefeningspecifieke sets, en supersets, dropsets en rest-pause kunnen de trainingstijd ongeveer halveren bij gelijk volume. Ze lijken beter te passen bij spiergroei dan bij maximale kracht en longitudinaal bewijs ontbreekt. Op dat artikel zijn een commentaar (Carlson, Smith en Fisher, DOI 10.1007/s40279-021-01591-x) en een antwoord (DOI 10.1007/s40279-021-01592-w) verschenen; de inhoud daarvan heb ik niet gelezen. [Waarschijnlijk] voor de richting, [Gok] voor "ongeveer half".

Een rekensom voor de generator (afgeleid, geen studie): een werkset van ongeveer 40 seconden plus 2 tot 3 minuten rust is ongeveer 3 minuten per set, dus ongeveer 12 tot 15 werksets in 45 minuten en 18 tot 22 in 75 minuten, opwarmen inbegrepen als één of twee sets. Met 60 tot 90 seconden rust (isolatie, supersets met een tegenovergestelde spiergroep) ruwweg 40 procent meer sets in dezelfde tijd. [Gok]: het zijn rekenvoorbeelden.

Voorstel voor een engine-regel: bij een tijdsbudget bepaalt de generator eerst het aantal werksets uit tijd gedeeld door ongeveer 3 minuten (zware lift) of ongeveer 2 minuten (isolatie), vult dan de spieren met het grootste weektekort, en gebruikt supersets met tegengestelde spieren (duwen met trekken) alleen als het budget anders niet past, en niet voor de zwaarste kracht-set. Een vast aantal oefeningen per sessie is niet onderbouwd; 4 tot 6 oefeningen is een praktische vuistregel die volgt uit bovenstaande rekensom en niet uit onderzoek. [Gok].

## 8. Schumann 2022: wat zegt het echt

Schumann, Feuerbacher, Sünkeler, Freitag, Rønnestad, Doma en Lundberg (2022, Sports Medicine 52(3), blz. 601 tot 612, online november 2021), titel "Compatibility of Concurrent Aerobic and Strength Training for Skeletal Muscle Size and Function: An Updated Systematic Review and Meta-Analysis", DOI 10.1007/s40279-021-01587-7. De titel, het tijdschrift en de DOI kloppen met wat jullie al hadden.

Het vergelijkt krachttraining alleen met krachttraining plus duurtraining, in 43 studies met begeleide trainingen van minstens 4 weken bij gezonde volwassenen. Uitkomsten (standaard gemiddelde verschillen): maximale kracht min 0,06 (interval min 0,20 tot 0,09, niet significant), explosieve kracht min 0,28 (interval min 0,48 tot min 0,08, wel significant), spiergroei ongeveer nul. Explosieve kracht leed vooral als beide trainingen in dezelfde sessie zaten; met minstens 3 uur ertussen was het verschil niet meer significant. Er was geen significant effect van het soort duurwerk (fietsen tegenover hardlopen), de frequentie (meer of minder dan 5 sessies per week), trainingsstatus of leeftijd (jonger of ouder dan 40). [Zeker] voor "geen aantoonbaar nadeel voor groei en maximale kracht gemiddeld", [Waarschijnlijk] voor de moderatoren (vaak weinig studies per groep).

Wat het niet zegt: het gaat niet over de duur van een sessie, het zegt niets over een grens in minuten, en het zegt niets over echt veel duurwerk (uren per dag, meerdaagse tochten), want de trainingen in de meta-analyse zijn begeleid, kort (vaak 8 tot 12 weken) en matig in omvang. Het zegt ook niets over de vermoeidheid van de dag erna: dat wordt in het al bestaande werk (Ratamess 2016, Ribeiro 2019, geciteerd in *Kracht loggen en progressie*) onderzocht en betreft dat je op dat moment minder herhalingen haalt, geen blijvend verlies van groei. Voor ASCEND (lopen tot 10 km, bergtochten, een meerdaagse tocht) is de uitkomst bemoedigend voor wat betreft groei, maar bewijst het niet dat een zomer met dagen van 6 tot 8 uur wandelen geen invloed heeft; dat is waarom behoud (vraag 6) het doel is in zulke blokken. [Gok] voor die doorvertaling. De gepubliceerde volgorde- en afstandsregels voor onderwerp E vallen buiten dit rapport.

## Voorstel voor engine-regels (samenvatting, geen besluit)

Alle sets zijn harde werksets, spiervolume fractioneel (drijver 1, duidelijke helper 0,5, stabilisator 0). Bandbreedte staat tussen haakjes.

- Doel groei per spier per week: 10 tot 14 sets (6 tot 20). [Waarschijnlijk]
- Doel kracht per spier per week: 4 tot 8 directe sets in 2 sessies (3 tot 10). [Waarschijnlijk] voor de richting, [Gok] voor het getal.
- Minimum om vooruit te gaan: 4 sets per week. [Waarschijnlijk]
- Minimum om te behouden: 3 tot 4 sets per week in één sessie, zwaarte gelijk; in een druk blok een derde van het opbouwvolume, zwaarte gelijk. [Waarschijnlijk] voor jonge getrainde volwassenen, [Gok] voor 3 tot 4.
- Zacht plafond per sessie per spier: 8 tot 10 fractionele sets voor groei, 2 tot 4 directe sets per hoofdlift voor kracht. [Waarschijnlijk] voor de richting, [Gok] voor de marge.
- Frequentie: 2 keer per week per spier voor kracht en bij een weekdoel boven ongeveer 12; 1 keer voor groei en behoud mag, als het volume gelijk blijft. [Zeker] voor groei, [Waarschijnlijk] voor kracht.
- Nabijheid tot falen: doel-RIR 1 tot 3 (2 tot 3 bij zware beenlifts en in een druk beenblok), spierfalen nooit nodig. [Waarschijnlijk]
- Rust: 2 tot 3 minuten bij zware samengestelde lifts, 60 tot 90 seconden bij isolatie. [Waarschijnlijk]
- Sessieduur: geen bewezen grens. Plafond via sets per spier; rekensom 12 tot 15 werksets per 45 minuten. [Gok]
- Supersets: alleen als tijdsmiddel, tegengestelde spiergroepen, niet voor de zwaarste krachtset. [Gok]

## Wat het onderzoek zegt

Meer sets per week geven meer spiergroei en meer kracht, maar steeds minder per extra set, bij kracht veel sneller dan bij groei (Pelland 2026, Schoenfeld 2017, Baz-Valle 2022, Ralston 2017). Een indirecte set telt het best voor een halve (Pelland). Per sessie begint de afvlakking volgens een preprint bij ongeveer 2 directe sets voor kracht en ongeveer 11 fractionele voor groei (Remmert 2025). Bij gelijk volume doet frequentie er voor groei niet toe, voor kracht helpt vaker trainen (Schoenfeld 2019, Pelland). Dichter bij falen helpt een beetje voor groei en niet voor kracht, maar de laatste herhaling levert weinig (Robinson 2024, Refalo 2023 en 2024, Grgic 2022). Behouden kan met ongeveer een derde tot een negende van het volume of één sessie en één set per oefening per week, mits de zwaarte blijft (Bickel 2011, Spiering 2021). Voor de duur van een sessie is er geen bewezen grens. Duurtraining naast krachttraining remt gemiddeld de groei en maximale kracht niet (Schumann 2022).

## Wat het betekent voor de app

De bestaande telling in `muscleVolume.ts` (1 en 0,5, harde sets) is goed onderbouwd. De generator kan per spier een weekdoel hanteren (groei 10 tot 14, kracht 4 tot 8, behoud 3 tot 4), een zacht plafond per sessie (8 tot 10 fractioneel) en zo bij elk dagslot de spier met het grootste tekort kiezen, zonder ooit een spier boven het plafond te vullen. De vraag uit I-238 (twee keer per week) wordt beantwoord door het weekdoel gelijk te verdelen over de sessies; dat houdt elke sessie onder het plafond. Bij berg- en drukke blokken schakelt de generator naar behoud, met de zwaarte intact. De generator hoeft de sessieduur niet te begrenzen; het tijdsbudget bepaalt het aantal sets via de rekensom hierboven. Elke wijziging van de planning blijft een voorstel met Akkoord, en de getallen horen instelbaar te zijn.

## Wat onzeker is

- De precieze volumecurven van Pelland (bij hoeveel sets per week de winst afvlakt) heb ik niet kunnen lezen. De bandbreedtes zijn mijn afleiding uit de andere studies.
- De getallen per sessie (2 directe en 11 fractionele) komen uit een preprint zonder peer review, die ik alleen via een zoekresultaat en een persbericht zag.
- Bijna alle studies gaan over jonge, vaak mannelijke, deelnemers in een lab. Voor een loper en bergwandelaar met vermoeide benen is er geen directe studie.
- "Harde set" bij RIR 4 of lager is een praktische keuze; de studies gebruiken geschatte RIR en die schatting is zelf onnauwkeurig.
- Een grens voor sessieduur en een vast aantal oefeningen per sessie zijn niet onderbouwd.
- De onderhoudsdosis is getoetst in één proef met 70 mensen (Bickel) en een verhalend overzicht (Spiering); hoe het bij een bergblok van weken uitpakt is niet onderzocht.
- Of 0,25 voor een kleine helper beter past dan 0 of 0,5 is niet getest.
- Geen medisch advies. Bij pijn of klachten tijdens of na krachttraining: een arts of fysiotherapeut.

## Bronnen

Alle titels, tijdschriften en DOI's gecontroleerd via Europe PMC (https://www.ebi.ac.uk/europepmc/), op 1 december 2026. Alleen samenvattingen gelezen.

- Pelland JC, Remmert JF, Robinson ZP, Hinson SR, Zourdos MC. The Resistance Training Dose Response: Meta-Regressions Exploring the Effects of Weekly Volume and Frequency on Muscle Hypertrophy and Strength Gains. Sports Medicine 2026;56(2):481-505. https://doi.org/10.1007/s40279-025-02344-w (PMID 41343037)
- Schoenfeld BJ, Ogborn D, Krieger JW. Dose-response relationship between weekly resistance training volume and increases in muscle mass: a systematic review and meta-analysis. J Sports Sci 2017. https://doi.org/10.1080/02640414.2016.1210197
- Baz-Valle E, Balsalobre-Fernández C, Alix-Fages C, Santos-Concejero J. A Systematic Review of The Effects of Different Resistance Training Volumes on Muscle Hypertrophy. J Hum Kinet 2022;81:199-210. https://doi.org/10.2478/hukin-2022-0017
- Ralston GW, Kilgore L, Wyatt FB, Baker JS. The Effect of Weekly Set Volume on Strength Gain: A Meta-Analysis. Sports Med 2017. https://doi.org/10.1007/s40279-017-0762-7
- Schoenfeld BJ, Contreras B, Krieger J, Grgic J, Delcastillo K, Belliard R, Alto A. Resistance Training Volume Enhances Muscle Hypertrophy but Not Strength in Trained Men. Med Sci Sports Exerc 2019. https://doi.org/10.1249/mss.0000000000001764
- Swinton PA, Schoenfeld BJ, Murphy A. Dose-Response Modelling of Resistance Exercise Across Outcome Domains in Strength and Conditioning: A Meta-analysis. Sports Med 2024;54(6):1579-1594. https://pmc.ncbi.nlm.nih.gov/articles/PMC11239729 (DOI niet apart gecontroleerd)
- Schoenfeld BJ, Ogborn D, Krieger JW. Effects of Resistance Training Frequency on Measures of Muscle Hypertrophy: A Systematic Review and Meta-Analysis. Sports Med 2016;46(11):1689-1697. https://doi.org/10.1007/s40279-016-0543-8
- Schoenfeld BJ, Grgic J, Krieger J. How many times per week should a muscle be trained to maximize muscle hypertrophy? J Sports Sci 2019;37(11):1286-1295. https://doi.org/10.1080/02640414.2018.1555906
- Robinson ZP, Pelland JC, Remmert JF, Refalo MC, Jukic I, Steele J, Zourdos MC. Exploring the Dose-Response Relationship Between Estimated Resistance Training Proximity to Failure, Strength Gain, and Muscle Hypertrophy: A Series of Meta-Regressions. Sports Med 2024;54(9):2209-2231. https://doi.org/10.1007/s40279-024-02069-2
- Refalo MC, Helms ER, Trexler ET, Hamilton DL, Fyfe JJ. Influence of Resistance Training Proximity-to-Failure on Skeletal Muscle Hypertrophy: A Systematic Review with Meta-analysis. Sports Med 2023;53(3):649-665. https://doi.org/10.1007/s40279-022-01784-y
- Refalo MC, Helms ER, Robinson ZP, Hamilton DL, Fyfe JJ. Similar muscle hypertrophy following eight weeks of resistance training to momentary muscular failure or with repetitions-in-reserve in resistance-trained individuals. J Sports Sci 2024;42(1):85-101. https://doi.org/10.1080/02640414.2024.2321021
- Grgic J, Schoenfeld BJ, Orazem J, Sabol F. Effects of resistance training performed to repetition failure or non-failure on muscular strength and hypertrophy: A systematic review and meta-analysis. J Sport Health Sci 2022;11(2):202-211. https://doi.org/10.1016/j.jshs.2021.01.007
- Bickel CS, Cross JM, Bamman MM. Exercise dosing to retain resistance training adaptations in young and older adults. Med Sci Sports Exerc 2011;43(7):1177-1187. https://doi.org/10.1249/mss.0b013e318207c15d
- Spiering BA, Mujika I, Sharp MA, Foulis SA. Maintaining Physical Performance: The Minimal Dose of Exercise Needed to Preserve Endurance and Strength Over Time. J Strength Cond Res 2021;35(5):1449-1458. https://doi.org/10.1519/JSC.0000000000003964
- Iversen VM, Norum M, Schoenfeld BJ, Fimland MS. No Time to Lift? Designing Time-Efficient Training Programs for Strength and Hypertrophy: A Narrative Review. Sports Med 2021;51(10):2079-2095. https://doi.org/10.1007/s40279-021-01490-1 ; commentaar https://doi.org/10.1007/s40279-021-01591-x ; antwoord https://doi.org/10.1007/s40279-021-01592-w
- Schoenfeld BJ, Pope ZK, Benik FM, e.a. Longer Interset Rest Periods Enhance Muscle Strength and Hypertrophy in Resistance-Trained Men. J Strength Cond Res 2016;30(7):1805-1812. https://doi.org/10.1519/jsc.0000000000001272
- Singer A, Wolf M, Generoso L, e.a. Give it a rest: a systematic review with Bayesian meta-analysis on the effect of inter-set rest interval duration on muscle hypertrophy. Front Sports Act Living 2024;6. https://doi.org/10.3389/fspor.2024.1429789
- Grgic J, Schoenfeld BJ, Skrepnik M, Davies TB, Mikulic P. Effects of Rest Interval Duration in Resistance Training on Measures of Muscular Strength: A Systematic Review. Sports Med 2018;48(1):137-151. https://doi.org/10.1007/s40279-017-0788-x
- Schumann M, Feuerbacher JF, Sünkeler M, Freitag N, Rønnestad BR, Doma K, Lundberg TR. Compatibility of Concurrent Aerobic and Strength Training for Skeletal Muscle Size and Function: An Updated Systematic Review and Meta-Analysis. Sports Med 2022;52(3):601-612. https://doi.org/10.1007/s40279-021-01587-7
- Twee artikelen uit 2023 met Remmert als auteur over de nauwkeurigheid van RIR-schattingen (alleen titel, jaar en DOI gezien in de lijst van Europe PMC, auteurslijst niet gecontroleerd): https://doi.org/10.1177/00315125231169868 en https://doi.org/10.1177/00315125231189098

## Alleen samenvatting of preprint

Alles hierboven is alleen via de samenvatting (abstract) gelezen, via Europe PMC. Er is geen volledige tekst gelezen. Extra voorbehoud voor deze punten:

- Remmert e.a. 2025, "Is There Too Much of a Good Thing? Meta-Regressions of the Effect of Per-Session Volume on Hypertrophy and Strength", SportRxiv, DOI 10.51224/SRXIV.537. Preprint zonder peer review. De preprintpagina gaf een 403; de getallen (2 directe sets, 11 fractionele sets) komen uit een zoekresultaat en uit het persbericht https://www.eurekalert.org/news-releases/1086804. Europe PMC had geen record. Een peerreviewde versie heb ik niet gevonden (een congresabstract in Medicine and Science in Sports and Exercise 2026, DOI 10.1249/01.mss.0001259712.79343.1b, lijkt hetzelfde werk, niet gelezen).
- Pelland e.a. 2026: de getallen van de volumecurven en de frequentiecurven zijn niet gelezen. De preprintversie (SportRxiv, DOI 10.51224/SRXIV.460) gaf een 403.
- Bickel 2011: de samenvatting geeft geen aantallen per groep en niet de exacte opbouw van de onderhoudsdoses.
- Swinton 2024: alleen de samenvatting; DOI niet apart gecontroleerd.
- Iversen 2021: samenvatting; het commentaar en het antwoord daarop zijn niet gelezen.
- Zoeken op het web was halverwege uitgeput; wat daarna nog open stond, heb ik niet aangevuld.
