# Forge spierkaart: kuit, scheenbeen, enkel en heup (1 december 2026)

Bijlage bij `Forge diepteonderzoek plan 2026-12-01.md`, onderwerp A2, voor I-240. Achtergrond voor een ontwerp, geen besluit. Alles hieronder is een voorstel voor een engine-regel. Geen medisch advies: bij pijn in kuit, enkel, scheen, heup of lies hoort een arts of fysiotherapeut, niet een andere oefening.

## Inleiding en algemene regels

Wat dit document doet. Voor 18 oefeningen uit `src/data/exercises.ts` staat hier welke spier wat doet, hoe zwaar die telt, waar de spier het zwaarst werkt en hoe sterk het bewijs is. De huidige toekenning in de app is primary telt 1 en secondary telt 0,5. Ik stel waar zinvol ook 0,25 voor (kleine helper of stabilisator, telt mee in een keuzeregel maar niet als harde set).

Hoe ik de labels gebruik.
- [Zeker]: meerdere goede studies of een meta-analyse die hetzelfde zeggen.
- [Waarschijnlijk]: één goede studie, of afgeleid uit goed bewijs.
- [Gok]: eigen afleiding uit de anatomie, praktijk of expertmening. Neumann en Kendall kon ik niet inzien (zie Niet gevonden), dus elke anatomische afleiding zonder bron is een [Gok] of staat als "anatomisch afgeleid".

Vijf algemene regels die uit het onderzoek volgen.
- EMG voorspelt groei niet. Een hogere spieractiviteit in één sessie is geen bewijs voor meer groei na weken (Vigotsky e.a. 2022 [C17]; eerder Vigotsky e.a. 2018 [C18]). Een voorbeeld uit dit onderzoek: de kuit liet bij gestrekte en 45 graden gebogen knie bijna dezelfde gemiddelde activiteit zien (23 tegen 21 procent van het maximum, [C4]), terwijl de groei van de gastrocnemius bij zittend (90 graden) bijna uitbleef en bij staand wel optrad ([C1]). Waar er groeimeting is, gaat die voor EMG. EMG gebruik ik alleen om te zeggen welke spier meedoet.
- Gemeten groei bestaat in dit gebied bijna alleen voor de kuit. Voor tibialis anterior, heupabductoren en heupadductoren met een machine of een band vond ik geen studie die groei van de spier mat. Bij elke oefening staat daarom "Regio: geen meting" tenzij anders vermeld.
- Voor de kuit is de kniehoek de belangrijkste variabele (gastrocnemius kruist de knie, soleus niet). Dat heeft groeibewijs [C1] en dat bewijs weegt zwaarder dan het EMG-verschil.
- Balansoefeningen tellen niet als spiervolume. Ze zijn een apart doel (minder enkelverzwikkingen, [C16]) en de bestaande beslissing `2026-11-11-enkel-evenwicht.md` zegt hetzelfde. Dit onderzoek ondersteunt dat besluit.
- Lengtepositie: de studie met het sterkste bewijs (Kassiano e.a. 2023 [C2]) en de studie naar kniehoek ([C1]) zijn beide klein en bij jonge, ongetrainde mensen gedaan. Behandel het als richting, niet als wet.

Wat de app nu met `hip_abductors` en `glutes` doet. Ik ga ervan uit dat `hip_abductors` gluteus medius, gluteus minimus en TFL omvat en `glutes` vooral gluteus maximus. Staat dat anders in de engine, dan schuiven de voorstellen bij de heupoefeningen mee.

Hoe ik bronnen heb gelezen. Alle pagina's zijn via een ophaaltool gelezen die de tekst samenvat. Cijfers zijn dus overgenomen uit die samenvatting en horen steekproefsgewijs naast het origineel gelegd te worden. Per bron staat onderaan of ik de volledige tekst of alleen de samenvatting zag.

## Kuit

Kernresultaat. In een MRI-studie met 14 ongetrainde volwassenen trainde elk een been staand (gestrekte knie) en het andere zittend (knie 90 graden), 12 weken, 2 keer per week, 5 sets van 10 op 70 procent van 1RM. De gastrocnemius lateraal groeide staand 12,4 procent tegen 1,7 procent zittend, mediaal 9,2 tegen 0,6 procent, en de soleus 2,1 tegen 2,9 procent (verschil niet significant). De hele triceps surae groeide 5,6 tegen 2,1 procent ([C1]). Gestrekte knie traint dus de gastrocnemius, gebogen knie de soleus, en de soleus groeit ook staand. [Waarschijnlijk]: één studie, klein, maar de uitkomst is groot en de richting past bij de anatomie.

Een tweede resultaat gaat over lengte. In een gerandomiseerde studie met 42 jonge vrouwen en 8 weken kuitheffen groeide de mediale gastrocnemius (echo, dikte) het meest bij herhalingen in alleen het onderste, gerekte deel (ongeveer 15 procent), minder bij het volledige bereik (ongeveer 7 procent) en het minst bij alleen het bovenste, verkorte deel (ongeveer 3 procent). De laterale kop verschilde niet significant tussen onderste deel en volledig bereik ([C2]). Dat zijn cijfers uit een samenvatting; de volledige tekst zag ik niet. [Waarschijnlijk] voor de mediale kop, [Gok] voor de rest.

### standing-calf-raise (Standing Calf Raise)
- Spieren: calves 1. Fijner: gastrocnemius mediaal en lateraal als drijver, soleus als duidelijke helper. Als de engine de kuit ooit splitst: gastrocnemius 1, soleus 0,5 [Waarschijnlijk]. Tibialis anterior werkt als tegenspeler en is bij kuitwerk minder actief dan elke kuitspier ([C3]); geen gewicht.
- Regio: mediale en laterale kop groeien allebei (12,4 en 9,2 procent), maar verdeling langs de spier (bovenaan, midden, onderaan) is in [C1] niet gerapporteerd. Geen meting.
- Lengte: het zwaarste en meest gerekte punt is onderaan (hielen laag, gastrocnemius lang bij gestrekte knie). Bewijs dat dit meer groei geeft: [C2], alleen mediale kop, jonge vrouwen, bodyweight. [Waarschijnlijk] voor de mediale kop. Voor de soleus geen meting.
- Beweging: enkelstrekking (plantairflexie) in het sagittale vlak, bilateraal, axiale belasting via de schouderkussens, hoge stabiliteit. Excentrische nadruk laag tot matig (in [C1] 2 seconden omlaag). Beenvermoeidheid: laag tot matig [Gok]; ik vond geen herstelstudie voor kuitwerk.
- Bewijs: gemeten groei [Waarschijnlijk] voor de koppen van de gastrocnemius, EMG [C3] [C4] voor de kniehoek. Soleus-groei staand is gemeten maar klein (2,1 procent).
- Bronnen: [C1], [C2], [C3], [C4].
- Afwijking van de app: geen.

### bodyweight-calf-raise (Bodyweight Calf Raise)
- Verschil met standing-calf-raise: zelfde spieren (calves 1, gastrocnemius als drijver bij gestrekte knie), lagere last, geen schouderbelasting, wel een lage rand nodig voor het diepe stuk. Meestal te licht voor veel herhalingen dicht bij falen bij een getrainde gebruiker; dat regelt de RIR-logica, niet de spiertoekenning [Gok]. De studie van [C1] gebruikte 70 procent van 1RM, een zwaardere last dan eigen lichaamsgewicht op twee benen voor de meesten.
- Bronnen: [C1], [C2].
- Afwijking van de app: geen.

### single-leg-calf-raise (Single Leg Calf Raise)
- Verschil met bodyweight-calf-raise: zelfde toekenning (calves 1), unilateraal, dus per been de dubbele last. Stabiliteitseis matig (enkel en bekken), een hand aan de muur mag. Heupabductoren houden het bekken waterpas; ik geef daar geen gewicht voor omdat ik geen meting vond [Gok]. Het besluit `2026-11-11-enkel-evenwicht.md` houdt deze oefening bij de kuiten en niet bij evenwicht; dit onderzoek ondersteunt dat.
- Bronnen: [C1], [C2].
- Afwijking van de app: geen.

### seated-calf-raise (Seated Pin-Loaded Machine Calf Raise)
- Spieren: soleus is de drijver. De gastrocnemius staat verkort en groeide niet merkbaar (lateraal 1,7 procent, mediaal 0,6 procent, beide niet significant, [C1]). Soleus groeide 2,9 procent, gelijk aan staand (2,1 procent). Voor de hele triceps surae groeide zittend 2,1 tegen 5,6 procent staand, ongeveer 40 procent van het staande effect ([C1]). EMG bevestigt de richting: bij 90 graden knie was de soleus het sterkst actief en de mediale gastrocnemius het zwakst, de laterale kop week weinig af ([C3]). Maar een andere studie vond bij 0 tegen 45 graden maar 2 procentpunten verschil in activiteit ([C4]), dus EMG alleen zou het verschil onderschatten.
- Voorstel: als `calves` één groep blijft, telt seated 0,5 (past bij de ongeveer 40 procent). Als de engine splitst: soleus 1, gastrocnemius 0 tot 0,25 [Waarschijnlijk, één studie met veertien mensen].
- Regio: geen meting (soleus alleen als geheel gemeten).
- Lengte: de soleus kruist de knie niet, dus zijn lengte hangt alleen van de enkel af. Onderaan (enkel gebogen, soleus lang) is het zwaarste punt. Bewijs dat dit voor de soleus meer groei geeft: geen. [Gok].
- Beweging: enkelstrekking met gebogen knie, bilateraal, geen axiale belasting op de wervelkolom (druk op de bovenbenen), hoge stabiliteit. Beenvermoeidheid laag [Gok].
- Bewijs: gemeten groei (staand tegenover zittend) en EMG.
- Bronnen: [C1], [C3], [C4].
- Afwijking van de app: ja. De app telt 1 voor calves, wat de gastrocnemius een volle set geeft die hij niet krijgt. Voorstel 0,5 of een splitsing in gastrocnemius en soleus.

### leg-press-calf-raise (Pin-Loaded Leg Press Calf Raise)
- Spieren: behandel als standing-calf-raise zolang de knieën bijna gestrekt blijven (calves 1, gastrocnemius drijver, soleus helper). Buigen de knieën merkbaar, dan schuift het naar seated (soleus). Geen studie die deze oefening zelf onderzocht heeft; afgeleid uit [C1] en [C3]. [Gok] voor de overdracht, [Waarschijnlijk] voor de kniehoek zelf.
- Verschil: geen axiale belasting, zeer stabiel, hoge lasten mogelijk, dus een goede keuze voor wie de rug of schouders wil sparen. Onderaan zakken tot een rek (zie lengte bij standing-calf-raise).
- Bronnen: [C1], [C2], [C3].
- Afwijking van de app: geen. Wel nuttig: de kniehoek in de uitleg ("bijna gestrekt") is hier het belangrijkste detail.

## Scheenbeen

### tibialis-raise (Tibialis Raise)
- Spieren: tibialis 1 (tibialis anterior is de enige drijver; extensor digitorum longus en hallucis longus doen mee, anatomisch afgeleid [Gok]). Kuit, quadriceps en heup: 0.
- Regio: geen meting. Ik vond geen studie die groei van de tibialis anterior na weerstandstraining meet. Een MRI-studie bij 44 volwassenen (8 weken, kuit en scheen) zag geen verandering in doorsnede of T2-signaal in welke spier dan ook, ook al nam de kracht toe ([C21]; alleen samenvatting en zoekresultaat gezien).
- Lengte: de tibialis is lang als de voet gestrekt staat en kort als de tenen omhoog zijn. De zwaarste stand hangt van de opstelling af: tegen de muur is het zwaarste punt waarschijnlijk onderaan tot midden, waar de voet het laagst en het been het meest schuin staat. Geen meting, [Gok].
- Beweging: enkelbuiging omhoog (dorsiflexie) in het sagittale vlak, bilateraal, tegen de muur zonder axiale belasting, stabiel. Excentrisch (langzaam zakken) is het deel dat bij afdalen telt. Beenvermoeidheid laag [Gok].
- Bewijs: alleen anatomisch afgeleid en functie. Telt als spiervolume voor de tibialis omdat het de enige oefening in de app is die hem raakt, maar zonder groeibewijs. Een verwacht effect is vooral kracht en uithoudingsvermogen, niet grootte [Gok].
- Bronnen: [C3] (tibialis is bij kuitwerk een zwakke tegenspeler), [C21].
- Afwijking van de app: geen voor de toekenning. Wel een waarschuwing voor de generator: er is geen dosis-respons voor de tibialis, dus een weekdoel voor tibialis hoort een eigen, voorzichtige waarde te krijgen en niet gekopieerd uit de grote spieren.

### tibialis-raise-loaded (Weighted Tibialis Raise)
- Verschil met tibialis-raise: zelfde spier, zittend, last aan de voorvoet of met een stang. Geen axiale belasting, stabiel. Zwaarste punt rond een horizontale voet (middelste lengte) omdat de zwaartekracht dan de langste hefboom heeft [Gok, geometrie]. Aandachtspunt: lasten vallen niet door spierkracht maar door koppel; heffen vanuit de knie hoort niet.
- Bronnen: [C3], [C21].
- Afwijking van de app: geen.

## Enkel en evenwicht

Algemene uitleg voor de vier oefeningen. Een evenwichtshouding op één been is een lage belasting met veel kleine bijsturingen van enkel, voet, heup en romp. Ze tellen niet als spiervolume. Redenen: er is geen RIR en geen gewicht, ik vond geen studie die groei van kuit, tibialis of heupabductoren meet na evenwichtstraining, en de reden om ze te doen is een andere (minder enkelverzwikkingen). Een meta-analyse van zeven gerandomiseerde studies met 3.726 sporters vond relatief risico 0,65 voor een enkelverzwikking na proprioceptietraining (95 procent betrouwbaarheidsinterval 0,55 tot 0,77), en 0,64 bij wie al eens verzwikt had ([C16]). In gewone woorden: ongeveer een derde minder verzwikkingen, vooral bij wie het al eens had. Voor primaire preventie noemden de auteurs het bewijs onzeker en het gaat om teamsporters, niet om bergwandelaars met een rugzak. [Waarschijnlijk] voor sporters met eerdere verzwikking, [Gok] voor gewone bergwandelaars.

De huidige toekenning in de app (calves als primary) is misleidend. Een generator die op spier kiest zou single-leg-stance als vervanger van een kuitheffing kunnen zien, terwijl de kuit er nauwelijks voor groeit. Voorstel voor alle vier: geen primary spier; alle spieren hieronder als stabilisator 0,25, en het patroon `balance` blijft buiten het spiervolume (zoals nu). Hoe de bestaande code `balance` gebruikt (`muscleVolume.ts` en `mountainMuscles.ts#balanceShort`) hoeft dan niet te veranderen.

### single-leg-stance (Single Leg Stance)
- Spieren: stabilisator 0,25 voor calves (soleus en peroneale spieren bijsturen), tibialis, hip_abductors (gluteus medius en minimus houden het bekken recht) en core. Een meting van de spieractiviteit tijdens puur op één been staan vond ik niet; dit is anatomisch afgeleid [Gok]. De dichtstbijzijnde meting: bij staand been-abduceren was de gluteus medius van het standbeen even actief (ongeveer 43 procent van het maximum) als van het zwaaibeen ([C7]).
- Regio: geen meting.
- Lengte: niet van toepassing, statische houding.
- Beweging: houding, enkel, heup en romp, frontaal en sagittaal vlak, unilateraal, geen axiale last, stabiliteitseis is het doel. Excentrisch niet van toepassing. Beenvermoeidheid zeer laag [Gok].
- Bewijs: telt niet als spiervolume. Zie de uitleg hierboven; enkelverzwikkingsbewijs [C16].
- Bronnen: [C7], [C16].
- Afwijking van de app: ja. Calves van primary naar stabilisator 0,25.

### single-leg-stance-eyes-closed (Single Leg Stance Eyes Closed)
- Verschil met single-leg-stance: zelfde spieren, meer aansturing en minder visuele steun. De belasting op de spieren verandert niet merkbaar; het is een zwaardere opgave voor het zenuwstelsel [Gok]. Bij een open pijnklacht aan enkel of voet geldt het voorbehoud uit `2026-11-11-enkel-evenwicht.md`.
- Afwijking van de app: dezelfde als bij single-leg-stance.

### single-leg-stance-cushion (Single Leg Stance on Cushion)
- Verschil met single-leg-stance: zachte ondergrond; de enkel moet vaker en harder bijsturen, dus waarschijnlijk iets hogere activiteit van tibialis en peroneale spieren [Gok]; ik vond geen meting. Spiervolume blijft nul.
- Afwijking van de app: dezelfde als bij single-leg-stance.

### star-excursion-reach (Star Excursion Reach)
- Spieren: hier is de toekenning in de app het minst goed. Een EMG-studie met 10 jonge gezonde mensen over de acht richtingen van de Star Excursion Balance Test vond dat de spieractiviteit per richting verschilde, uitgezonderd de gastrocnemius: de binnenste en buitenste quadricepskop waren het sterkst bij reiken naar voren, de hamstrings bij reiken naar achteren, en de voorste scheenbeenspier het zwakst bij reiken opzij ([C19]; alleen samenvatting, die op één plek slecht leesbaar was). Dus de kuit is geen drijver, en quadriceps en hamstrings wel (voor en achter), met de heupspieren als stabilisator.
- Voorstel: quadriceps 0,25, hamstrings 0,25, glutes 0,25, hip_abductors 0,25, calves 0,25, core 0,25. Geen primary. Telt, net als de andere evenwichtsoefeningen, niet als spiervolume omdat de last het lichaamsgewicht is en de beweging klein en traag [Gok].
- Regio: geen meting.
- Lengte: reiken naar voren en achter belast de standbeen-quadriceps en -hamstrings in een gebogen heup en knie, dus gemiddelde tot lange lengte; geen meting [Gok].
- Beweging: eenbenige kniebuiging en heupbuiging met reiken in drie richtingen, sagittaal en frontaal vlak, unilateraal, geen axiale last, hoge stabiliteitseis. Beenvermoeidheid laag [Gok].
- Bewijs: EMG, klein onderzoek [Waarschijnlijk] voor de richting van de patronen, [Gok] voor de gewichten.
- Bronnen: [C19], [C16].
- Afwijking van de app: ja. Calves als primary (en quadriceps en glutes als secondary van 0,5) klopt niet met [C19]; alles op 0,25 en geen primary.

## Heupabductie

Algemene uitleg. Gluteus medius en minimus zijn de hoofdspieren van heupabductie, met de TFL als helper en het bovenste deel van de gluteus maximus als meedoener (anatomisch afgeleid [Gok]; EMG-bevestiging in [C5], [C8], [C9]). De opstelling bepaalt hoeveel TFL meedoet. In een fine-wire EMG-studie met 20 gezonde volwassenen en 11 oefeningen scoorden de clam, het zijwaarts stappen met band, de eenbenige bridge en de vierpoots-heffingen het best op de verhouding gluteaal tegen TFL (clam 115, sidestep 64, unilateral bridge 59; schaal 18 tot 115) ([C6]). De heupabductormachine had in één kleine studie met 11 mannen een hogere gluteus medius tegen TFL verhouding dan zijligheffen en clam, bij gelijke gluteus medius-activiteit ([C11]). Voor groei van deze spieren is geen meting gevonden. Een secundaire analyse bij 27 mensen met heupartrose zag na 12 weken gerichte training alleen groei van de gluteus minimus (MRI), niet van medius, maximus of TFL ([C13]); een 9 weken durende studie vond bij squat en hip thrust weinig tot geen groei van gluteus medius en minimus samen ([C12]). Beide zijn geen abductieoefening en dus geen direct bewijs.

### side-lying-hip-abduction (Side Lying Hip Abduction)
- Spieren: hip_abductors 1 (gluteus medius, minimus), glutes 0,5 (gluteus maximus, bovenste vezels), TFL helper. Geen aanpassing.
- Regio: geen meting.
- Lengte: de zwaartekracht heeft de langste hefboom als het been horizontaal ligt, dus het zwaarste punt is begin tot midden (gluteus medius lang tot gemiddeld), en wordt lichter naar boven toe [Gok, geometrie].
- Beweging: heupabductie in het frontale vlak, unilateraal, geen axiale last, stabiliteitseis laag tot matig (bekken stil houden). Excentrisch zakken is de zware fase [Gok]. Beenvermoeidheid laag.
- Bewijs: EMG, hoog maar spreidend. Gluteus medius ongeveer 81 procent van het maximum in [C5] (21 mensen), 63 procent in [C8] (24 mensen, gluteus maximus 51 procent) en 40 procent gepoold over 8 studies in [C7]. Het verschil komt grotendeels uit de normalisatie. Meta-analyse als beste schatting: matig tot hoog. [Zeker] dat de gluteus medius actief meedoet, [Gok] over wat dat voor groei betekent ([C17]).
- Bronnen: [C5], [C7], [C8], [C17].
- Afwijking van de app: geen.

### hip-abduction-machine (Hip Abduction Machine)
- Verschil met side-lying: de last is vast en zwaarder, zittend, meer TFL-onderdrukking in één studie. Spieren: hip_abductors 1, glutes 0,5. In de zittende stand zit de heup gebogen, wat de gluteus maximus iets meer en de voorste gluteus medius iets minder in beeld brengt [Gok].
- Lengte: afhankelijk van de machine begint de beweging met de knieën bijeen (spier lang) of iets uit elkaar. Geen meting [Gok].
- Beweging: abductie, zittend, geen axiale last, geen stabiliteitseis. Beenvermoeidheid laag.
- Bewijs: EMG, één kleine studie bij 11 mannen ([C11]).
- Bronnen: [C11], [C6].
- Afwijking van de app: geen.

### hip-abduction-band (Banded Hip Abduction)
- Verschil met side-lying: staand op één been, met een band, dus de abductoren van het standbeen werken mee als bekkenstabilisator. In een meta-analyse was de gluteus medius van het standbeen ongeveer 43 procent van het maximum en die van het zwaaibeen met weerstand ongeveer 43 procent ([C7]). Dus beide kanten leveren een bijdrage; dat geeft hip_abductors 1 voor het hele paar. Glutes 0,5, core 0,25 (de app zegt 0,5; zijdelingse romp-stabilisatie is waarschijnlijk, maar niet gemeten) [Gok].
- Lengte: spanning loopt op met de afstand van de band; zwaarste punt bovenaan in verkorte stand. Dat is het tegenovergestelde van de zijligvariant [Gok].
- Beweging: abductie, staand, unilateraal, matige stabiliteitseis.
- Bronnen: [C7], [C9].
- Afwijking van de app: geen sterke afwijking; hooguit core 0,5 naar 0,25 [Gok].

### cable-hip-abduction (Cable Hip Abduction)
- Verschil met hip-abduction-band: zelfde spieren en patroon, constanter koppel door de kabel, hogere lasten mogelijk, dus zwaarder voor het standbeen. Zelfde toekenning (hip_abductors 1, glutes 0,5, core 0,25).
- Bronnen: [C7].
- Afwijking van de app: zelfde als de band (core 0,25, [Gok]).

### lateral-band-walk (Banded Lateral Walk)
- Spieren: hip_abductors 1 (gluteus medius, minimus, ook TFL). Glutes: in [C5] was de gluteus maximus in de band walk en clam 27 tot 35 procent van het maximum, tegen ongeveer 61 procent voor de gluteus medius in de band walk (cijfer uit [C7], zij noemt [C5]). De app geeft glutes 1 (primary); mijn voorstel is glutes 0,5. Quadriceps 0,25 omdat de halve squathouding de knieën buigt [Gok]; core 0,25.
- Houding en band: in een halve squat doet de gluteus maximus en medius meer en de TFL minder dan rechtop ([C10], alleen samenvatting). Een band om de voeten gaf meer gluteale activiteit zonder meer TFL dan om de enkels of knieën (22 mensen, [C9]).
- Regio: geen meting.
- Lengte: spanning loopt op met de stap; bovenaan de stap in verkorte stand [Gok].
- Beweging: stappen in het frontale vlak met abductie en kleine heupstrekking, unilateraal om en om, geen axiale last, matige stabiliteitseis, geen excentrische nadruk. Beenvermoeidheid laag tot matig [Gok].
- Bewijs: EMG [Waarschijnlijk].
- Bronnen: [C5], [C7], [C9], [C10].
- Afwijking van de app: ja. Glutes van 1 naar 0,5; core van 0,5 naar 0,25 [Gok]; quadriceps 0,25 erbij [Gok].

## Heupadductie

### hip-adduction-machine (Hip Adduction Machine)
- Spieren: hip_adductors 1. Fijner: adductor longus, brevis, gracilis en pectineus als drijvers; de adductor magnus werkt bij deze oefening mee maar is vooral een heupstrekker bij squat en hinge (anatomisch afgeleid [Gok]). Voor de adductor magnus is de machine daarom waarschijnlijk niet de beste prikkel. Een studie met 9 weken squat tegenover hip thrust zag de adductorgroep (MRI, doorsnede midden bovenbeen) groeien met 2,5 cm² (betrouwbaarheidsinterval 1,2 tot 3,9) na squat ([C12], vooral de magnus). Er is in dit onderzoek geen studie gevonden die adductorgroei na de machine meet.
- Regio: geen meting.
- Lengte: de adductoren zijn het langst als de benen wijd staan. Het zwaarste punt hangt van de machine af, begin tot midden is meestal het zwaarst. Geen meting [Gok]. De uitleg in de app zegt "begin niet met de uiterste rek", wat voorzichtig is en past bij pijn in de lies voorkomen.
- Beweging: heupadductie, zittend, bilateraal, geen axiale last, geen stabiliteitseis. Beenvermoeidheid laag [Gok].
- Bewijs: anatomisch afgeleid [Gok]. Geen EMG gevonden voor de machine.
- Bronnen: [C12].
- Afwijking van de app: geen voor de toekenning (hip_adductors 1, niets anders). Wel: de squat en lunge geven de adductoren al groei, dus een weekdoel voor adductoren hoeft niet alleen met deze machine gehaald te worden.

### copenhagen-plank (Copenhagen Plank)
- Spieren: hip_adductors 1 (adductor longus als beste gemeten), core 0,5 (schuine buikspieren door de zijsteun) in de app. EMG: de Copenhagen-adductie gaf de adductor longus een piek van ongeveer 108 procent van het maximum, op één na de hoogste van acht adductieoefeningen; gluteus medius en buikspieren bleven laag (5 tot 48 procent van het maximum over alle acht oefeningen) ([C14] 40 mannen, topvoetballers; alleen samenvatting). Cijfers per spier voor alleen de Copenhagen-oefening zag ik niet. Mijn voorstel: core 0,25 [Gok]; bij weinig bewijs is 0,5 ook verdedigbaar omdat het een zijsteun is.
- Regio: geen meting. Ik vond geen studie die groei van de adductoren na de Copenhagen mat.
- Lengte: het bovenste been (op de bank) moet het onderlichaam omhoog houden terwijl de heup in lichte abductie staat; de adductoren werken dus in lange tot middelste lengte [Gok].
- Beweging: heupadductie in het frontale vlak, isometrisch en dynamisch, zijsteun, unilateraal, geen axiale last, hoge stabiliteitseis (romp en bekken). Sterk excentrisch bij het zakken [Gok]. Beenvermoeidheid laag voor het gewicht, maar de adductoren kunnen hard spierpijn geven bij een eerste keer, vooral bij een volle versie [Gok]. Begin met een knie op de bank, zoals de app al zegt.
- Bewijs: EMG en kracht. Eccentrische heupadductiekracht nam toe met 36 procent na 8 weken in een gerandomiseerde studie bij voetballers ([C15], cijfers via [C20]), en 8 procent na een korte toevoeging aan de FIFA 11+ (zelfde bron). Een grote clustergerandomiseerde studie bij 652 semi-professionele voetballers vond 41 procent minder liesklachten met een programma van één oefening in drie niveaus (13,5 tegen 21,3 procent; oddsratio 0,59; 95 procent betrouwbaarheidsinterval 0,40 tot 0,86) ([C15b]); een overzichtsartikel noemde het bewijs voor blessurepreventie daarentegen onzeker ([C20]). Alles bij mannelijke voetballers; voor een bergwandelaar niet getest.
- Bronnen: [C14], [C15], [C15b], [C20].
- Afwijking van de app: mogelijk core 0,5 naar 0,25 [Gok]. De 0,6 voor het lichaamsgewichtaandeel laat ik aan het bestaande onderzoek `Lichaamsgewicht in de last bij beenoefeningen.md`. Bij pijn in de lies: stoppen en naar een arts of fysiotherapeut, dit is geen herstelprogramma.

## Bronnen

Alle gegevens zijn via een ophaaltool gelezen die samenvat. DOI's van de lijst zijn gecontroleerd via de Crossref-database of via de uitgeverspagina, tenzij anders vermeld.

- [C1] Kinoshita M, Maeo S, Kobayashi Y, Eihara Y, Ono M, Sato M, Sugiyama T, Kanehisa H, Isaka T. Triceps surae muscle hypertrophy is greater after standing versus seated calf-raise training. Frontiers in Physiology 2023;14:1272106. DOI 10.3389/fphys.2023.1272106, https://pmc.ncbi.nlm.nih.gov/articles/PMC10753835/. Volledige tekst gelezen (PMC).
- [C2] Kassiano W, Costa B, Kunevaliki G, Soares D, Zacarias G, Manske I, Takaki Y, Ruggiero MF, Stavinski N, Francsuel J, Tricoli I, Carneiro MAS, Cyrino ES. Greater gastrocnemius muscle hypertrophy after partial range of motion training performed at long muscle lengths. Journal of Strength and Conditioning Research 2023;37(9):1746-1753. DOI 10.1519/jsc.0000000000004460, PubMed 37015016. Alleen samenvatting (via een zoekresultaat; PubMed zelf was niet bereikbaar). Percentages zijn uit die samenvatting.
- [C3] Signorile JF, Applegate B, Duque M, Cole N, Zink A. Selective recruitment of the triceps surae muscles with changes in knee angle. Journal of Strength and Conditioning Research 2002;16(3):433-439. DOI 10.1519/1533-4287(2002)016<0433:SROTTS>2.0.CO;2, https://pubmed.ncbi.nlm.nih.gov/12173959/. Alleen samenvatting. 11 ervaren proefpersonen, 50 contracties op 90, 135 en 180 graden.
- [C4] Hébert-Losier K, Schneiders AG, García JA, Sullivan SJ, Simoneau GG. Influence of knee flexion angle and age on triceps surae muscle activity during heel raises. Journal of Strength and Conditioning Research 2012;26(11):3124-3133. DOI 10.1519/jsc.0b013e31824435cf, https://pubmed.ncbi.nlm.nih.gov/22190157/. Alleen samenvatting (via zoekresultaat). Gestrekt tegen 45 graden gebogen, geen 90 graden.
- [C5] DiStefano LJ, Blackburn JT, Marshall SW, Padua DA. Gluteal muscle activation during common therapeutic exercises. Journal of Orthopaedic and Sports Physical Therapy 2009;39(7):532-540. DOI 10.2519/jospt.2009.2796. Alleen samenvatting (via Europe PMC); de percentages per oefening zijn uit die samenvatting. De 61 procent voor de band walk komt uit [C7].
- [C6] Selkowitz DM, Beneck GJ, Powers CM. Which exercises target the gluteal muscles while minimizing activation of the tensor fascia lata? Electromyographic assessment using fine-wire electrodes. Journal of Orthopaedic and Sports Physical Therapy 2013;43(2):54-64. DOI 10.2519/jospt.2013.4116, PubMed 23160432. Alleen samenvatting (via zoekresultaat).
- [C7] Moore D, Semciw AI, Pizzari T. A systematic review and meta-analysis of common therapeutic exercises that generate highest muscle activity in the gluteus medius and gluteus minimus segments. International Journal of Sports Physical Therapy 2020;15(6):856-881. DOI 10.26603/ijspt20200856, https://pmc.ncbi.nlm.nih.gov/articles/PMC7727410. Volledige tekst grotendeels gelezen (eerste 100.000 van 185.000 tekens).
- [C8] Boren K, Conrey C, Le Coguic J, Paprocki L, Voight M, Robinson TK. Electromyographic analysis of gluteus medius and gluteus maximus during rehabilitation exercises. International Journal of Sports Physical Therapy 2011;6(3):206-223. PMID 22034614, https://pmc.ncbi.nlm.nih.gov/articles/PMC3201064. Volledige tekst gelezen (PMC). Geen DOI op de pagina gezien.
- [C9] Lewis CL, Foley HD, Lee TS, Berry JW. Hip-muscle activity in men and women during resisted side stepping with different band positions. Journal of Athletic Training 2018;53(11):1071-1081. DOI zoals de pagina het noemt 10.4085/1062-6050-46-16, https://pmc.ncbi.nlm.nih.gov/articles/PMC6333220. Volledige tekst gelezen (PMC). De DOI heb ik niet los bevestigd.
- [C10] Berry JW, Lee TS, Foley HD, Lewis CL. Resisted side stepping: the effect of posture on hip abductor muscle activation. Journal of Orthopaedic and Sports Physical Therapy 2015;45(9):675-682. DOI 10.2519/jospt.2015.5888. Alleen via samenvattingen van anderen (zoekresultaat), het artikel zelf niet gezien.
- [C11] de Almeida Paz I, Frigotto MF, Cardoso CA, Rabello R, Rodrigues R. Hip abductor machine tegenover vrije gewichten voor gluteus medius met weinig TFL (titel door mij samengevat; de uitgever noemt de studie een vergelijking van de abductormachine en vrije gewichten). Journal of Bodywork and Movement Therapies 2022;30:160-167. DOI 10.1016/j.jbmt.2022.01.001, PubMed 35500965. Alleen samenvatting; 11 mannen.
- [C12] Plotkin DL, Rodas MA, Vigotsky AD, McIntosh MC, Breeze E, Ubrik R, Robitzsch C, Agyin-Birikorang A, Mattingly ML, Michel JM, Kontos NJ, Lennon S, Frugé AD, Wilburn CM, Weimar WH, Bashir A, Beyers RJ, Henselmans M, Contreras BM, Roberts MD. Hip thrust and back squat training elicit similar gluteus muscle hypertrophy and transfer similarly to the deadlift. Frontiers in Physiology 2023;14:1279170. DOI 10.3389/fphys.2023.1279170, https://pmc.ncbi.nlm.nih.gov/articles/PMC10593473/. Volledige tekst grotendeels gelezen (de laatste 5.000 tekens niet). Er staat een latere correctie bij waarvan ik de inhoud niet las.
- [C13] Rostron ZPJ, Zacharias A, Semciw AI, Kingsley M, Pizzari T, Woodley SJ, Green R. Gluteal muscle hypertrophy, fatty infiltration and strength after a targeted resistance intervention in hip osteoarthritis (titel door mij samengevat; secundaire analyse van de GHOst-studie). BMC Musculoskeletal Disorders 2022;23:944. DOI 10.1186/s12891-022-05907-4, https://pmc.ncbi.nlm.nih.gov/articles/PMC9617418. Gelezen via PMC; volledige titel niet exact overgenomen.
- [C14] Serner A, Jakobsen MD, Andersen LL, Hölmich P, Sundstrup E, Thorborg K. EMG evaluation of hip adduction exercises for soccer players: implications for exercise selection in prevention and treatment of groin injuries. British Journal of Sports Medicine 2014;48:1108-1114. DOI 10.1136/bjsports-2012-091746. Alleen samenvatting, en het gezien in [C20]; de waarde per oefening voor de Copenhagen komt uit [C20].
- [C15] Ishøi L, Sørensen CN, Kaae NM, Jørgensen LB, Hölmich P, Serner A. Large eccentric strength increase using the Copenhagen Adduction exercise in football: a randomized controlled trial. Scandinavian Journal of Medicine and Science in Sports 2016;26(11):1334-1342 (online 2015). DOI 10.1111/sms.12585, PubMed 26589483. Alleen samenvatting en de cijfers uit [C20].
- [C15b] Harøy J, Clarsen B, Wiger EG, Øyen MG, Serner A, Thorborg K, Hölmich P, Andersen TE, Bahr R. The Adductor Strengthening Programme prevents groin problems among male football players: a cluster-randomised controlled trial. British Journal of Sports Medicine 2019;53(3):150-157. DOI 10.1136/bjsports-2017-098937. Alleen samenvatting; de auteurslijst heb ik niet geverifieerd en laat ik dus ongecontroleerd staan. Er is verwarring over paginanummers (145 tot 152 of 150 tot 157).
- [C16] Schiftan GS, Ross LA, Hahne AJ. The effectiveness of proprioceptive training in preventing ankle sprains in sporting populations: a systematic review and meta-analysis. Journal of Science and Medicine in Sport 2015;18(3):238-244. DOI 10.1016/j.jsams.2014.04.005, PubMed 24831756. Alleen samenvatting. Dezelfde bron staat al in `Kansen 11 november training.md`.
- [C17] Vigotsky AD, Halperin I, Trajano GS, Vieira TM. Longing for a longitudinal proxy: acutely measured surface EMG amplitude is not a validated predictor of muscle hypertrophy. Sports Medicine 2022;52(2):193-199. DOI 10.1007/s40279-021-01619-2. Alleen titel en kader via zoekresultaten; de PDF kon niet worden gelezen.
- [C18] Vigotsky AD, Halperin I, Lehman GJ, Trajano GS, Vieira TM. Interpreting signal amplitudes in surface electromyography studies in sport and rehabilitation sciences. Frontiers in Physiology 2018;8:985. DOI 10.3389/fphys.2017.00985, https://pmc.ncbi.nlm.nih.gov/articles/PMC5758546. Alleen titel via zoekresultaten, niet gelezen; de auteurslijst is uit mijn geheugen en niet gecontroleerd.
- [C19] Earl JE, Hertel J. Lower-extremity muscle activation during the Star Excursion Balance Tests. Journal of Sport Rehabilitation 2001;10(2):93-104. DOI 10.1123/jsr.10.2.93. Alleen een deels onleesbare samenvatting (via zoekresultaat); 10 jonge gezonde mensen.
- [C20] Schaber M, Guiser Z, Brauer L, Jackson R, Banyasz J, Miletti R, Hassen-Miller A. The neuromuscular effects of the Copenhagen adductor exercise: a systematic review. International Journal of Sports Physical Therapy 2021;16(5):1210-1221. DOI 10.26603/001c.27975, https://pubmed.ncbi.nlm.nih.gov/34631242/. Volledige tekst gelezen via PMC8486394. Vijf studies, alle bij mannelijke voetballers.
- [C21] Psatha M, Wu Z, Gammie F, Ratkevicius A, Wackerhage H, Redpath TW, Gilbert FJ, Meakin JR, Aspden RM. Age-related changes in the effects of strength training on lower leg muscles in healthy individuals measured using MRI. BMJ Open Sport and Exercise Medicine 2017;3:e000249. DOI 10.1136/bmjsem-2017-000249. Alleen samenvatting uit een zoekresultaat (de PDF gaf 403); de precieze trainingsoefeningen en welke spier gemeten is heb ik niet kunnen nalezen.

Intern gebruikt, niet opnieuw geverifieerd: `docs/beslissingen/2026-11-11-enkel-evenwicht.md`, `docs/onderzoek/Bronnen bij de uitleg van oefeningen, batch 1 tot en met 5` (voor de kuit: Kinoshita en Kassiano staan er al; ik heb ze zelf opnieuw opgezocht), `Kansen 11 november training.md`.

## Niet gevonden of twijfelachtig

- Neumann (Kinesiology of the Musculoskeletal System) en Kendall (Muscles: Testing and Function) kon ik niet inzien. Elke anatomische afleiding zonder bron (welke vezels, welke lengte) is daarom een [Gok].
- "Nunes" over kuit en lengtepositie: ik vond geen studie van Nunes over de kuit. Wat ik wel zag was Nunes e.a. 2021 over oefenvolgorde (al in `RIR en RPE in krachtapps.md`), niet relevant voor deze vraag. Is een specifieke studie bedoeld, dan graag de titel of PMID.
- Reiman e.a. 2012 (Physiotherapy Theory and Practice 28(4):257-268, DOI 10.3109/09593985.2011.604981) bestaat en gaat over gluteus maximus en medius tijdens revalidatie-oefeningen. Het staat dus niet in JOSPT, zoals het plan suggereerde. Ik heb de inhoud niet gelezen en gebruik het nergens.
- Geen studie gevonden naar groei van de tibialis anterior, de heupabductoren of de heupadductoren na training met deze oefeningen. Geen meting van regionale groei (bovenaan, midden, onderaan) voor een van de 18 oefeningen, ook niet voor de kuit (Kinoshita rapporteert alleen heel-spier volumes).
- Geen EMG gevonden van puur op één been staan (ogen open, dicht of op een kussen), en geen studie die groei na evenwichtstraining meet. De toekenning van 0,25 is een [Gok].
- Geen EMG voor de adductorenmachine en geen hypertrofiestudie voor de Copenhagen. Welk been (boven of onder) het hoogste signaal geeft, kon ik niet vaststellen.
- Geen herstel- of spierpijnstudie voor kuit-, tibialis- of heupoefeningen gevonden. De beenvermoeidheid is overal "laag" of "laag tot matig" als eigen afleiding, naar de principes in `Spierbelasting en beenvermoeidheid.md`.
- De percentages in [C2] (kuitgroei per bereik) en alle EMG-percentages in [C5] zijn uit samenvattingen en horen steekproefsgewijs naast de originele artikelen gelegd te worden.
- Twijfel over [C15b]: de studie zelf bestaat (DOI bevestigd via de samenvatting), maar auteurslijst en pagina's staan er onzeker bij; controleer die voor gebruik.
- Het bewijs voor de kuit is klein: 14 ongetrainde volwassenen ([C1]) en 42 jonge vrouwen ([C2]). Voor oudere gebruikers, getrainden en mannen is dit niet getoetst.

## Wat het onderzoek zegt, wat het betekent, wat onzeker is

Wat het onderzoek zegt. Gestrekte knie traint vooral de gastrocnemius, gebogen knie vooral de soleus, en zittend werk geeft de hele kuit ongeveer 40 procent van de groei van staand werk ([C1]). Herhalingen in het gerekte onderste deel gaven in één studie meer mediale gastrocnemiusgroei dan het volle bereik ([C2]). Voor de tibialis en de heupspieren is er alleen EMG en geen groeimeting; EMG voorspelt groei niet ([C17]). Evenwichtstraining verlaagt het risico op enkelverzwikking met ongeveer een derde bij sporters ([C16]), maar bouwt geen aantoonbaar spiervolume.

Wat het betekent voor de app (voorstellen voor engine-regels). Zittend kuitheffen telt 0,5 voor `calves`, of gesplitst: soleus 1 en gastrocnemius 0 tot 0,25. De vier evenwichtsoefeningen krijgen geen primary meer, alle spieren op 0,25, en blijven buiten het spiervolume (de Star Excursion Reach op quadriceps, hamstrings, glutes, abductoren, kuit en core elk 0,25). De band walk geeft glutes 0,5 in plaats van 1, en core 0,25 in plaats van 0,5. De Copenhagen: core 0,25 is een verdedigbare, onzekere aanpassing. Alle andere toekenningen in `exercises.ts` kloppen met wat ik vond. Voor tibialis, abductoren en adductoren geen weekdoel baseren op groeibewijs, want dat bestaat niet.

Wat nog onzeker is. De kuitbevindingen komen uit twee kleine studies. Alle heup-EMG is bij gezonde, jonge mensen en vaak met verschillende normalisatie (de gluteus medius in de zijligabductie liep van 40 tot 81 procent). Het gewicht voor stabilisatoren (0,25) is een keuze, geen meting. Bij pijn in kuit, enkel, scheen, heup of lies: arts of fysiotherapeut.
