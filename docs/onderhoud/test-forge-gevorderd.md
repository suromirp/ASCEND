# Test Forge: gevorderde lifter, twaalf weken

Testpersoon (Lookout): gevorderd, begin dertig, vijf jaar ervaring, vier dagen per week (boven en benen, twee keer elk), doel bankdrukken 100 kg voor 5 herhalingen (nu 85 kg), 82 kg lichaamsgewicht. Alles nagemaakt. Week 6 een schouderklacht van een week, week 9 een rustweek.

Methode: Chromium op 390 bij 844 met touch, vite-devserver, `page.clock` per dag (1 december 2026 tot en met 9 maart 2027, 99 dagen), IndexedDB mee in de browsercontext. Elke krachtdag speelde een script de sessie via de echte knoppen: gewicht en herhalingen zoals Forge ze voorstelde, opwarmsets afvinken, RIR-chip kiezen, Afronden (Normaal, zwaarte 7), Opslaan. Een gesimuleerde lifter (Epley, 3,5 procent vermoeidheid per set) bepaalde hoeveel herhalingen en RIR erbij hoorden. Duurlopen heb ik overgeslagen. Er zijn geen codebestanden aangepast.

Belangrijke kanttekening: dit is een simulatie met een script, geen mens. Waar ik "Forge doet X" schrijf, is dat wat het scherm toonde. Waar ik iets over progressie zeg, hangt dat deels af van wat mijn gesimuleerde lifter invulde; ik noem dat erbij.

## Top 5 bevindingen

1. Stuk of verwarrend, zwaar: de onboardingkeuze "4 keer kracht per week" levert een plan met 3 keer kracht (Bovenlichaam A, Benen A zwaar, een duurloop, Bovenlichaam B). De tekst zegt zelf "3 keer kracht, dat is onder de richtlijn" en de krachtteller staat op "0 van 3". Benen B ontbreekt. Pas via Ascend, Krachtblok, Schema aanpassen (sessies 4, Benen B aan) kom je op vier dagen, en dat geldt dan pas "vanaf over twee weken". De eerste Benen B viel op zaterdag 19 december. Wie vier dagen zegt en drie krijgt, vertrouwt de rest van het plan minder.
2. Verwarrend, zwaar: de golven bereiken Forge niet. In "Week 4 van 4 van je golf" (22 tot 28 december) deed mijn lifter exact dezelfde 23 werksets boven en 19 werksets benen op dezelfde gewichten als in week 2 en 3. Er was geen lichtere week, ook niet in de week die de app zelf de rustweek van de golf noemt. Volume bleef twaalf weken lang vlak (23 en 19 werksets per training), het gewicht ook. Wie op "golvende weken" rekent, krijgt ze niet.
3. Gevaar of gemiste kans, zwaar: de schouderklacht verandert niets in Forge. Gemeld op 5 januari: Schouder rechts, matig, open. Vandaag toonde de vraag "Je meldde pijn aan je schouder rechts. Hoe is het nu?" en de Lichaamspagina de open klacht. Maar Forge, het plan en de gewichten van bankdrukken en overhead press bleven hetzelfde (77,5 kg voor bankdrukken op 5 januari). De melding zegt het zelf: "Je planning verandert er niet door", en alleen bij been of voet komt er een hint bij zware beentrainingen. Voor een lifter met een schouder is dat de gevaarlijkste leemte: bij drukken kreeg ik op het scherm geen enkele waarschuwing. De uitleg achter "Bekijk wat helpt" gaat bovendien over een zware rugzak, niet over een training.
4. Verwarrend, middel: progressie is traag en verandert pas als je zelf het hoge einde haalt. Bankdrukken stond in week 2 tot 6 vast op 77,5, 75, 72,5, 70 kg (een dalend schema per set) voor 6 tot 8 herhalingen. Na de schouderweek zakte het plan naar 75 kg en bleef daar zes sessies lang, ook toen mijn lifter op RIR 3 zat (te licht). Pas toen ik de top van de range (8 herhalingen) haalde op alle vier de sets, ging het gewicht omhoog: twee sessies met 8 herhalingen, daarna 77,5 kg in de derde (9 maart). Dat is eerlijk en veilig, maar te voorzichtig voor een doel van 100 kg voor 5: in twaalf weken kwam het voorgestelde gewicht niet boven 77,5 kg. Let op: dat een lifter die 6 of 7 herhalingen doet bij RIR 3 geen stap omhoog krijgt, komt deels doordat mijn script het plan volgde. Een echte lifter met RIR 3 zou 8 halen. Ik kan "te voorzichtig" dus niet hard bewijzen, wel "stap omhoog vraagt expliciet het topherhalingsgetal".
5. Mooi om te houden: Forge zelf bij het loggen. Eén gewichtsinvoer vult alle sets en de opwarmsets in, de schijvenweergave en "Stand 35 kg onthouden" bij een toestel zijn rustig, "Lege stang is 20 kg. Klopt 2?" vangt een typfout, na een set met RIR 0 zakt het gewicht van de volgende set vanzelf, en "Lange onderbreking, je was 80 minuten weg" met de keuze "Nee, als pauze" of "Ja, telt mee" is precies goed. Tikdoelen op het Forge-scherm waren allemaal 44 bij 44 of groter en er kwam in twaalf weken geen console-error.

## Tijdlijn per week

Week 1 (1 tot 7 december): onboarding met Sterker worden, doel Barbell Bench Press 100 kg voor 5 herhalingen. Planning: Bovenlichaam A, Benen A, duurloop, Bovenlichaam B (dus 3 keer kracht, zie bevinding 1). In Forge geen enkel voorgesteld gewicht, alle kg leeg; er was geen ijkset-vraag vooraf en ik moest elk gewicht zelf invullen. Daarna vulde Forge opwarmsets en schijven in. Afronden: duur uit de klok, "Gedaan zoals gepland. Zo bouw je op." terwijl bankdrukken met 5 herhalingen onder de 6 tot 8 lag.

Week 2 (8 tot 14 december): voor het eerst een voorgesteld gewicht: 77,5 kg voor bankdrukken, 75, 72,5 en 70 voor de volgende sets. Ik zette het schema met het Krachtblok om naar 4 dagen; de tekst bij het voorstel noemde "oefeningen uit MacroFactor Workouts" terwijl de bron "Handmatig bijgehouden" was.

Week 3 (15 tot 21 december): eerste Benen B (zaterdag 19 december). Vier krachttrainingen per week.

Week 4 (22 tot 28 december): "Week 4 van 4 van je golf", geen lichtere week in Forge (zie bevinding 2).

Week 5 (29 december tot 4 januari): de golftelling begint weer bij "Week 1 van 4". In de header staat soms dus Week 1 van 4, bij Waarom deze training "week 1 van 16": twee tellingen naast elkaar.

Week 6 (5 tot 11 januari, schouderklacht): gemeld op dinsdag 5 januari (Lichaam, Rechterschouder, Matig, "Sinds wanneer" op de datum van de melding). Forge toonde geen waarschuwing voor bankdrukken of overhead press. Mijn lifter deed bankdrukken met een gesimuleerd 15 procent lager vermogen: sets met 4 herhalingen bij RIR 0 op het geplande gewicht van 77,5 kg. De week erna zakte het voorgestelde bankgewicht vanzelf naar 75 kg, dus Forge reageerde op de prestatie, niet op de klacht.

Week 7 en 8 (12 tot 25 januari): terug op normaal, het plan bleef op 75 kg, mijn lifter op RIR 3. Geen voorstel tot omhoog.

Week 9 (26 januari tot 1 februari, rustweek): ik trainde niet. Forge plande zelf geen rustweek; de app behandelde de week als gemist: "Gemist sinds di 26 januari: Bovenlichaam A en Benen A (zwaar). Bovenlichaam A haal je in op zo 31 januari." en daarna "Vorige week deed je 0 van de 5 trainingen". Dat is correct maar ongevoelig voor een bewuste rustweek. Een knop "rustweek nemen" vond ik niet. Een voorstel om na de pauze lichter te beginnen zag ik niet: week 10 begon gewoon op 75 kg.

Week 10 tot 12 (2 tot 22 februari): vaste gewichten, RIR 3. In de extra loop met "top van de range" (23 februari tot 9 maart) ging het bankgewicht pas in de derde sessie omhoog naar 77,5 kg.

## Antwoorden op de vijf vragen

Kun je oefeningen toevoegen? Gedeeltelijk. Aan een lopende training voeg je geen oefening toe: het menu van de oefening heeft Ruilen, Notitie, Uitleg en tekening, Set toevoegen, Opwarmset toevoegen, Alle sets afvinken, Laatste set verwijderen, Rusttijd en Rust nu starten, en het trainingsmenu heeft Pauzeren, Een oefening per scherm, Instellen, Waarom deze training en Training verwijderen. Een "Oefening toevoegen" vond ik niet. Wel is de doelkeuzelijst de hele oefeningenbibliotheek, en ruilen kan.

Hoe wisselen oefeningen en wanneer? Via Menu van de oefening, Ruilen. De lijst heeft twee kopjes: "Doet hetzelfde" met reden en "Aanbevolen", en "Zelfde spier, anders". Goede, duidelijke opzet. Maar voor Barbell Bench Press bood "Zelfde spier, anders" alleen Dips en Push-Up aan, geen schuine bank of close grip terwijl die in de bibliotheek staan. Een oefening wisselen kan op elk moment tijdens de training; of de wissel de rest van het blok blijft, heb ik niet kunnen vastleggen.

Hoe lang loopt het schema? De instellingen tonen "Programma Golven, Week 1 van 16" (bij Waarom deze training) en de weekkop "Week n van 4 van je golf". Het Krachtblok heeft "Bloklengte (weken, mag leeg)". Toen ik die invulde liep het voorstel toch tot 20 maart door, dus de lengte werd niet duidelijk toegepast. Er is ook een knop "Schema is afgelopen".

Waar stel je dat in? Ascend, Krachtblok, Schema aanpassen (sessies per week, extra sessies, prioriteit, onderhoud, notities). Daarnaast Instellingen met de groepen Planning, Doel en tochten en Forge. Wijzigingen gelden pas over twee weken, en dat wordt maar in de wizard duidelijk.

Hoe zit progressie? Zie bevinding 4. Samengevat: gewicht gaat omhoog als je in alle sets de top van de range haalt; het schema per set daalt (bijvoorbeeld 75, 72,5, 70, 67,5); geen golving in volume of gewicht; geen lichtere week; reageren op een slechte sessie gaat vanzelf (75 kg na de schouderweek); stap omhoog is 2,5 kg.

## Overige bevindingen, kort

- Weekdagbalk toont "M D W D V Z Z", dubbele letters (D, D en Z, Z).
- Oefeningnamen zijn Engels ("Barbell Bench Press", "Underhand Grip Cable Lat Pulldown") in een Nederlandse app.
- "1 van 4 trainingen deze week gedaan" telt de duurloop mee.
- Na heropenen toont Vandaag nog "Training starten" naast een pil met de lopende training: verwarrend.
- MacroFactor: het programma inlezen kan niet. De route `/koppelen/macrofactor` leest alleen gewicht ("Krachttrainingen in het bestand blijven liggen"); een nagemaakt Workout Log-bestand gaf "Gewicht: niet in dit bestand". Een nagemaakt gewichtsbestand werkte ("Gewicht: 82,0 kg op 30 november, 4 dagen opgeslagen"). Besluit 2026-10-25 zegt dit; de Krachtblok-wizard noemt nog "Bron: MacroFactor Workouts", en dat is tegenstrijdig.
- Bankdrukken staat maar één keer per week in het plan (Bovenlichaam A); "twee keer elk" voor boven betekent dat Bovenlichaam B andere drukoefeningen heeft, niet een tweede keer bankdrukken.
- Het gemiste item "Rustige duurloop" blijft in Vandaag staan omdat ik de duurlopen niet speelde.

## Wat ik niet kon testen

- Tot falen (de F in het rondje), Lichter en Liever niet, de ijkset en "Hoe goed kent Forge je" kwamen in twaalf weken niet in beeld. Ik heb in de code gezien dat ze bestaan (`ExerciseBlock.tsx`, `ForgeKnowsYou.tsx`, `ForgeGroup.tsx`), maar de situaties waarin ze verschijnen kwamen niet voor. Ik heb ze dus niet beoordeeld.
- RIR-chips: in een deel van de sets (ongeveer 2 tot 8 per sessie) kreeg mijn script geen chip te zien en bleef de set op plan-RIR 2. Dat beperkt wat ik over progressie met RIR kan zeggen. Oorzaak onbekend (mogelijk valt de chip weg als Forge het gewicht net bijstelt).
- Standen per machine terugdraaien of wissen, opwarmsets later of gedempt, vermoeidheid en beenindex, de weekterugblik en de Forge-instellingengroep heb ik niet doorlopen.
- Tekstgrootte kleiner dan 12 px heb ik niet systematisch gemeten; tikdoelen alleen op de schermen van Forge, Lichaam, Instellingen en Vandaag (alles 44 bij 44 of groter).
- Een echt mens, echte tijd tussen sets en een echt gevoel bij een schouder. Duurlopen zijn overgeslagen.
- Draaien van de bouwcontroles (`tsc`, `lint`, `vitest`, `build`): niet van toepassing, er is geen code gewijzigd.
