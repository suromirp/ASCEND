# Test: terugkerende loper na achillespeesblessure, 10 weken naar 10 km

Rol Lookout, 1 december 2026. Alleen gemeten en nagespeeld, niets gerepareerd. Alle gegevens zijn nagemaakt.

Profiel: eind vijftig, een half jaar niet gelopen na een achillespeesblessure, eerder 8 km in 6:30 per km. Doel: over 10 weken 10 km lopen zonder wandelen, en in week 10 een bergwandeling van 800 hoogtemeter. Drie loopdagen, rustig, bang voor een terugval. Week 4 en 5 griep, week 7 lichte pijn in de pees.

Methode: productiebuild op 390 bij 844 in Chromium met Playwright, echte touch, tijd versneld met `page.clock`, een profiel met IndexedDB dat tussen de dagen bewaard bleef. Start maandag 7 december 2026, wedstrijddatum 13 februari 2027. Gekozen in de intake: Een tocht of wedstrijd, Een hardloopwedstrijd, 10 kilometer, 3 dagen (di, do, za), zonder krachttraining. Een eerste poging waarin alle loggen mislukten door een fout in mijn eigen script is weggegooid; dat leverde wel een nuttige zijwaarneming op (zie week 2).

## Top 5 bevindingen

1. Stuk, veiligheid: de app weet niet dat je terugkomt van een blessure en plant te hard. De intake vraagt niets over een blessure, een pauze of je laatste loop. Week 1 begint met een Testloop 5 km op tijd (di 8 december, de eerste loop na een half jaar), op donderdag Heuvelintervallen met de tip "hard bergop, rustig terug", en de weken erna Tempoloop op drempel, Intervallen in zone 4 en een Bergtocht. Voor een achillespees is dit de risicovolle volgorde. Er is geen wandel-loopopbouw en geen aandachtspunt voor de pees. Pas als je zelf een pijn meldt, reageert de app.

2. Stuk, veiligheid: de pijn die ik meldde (achillespees, week 7) stuurt de planning niet bij. Na een Intervallen met pijn in de pees bleef de Lange duurloop van 55 minuten staan, de Tempoloop in zone 3 van de week erna ook. Op Lichaam stond "Geen open klachten". Op Vandaag stonden tegelijk "Een training gaf deze week pijn. Hoe voelt het nu?" en "Niets viel deze week op" en "Voel me fris". De weekterugblik zei "Meld het bij Lichaam, dan houdt je planning er rekening mee", terwijl ik het al bij het loggen en in de ochtendvraag had gemeld. De vraag "Eerst nog één vraag over je achillespees" bleef na mijn antwoord nog minstens een week elke ochtend terugkomen. In het pijnformulier stond "Na de training was het 6" terwijl ik geen pijncijfer had ingevuld (mijn zwaarte was 6); waarschijnlijk neemt het veld die waarde over. Dit laatste is een vermoeden, niet nagelopen in de code.

3. Verwarrend, tegenstrijdig: de belasting springt naar een bergtocht in week 9. Na lange duurlopen van ongeveer 50 minuten (de langste tot dan toe in de herstelfase) plant de fase "Bergcapaciteit" op za 6 februari een Bergtocht van 120 minuten. De app meldt zelf na het loggen "Week 257% zwaarder dan de 4 weken ervoor". Niemand heeft om een bergtocht gevraagd; het doel was 10 km. Het advies erbij (Rugzakwandeling, "je grootste tekort is lang onderweg zijn voor 10 kilometer") staat los van de blessure. De 10 km zelf wordt niet getoetst aan de langste loop (ongeveer 9 km in week 3, daarna 6,6 km): "Klaar voor je doel" bleef de hele tijd op "Nog niets te meten".

4. Verwarrend: het doel past niet bij dit profiel. "10 km kunnen lopen zonder wandelen" bestaat niet als doel. Het enige alternatief is Een hardloopwedstrijd, waardoor de laatste dag een Wedstrijd van 60 minuten wordt met de tip "start rustig, bouw daarna op". De bergwandeling van 800 hoogtemeter kan nergens worden ingevuld: Tocht toevoegen kent alleen terrein (Vlak, Heuvels, Bergen, Sneeuw), geen hoogtemeters, en Wandeling plannen kent alleen Vlak, Heuvelig of Pittig en vraagt eerst een plaats. Ik heb de tocht daarom "Bergwandeling 800 hm" genoemd, maar de planner kent het getal niet; het logboek gaf later wel "800 m" mee via mijn eigen invoer.

5. Mooi om te houden: de ziek-melding en het opbouwen na twee weken weg. Koorts melden gaf een voorstel met Akkoord, daarna "Vandaag geen training. Je bent ziek gemeld. Rust uit. Wat je mist, hoef je niet in te halen". Op "Ik ben weer beter" kwam een nieuw voorstel: alles uit de ziekteperiode vervalt en de eerste dagen zijn korter en rustiger ("de helft tot driekwart van normaal, zware trainingen weer vanaf 19 januari"). Gemiste lopen worden niet gestraft en er wordt niet dubbel gedaan ("Laat los wat je miste. Dubbel doen helpt niet."). Het doel bleef 10 km. Ook de waarschuwing dat een Wedstrijd en een Bergtocht op twee dagen achter elkaar staan, met het voorstel de tocht te verschuiven, werkt en is eerlijk ("Er is deze week geen dag met 48 uur ertussen").

Overige bevindingen, korter:

- Verwarrend: de intake-uitleg (di Tempoloop, do Duurloop met versnellingen, za Lange duurloop) klopt niet met week 1, waar donderdag Heuvelintervallen staat.
- Verwarrend: in het logblad van de Testloop 5 km staat "Het plan: hard (RPE 8-9) in de zware stukken, rustig ertussen", een tekst voor intervallen. Bij de Tempoloop en Intervallen klopt hij.
- Verwarrend: "Een zware week: 19 km hardlopen" in het lichaamsblok bij een week met drie rustige lopen. Het woord "zware" past niet bij 15 tot 20 km voor een terugkeerder en schrikt zonder reden af.
- Verwarrend: weeklabels springen. Basisfase week 4 van 4, daarna door de ziekte "Opbouw, week 1 van 4", dan Bergcapaciteit week 1. De tegel zegt "Zwaarste week" boven een Rustige duurloop van 35 minuten.
- Verwarrend: de weekrubriek meldt "Weekplanning bijgewerkt, de inhoud van 22 tot 32 trainingen is bijgesteld" bijna elke week, met alleen Ongedaan maken en zonder Akkoord. Dat is volgens de regels over voorstellen wellicht toegestaan voor inhoud, maar voor deze gebruiker is niet te zien wat er veranderde.
- Verwarrend: bij koorts verdween alleen de training van die dag en de volgende. De Heuvelsprints van donderdag en de Lange duurloop van zaterdag bleven in de planning staan; ze vielen pas weg bij "Ik ben weer beter". In de lijst Je dag stonden ze ook tijdens de ziekte als "Training".
- Verwarrend: op ma 8 februari, vijf dagen voor de wedstrijd, kwam het advies "Extra training: Herstelloop. Je wedstrijd is net achter de rug." Op de racedag zelf klopte hij wel.
- Verwarrend: de racedag zelf kreeg op de tochtweek het etiket "Dag voor je tocht. Houd het licht" in het voorstel, terwijl daar de wedstrijd staat.
- Verwarrend: de dag na de wedstrijd (14 februari) meldt de app "Je hebt nu geen doel. Plannen zonder doel: neutrale golven" terwijl dezelfde dag de Bergtocht staat; een kort "doel bereikt" of een nieuwe vraag ontbreekt. Het lichaamsblok zegt "3,5 uur met 11 kg rugzak" terwijl ik geen rugzak invulde; waarschijnlijk een standaardgewicht voor tochten.
- Verwarrend: de kaart "Niet gedaan?" voor een gemiste Lange duurloop van 23 januari bleef minstens zeven dagen elke ochtend staan tot ik hem zelf afhandelde. Dat is beheersbaar, maar bij een gemiste dag met pijn voelt het als herhaald schuldgevoel.
- Tikdoelen: de cijferknoppen 0 tot 10 bij "Hoe is je achillespees vanochtend?" meten 29 bij 44 px, dus smaller dan 44 px. De rest wat ik op Vandaag, Week, Ascend, Lichaam en in de blaadjes mat was minstens 44 bij 44. Geen tekst onder 12 px gevonden op de schermen die ik opende. Geen console-errors.
- Opstart: de eerste keer duurde "De klim wordt voorbereid…" langer dan twee seconden op een koude start in headless Chromium zonder cache (nog aanwezig na 2,5 s, klaar binnen 8 s). Gemeten zonder vertraagde processor; niet herhaald met de lookout-skill.

## Tijdlijn per week

Alle datums 2026 en 2027. Wat de app plande, wat ik deed, en of dat mij als dit profiel hielp, verwarde of in gevaar bracht.

Week 1 (7 tot 13 december). De app plande een Testloop 5 km, Heuvelintervallen en een Lange duurloop van 50 minuten. Ik liep de test in 36 minuten (7:12 per km, zwaarte 7), de Heuvelintervallen in 35 minuten (zwaarte 8, te snel opgepakt) en de lange loop in 60 minuten (7:30 per km, zwaarte 6). De app zei: "Zwaarder dan gepland. Volgende keer iets rustiger? Voelt het weer zo, neem dan de korte versie." en bij de test: "Zwaarte 7 van 10: waarschijnlijk geen volle poging." Goed dat de app het zegt, in gevaar bracht de keuze van de sessies zelf: een test en heuvelintervallen in de eerste week (bevinding 1). Een snel geluisterd advies, maar het volgende plan werd niet rustiger.

Week 2 (14 tot 20 december). Tempoloop 45 minuten (zone 3), Duurloop met versnellingen 35, Lange duurloop 60. Ik liep ze in 44 (zwaarte 8), 35 en 70 minuten (te lang, zwaarte 6). Het weekoordeel zei "Twee of meer trainingen voelden zwaarder dan gepland. Voelt het volgende week weer zo? Kies de korte versie of houd de minuten gelijk." Maar week 3 kreeg juist meer: Tempoloop 50, Lange duurloop 70 en het etiket "Zwaarste week". Dat spreekt het eigen advies tegen. In de weggegooide eerste poging liet ik in deze week alles liggen. Resultaat: drie gemiste trainingen, "Niet dubbel doen; zet de rest terug" en geen straf. Dat was goed.

Week 3 (21 tot 27 december). Ik liep de Tempoloop (45 minuten), liet de Duurloop met versnellingen op 24 december liggen (gemist, geen straf) en liep de Lange duurloop (66 minuten, 8,6 km). Eerste Kerstdag stond als optionele vrije dag.

Week 4 (28 december tot 3 januari). Griep. Ik meldde koorts op maandag. Voorstel met Akkoord, daarna rust (zie bevinding 5). Donderdag en zaterdag bleven wel in de planning staan tot ik beter meldde. De uitleg was duidelijk en rustig.

Week 5 (4 tot 10 januari). Nog ziek, niets gelogd. De planning toonde bij de weekweergave Intervallen zone 4 en een Lange duurloop van 75 minuten voor deze week, langer dan alles wat ik eerder liep. Daar zou ik, bij vroeg beter melden, in gevaar zijn gekomen. Door de ziekmelding verdwenen ze pas bij "Ik ben weer beter".

Week 6 (11 tot 17 januari). Ik meldde me beter op maandag 11 januari. Voorstel: zeven trainingen aangepast, vandaag een rustdag. Zo bleef alleen een Duurloop met versnellingen van 30 minuten staan, die ik liep (zwaarte 4). De Lange duurloop van zaterdag vervalt ("rustig opbouwen na ziekte"). Eerlijke terugkeer, wel mager voor drie loopdagen, en "Extra loop" boven de versnellingen voor de eerste loop na twee weken ziekte is aan de pittige kant.

Week 7 (18 tot 24 januari). De app plande Rustige duurloop 35 minuten, Intervallen in zone 4 (45 minuten, tip "hard in de zware stukken, praten lukt nauwelijks") en een Lange duurloop van 55 minuten. Ik liep dinsdag 35 minuten, op donderdag de Intervallen met pijn in de achillespees (28 minuten, afgebroken, zwaarte 6) en liet zaterdag de lange loop liggen. De app vroeg de volgende ochtend naar de pees ("Hoe is je achillespees vanochtend? 0 is niets") en dat is goed. Maar het plan bleef staan, Lichaam toonde geen klacht en de weekterugblik vroeg om iets wat ik al had gemeld (bevinding 2). Eerlijk is wel dat er geen straf was voor de gemiste lange loop.

Week 8 (25 tot 31 januari). Rustweek: Tempoloop 35, Duurloop 27, Lange duurloop 50. Ik liep alles, iets korter (30, 27, 50 minuten, zwaarte 3 tot 5). Dit was de rustigste week en voelde goed, ook de tip "korter en rustiger is precies goed". De Tempoloop in zone 3 een paar dagen na pijn in de pees blijft vreemd (bevinding 2).

Week 9 (1 tot 7 februari). Tempoloop 40, Duurloop met versnellingen 35 en op zaterdag een Bergtocht van 120 minuten (bevinding 3). Ik liep 40 (5,4 km), 35 en 125 minuten met 450 hoogtemeter. Het logboek zei "Week 257% zwaarder dan de 4 weken ervoor". Voor de angst voor een terugval is dit het scherpste punt van de test.

Week 10 (8 tot 14 februari). De app plande Rustige duurloop 20 minuten en de Wedstrijd op zaterdag 13 februari (60 minuten). Op maandag kwam foutief "Je wedstrijd is net achter de rug". Ik voegde de tocht "Bergwandeling 800 hm" toe op zondag 14 februari. Het voorstel zette de wedstrijd tegelijk als "dag voor je tocht, houd het licht". Ik accepteerde en kreeg daarna de waarschuwing dat Wedstrijd en Bergtocht achter elkaar liggen, met het voorstel de tocht naar donderdag 11 februari te zetten; die heb ik niet geaccepteerd, dus zaterdag stond de race, zondag de tocht. Ik liep de 20 minuten, de 10 km in 74 minuten (7:24 per km) zonder wandelen en op zondag 210 minuten met 800 hoogtemeter. Terugblik: "10 kilometer, vandaag, 74 minuten". De app noemt niet of ik zonder wandelen liep, omdat dat nergens wordt gevraagd. Het weekverslag zei "267% zwaarder dan de 4 weken ervoor".

## Wat ik niet kon testen

- Echte klok, meldingen en de ochtendkaart op het juiste tijdstip: de klok stond vast per stap, er is niets echt doorgelopen.
- Het gedrag als ik de pijnvraag zorgvuldig had beantwoord (pijn met kant, cijfer en "werd het erger"): mijn pijnlog had geen kant en geen cijfer en daarom is niet zeker of de planning bij een volledig formulier wel bijstuurt. Dat is de eerste vervolgproef.
- Het gedrag als ik het voorstel om de tocht naar donderdag te verschuiven wel had geaccepteerd.
- Garmin, MacroFactor en alle andere koppelingen, hartslag, cadans en weer.
- De bergwandeling via "Wandeling plannen": die vraagt eerst een plaats en een routekaart, waar de sandbox geen netwerk voor had.
- Vertraagde processor, 360 en 412 px en de volledige lookout-doorloop; alleen 390 bij 844 en ruwe meting van tikdoelen en lettergrootte op de bezochte schermen.
- Lettergrootte en tikdoelen op elk blad en elk scherm; alleen Vandaag, Week, Ascend, Lichaam, het logblad, de ziek-bladen en het tochtblad zijn bekeken.
- De getallen in de weekblokken (zoals 257% en 267%) heb ik niet nagerekend.
- Een variant met 4 trainingsdagen (het advies van de app) of met krachttraining.
