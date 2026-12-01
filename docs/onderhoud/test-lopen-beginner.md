# Test lopen: beginner met een 5 km doel in 10 weken

Lookout, 1 december 2026 (gespeelde tijd: 1 december 2026 tot 10 februari 2027). Productiebouw uit deze checkout (`ASCEND_BASE_PATH=/ npm run build`, `vite preview`), Chromium met Playwright op 390 bij 844, touch, tijdzone Amsterdam, klok per stap vastgezet met `page.clock.install`. Alle gegevens zijn nagemaakt. Er is niets gerepareerd of aangepast in de code.

Profiel: beginner die nooit liep, begin dertig, 85 kg, drie dagen per week, 30 minuten, geen kracht. Doel 5 km op 9 februari 2027. Tempo 7:30 per km, na week 4 7:00. Lichte kniepijn na week 3, week 6 verkouden.

Eerlijk over de methode: de eerste vijf weken zijn echt door de app gedaan (onboarding, Gedaan, Hoe ging het, Niet fit, Weer beter). Latere weken liep een script elke dag door de interface met de geplande duur als standaard; ik schreef de tempo's en zwaarte zelf in. Eén dag (za 16 januari) mislukte het loggen omdat er geen Gedaan-knop stond; dat heb ik niet uitgezocht.

## Top 5

1. Stuk, gevaarlijk voor dit profiel: een beginner met een 5 km doel krijgt in week 1 Heuvelintervallen (5 keer 1 minuut hard bergop, RPE 8 tot 9, zone 4 tot 5) en een lange duurloop van 50 minuten, de dag erna. Op dag 8 staat een Testloop 5 km, in week 3 een Tempoloop van 50 minuten en Intervallen van 55 minuten in week 6. De onboarding met een doel stelt geen beginnersvraag: `StartStep` 'beginner' komt alleen bij een richting zonder doel (`src/engine/firstPlan.ts` regel 87, `direction && !hasHistory`). Dezelfde persoon die op "Fitter worden" tikt, krijgt wel een fatsoenlijke start: wandelen en dribbelen van 20, 25 en 30 minuten, geen harde training. Wie een doel kiest krijgt dat niet. Ik moest zelf al in de eerste week dingen overslaan of inkorten om het te overleven (35 min bergop op dag 3, 32 minuten van de geplande 50 gelopen met zwaarte 8).
2. Stuk, de planning spreekt zichzelf tegen na pijn: op een Heuvelsprints-loop met pijn in de knie en zwaarte 9 zegt het moment "Pijn aan je knie van 9 op 10: de komende 2 dagen niet lopen of springen op die plek". In dezelfde kaart staat "Morgen Lange duurloop" (55 minuten) met als enige advies "rustig houden". Er komt geen voorstel om te schuiven of te schrappen. Ook staat het getal "9 op 10" voor pijn eigenlijk de zwaarte van de training: er is geen aparte pijnschaal. Na lichte kniepijn (31 december, 5 op 10) bleven Heuvelsprints en afdalen (bergaf, knie) gewoon op za 2 januari staan.
3. Stuk, doel en plan lopen uit elkaar: na de eerste testloop (week 3 van het plan) gaat het plan van 25 januari door in de fase Bergcapaciteit, met een Bergtocht van 120 minuten met 11 kg rugzak, en in de raceweek een Bergtocht van 90 minuten twee dagen voor de 5 km (zo 7 februari). Het doel was 5 km, geen berg. Na de wedstrijd staat er meteen een Bergtocht van 130 minuten. Op 10 februari komt dan "Plannen zonder doel: neutrale golven" zonder een woord over dat het doel gehaald is. Het moment na de wedstrijd zegt "Gedaan zoals gepland. Zo bouw je op. Dit bouwt aan 5 kilometer. 5 kilometer is deze week." Er is geen afsluiting, en "zonder te wandelen" (het eigenlijke doel van dit profiel) kan de app nergens vastleggen of nakijken.
4. Verwarrend: de tempo's uit de eerste test zijn onbruikbaar voor een beginner. Test van 40:00 op 4,6 km geeft "Rustige loop: 10:35 tot 11:55 per km" (dat is wandeltempo, terwijl dezelfde persoon al op 7:27 rustig liep), "Tempoloop 8:55" en "Intervallen 8:35", een voorspelde 10 km in 91 minuten en VDOT 19,4. Dat staat bovenop de knop "Niet laten meetellen", maar de standaard is dat het meetelt. Na de tweede test (6,43 km in 45:00) springt alles naar "Tempoloop 7:10 tot 7:25". Een beginner die de eerste kaart gelooft, gaat te langzaam of vertrouwt de app niet meer.
5. Mooi om te houden: het herstel en de eerlijkheid. Een gemiste loop geeft "Heuvelsprints en afdalen vervalt." en "Laat los wat je miste. Dubbel doen helpt niet." Ziekmelden is vriendelijk en gaat in twee tikken, zware trainingen verdwijnen, "Ik ben weer beter" laat eerst zien wat vervalt en vraagt Akkoord, en zegt dat gemiste trainingen niet ingehaald hoeven te worden. Een te zware loop krijgt "Zwaarder dan gepland... neem dan de korte versie". Pijnplek kiezen (Knie) levert directe, rustige tekst. Dit hoort zo te blijven.

## Overige bevindingen

- Pijn Ja zonder plek: op 24 december logde ik Pijn Ja zonder een plek aan te tikken. De app kwam met "Gedaan zoals gepland. Zo bouw je op." en deed niets met de pijn. Het opslaan werd niet geweigerd en er kwam geen vraag "Waar?". Pas met plek (Knie) komt de pijntekst. De weekterugblik van 4 januari zegt dan nog "Meld het bij Lichaam, dan houdt je planning er rekening mee", terwijl dat al in het log gebeurd was.
- Na ziek: de kaart "Weer opbouwen" belooft "korter en rustiger, ongeveer de helft tot driekwart van normaal", maar de eerste training erna (do 14 januari) is de Testloop 5 km van 45 minuten, en de week erna heeft een lange duurloop van 60 minuten. Op de Week-tab staan dezelfde 45, 38 en 60 minuten als voor de ziekte.
- Neus of keel: het blad zegt "Eerst een voorstel, pas na Akkoord verandert er iets", maar het meldt direct "Ziek gemeld... Je planning hoefde niet te veranderen" met Ongedaan maken. Op za 9 januari staat bovenaan "Vandaag geen training" en onder Je dag nog steeds "Intervallen, Training, 55 min".
- Week 1 zegt na een zware heuvelloop "Morgen Lange duurloop. Je benen zijn dan fris" op beenindex 4,8, en direct daaronder "Lange duurloop rustig houden... er is geen latere plek deze week". Zaterdag en zondag liggen achter elkaar (Heuvelintervallen, dan Lange duurloop), en de Week-tab noemt het "bewust achter elkaar, op vermoeide benen".
- De onboarding vraagt niets over ervaring met lopen, tempo, tijd per training of gewicht. De drie dagen en 30 minuten van dit profiel worden niet gehonoreerd: de plannen zijn 35, 40, 50, 55 en 60 minuten. De tekst "WAT JE KOOS" noemt donderdag Testloop, maar de eerste donderdag is een Rustige duurloop.
- Meldingen verdwijnen na één keer kijken: de banner "AANGEPAST, Weekplanning bijgewerkt, De inhoud van 28 trainingen in de komende weken bijgesteld" (12 december) liet zich bij de volgende opening niet meer terugvinden. "Waarom" kon ik daardoor niet openen. 28 trainingen die inhoudelijk veranderen met alleen Ongedaan maken staat haaks op "elke inhoudelijke verandering is een voorstel met Akkoord" in CLAUDE.md. Ik kon niet zien wat er veranderde.
- De eerste keer openen duurt even: eerst "De klim wordt voorbereid…" (ongeveer 3 tot 5 seconden in de preview met vertraagde klok). Daarna Welkom.
- In Vandaag staat blijvend de kaart "Eerst nog één vraag over je knie" bij Hoe voelen je benen, ook na weken zonder pijn gemeld; ik vond niet hoe hij weggaat zonder Voel me fris te tikken.

## Meetpunten (positief)

- Console: geen fouten of waarschuwingen tijdens de hele doorloop, ook geen 404 bij de goede base path. (Een preview zonder `ASCEND_BASE_PATH=/` geeft wel 404's op alle assets, omdat de standaard `/ascend/` is: bekend, geen bevinding.)
- Tikdoelen: op elk bekeken scherm (Vandaag, Week, Hoe ging het, Niet fit, Weer beter, onboarding; de Stand-tab niet) geen zichtbare knop, link of invoer kleiner dan 44 bij 44 px.
- Tekst: geen zichtbare tekst onder 12 px.
- Geen scherm startte leeg.
- Geen gedachtestreepjes of hoofdletterknoppen opgemerkt in de teksten die ik las.

## Tijdlijn per week

Weeknummers van de app: week 1 begint maandag 30 november 2026.

Week 1 (30 nov tot 6 dec): onboarding met doel 5 km op 9 februari, 3 dagen, geen kracht. Eerste week van de app: Rustige duurloop do 3 dec (30 min), Heuvelintervallen za 5 dec (35 min), Lange duurloop zo 6 dec (50 min). Gelogd: 30 min op 7:30, 35 min zwaarte 8, 32 min van 50 op 7:27 zwaarte 8. Het advies na de heuvelloop, de lange loop "rustig houden" en "zwaarder dan gepland, neem de korte versie" is eerlijk maar komt te laat.

Week 2 (7 tot 13 dec): Testloop 5 km do 10 dec. Gelogd 40:00 op 4,6 km, RPE 9, Slechter. Resultaat VDOT 19,4 en onbruikbare tempo's (bevinding 4). Heuvelsprints za 12 dec bewust gemist: maandag "vervalt, laat los wat je miste, dubbel doen helpt niet". Lange duurloop zo 13 dec 35 van 50 minuten, 7:18. 

Week 3 (14 tot 20 dec): Tempoloop 50 min do 17 dec, Duurloop met versnellingen 35 min, Lange duurloop 50 min, allemaal 7:30. Het plan nam aan dat een beginner in week 3 van zijn loopleven 50 minuten Tempoloop doet.

Week 4 (21 tot 27 dec): kniepijn begint. Voorstel "Rustweek overslaan?" op 21 dec (de rustweek zelf is nuttig). Pijn Ja zonder plek op 24 dec: geen gevolg. Kerstdag overgeslagen. 26 en 27 dec gelopen. Weekterugblik: "Alles gedaan wat gepland stond. Zo bouw je op." ondanks de pijn.

Week 5 (28 dec tot 3 jan): 28 dec voorstel "Extra training: Duurloop met versnellingen" op een week die ook al zware benen heeft. Pijn Knie 5 op 10 op 31 dec: "trainen mag, de komende 2 weken blijft de opbouw op die plek gelijk". Za 2 jan bewust te snel: 38 min op 5:30 per km, zwaarte 9, Slechter, Knie. Antwoord: "komende 2 dagen niet lopen of springen", en toch morgen Lange duurloop 55 min. Gelopen zo 3 jan op 7:00 (de eerste keer 7:00), zwaarte 6. Mijn tester-oordeel: de app zag het gevaar, maar liet de planning staan.

Week 6 (4 tot 10 jan): verkouden. Di 5 jan Niet fit, Neus of keel. Zware trainingen weg, rustig bewegen mag. Intervallen en Lange duurloop komen niet terug als te doen. Niets gelopen.

Week 7 (11 tot 17 jan): zo 11 jan "Ik ben weer beter", Akkoord: voorstel laat zien wat vervalt, daarna "Weer opbouwen". Do 14 jan Testloop 45 min op 7:00, 6,43 km, VDOT 26, zwaarte 8: tempo's nu geloofwaardig (Tempoloop 7:10 tot 7:25). Za 16 jan niet gelogd (zie methode). Zo 17 jan Lange duurloop 60 min.

Week 8 (18 tot 24 jan): week 4 van Opbouw, rustig. Rustige duurloop 30, Intervallen 45 (zwaarte 4, "Lichter dan gepland, kan een teken zijn dat je sterker wordt"), Lange duurloop 50.

Week 9 (25 tot 31 jan): fase Bergcapaciteit. Tempoloop 40, Duurloop met versnellingen 35, Bergtocht 120 min met 11 kg rugzak.

Week 10 (1 tot 7 feb): Tempoloop 45, Duurloop met versnellingen 25, Bergtocht 90 min met 11 kg, twee dagen voor de race. Bevindingen 3.

Racedag di 9 feb: Wedstrijd 5 km, gelogd 35 min op 7:00, RPE 8. Moment erna: geen afsluiting van het doel (bevinding 3). Wo 10 feb: "Plannen zonder doel: neutrale golven".

## Wat ik niet kon testen

- Of de eerste kaart bij een beginner zonder doel (direct "Fitter worden", "Ja, ik begin weer") in de weken erna goed doorloopt. Ik zag alleen de eerste week; het ziet er goed uit (20 tot 30 minuten wandelen en dribbelen).
- Echt horloge, Garmin of intervals.icu, pushmeldingen en de Android-app. Hartslag en cadans heb ik niet ingevuld.
- Ongedaan maken, Liever niet en Waarom van de plan-voorstellen, behalve één keer Weer beter.
- Het Logboek, Stand en Ascend-tab in detail, en export en import.
- De 48-uursregel onder druk: ik zag alleen "zware benen" en dat Heuvelsprints en Lange duurloop achter elkaar liggen. Of de regel alleen voor echt zware beendagen geldt, heb ik niet in de code nagelezen.
- 360 en 412 px, vertraagde processor: alleen 390 bij 844.
- Het drie dagen per week en 30 minuten van het profiel in een tweede onboarding (met "Rustig aan"): niet gespeeld.
- Een volledige week ziek met koorts (alleen Neus of keel).
- De dagen waarop ik het werk door een script liet doen: ik las per dag alleen de eerste regels van Vandaag en het moment na Gedaan, niet elk scherm.
