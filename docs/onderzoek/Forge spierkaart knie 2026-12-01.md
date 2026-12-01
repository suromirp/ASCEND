# Forge spierkaart voor de knieoefeningen (1 december 2026)

Bijlage A1 bij `Forge diepteonderzoek plan 2026-12-01.md` (I-240). Scout spierkaart knie. Geen code veranderd, geen besluit: alles is een voorstel voor een engine-regel. Het gaat over 24 oefeningen uit `src/data/exercises.ts`: squats, beenpers, leg extension, lunges, step-ups, step-downs, pistol-varianten en de reverse nordic curl. Geen medisch advies: bij pijn in knie, heup of rug naar een arts of fysiotherapeut.

Bewijslabels: [Zeker] is meerdere goede studies of een meta-analyse. [Waarschijnlijk] is één goede studie, of afgeleid uit goed bewijs. [Gok] is anatomische afleiding, praktijk of eigen redenering. Onder `## Bronnen` staat per bron of ik de volledige tekst zag of alleen de samenvatting.

## Wat al in de repo staat

De vijf batches `Bronnen bij de uitleg van oefeningen` gaan over techniek en uitleg, niet over welke spier groeit. `Spierbelasting en beenvermoeidheid.md` gaat over herstel. `Lichaamsgewicht in de last bij beenoefeningen.md` gaat over de last in het krachtmodel. Dit rapport vult het gat: welke spier doet wat, met welk gewicht, in welke lengte. Eén punt uit batch 1 gebruik ik door: de eccentrische squat op een hellend vlak (Young e.a. 2005, alleen samenvatting daar gelezen, door mij niet opnieuw gecontroleerd).

## Inleiding: de algemene regels

De app telt nu per oefening `primary` als 1 en `secondary` als 0,5. Dat is een grove schaal. Dit zijn de regels die uit de bronnen volgen.

- **Quadriceps is bij alle knieoefeningen de drijver, maar het zijn vier koppen met elk een eigen gedrag.** De drie vasti (lateralis, medialis, intermedius) groeien bij vrijwel elke kniebuiging met belasting, bij squat, beenpers en leg extension ongeveer evenveel: 5,0 tot 7,2% na leg extension en 4,4 tot 6,2% na beenpers in een MRI-studie van 12 weken [K1] [Waarschijnlijk]. De rectus femoris (RF) is de uitzondering en is de reden dat de leg extension een eigen plek verdient (zie de volgende regel).
- **Rectus femoris: groeit goed bij leg extension, wisselend bij squats en beenpers.** In MRI na 12 weken groeide de RF +13,2% na leg extension en +1,1% (niet significant) na beenpers, bij gelijke groei van de vasti [K1]. Na squattraining op twee diepten veranderde de RF niet [K2]. Een echostudie van 5 weken zag RF-groei alleen bij leg extension, niet bij Smith-squats [K4]. Maar bij een hoge-stang parallelsquat groeide de RF wel, evenveel als de andere koppen [K6], en bij eenbenige squat en leg extension groeide de RF ongeveer even veel [K7]. Eerlijk beeld: de RF groeit bij leg extension zeker, bij squat en beenpers weinig en niet in elke studie [Waarschijnlijk]. De reden is anatomisch: de RF kruist de heup, dus als je in een squat met de heup buigt, wordt hij daar korter terwijl hij bij de knie langer wordt. Netto werkt hij bij squats in een middellange stand, niet op lengte [Gok].
- **Glutes en adductoren tellen mee bij diepe squats en beenpers, en zwaarder dan de app nu aanneemt voor de adductoren.** Na 10 weken volle squat (diep) groeide de gluteus maximus +6,7% en de adductoren +6,2%, na halve squat +2,2% en +2,7%, bij gelijke groei van de kniestrekkers (+4,9% tegen +4,6%) [K2]. Een beenpers met kniebuiging tot 90 graden gaf in 12 weken +15,4% in de gluteus maximus en +6,2% in de adductor magnus, en dat bij een kniestrekker-volume van +4,9% [K1]. De groei van de adductoren is dus even groot als die van de quadriceps. Dieper betekent meer heupwerk: in EMG steeg het aandeel van de gluteus maximus in de opwaartse fase van 17% bij een ondiepe squat tot 35% bij een diepe, terwijl de vasti en de biceps femoris niet veranderden [K9]. Regel: de gluteus maximus telt 1 bij een squat of beenpers tot minstens waterpas, 0,5 bij een halve of korte squat [Waarschijnlijk]. De adductor magnus is een heupstrekker, vooral bij diepe heupbuiging [Gok, anatomie]; tel de adductoren 0,5 bij diepe patronen en 0,25 bij ondiepe, en overweeg 1 voor beenpers en diepe squat omdat de groei ervan in beide studies gelijk was aan die van de quadriceps [Gok voor de keuze van het getal].
- **Hamstrings tellen 0,25, niet 0,5, bij squats, beenpers, lunges en step-ups.** In de squatstudie veranderden de hamstrings niet [K2]. In de beenperstudie groeide de biceps femoris lange kop +5,3% maar ook +2,0% na leg extension, dus voor een deel is dat een tijdseffect en geen oefeningseffect [K1]. Anatomisch: de hamstrings strekken de heup (korter) en buigen de knie (langer) tegelijk, dus ze veranderen in een squat nauwelijks van lengte, en dat is een zwakke prikkel voor groei [Gok]. In EMG deed de squat meer hamstring-activiteit dan de beenpers [K10], en een brede stand met hoge voeten op de plaat meer dan een smalle [K10]. Dat is activiteit, geen groei [K20].
- **Regionale groei is nauwelijks gemeten.** Voor het deel van de spier dat groeit (proximaal, midden, distaal) is er voor de oefeningen hieronder één MRI-resultaat: de vastus lateralis groeide bij leg extension en beenpers het meest in het middelste derde, de RF, gluteus maximus en adductor magnus lieten geen verschil per regio zien [K1]. Een echostudie suggereert dat squatgroei in de vastus lateralis verder naar de knie zit en leg-extension-groei in de RF verder naar de heup, maar dat is een visuele indruk in kleine groepen [K4] [Gok]. Bij de andere oefeningen: geen meting.
- **Spierlengte: groei lijkt bij lange lengte niet te verdwijnen, maar het bewijs per oefening is dun.** De RF groeit meer als de heup gestrekt is: bij leg extension met een achterover geleunde rug (heup 40 graden) groeide de RF meer dan bij een rechte rug (heup 90 graden) in 10 weken bij 22 mannen, en de vastus lateralis groeide in beide standen gelijk [K5] [Waarschijnlijk]. Bij een rechtopzittende machine staat de RF verkort op de heup en doet hij minder [K5, K23]. Dat past bij de lengteregel: een tweegewrichtsspier groeit het best als beide gewrichten hem tegelijk uitrekken [Gok, afgeleid].
- **Diepte van de squat maakt uit voor heup en dij.** Een diepe squat (0 tot 120 graden knie) gaf 4 tot 7% meer groei in de doorsnede van de voorste bovenbeenspieren dan een ondiepe (0 tot 60 graden) in 12 weken bij 17 mannen [K3] [Waarschijnlijk]. Kubo vond bij de kniestrekkers geen verschil [K2]. De twee studies zijn klein (17 mannen elk) en meten de kniestrekkers op andere manieren, dus de quadriceps-winst van diep tegenover half is niet zeker, die voor de glutes en adductoren wel redelijk [K2, K9].
- **Eenbenige oefeningen: weinig gemeten groei, wel EMG.** De eenbenige squat gaf meer EMG-activiteit dan de lateral step-up en de lunge in alle gemeten spieren behalve de RF; de vasti lieten de hoogste activiteit zien, daarna de gluteus medius en maximus [K12]. De Bulgarian split squat is volgens gewrichtsmomenten heupdominant: de heup draagt het grootste moment en het kniemoment is lager dan bij een back squat [K14]. Een romp naar voren vergroot de inzet van de heupstrekkers en de onderrug bij een lunge [K16, K26]. Een lange stap geeft meer activiteit dan een korte in quadriceps, hamstrings, kuit en gluteus maximus [K27]. Al dit is EMG of mechanica, geen groeimeting.
- **EMG voorspelt groei niet.** De amplitude van een EMG-signaal is niet zonder meer te lezen als hoeveel een spier werkt, en zeker niet als voorspeller van groei ([K20], titel en metadata geverifieerd, de inhoud ken ik uit algemene kennis; [Waarschijnlijk]). Eén studie vond in 12 weken dat EMG-verschillen per spier ongeveer samengingen met verschillen in groei [K1], maar dat is één studie en de auteurs zeggen zelf dat EMG voorzichtig gelezen moet worden. Waar ik EMG noem, staat er EMG bij en telt het als [Gok] of [Waarschijnlijk] voor activiteit, nooit als bewijs van groei.
- **Onderrug, romp en bovenrug tellen als isometrische stabilisatie, niet als groeidoel.** Ik vond geen groeimeting voor erector spinae, core of bovenrug in squats. Voor groeitelling: 0,25. Voor vermoeidheid is dat anders: de zwaar belaste onderrug bij een stangsquat vraagt herstel, dus een aparte vermoeidheidsfactor is nodig [Gok]. Een voorstel is daarom twee kolommen: groeigewicht en vermoeidheidsgewicht.
- **Excentrische nadruk** staat per oefening bij Beweging. Voor wat dat kost aan herstel: zie `Spierbelasting en beenvermoeidheid.md`.
- **Alle MRI- en echogegevens komen van ongetrainde jonge mensen, in studies van 5 tot 12 weken.** Dat is de grootste kanttekening. Voor getrainde mensen en voor lange tijd is het beeld voorzichtiger te lezen [Zeker dat dit een beperking is].

Voorstel voor de engine: een extra veld `deelspier` (bijvoorbeeld `rectus_femoris`) bij leg extension en reverse nordic curl met gewicht 1, en bij squat en beenpers 0,25; en de gewichten per oefening hieronder. Dit is een voorstel, geen besluit.

## Per oefening

### back-squat (Barbell Back Squat)
- Spieren: quadriceps 1 (vasti 1, rectus femoris 0,25), glutes 1 bij diepte tot minstens waterpas (0,5 bij een halve squat), hip_adductors 0,5 (adductor magnus), hamstrings 0,25, lower_back 0,25 (groei) maar zwaar voor vermoeidheid, core 0,25.
- Regio: geen meting voor de squat zelf. Bij de vastus lateralis geen regioverschil gemeten tussen leg extension en beenpers [K1]; voor de squat geen meting.
- Lengte: vasti, gluteus maximus en adductor magnus werken het zwaarst onderin, dus lang. RF middel. Hamstrings nauwelijks lengteverandering [Gok, anatomie].
- Beweging: squat; gelijktijdige buiging en strekking van heup, knie en enkel; sagittaal vlak; bilateraal; axiale belasting ja; stabiliteitseis laag tot middel; excentrische nadruk gewoon (zonder tempo geen bijzondere nadruk).
- Bewijs: gemeten (MRI) voor quadriceps, gluteus maximus en adductoren in squattraining [K2] [Waarschijnlijk]; EMG voor de diepte-afhankelijkheid van de gluteus maximus [K9] [Waarschijnlijk voor activiteit]; hamstrings als geringe bijdrage [K2, K1] [Waarschijnlijk]; het resterende is anatomisch afgeleid [Gok].
- Bronnen: K1, K2, K3, K9, K10, K6.
- Afwijking van de app: hamstrings van 0,5 naar 0,25. Adductoren van 0,5 naar 0,5 tot 1 (mijn voorstel is 0,5 houden tot de engine een aparte vermoeidheidskolom heeft). Glutes alleen 1 bij voldoende diepte. Lower_back van 0,5 naar 0,25 voor groei, 0,5 voor vermoeidheid.

### front-squat (Front Squat)
- Spieren: quadriceps 1 (vasti 1, rectus femoris 0,25), glutes 0,5 tot 1 (1 bij volle diepte), hip_adductors 0,25 tot 0,5, core 0,5 (stang voor, romp rechtop), upper_back 0,25 (isometrisch), lower_back 0,25, hamstrings 0,25.
- Regio: geen meting.
- Lengte: zoals back squat.
- Beweging: squat; sagittaal; bilateraal; axiale belasting ja; stabiliteitseis middel (stangpositie, rechte romp, mobiliteit van pols en schouder); excentrische nadruk gewoon.
- Bewijs: in een vergelijking van 15 getrainde mensen veranderde de stangpositie de totale spieractiviteit niet, de back squat gaf wel hogere drukkrachten en kniestrekkermomenten, de schuifkracht was gelijk [K11] (EMG en mechanica, [Waarschijnlijk]). Dat de quadriceps zwaarder zou werken dan bij de back squat staat daar dus niet. Het is gangbare uitleg dat de rechtere romp het heupmoment verlaagt [Gok].
- Bronnen: K11.
- Afwijking van de app: quadriceps 1 en glutes 0,5 is als keuze verdedigbaar maar niet gemeten; bij gelijke diepte is er geen bewijs dat de glutes minder werken dan bij de back squat. Upper_back van 0,5 naar 0,25 voor groei.

### goblet-squat (Goblet Squat)
- Verschil met back-squat: gewicht voor de borst, licht, vaak dieper. Spieren: quadriceps 1, glutes 1 bij diepe squat, hip_adductors 0,5, core 0,25 tot 0,5 (gewicht voor), hamstrings 0,25.
- Lengte: lang onderin. Beweging: squat; bilateraal; axiale belasting nee tot licht (gewicht voor, geen stang op de rug); stabiliteitseis laag; excentrische nadruk gewoon.
- Bewijs: geen eigen studie gevonden; afgeleid uit squatdiepte [K2, K9] [Gok voor deze variant]. De last beperkt: het weegt zelden genoeg voor zware sets, dat staat los van de spierkaart.
- Bronnen: K2, K9.
- Afwijking van de app: hamstrings staat niet in de app (goed), geen afwijking.

### leg-press (Pin-Loaded Leg Press)
- Spieren: quadriceps 1 (vasti 1, rectus femoris 0,25), glutes 1, hip_adductors 0,5 (adductor magnus), hamstrings 0,25.
- Regio: bij de beenpers groeide de vastus lateralis het meest in het middelste derde van de spier; geen verschil per regio in de RF, gluteus maximus en adductor magnus [K1].
- Lengte: de last is constant, dus het zwaarst onderin bij diepe kniebuiging (lang voor vasti, gluteus maximus en adductor magnus). Machinegeometrie en kniehoek bepalen het; in de studie was het bereik 90 tot 0 graden knie [K1].
- Beweging: squat op een machine; knie en heup en enkel; sagittaal; bilateraal (in de studie eenbenig); axiale belasting nee; stabiliteitseis laag; excentrische nadruk gewoon.
- Bewijs: gemeten (MRI, 12 weken, 17 ongetrainden, eenbenig, 5 sets van 10 op 70% van 1RM): RF +1,1% (niet significant), vasti +4,4 tot 6,2%, gluteus maximus +15,4%, adductor magnus +6,2%, adductoren als groep +4,1% [K1]. EMG in een aparte groep: RF 21,7% tegen 38,0% bij leg extension, gluteus maximus 41,2%, biceps femoris lange kop 13,9% [K1]. [Waarschijnlijk]. De beenpers gaf in EMG minder quadriceps- en hamstring-activiteit dan de squat [K10] (alleen samenvatting).
- Bronnen: K1, K10.
- Afwijking van de app: hamstrings van 0,5 naar 0,25. Glutes 1 klopt, mits de knie diep gaat; bij een korte slag minder. Adductoren 0,5 klopt, mogelijk meer.

### leg-press-plates (Plate-Loaded Leg Press)
- Zelfde als leg-press. Verschil: het slede-pad staat op 45 graden en het gewicht kan hoger; spiertoekenning gelijk. Stabiliteitseis laag.
- Bewijs en bronnen: K1 gebruikte een machine met een vaste plaat, niet specifiek een 45-graden-slede; overdracht is een aanname [Gok].
- Afwijking van de app: hamstrings 0,5 naar 0,25.

### hack-squat (Hack Squat)
- Spieren: quadriceps 1 (vasti 1, rectus femoris 0,25), glutes 0,5, hip_adductors 0,25 tot 0,5, hamstrings 0 tot 0,25.
- Regio: geen meting.
- Lengte: onderin lang voor vasti; ruggesteun laat de knie ver naar voren komen, dus meer kniemoment en minder heupmoment dan bij een vrije squat [Gok, mechanica].
- Beweging: squat op een machine; sagittaal; bilateraal; axiale belasting licht (schouderpads op de bovenrug, geen vrije stang); stabiliteitseis laag; excentrische nadruk gewoon.
- Bewijs: geen studie naar de hack squat gevonden; geheel afgeleid [Gok].
- Bronnen: geen.
- Afwijking van de app: geen. De app geeft quadriceps primair en glutes en adductoren 0,5; dat past bij de afleiding. Wel een vergelijkbare opmerking: bij een diepe slag zou ik de glutes van 0,5 naar 1 willen tillen, maar zonder meting houd ik het op 0,5.

### leg-extension (Leg Extension)
- Spieren: quadriceps 1; rectus femoris 1 (deelspier, groei het grootst van alle oefeningen hier), vasti 1.
- Regio: RF groeide in het hele spiervolume en in alle drie de regio's (proximaal, midden, distaal) zonder significant verschil tussen de regio's [K1]. Echo bij 25, 50 en 75% van het bovenbeen: RF groeide op alle drie de plaatsen bij leg extension; de vastus lateralis groeide alleen na squats en dan alleen op 50% [K4] (zie [K4] voor de beperking: 5 weken, echo). De vastus lateralis groeide bij leg extension in het middelste derde het meest [K1]. De zwaartepunt-berekening van het hele quadriceps verschoof bij eenbenige leg extension in 8 weken naar de knie, bij de squat naar de heup [K7].
- Lengte: afhankelijk van de machine. Met een nokkenschijf is het zwaarst vaak bij de gestrekte knie, kort voor de vasti [K8, zie de beschrijving van de cam]; de RF staat het langst en groeit het meest als de rug naar achteren hangt: 40 graden heupbuiging gaf meer RF-groei dan 90 [K5], en meer activiteit in het proximale en middelste deel van de RF [K23].
- Beweging: isolatie van de knie; kniestrekking; sagittaal vlak; bilateraal of eenbenig; axiale belasting nee; stabiliteitseis laag; excentrische nadruk gewoon.
- Bewijs: gemeten (MRI, 12 weken) [K1] [Waarschijnlijk]; echo [K4] [Waarschijnlijk]; 10 weken met heuphoek [K5] [Waarschijnlijk]. In een andere studie van 10 weken met zwakke ultrageluid-metingen nam de spierdikte meer toe na squats dan na leg extension, en de vezellengte van de vastus lateralis alleen na squats [K8] (alleen de eerste pagina's gelezen). De leg extension is dus geen volledige vervanger van de squat voor de vasti, en de squat is geen vervanger voor de RF [Waarschijnlijk].
- Bronnen: K1, K4, K5, K7, K8, K23.
- Afwijking van de app: geen voor de spiergroep. Voorstel: deelspier `rectus_femoris` toevoegen (gewicht 1 hier, 0,25 bij squat en beenpers). Verder een veld voor de heuphoek bij de machine als de app het ooit uitvraagt.

### spanish-squat (Spanish Squat)
- Spieren: quadriceps 1 (vasti 1, rectus femoris 0,25); geen andere spier van betekenis (glutes 0 tot 0,25).
- Regio: geen meting.
- Lengte: middel tot lang; knie rond 90 graden met een band achter de knieën, scheen vrijwel verticaal; vooral een isometrische of langzame belasting [Gok, afgeleid van de uitvoering].
- Beweging: squat met bandsteun, knie bijna alleen; bilateraal; axiale belasting nee; stabiliteitseis laag; excentrische nadruk laag tot middel (vaak isometrisch).
- Bewijs: anatomisch afgeleid [Gok]. Voor de spier zelf geen studie gevonden; wel een kleine studie (case series, niveau 4) over spanning in de kniepees bij de Spaanse squat [K24], niet over spiergroei.
- Bronnen: K24.
- Afwijking van de app: geen. De app geeft alleen quadriceps; dat past.

### eccentric-squat (Eccentric Squat)
- Spieren: quadriceps 1 (vasti 1), glutes 0,25 tot 0,5, core 0,25.
- Regio: geen meting.
- Lengte: lang onderin; de remfase is excentrisch bij toenemende rek [Gok].
- Beweging: squat, langzaam zakken (vaak op een hellend vlak om de knie meer te laten werken); bilateraal of eenbenig; axiale belasting nee of licht; stabiliteitseis laag tot middel; excentrische nadruk hoog.
- Bewijs: het hellende-vlak-protocol komt uit onderzoek naar peesklachten (Young e.a. 2005, samenvatting, uit batch 1 overgenomen, niet opnieuw gecontroleerd). Voor spiergroei geen studie gevonden; afgeleid [Gok].
- Bronnen: geen eigen verificatie.
- Afwijking van de app: geen. Hoge excentrische nadruk is de belangrijkste kenmerk voor het herstelmodel.

### bulgarian-split-squat (Bulgarian Split Squat)
- Spieren: quadriceps 1 (vasti 1, rectus femoris 0,25), glutes 1, hip_adductors 0,5, hip_abductors 0,25, hamstrings 0,25, core 0,25.
- Regio: geen meting.
- Lengte: onderin lang voor de vasti en de gluteus maximus van het voorste been; de achtervoet verhoogt het heupbereik [Gok, mechanica].
- Beweging: lunge-achtig; eenbenig; sagittaal met kleine frontale stabilisatie; axiale belasting licht (dumbbells in de handen) tot nee; stabiliteitseis hoog; excentrische nadruk gewoon.
- Bewijs: bij 20 getrainde mannen was de Bulgarian split squat volgens gewrichtsmomenten heupdominant: de heup droeg het grootste moment en het kniemoment was lager dan bij een back squat [K14] [Waarschijnlijk, mechanica]. EMG tussen een split squat, een eenbenige squat en een split squat met verhoogde achtervoet bij elf getrainde mensen is gemeten [K15], maar ik zag alleen het opzet, niet de resultaten. Geen groeimeting.
- Bronnen: K14, K15.
- Afwijking van de app: toevoegen hip_abductors 0,25; hamstrings niet in de app, 0,25 voorgesteld.

### split-squat (Split Squat)
- Zelfde als bulgarian-split-squat met een kleiner heupbereik (achtervoet op de grond). Glutes 0,5 tot 1, stabiliteitseis middel tot hoog.
- Bewijs: [K15] (alleen opzet); verder anatomisch afgeleid [Gok].
- Afwijking van de app: glutes 1 is aan de hoge kant bij een korte stap; ik zou 0,5 tot 1 laten afhangen van de stap (lange stap meer glutes, hamstrings en quadriceps in EMG [K27]).

### walking-lunge (Walking Lunge)
- Spieren: quadriceps 1, glutes 1, hip_adductors 0,5, hamstrings 0,25, core 0,25, lower_back 0,25 (meer bij romp naar voren).
- Regio: geen meting.
- Lengte: lang onderin; elke stap is een remmende (excentrische) fase bij de landing, dan een strekkende fase [Gok, mechanica].
- Beweging: lunge, dynamisch, eenbenig afwisselend; sagittaal; axiale belasting licht (dumbbells); stabiliteitseis middel tot hoog; excentrische nadruk middel tot hoog door het remmen van elke stap.
- Bewijs: bij twaalf getrainde vrouwen gaf de wandelende en de stappende lunge meer EMG in de gluteus maximus dan de statische; een romp naar voren verdubbelde de onderrugactiviteit (40 tegen 20% van maximaal); RF en biceps femoris verschilden niet [K26] (alleen samenvatting, EMG) [Waarschijnlijk voor activiteit]. Een lange stap gaf meer activiteit dan een korte in quadriceps, hamstrings, kuit en gluteus maximus [K27] (EMG, eerste 100.000 tekens gelezen). Een romp naar voren verhoogt de heupstrekkers [K16].
- Bronnen: K16, K26, K27.
- Afwijking van de app: hamstrings 0,5 naar 0,25. Voor de herstelkosten: excentrisch middel tot hoog, dat staat in de app nergens.

### reverse-lunge (Reverse Lunge)
- Spieren: quadriceps 1, glutes 1, hip_adductors 0,5, hamstrings 0,25.
- Lengte: lang onderin voor het voorste been; het voorste been zet af, geen landingsremming op de voorste voet [Gok].
- Beweging: lunge; eenbenig; sagittaal; axiale belasting licht; stabiliteitseis middel; excentrische nadruk laag tot middel (geen impact bij de landing).
- Bewijs: geen eigen verificatie gevonden van het verschil tussen voorwaartse en achterwaartse lunge; één zoekresultaat (niet zelf gelezen) suggereert lager kniemoment voor de reverse lunge dan voor de eenbenige squat, en een hoger heupmoment voor de voorwaartse dan de achterwaartse lunge. Daarom hier alleen anatomisch afgeleid [Gok].
- Bronnen: K16 voor het algemene mechanisme (romp naar voren vergroot de heupstrekkers).
- Afwijking van de app: hamstrings 0,5 naar 0,25.

### step-up (Step-Up)
- Spieren: quadriceps 1, glutes 1 bij een hoge verhoging (0,5 bij een lage), hamstrings 0,25, calves 0,25, core 0,25.
- Regio: geen meting.
- Lengte: het zwaarst onderaan, bij de start, met de knie het meest gebogen; afhankelijk van de hoogte van de verhoging. Bij een verhoging tot kniehoogte lang voor vasti en gluteus maximus; bij een lage verhoging middel [Gok].
- Beweging: step; eenbenig; sagittaal; axiale belasting licht (dumbbells) tot nee; stabiliteitseis middel tot hoog; excentrische nadruk laag (overwegend concentrisch).
- Bewijs: de laterale step-up gaf minder EMG-activiteit dan de eenbenige squat; de vasti hadden de hoogste activiteit, daarna de gluteus medius en maximus [K12] (EMG, 20 mensen, [Waarschijnlijk voor activiteit]). Dat het over een zijwaartse step-up gaat, staat er expliciet bij. Een studie van hip-spieren bij lunge, eenbenige squat en step-up-and-over bestaat [K17], maar ik zag de uitslag niet.
- Bronnen: K12, K17.
- Afwijking van de app: hamstrings en calves van 0,5 naar 0,25.

### step-up-pack (Weighted Step-Up)
- Zelfde als step-up; de last zit op de rug of in een vest, dus axiale belasting licht. Geen aparte bron. Afwijking: dezelfde als step-up.

### step-down (Step-Down)
- Spieren: quadriceps 1 (excentrisch), hip_abductors 0,5 (gluteus medius, frontale controle), glutes 0,5, calves 0,25, core 0,25.
- Regio: geen meting.
- Lengte: zakken met de knie naar voren, de vasti rekken zich terwijl ze remmen: excentrisch bij toenemende lengte, het zwaarst laag (lang) [Gok].
- Beweging: step, eenbenig, excentrisch; sagittaal met frontale stabilisatie; axiale belasting nee; stabiliteitseis hoog; excentrische nadruk hoog.
- Bewijs: bij 20 gezonde volwassenen gaf een step-down van 20 en 30 cm meer gluteus-medius-EMG dan lopen en grotere kniemomenten in het frontale vlak [K19] [Waarschijnlijk voor de stabilisatiebehoefte]. Voor spiergroei geen studie.
- Bronnen: K19.
- Afwijking van de app: glutes van primary (1) naar 0,5; ze remmen en controleren het bekken, maar de quadriceps doet het remwerk [Gok]. Hip_abductors 0,5 klopt.

### step-down-pack (Weighted Step-Down)
- Zelfde als step-down, plus last in een rugzak of vest: axiale belasting licht, een zwaardere remprikkel. Deze oefening is de meest bruikbare voor afdalen met rugzak. Afwijking: dezelfde als step-down.

### assisted-pistol-squat (Assisted Pistol Squat)
- Zelfde als pistol-squat met minder gewicht op het been door steun met de hand of een lus. Spieren, regio en lengte gelijk; de stabiliteitseis daalt van hoog naar middel en de belasting van het werkbeen daalt, afhankelijk van hoeveel je aan de steun trekt [Gok].
- Afwijking van de app: zie pistol-squat.

### skater-squat (Skater Squat)
- Spieren: quadriceps 1 (vasti, excentrisch), glutes 1, hip_adductors 0,25 tot 0,5, hip_abductors 0,25, core 0,25.
- Lengte: lang onderin; de achterste knie gaat naar de grond, de romp helt voorover [Gok].
- Beweging: eenbenige squat, met de rug en de romp meer voorover dan bij een pistol; sagittaal; axiale belasting nee; stabiliteitseis hoog; excentrische nadruk middel tot hoog (de remfase onder controle).
- Bewijs: geen studie gevonden. Afgeleid uit eenbenige squat-EMG [K12, K13] [Gok].
- Bronnen: K12, K13.
- Afwijking van de app: toevoegen hip_abductors 0,25.

### box-pistol-squat (Box Pistol Squat)
- Zelfde als pistol-squat met een box als diepte-stop en een korte rustmoment onderaan (als je erop zit). Het rustmoment haalt de rek weg, de diepte is gelijk en gecontroleerd. Minder technische eis bij de enkel en heup. Excentrische nadruk middel tot hoog.
- Bewijs en afwijking: zie pistol-squat; geen eigen studie.

### pistol-squat (Pistol Squat)
- Spieren: quadriceps 1 (vasti 1, rectus femoris 0,25), glutes 1, hip_adductors 0,5, hip_abductors 0,5, calves 0,25, core 0,25.
- Regio: geen meting.
- Lengte: lang onderin voor vasti, gluteus maximus en adductor magnus; de grootste heup- en kniebuiging van alle oefeningen hier [Gok, mechanica].
- Beweging: eenbenige squat; knie, heup en enkel; sagittaal met frontale stabilisatie; axiale belasting nee; stabiliteitseis hoog; excentrische nadruk middel tot hoog; hoge eis aan enkelmobiliteit en heupmobiliteit.
- Bewijs: de eenbenige squat gaf meer EMG-activiteit dan de lunge en de laterale step-up in alle gemeten spieren behalve de RF [K12]; de gluteus maximus was ongeveer 59% van maximaal bij een eenbenige squat in een rehabstudie met 21 mensen [K13] (alleen samenvatting) [Waarschijnlijk voor activiteit]. Dat betreft een eenbenige squat met een ondiepere diepte, niet specifiek een volle pistol.
- Bronnen: K12, K13.
- Afwijking van de app: hip_abductors 0,5 toevoegen (de app heeft ze niet); calves van 0,5 naar 0,25.

### pause-back-squat (Pause Back Squat)
- Zelfde als back-squat. Verschil: een stop van enkele seconden onderin haalt de terugvering weg en laat de spieren op lange lengte de last starten. Er is geen studie gevonden die de spiergroei van een pauzesquat met een gewone squat vergelijkt; dus gelijk toekennen [Gok]. Excentrische nadruk gewoon, isometrisch moment onderin.
- Afwijking van de app: dezelfde als back-squat (hamstrings 0,25, lower_back 0,25 voor groei).

### leg-press-quad-biased (Pin-Loaded Quad-Biased Leg Press)
- Zelfde als leg-press, met voeten laag op de plaat zodat de knieën verder naar voren komen. Spieren: quadriceps 1 (vasti 1), glutes 0,5, hip_adductors 0,25, hamstrings 0 tot 0,25.
- Bewijs: in een studie van tien ervaren lifters gaf een brede stand met hoge voeten op de plaat meer hamstring-activiteit dan een smalle stand; een draai van de voeten veranderde niets [K10] (alleen samenvatting, EMG). Een lage voetpositie voor minder heup en meer knie is een afgeleide uit de mechanica [Gok].
- Afwijking van de app: de app geeft glutes 0,5, adductoren 0,5; ik zou adductoren naar 0,25 brengen en glutes op 0,5 laten.

### reverse-nordic-curl (Reverse Nordic Curl)
- Spieren: quadriceps 1; rectus femoris 1 (de heup is gestrekt, dus de RF staat zeer lang), vasti 1; core 0,25 (rechte lijn knie tot schouder).
- Regio: geen meting van een deel van de spier. Echo op drie punten liet na 8 weken toename zien van vezellengte, spierdikte, hoek van de vezels en doorsnede van de RF, dat na 4 weken zonder training weer afnam [K18] (26 mensen, geen vergelijkingsgroep met ander werk, alleen samenvatting) [Waarschijnlijk, klein].
- Lengte: het moment neemt toe naarmate je verder achterover zakt; het zwaarst op de grootste kniebuiging met gestrekte heup: zeer lang voor de RF en lang voor de vasti [Gok, mechanica].
- Beweging: isolatie van de knie in kniezit; kniestrekking excentrisch en concentrisch; sagittaal; bilateraal; axiale belasting nee; stabiliteitseis middel (balans); excentrische nadruk hoog.
- Bewijs: [K18] als enige gevonden meting; de rest anatomisch afgeleid [Gok]. Een registratie van een onderzoek naar blessurepreventie met de oefening staat open (NCT04674072); ik zag geen uitslag.
- Bronnen: K18.
- Afwijking van de app: toevoegen deelspier `rectus_femoris` 1. Verder geen afwijking (quadriceps primair, core 0,5 in de app; ik zou 0,25 zeggen).

## Bronnen

Per bron: wat ik zag. "Volledige tekst" betekent dat ik de tekst zelf las, "samenvatting" dat ik alleen een abstract of een samenvatting zag. Alle metadata (titel, auteurs, jaar, tijdschrift, DOI) heb ik gecontroleerd via Crossref, tenzij anders vermeld.

- [K1] Kinoshita M, Maeo S, Kobayashi Y, e.a. Hypertrophic effects of single- versus multi-joint exercise: a direct comparison between knee extension and leg press. Medicine & Science in Sports & Exercise 2026;58:1566 tot 1580. DOI 10.1249/MSS.0000000000003957. Gezien: de geaccepteerde manuscriptversie (open access), met samenvatting, methode, resultaten en EMG-deel. Zeer bruikbaar, maar gepubliceerd in 2026 en daarom nog niet door de gebruikelijke herhalingen getoetst; het is één studie met 17 ongetrainden.
- [K2] Kubo K, Ikebukuro T, Yata H. Effects of squat training with different depths on lower limb muscle volumes. European Journal of Applied Physiology 2019;119:1933 tot 1942. DOI 10.1007/s00421-019-04181-y. Gezien: alleen de samenvatting, via zoekresultaten en een samenvatting daarvan; de volledige tekst kon ik niet openen. De kniehoeken van de twee groepen en de last heb ik niet gezien.
- [K3] Bloomquist K e.a. Effect of range of motion in heavy load squatting on muscle and tendon adaptations. European Journal of Applied Physiology 2013;113:2133 tot 2142. DOI 10.1007/s00421-013-2642-7. Gezien: alleen de samenvatting (via een zoekresultaat). De lijst van auteurs heb ik niet via Crossref bevestigd; titel, tijdschrift, jaar en DOI wel via de zoekresultaten en de Springer-link.
- [K4] Zabaleta-Korta A, Fernández-Peña E, Torres-Unda J, Garbisu-Hualde A, Santos-Concejero J. The role of exercise selection in regional muscle hypertrophy: a randomized controlled trial. Journal of Sports Sciences 2021;39:2298 tot 2304. DOI 10.1080/02640414.2021.1929736. Gezien: metadata via Crossref; de uitslagen alleen via een samenvatting op een derde-partijpagina (Strengthlog) die de PubMed-gegevens weergaf. De originele tekst of samenvatting zelf niet gezien. Er is een brief aan de redactie over dit artikel (Leitão e.a., DOI 10.1080/02640414.2021.2013596) die ik niet gelezen heb.
- [K5] Larsen S, Kristiansen BS, Swinton PA, Wolf M, Fredriksen AB, Falch HN, van den Tillaar R, Sandberg NØ. The effects of hip flexion angle on quadriceps femoris muscle hypertrophy in the leg extension exercise. Journal of Sports Sciences 2025;43:210 tot 221 (online 2024). DOI 10.1080/02640414.2024.2444713. Preprint: SportRxiv, DOI 10.51224/SRXIV.407. Gezien: metadata via Crossref; uitslagen via een samenvatting uit een zoekresultaat. Niet de volledige tekst.
- [K6] Kojić F, Ranisavljev I, Obradović M, Mandić D, Pelemiš V, Paloc M, Đurić S. Does back squat exercise lead to regional hypertrophy among quadriceps femoris muscles? International Journal of Environmental Research and Public Health 2022;19:16226. DOI 10.3390/ijerph192316226. Gezien: de open-access pagina op PMC (samenvatting en hoofdlijnen), niet de volledige tekst. De uitslag (alle vier de koppen groeiden, geen verschil tussen de koppen) staat op die pagina; een eerder zoekresultaat suggereerde het tegendeel voor de RF en dat klopte niet met de pagina zelf.
- [K7] Earp JE, Angelino D, Hatfield DL, Colantuono V, Jackson ER, Morgan KD, Adami A, Melanson KJ, Blazevich AJ. Differing hypertrophy patterns from open and closed kinetic chain training affect quadriceps femoris center of mass and moment of inertia. Frontiers in Physiology 2023;14:1074705. DOI 10.3389/fphys.2023.1074705. Gezien: de PMC-pagina (samenvatting en hoofdtekst), niet de aanvullende tabellen. Twaalf deelnemers, eenbenig.
- [K8] Monte A, Baltzopoulos V, Zamparo P, Clarck D, Lucietto N, Maganaris CN. Differential neuromuscular adaptations following multi-joint vs single-joint resistance exercise training. European Journal of Applied Physiology 2026. DOI 10.1007/s00421-026-06391-7. Gezien: de eerste drie pagina's van de volledige tekst (samenvatting, inleiding en begin van de methode); de resultaten en de discussie niet. Deze studie noemt ook een "Kassiano e.a. 2026" als bron voor squat tegenover leg extension (zie onder).
- [K9] Caterisano A, Moss RF, Pellinger TK, Woodruff K, Lewis VC, Booth W, Khadra T. The effect of back squat depth on the EMG activity of 4 superficial hip and thigh muscles. Journal of Strength and Conditioning Research 2002;16:428 tot 432. DOI 10.1519/1533-4287(2002)016<0428:teobsd>2.0.co;2. Gezien: alleen een samenvatting van de samenvatting (via Europe PMC); tien ervaren lifters; EMG.
- [K10] Escamilla RF, Fleisig GS, Zheng N, Lander JE, Barrentine SW, Andrews JR, Bergemann BW, Moorman CT. Effects of technique variations on knee biomechanics during the squat and leg press. Medicine & Science in Sports & Exercise 2001;33:1552 tot 1566. DOI 10.1097/00005768-200109000-00020. Gezien: alleen een samenvatting; EMG en kniekrachten, tien ervaren lifters.
- [K11] Gullett JC, Tillman MD, Gutierrez GM, Chow JW. A biomechanical comparison of back and front squats in healthy trained individuals. Journal of Strength and Conditioning Research 2009;23:284 tot 292. DOI 10.1519/JSC.0b013e31818546bb. Gezien: alleen een samenvatting.
- [K12] Muyor JM, Martín-Fuentes I, Rodríguez-Ridao D, Antequera-Vique JA. Electromyographic activity in the gluteus medius, gluteus maximus, biceps femoris, vastus lateralis, vastus medialis and rectus femoris during the monopodal squat, forward lunge and lateral step-up exercises. PLOS ONE 2020;15:e0230841. DOI 10.1371/journal.pone.0230841. Gezien: alleen de samenvatting (via Europe PMC); 20 mensen, 60% van 5RM.
- [K13] Distefano LJ, Blackburn JT, Marshall SW, Padua DA. Gluteal muscle activation during common therapeutic exercises. Journal of Orthopaedic & Sports Physical Therapy 2009;39:532 tot 540. DOI 10.2519/jospt.2009.2796. Gezien: alleen een samenvatting; 21 mensen, 12 oefeningen.
- [K14] Mackey ER, Riemann BL. Biomechanical differences between the Bulgarian split-squat and back squat. International Journal of Exercise Science 2021;14:533 tot 543. DOI 10.70252/ciyt8956. Gezien: de pagina van de uitgever met samenvatting; geen spieractivatie in de samenvatting.
- [K15] Mausehund L, Skard AE, Krosshaug T. Muscle activation in unilateral barbell exercises: implications for strength training and rehabilitation. Journal of Strength and Conditioning Research 2019;33(Suppl 1):S85 tot S94. DOI 10.1519/JSC.0000000000002617. Gezien: alleen de beschrijving van de opzet via een zoekresultaat; de uitslagen niet. Daarom niet als onderbouwing van een getal gebruikt.
- [K16] Farrokhi S, Pollard CD, Souza RB, Chen YJ, Reischl S, Powers CM. Trunk position influences the kinematics, kinetics, and muscle activity of the lead lower extremity during the forward lunge exercise. Journal of Orthopaedic & Sports Physical Therapy 2008;38:403 tot 409. DOI 10.2519/jospt.2008.2634. Gezien: alleen de bevinding "romp naar voren verhoogt de heupstrekkers" via een zoekresultaat; de samenvatting zelf niet. Metadata via Crossref.
- [K17] Boudreau SN, Dwyer MK, Mattacola CG, Lattermann C, Uhl TL, McKeon JM. Hip-muscle activation during the lunge, single-leg squat, and step-up-and-over exercises. Journal of Sport Rehabilitation 2009;18:91 tot 103. DOI 10.1123/jsr.18.1.91. Gezien: alleen titel en metadata; de uitslagen niet gelezen.
- [K18] Alonso-Fernandez D, Fernandez-Rodriguez R, Abalo-Núñez R. Changes in rectus femoris architecture induced by the reverse nordic hamstring exercises. Journal of Sports Medicine and Physical Fitness 2019;59:640 tot 647. DOI 10.23736/S0022-4707.18.08873-4. Gezien: alleen de samenvatting (via Europe PMC); de volledige tekst staat achter een betaalmuur.
- [K19] Sinsurin K, Valldecabres R, Richards J. An exploration of the differences in hip strength, gluteus medius activity, and trunk, pelvis, and lower-limb biomechanics during different functional tasks. International Biomechanics 2020;7:35 tot 43. DOI 10.1080/23335432.2020.1728381. Gezien: alleen de samenvatting via een zoekresultaat.
- [K20] Vigotsky AD, Halperin I, Lehman GJ, Trajano GS, Vieira TM. Interpreting signal amplitudes in surface electromyography studies in sport and rehabilitation sciences. Frontiers in Physiology 2018;8:985 (online 2017). DOI 10.3389/fphys.2017.00985. Gezien: alleen metadata; de inhoud (EMG-amplitude is niet zonder meer te lezen als spieractiviteit of als voorspeller van groei) ken ik uit de titel en de algemene kennis, niet uit eigen lezing.
- [K23] Mitsuya H, Nakazato K, Hakkaku T, Okada T. Hip flexion angle affects longitudinal muscle activity of the rectus femoris in leg extension exercise. European Journal of Applied Physiology 2023;123:1299 tot 1309. DOI 10.1007/s00421-023-05156-w. Gezien: metadata via Crossref; de uitslag (meer EMG in proximale en middelste RF bij 40 dan bij 80 graden heupbuiging) via een samenvatting uit een zoekresultaat.
- [K24] Basas Spanish squat met elektrische stimulatie, case series over de spanning in de kniepees. International Journal of Sports Physical Therapy, december 2023. DOI 10.26603/001c.89267. Gezien: alleen de beschrijving via een zoekresultaat; auteurs en titel niet via Crossref bevestigd. Daarom alleen genoemd als bestaande bron, niet voor een getal.
- [K26] Bezerra ES, Diefenthaeler F, Nunes JP, Sakugawa RL, Heberle I, Moura BM, Moro ARP, Marcolin G, Paoli A. Influence of trunk position during three lunge exercises on muscular activation in trained women. International Journal of Exercise Science 2021;14:202 tot 210. DOI 10.70252/IGJM9937. Gezien: de PMC-pagina met de samenvatting; 12 getrainde vrouwen, 30% van het lichaamsgewicht.
- [K27] Escamilla RF, Thompson IS, Asuncion R, Bravo J, Chang T, Fournier T, Garcia H, Hockenbery E, Nagasawa K, Ozor J, Snoeberger H, Wilk KE, Bizzini M. Effects of step length and stride variation during forward lunges on lower-extremity muscle activity. Journal of Functional Morphology and Kinesiology 2025;10:42. DOI 10.3390/jfmk10010042. Gezien: de eerste 100.000 van 114.630 tekens van de PMC-pagina; 20 gezonde volwassenen, 12RM, EMG alleen van het voorste been.

(De nummers K21, K22 en K25 zijn niet gebruikt.)

## Niet gevonden of twijfelachtig

- **Maeo 2021, leg extension zittend tegenover liggend.** Zo'n studie heb ik niet gevonden. De studie over heuphoek bij leg extension is Larsen e.a. [K5]. Een Maeo-paper uit 2021 gaat voor zover ik weet over de hamstrings op lange en korte lengte, niet over de leg extension; ik heb die niet opgehaald en niet gecontroleerd. De MRI-studie van Maeo met leg extension en beenpers uit 2026 staat wel onder K1.
- **Plotkin 2023 over lengtepositie.** Niet gevonden. Het zoekresultaat leverde een PeerJ-studie van Wolf e.a. 2025 op over gedeeltelijke bewegingsuitslag op lange lengte, en een systematische review waaraan Plotkin meewerkte; geen van beide ben ik nagegaan, dus geen van beide staat als bron. Over lengte heb ik hier alleen K5 en K23.
- **Kassiano e.a. 2026, squat tegenover leg extension.** Alleen gezien als verwijzing in K8 ("leg extension gaf meer RF-groei, squat meer groei in de vastus lateralis, vooral distaal"). Het artikel zelf niet gevonden; die uitkomst lijkt sterk op K4 en K1 en kan een dubbeltelling zijn. Niet als bron gebruikt. Van Kassiano heb ik wel geverifieerd: Which ROMs lead to Rome? (J Strength Cond Res 2023;37:1135 tot 1144, DOI 10.1519/JSC.0000000000004415) en Does varying resistance exercises promote superior muscle hypertrophy and strength gains? (J Strength Cond Res 2022;36:1753 tot 1762, DOI 10.1519/JSC.0000000000004258); de eerste gaat over bewegingsuitslag, de tweede over variatie (onderwerp C), en ik heb de inhoud niet gelezen.
- **Pareja-Blanco, Ema (RF bij squat tegenover extension), Bloomquist volledig.** Pareja-Blanco: geen studie naar regionale groei per squat gevonden. Ema e.a. 2013 (Inhomogeneous architectural changes of the quadriceps femoris induced by resistance training, European Journal of Applied Physiology 113:2691 tot 2703, DOI 10.1007/s00421-013-2700-1) bestaat, maar ik heb niet gezien wat er getraind werd en gebruik het niet. Bloomquist: alleen de samenvatting.
- **Gluteus-maximus-overzichtsreview (Neto e.a. 2020).** Via Crossref niet terug te vinden onder die titel; als bron niet gebruikt.
- **Geen studie gevonden voor** de hack squat, de Spaanse squat (spier), de eccentrische squat (spier), de skater squat, de box pistol, de assisted pistol, de pause squat tegenover gewone squat, de goblet squat, de reverse lunge tegenover de voorwaartse lunge, en de step-down (spier). Voor die oefeningen is de toekenning anatomisch afgeleid [Gok].
- **Zoekbudget.** Halverwege was mijn zoekbudget op; een paar bedoelde controles (Kubo en Bloomquist volledig, EMG bij de hack squat en pistol, overzichtsreview over glutes) zijn niet gedaan. Een vervolgopdracht kan ze alsnog uitvoeren.
- **Onderrug, core en bovenrug.** Geen groeimeting gevonden; gewichten zijn voorstellen [Gok].
- **Alle MRI- en echostudies zijn bij ongetrainden of kort (5 tot 12 weken).** Dat kan groeiverschillen tussen oefeningen overschatten.
- **Een zoekresultaat over Kojić** zei dat de RF niet significant groeide; de pagina zelf zegt dat alle vier de koppen groeiden. Ik volg de pagina.
- **K20 (Vigotsky) en K24 (Basas)** zijn alleen op titel en metadata gebruikt; de inhoud heb ik niet zelf gelezen.

## Afsluiting

**Wat het onderzoek zegt.** Bij squat, beenpers en leg extension groeien de drie vasti ongeveer evenveel. De rectus femoris groeit duidelijk bij leg extension (+13,2% tegen +1,1% bij beenpers in 12 weken MRI) en weinig of wisselend bij squats. Diepe squats en beenpers laten naast de quadriceps ook de gluteus maximus (+6,7 tot +15,4%) en de adductor magnus (+6,2%) groeien, ondiepe veel minder. De hamstrings groeien bij die oefeningen weinig. Eenbenige oefeningen zijn vooral met EMG en gewrichtsmomenten onderzocht, niet met groeimetingen.

**Wat het betekent voor de app.** Als voorstel voor engine-regels: hamstrings van 0,5 naar 0,25 bij squat, beenpers, lunges en step-ups; een deelspier `rectus_femoris` met gewicht 1 bij leg extension en reverse nordic curl en 0,25 bij squat en beenpers; glutes alleen 1 bij voldoende diepte; hip_abductors 0,25 tot 0,5 bij eenbenige oefeningen; een apart vermoeidheidsgewicht voor onderrug en excentrische oefeningen naast het groeigewicht; en glutes bij step-down van 1 naar 0,5.

**Wat nog onzeker is.** De regio van groei per oefening (vrijwel geen meting), alle eenbenige oefeningen en alle machinevarianten (alleen EMG of afleiding), de overdracht van ongetrainde jongeren naar getrainden, en de gewichten voor de adductoren en de onderrug (voorstellen zonder directe meting). De lijst van studies waarvan ik alleen de samenvatting zag staat hierboven per bron.
