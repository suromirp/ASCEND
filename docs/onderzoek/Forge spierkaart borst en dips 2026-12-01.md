# Forge spierkaart borst en dips (1 december 2026)

Bijlage bij `Forge diepteonderzoek plan 2026-12-01.md`, onderwerp A3 (duwen, borst en dips). Hoort bij I-240. Dit is achtergrond voor een ontwerp, geen besluit en geen medisch advies. Bij pijn in schouder, elleboog of borst: arts of fysiotherapeut.

Gebouwd op `Bronnen bij de uitleg van oefeningen` (Rodríguez-Ridao, Wurm en Ebben), `Echte vervangers bij ruilen in Forge.md` en `Calisthenics in apps en wetenschap.md` (Kikuchi en Nakazato, Kotarsky). Die bronnen zijn hier opnieuw opgezocht en geverifieerd.

Beperking van dit onderzoek: de zoekbudget van de sessie raakte op voordat alles gecontroleerd kon worden. PubMed en PMC gaven bij ophalen vaak een cookiepagina; waar dat zo was, kwamen titel, auteurs, tijdschrift, jaar en DOI uit Europe PMC en de samenvatting. Per bron staat onder `## Bronnen` wat ik echt zag. Kinesiologieboeken (Neumann, Kendall) heb ik niet kunnen inzien; de anatomische afleidingen komen uit standaardkennis van de aanhechtingen en zijn dus [Gok] tot iemand ze naslaat.

## Inleiding en algemene regels

Hoe de labels werken: [Zeker] is meerdere goede studies of een meta-analyse. [Waarschijnlijk] is één goede studie of een afleiding uit goed bewijs. [Gok] is anatomische redenering, expertmening of praktijk.

Wat er eigenlijk gemeten is, in gewone woorden:
- Gemeten groei bij de borst bestaat uit weinig studies. Chaves 2020 (8 weken, ongetrainde mannen, Smith-machine, één keer per week) is de enige die ik vond met groei per deel van de borst bij vlak tegenover schuin [B1]. Verder is er een gemeten vergelijking van push-up en bankdrukken in totale spierdikte [B9] en één korte studie zonder groei [B10].
- Bijna al het andere is EMG, dus spieractiviteit tijdens één set. Dat zegt wat de spier doet, niet hoeveel hij groeit. EMG is niet gevalideerd als voorspeller van groei [B8]. Ik gebruik EMG alleen om te zien welk deel van de spier meewerkt, nooit als bewijs voor groei.
- Voor spierlengte (waar in de beweging de spier het zwaarst werkt) is er bij de borst en de triceps in drukbewegingen geen directe groeistudie. De lengte-argumenten komen uit onderzoek naar de benen [B11], een overzicht dat het bovenlichaam bijna niet kon meenemen [B12], een overzicht met een kleine aanwijzing voor de triceps [B13] en een studie naar de lange kop van de triceps boven het hoofd [B14].

Algemene regels voor de toekenning (voorstel voor engine-regels, geen besluit):
- Borst (chest) is de drijver (1) bij elke horizontale druk, dip, fly en pers op een machine. Bij schuine banken verandert alleen het deel van de borst, niet het gewicht van de groep.
- De bovenste borst (pectoralis major, clavicularis) werkt vooral mee bij een helling van ongeveer 30 tot 45 graden; de onderste en middelste (sternocostalis) bij vlak en bij dips [B1, B5, B6, B3]. De app kent maar één groep chest, dus dit gaat in een veld voor regio, niet in een ander gewicht [Waarschijnlijk].
- Voorste schouder (front_delts) bij drukken: 0,5 bij vlak en bij 45 graden schuin, 0,25 tot 0,5 bij flys. De EMG van de voorste schouder is bij 45 en 60 graden ongeveer 33 procent van het maximum, bij vlak ongeveer 26 procent [B6]; dat is bescheiden en zegt niets over groei. 1 (drijver) is voor geen enkele borstoefening goed te onderbouwen, ook niet bij schuin [Gok]. De app geeft nu front_delts gewicht 1 bij 30 en 45 graden schuin; zie de afwijkingen hieronder.
- Triceps bij bankdrukken: 0,5. De triceps (mediale kop) is bij de bank slechts ongeveer 15 procent van het maximum, de laagste van alle gemeten spieren [B6]. In de enige studie die dat vergeleek groeide de triceps door bankdrukken alleen niet betrouwbaar, terwijl een triceps-isolatieoefening dat wel deed [B4]. 0,5 is dus eerder ruim dan krap; 0,25 is verdedigbaar [Waarschijnlijk].
- Triceps lange kop (caput longum): die kruist de schouder en groeit het meest als de arm boven het hoofd staat [B14]. Bij drukken staat de arm naast of voor het lichaam; de lange kop wordt daar niet sterk uitgerekt. Een aparte oefening met de arm boven het hoofd telt voor de lange kop meer dan een pers [Waarschijnlijk].
- Romp (core) bij push-ups: stabilisator. De app telt 0,5; stel 0,25 voor, tenzij de variant de romp echt zwaarder maakt (voeten hoog, vooruit leunen) [B19, Gok].
- Biceps rekt mee als stabilisator bij flys (EMG hoger bij fly dan bij bankdrukken [B15]); niet meetellen.
- Unilateraal of gewogen: de groep verandert niet, wel de belasting per kant.
- Schouderbelasting: dips en diepe flys geven de meeste rek aan de voorkant van de schouder; zie de dips. Het onderzoek zegt niets over pijn bij de gebruiker.

Wat dit betekent voor de uitgebreide data: de bestaande velden (primary, secondary) volstaan voor 1 en 0,5. Voor 0,25 en voor deelspier, regio en lengte zijn nieuwe velden nodig; dat is een zaak voor het ontwerp.

## Oefeningen

### bench-press (Barbell Bench Press)
- Spieren: chest 1 (vooral sternocostalis, met bijdrage van clavicularis), front_delts 0,5, triceps 0,5 (alle drie de koppen, in EMG vooral mediaal en lateraal; lange kop weinig uitgerekt).
- Regio: geen meting voor vlak apart; in Chaves groeide vlak niet méér dan schuin in het onderste deel (5e tussenribruimte, geen verschil tussen groepen) en minder dan schuin in het bovenste deel [B1]. Vlak is dus niet bewezen sterker voor een deel, wel de basis voor de sternocostalis volgens EMG [B6, B5].
- Lengte: de borst is het meest uitgerekt onderaan, bij de borst. Het zwaarste punt voor de borst ligt rond het onderste derde tot de helft van de beweging. De triceps werkt het zwaarst in de bovenste helft, dus kort tot middel. Geen groeistudie die een lengte bevestigt [Gok].
- Beweging: horizontale druk, schouder horizontaal adductie en lichte flexie, elleboog extensie; transversaal vlak; bilateraal; geen axiale belasting (lichaam ligt); stabiliteit: vrije stang op een stabiele bank, matig. Schouder: matig; de ellebogen op ongeveer 45 tot 70 graden van het lichaam is de gebruikelijke veiliger stand (praktijk, [Gok]).
- Bewijs: groei vergeleken met schuin [B1, Waarschijnlijk]; EMG per deel [B5, B6, B7 Waarschijnlijk, EMG]. Triceps door bankdrukken: [B4, Waarschijnlijk, een studie].
- Bronnen: [B1], [B4], [B5], [B6], [B7], [B8].
- Afwijking van de app: front_delts 0,5 en triceps 0,5 blijven. Voorstel om de triceps als 0,5 te houden maar eventueel 0,25 te testen. Geen harde afwijking.

### incline-bench-press (45° Incline Barbell Press)
- Spieren: chest 1 (vooral clavicularis, minder sternocostalis), front_delts 0,5, triceps 0,5.
- Regio: bovenste borst groeide meer bij een helling van 44 graden dan bij vlak (verschil 0,62 cm bij de 2e tussenribruimte), terwijl de lagere delen niet verschilden. Eén studie, 8 weken, ongetrainde mannen, Smith-machine, spierdikte bij 10 per groep [B1, Waarschijnlijk]. Acute spierzwelling na de set liet hetzelfde patroon zien (13 mannen); dat is geen groei en telt niet als bewijs [B2].
- Lengte: zoals vlak; de borst het meest uitgerekt onderaan. De clavicularis is bij schuin minder uitgerekt dan de sternocostalis bij vlak [Gok].
- Beweging: schuine horizontale druk, schouder in meer flexie, vlak schuin, bilateraal, stabiel; geen axiale belasting. Schouderbelasting: hoger dan vlak (voorste schouder werkt zwaarder) [B6].
- Bewijs: groei [B1, Waarschijnlijk]; EMG [B5, B6, B7: bovenste borst in het begin van de stuwing hoger bij 30 en 45 graden, over de hele stuwing geen verschil, B7 Waarschijnlijk]. Triceps is bij schuin lager (minder bij hellend, 58 tot 63 procent lager in competitieatleten) [B17].
- Bronnen: [B1], [B2], [B5], [B6], [B7], [B17], [B8].
- Afwijking van de app: front_delts staat nu als primary (1). Voorstel: 0,5. Reden: de voorste schouder is bij 45 graden ongeveer 33 procent van het maximum [B6], er is geen groeistudie voor de schouder bij schuin drukken en EMG voorspelt groei niet [B8]. Houdbaar alternatief: 1 laten staan omdat de EMG hoger is dan bij vlak; dat is een keuze voor de eigenaar. Triceps 0,5: eventueel 0,25 omdat de triceps bij schuin minder werkt [B17, Waarschijnlijk].

### dumbbell-bench-press (Dumbbell Bench Press)
- Spieren: chest 1, front_delts 0,5, triceps 0,5.
- Regio: geen meting voor dumbbells; als vlak bank.
- Lengte: als bankdrukken, maar met dumbbells kan de borst dieper uitgerekt worden (grotere ROM) [Gok]. Een directe groeivergelijking vond ik niet.
- Beweging: als bank; unilateraal uitvoerbaar, bilateraal in de app; meer stabiliteitseis dan stang; geen axiale belasting.
- Bewijs: anatomisch afgeleid van bankdrukken; geen directe EMG of groei bij dumbbells gevonden [Gok].
- Bronnen: als [bench-press].
- Afwijking van de app: geen.

### incline-dumbbell-press (45° Incline Dumbbell Press)
- Zoals incline-bench-press, met dumbbells. Meer stabiliteitseis en meer rek onderaan [Gok].
- Afwijking van de app: front_delts van 1 naar 0,5 (zie incline-bench-press).

### push-up (Push-Up)
- Spieren: chest 1, triceps 0,5, front_delts 0,5, core 0,25 (nu 0,5). Serratus anterior werkt mee aan het einde (niet in de app als groep).
- Regio: geen meting; wel gelijke totale spierdikte van borst en triceps als bankdrukken op ongeveer 40 procent van het maximum [B9].
- Lengte: onderaan het meest uitgerekt voor de borst; het zwaarst voor de borst en schouder in de onderste helft, voor de triceps in de bovenste [Gok].
- Beweging: horizontale druk in een plank; transversaal; bilateraal; geen axiale last, wel een romp als plank; stabiliteitseis hoger dan bank. Het deel van het lichaamsgewicht dat de handen dragen is ongeveer 64 procent (zie `Calisthenics in apps en wetenschap.md`, Wurm en Ebben) [B21, Waarschijnlijk, een studie].
- Bewijs: groei [B9, Waarschijnlijk, klein, 18 ongetrainde mannen, 8 weken]; Kotarsky zag in 4 weken geen verandering in spierdikte [B10]. EMG: [B19].
- Bronnen: [B9], [B10], [B19], [B21].
- Afwijking van de app: core 0,5 naar 0,25 [Gok].

### incline-push-up (Incline Push-Up) en incline-push-up-high (High Incline Push-Up)
- Als push-up met minder last: handen 30 cm hoog ongeveer 55 procent, 60 cm hoog ongeveer 41 procent van het lichaamsgewicht [B21]. De hoek is hier omgekeerd aan een schuine bank: handen hoog is de onderste borst, geen bovenste borst. Dat is hier een afleiding uit de lichaamshoek [Gok].
- Afwijking van de app: core 0,5 naar 0,25.

### decline-push-up (Decline Push-Up)
- Voeten hoog (30 cm ongeveer 70 procent, 60 cm ongeveer 74 procent van het lichaamsgewicht [B21]). De hoek lijkt op een schuine bank: meer voorste schouder en bovenste borst [Gok, afgeleid van de bank-EMG, B6]; zelf geen EMG gevonden.
- Spieren: chest 1, front_delts 0,5 (naar 0,5 bij hoog genoeg), triceps 0,5, core 0,25 tot 0,5 (romp heeft meer te doen).
- Afwijking van de app: core 0,5 naar 0,25 of houden; kleine kwestie [Gok].

### knee-push-up (Knee Push-Up)
- Als push-up met ongeveer 49 procent van het lichaamsgewicht [B21]. Hetzelfde patroon en dezelfde spieren; de romp werkt veel minder, dus core 0 tot 0,25 [Gok].
- Afwijking van de app: core 0,5 naar 0,25 of 0.

### diamond-push-up (Diamond Push-Up)
- Spieren: triceps 1, chest 1 (maar niet meer dan bij de gewone push-up), front_delts 0,5, core 0,25.
- Regio: geen meting.
- Lengte: onderaan is de borst minder uitgerekt dan bij een brede push-up omdat de handen onder de borst staan (kleinere horizontale adductie); de triceps en pols zijn zwaarder belast [Gok].
- Beweging: zoals push-up, smalle hand, ellebogen langs het lichaam; stabiliteitseis hoger; pols en elleboog belasten meer.
- Bewijs: smalle push-up gaf meer EMG in triceps en borst dan breed (8 jonge volwassenen, [B19]); een nieuwere studie (Intziegianni 2026) en andere vonden andere uitkomsten bij de borst. Ik zag die nieuwere studie alleen via een zoekresultaat en niet in volledige tekst; die staat bij Niet gevonden [Waarschijnlijk voor de triceps, Gok voor de borst].
- Bronnen: [B19], [B21].
- Afwijking van de app: chest 1 en triceps 1 klopt voor de triceps; chest 1 is houdbaar maar niet bewezen groter dan bij push-up; core 0,5 naar 0,25.

### archer-push-up (Archer Push-Up)
- Spieren: chest 1, triceps 0,5, front_delts 0,5, core 0,25 tot 0,5.
- Een arm doet het meeste werk, de andere steunt. Per kant ligt de last veel hoger dan bij de push-up (niet gemeten; de app zet hem terecht op de push-up) [Gok]. Het lichaam draait mee en vraagt meer van de romp; core 0,25 tot 0,5.
- Beweging: unilateraal dominant, horizontale druk, grotere stabiliteitseis.
- Afwijking van de app: core 0,5 naar 0,25 of houden.

### machine-chest-press (Pin-Loaded Machine Chest Press) en machine-chest-press-plates (Plate-Loaded Machine Chest Press)
- Spieren: chest 1, front_delts 0,5, triceps 0,5.
- Regio: geen meting.
- Lengte: afhankelijk van het toestel; bij de meeste toestellen ligt de zwaarste weerstand in het midden tot het einde van de beweging, en de rek onderaan wordt begrensd door de handgrepen [Gok].
- Beweging: horizontale druk, geleid pad, bilateraal; geen axiale last; zeer lage stabiliteitseis; schouder laag tot matig belast bij een goede instelling.
- Bewijs: ik vond geen geverifieerde EMG of groeistudie voor chest-pressmachines. Een eerder genoemde studie naar drie persvormen met verschillende stabiliteit (Saeterbakken, van den Tillaar, Fimland 2011) is door een opgebruikt zoekbudget niet gecontroleerd. De enige machineverwante bron die ik zag is Schick 2010 (Smith-machine tegen vrij gewicht, middelste schouder hoger bij vrij) [B20, EMG, Gok]. Dit is dus anatomisch afgeleid.
- Bronnen: [B20] voor de context.
- Afwijking van de app: geen. Wissel tussen pin-loaded en plate-loaded is mechanisch een gelijke vervanging [Gok].

### vertical-chest-press-plates (Plate-Loaded Vertical Chest Press)
- Het pad gaat schuin omhoog en naar voren, de handgrepen staan meestal verticaal of neutraal; dat lijkt op een schuine pers. Meer clavicularis en voorste schouder dan een horizontale machine [Gok, afgeleid van B6].
- Spieren: chest 1, front_delts 0,5, triceps 0,5.
- Afwijking van de app: geen. Voor regio: bovenste borst, [Gok].

### cable-fly (Horizontal Cable Fly)
- Spieren: chest 1, front_delts 0,5 (0,25 verdedigbaar), biceps 0 (stabilisator, niet tellen).
- Regio: geen meting. De sternocostalis werkt bij horizontale adductie op middelhoogte [Gok].
- Lengte: de kabel geeft constante spanning; het zwaarst is het in het begin tot midden, de borst is dan uitgerekt, en de piekspanning aan het einde hangt af van de kabelhoek. Een directe groeistudie die lengte bevestigt voor flys vond ik niet. Een recente studie (Dell'Avanzi 2026, 26 mannen, 10 weken) meldt gelijke borstgroei bij dumbbell-bench en dumbbell-fly; ik vond dit alleen via een nieuwsartikel zonder tijdschrift of DOI en tel het niet mee (zie Niet gevonden).
- Beweging: horizontale adductie met bijna gestrekte arm, unilateraal of bilateraal; geen axiale last; stabiliteit matig. Schouder: lange hefboom, meer rek vooraan; bij pijn voorzichtig.
- Bewijs: EMG bij dumbbell-fly: lager voor borst, voorste schouder en triceps dan bij bankdrukken (17 getrainde mannen, 6RM) [B15]; de biceps stond hoger [B15]. Voor kabel gebruik ik dit niet; geen directe bron [Gok].
- Bronnen: [B15], [B8].
- Afwijking van de app: front_delts 0,5 naar 0,25 houdbaar [Gok]; geen harde afwijking.

### dip (Dips) en weighted-dip (Dip With Added Weight)
- Spieren: chest 1 (onderste en middelste, sternocostalis, bij vooruit leunen), triceps 1 (alle drie de koppen), front_delts 0,5. App: triceps 0,5.
- Regio: geen meting voor dips.
- Lengte: de borst is onderaan sterk uitgerekt, doordat de schouder 60 tot ongeveer 90 graden in extensie komt [B16]; de zwaarste weerstand ligt onderaan en in het midden. Triceps: werkt het zwaarst in de bovenste helft. Lange kop: de schouder staat in extensie, wat de lange kop korter maakt, terwijl de elleboog buigt; per saldo geen duidelijke rek [Gok].
- Beweging: verticale duw met lichaamsgewicht (of extra gewicht), schouder extensie, elleboog extensie; sagittaal vlak; bilateraal; geen axiale last op de wervelkolom, wel een gewicht aan de riem; stabiliteitseis matig tot hoog bij ringen. Schouder: de belasting is hoog en de voorste schouder staat in diepe extensie. Bij pijn voorzichtig; zie arts of fysiotherapeut.
- Bewijs: EMG bij bank-, stang- en ringdips: borst bij de stang hoger dan bij de bank; triceps ook hoger bij stang en ring (13 ervaren mannen, vier herhalingen) [B16]. Groei bij dips: geen studie gevonden [Gok].
- Bronnen: [B16], [B8].
- Afwijking van de app: triceps 0,5 naar 1 (op een rechtopstaande dip), chest 1 blijft. Reden: de triceps doet een volledige elleboogstrekking met het hele lichaamsgewicht. Maar dat is [Gok]; de enige gemeten groei vergelijkt bankdrukken met een triceps-isolatieoefening, niet dips [B4]. De gewogen dip heeft dezelfde toekenning.

### negative-dip (Negative Dip)
- Zoals dip, alleen het zakken; de excentrische fase. Chest 1, triceps 0,5 tot 1, front_delts 0,5. Meer spierschade en spierpijn, minder herstel nodig [Gok]. De belasting op de voorste schouder is onderaan bij de laagste stand het hoogst [B16].
- Afwijking van de app: triceps 0,5 naar 1 zoals de dip, of 0,5 omdat de omhoogfase ontbreekt; houd het gelijk aan dip.

### support-hold (Parallel Bar Support Hold)
- Spieren: triceps 0,5 (nu 1), front_delts 0,25, chest 0 (nu 0,5), core 0,5 (hollow body is een vaardigheid). Ook lats en serratus werken mee als schouderdepressoren; die staan niet in de app.
- Lengte: isometrisch bovenaan, de triceps is verkort; groei is bij verkorte lengtes het minst waarschijnlijk [Gok]. De borst is nauwelijks belast omdat de schouder onder je staat.
- Beweging: statische steun, geen beweging. Schouder: de belasting is hoog door het volledige gewicht op de schouders, vooral als je schouders optrekken.
- Bewijs: anatomisch afgeleid; geen EMG gevonden [Gok].
- Afwijking van de app: nu triceps 1 en chest 0,5; voorstel triceps 0,5 en chest 0. Het is vooral een vaardigheid en voorbereiding op dips, niet een volume-oefening.

### straight-bar-dip (Straight Bar Dip)
- Spieren: triceps 1 en chest 1 zoals nu; het bar-dip gaf in EMG hogere borst- en tricepsactivatie dan de bench-dip [B16].
- Beweging: de stang ligt vlak voor het lichaam; de schouder gaat minder diep in extensie (zie [B16]: bar minder extensie dan bench), maar de pols en de onderarm zijn meer belast; een vorm met meer techniek en meer romp (core 0,5 naar 0,25) [Gok].
- Afwijking van de app: geen voor chest en triceps (hier staat triceps al op 1, wat ik voor de gewone dip ook voorstel).

### low-incline-barbell-press (Low Incline Barbell Press) en low-incline-dumbbell-press (Low Incline Dumbbell Press)
- Spieren: chest 1, front_delts 0,5, triceps 0,5. App heeft front_delts als primary (1).
- Regio: bij ongeveer 30 graden werkte de bovenste borst het hardst in EMG, met minder voorste schouder dan bij 45 en 60 graden (30 deelnemers, [B6, Waarschijnlijk]). Bij 28 graden zag Trebs hetzelfde patroon in een kleinere studie [B5]. Bij Lauver was de onderste borst bij 30 graden nog bijna net zo actief als bij vlak, en bij 45 graden duidelijk minder [B7]. Dus 30 graden is een brug: bovenste borst erbij zonder de rest te verliezen [Waarschijnlijk, EMG]. De groeistudie [B1] gebruikte 44 graden, niet 30.
- Lengte, beweging, schouder: als incline-bench-press, met minder voorste schouder.
- Bronnen: [B5], [B6], [B7], [B1].
- Afwijking van de app: front_delts van 1 naar 0,5. Dit is hier nog duidelijker dan bij 45 graden, omdat de voorste schouder bij 30 graden minder actief is dan bij 45 en 60 graden [B6].

### low-incline-dumbbell-fly (Low Incline Dumbbell Fly)
- Spieren: chest 1 (nadruk op clavicularis), front_delts 0,5 (0,25 verdedigbaar).
- Lengte: dumbbell-flys hebben het zwaarste punt onderaan, waar de borst het meest uitgerekt is (de arm hangt in lijn met de zwaartekracht, de hefboom is het langst) [Gok, mechanisch]. Direct groeibewijs voor flys op lange lengte: niet gevonden; het is mechanisch waarschijnlijk, empirisch niet bewezen.
- Beweging: horizontale adductie, bijna gestrekte arm, schuine bank; stabiliteit matig; schouderbelasting vooraan hoog bij diep zakken; pijn: stop en zie een arts of fysiotherapeut. Biceps stabiliseert [B15].
- Bewijs: EMG van de fly op vlak [B15]; schuine EMG [B6]; samen afgeleid [Gok].
- Afwijking van de app: geen (front_delts 0,5 staat al zo).

### pause-dumbbell-bench-press (Pause Dumbbell Bench Press)
- Als dumbbell-bench-press, met een pauze onderaan. Dat verwijdert de rekreflex en houdt de borst langer in de uitgerekte stand [Gok]. Geen gemeten bewijs voor pauzes bij de borst gevonden.
- Spieren: chest 1, front_delts 0,5, triceps 0,5.
- Afwijking van de app: geen.

### wide-grip-bench-press (Wide Grip Bench Press)
- Spieren: chest 1, front_delts 0,5, triceps 0,25 tot 0,5 (breed geeft minder triceps: ongeveer 10,6 procent lager dan middel bij getrainden [B18]). De borst verschilt niet tussen grepen in EMG [B17, B18].
- Lengte: grotere horizontale adductie, de borst is onderaan iets verder uitgerekt [Gok].
- Beweging: de schouder staat meer in abductie; de belasting op de schouder is hoger bij een erg brede greep [Gok].
- Bewijs: EMG [B17, B18, Waarschijnlijk dat de borst niet verschilt].
- Afwijking van de app: triceps 0,5 naar 0,25 kan, geen harde reden.

### close-grip-bench-press (Close Grip Bench Press)
- Spieren: chest 1 (nu), triceps 1 (nu), front_delts 0,5.
- Smalle greep gaf in EMG meer triceps dan breed [B18]; in een andere studie bij wedstrijdatleten geen verschil [B17]; Lehman 2005 zag smalle grepen met meer triceps in een isometrische test, die ik alleen via een samenvatting zag [Gok-Waarschijnlijk].
- De borst werkt in EMG niet minder met een smalle greep [B17, B18]. De 6RM-last was bij een smalle greep 6 tot 11 procent lager [B17], dus de borst krijgt wel iets minder last.
- Regio: geen meting.
- Beweging: elleboog meer langs het lichaam, schouder minder abductie; pols en elleboog belast. Lengte: de borst minder uitgerekt onderaan [Gok].
- Afwijking van de app: geen. Maar chest 1 en triceps 1 samen is [Gok]; bij strengere indeling chest 0,5 [Gok].

### pec-deck-fly (Pec Deck Fly)
- Spieren: chest 1, front_delts 0,5 (0,25 verdedigbaar). Biceps niet tellen.
- Lengte: afhankelijk van de cam van het toestel; het zwaarst vaak in het midden en einde; de rek onderaan wordt begrensd door de armsteunen [Gok].
- Beweging: horizontale adductie in een geleid pad; zeer lage stabiliteitseis; schouder: lage tot matige belasting bij goede instelling, hoge rek vooraan als de armen te ver achter komen.
- Bewijs: ik vond geen geverifieerde EMG van de pec deck. Via zoekresultaten bleek een thesis (Schanke, 14 mannen) en Rocha Júnior iets te melden; die zijn niet gecontroleerd (zie Niet gevonden). Het bewijs is dus afgeleid van de fly [B15] en anatomie [Gok].
- Afwijking van de app: geen.

### low-to-high-cable-fly (Low-To-High Cable Fly)
- Spieren: chest 1 (nadruk op clavicularis), front_delts 0,5 (0,25 tot 0,5).
- Regio: de kabelrichting loopt van onder naar boven over de vezelrichting van de clavicularis; geen meting [Gok].
- Lengte: constante spanning, begin met rek, einde met korte borst; het zwaarste punt hangt van de kabelhoek af [Gok].
- Beweging: schuine horizontale adductie met gestrekte arm; unilateraal of bilateraal; geen axiale last; stabiliteit matig.
- Afwijking van de app: geen.

## Bronnen

Per bron: wat ik zag.

- [B1] Chaves SFN, Rocha-Júnior VA, Encarnação IGA e.a. Effects of horizontal and incline bench press on neuromuscular adaptations in untrained young men. *Int J Exerc Sci* 2020;13(6):859-872. DOI 10.70252/FDNB1158. PMC7449336. Volledige tekst gezien (via PMC). Details: 47 mannen, 8 weken, één keer per week, Smith-machine, incline 44 graden, spierdikte bij 10 per groep gemeten. Eerder in de opdracht stond 2024; de enige studie die ik vond is uit 2020.
- [B2] Albarello JCDS, Cabral HV, Leitão BFM e.a. Non-uniform excitation of pectoralis major induced by changes in bench press inclination leads to uneven variations in the cross-sectional area measured by panoramic ultrasonography. *J Electromyogr Kinesiol* 2022. DOI 10.1016/j.jelekin.2022.102722. PMID 36334406. Alleen samenvatting (Europe PMC). Acute verandering na sets, geen groei.
- [B3] Cabral HV, de Souza LML, de Oliveira LF, Vieira TM. Non-uniform excitation of the pectoralis major muscle during flat and inclined bench press exercises. *Scand J Med Sci Sports* 2022. DOI 10.1111/sms.14082. PMID 34644424. Alleen samenvatting (Europe PMC).
- [B4] Brandão L, de Salles Painelli V, Lasevicius T e.a. Varying the order of combinations of single- and multi-joint exercises differentially affects resistance training adaptations. *J Strength Cond Res* 2020. DOI 10.1519/JSC.0000000000003550. PMID 32149887. Alleen samenvatting (Europe PMC en zoekresultaat). Het meetinstrument en de uitslag per kop van de triceps zag ik niet; de uitslag per kop wordt hier niet beweerd. Dat de triceps niet betrouwbaar groeide bij bankdrukken alleen staat in de samenvatting.
- [B5] Trebs AA, Brandenburg JP, Pitney WA. An electromyography analysis of 3 muscles surrounding the shoulder joint during the performance of a chest press exercise at several angles. *J Strength Cond Res* 2010;24(7):1925-1930. DOI 10.1519/JSC.0b013e3181ddfae7. PMID 20512064. Alleen samenvatting (Europe PMC); aantallen komen daaruit.
- [B6] Rodríguez-Ridao D, Antequera-Vique JA, Martín-Fuentes I, Muyor JM. Effect of five bench inclinations on the electromyographic activity of the pectoralis major, anterior deltoid, and triceps brachii during the bench press exercise. *Int J Environ Res Public Health* 2020;17(19):7339. DOI 10.3390/ijerph17197339. Volledige tekst gezien (MDPI-pagina, samengevat).
- [B7] Lauver JD, Cayot TE, Scheuermann BW. Influence of bench angle on upper extremity muscular activation during bench press exercise. *Eur J Sport Sci* 2016;16(3):309-316. DOI 10.1080/17461391.2015.1022605. PMID 25799093. Alleen samenvatting.
- [B8] Vigotsky AD, Halperin I, Trajano GS, Vieira TM. Longing for a longitudinal proxy: acutely measured surface EMG amplitude is not a validated predictor of muscle hypertrophy. *Sports Med* 2022;52(2):193-199. DOI 10.1007/s40279-021-01619-2. PMID 35006527. Alleen samenvatting.
- [B9] Kikuchi N, Nakazato K. Low-load bench press and push-up induce similar muscle hypertrophy and strength gain. *J Exerc Sci Fit* 2017;15:37-42. DOI 10.1016/j.jesf.2017.06.003. PMID 29541130. Samenvatting en zoekresultaat.
- [B10] Kotarsky CJ, Christensen BK, Miller JS, Hackney KJ. Effect of progressive calisthenic push-up training on muscle strength and thickness. *J Strength Cond Res* 2018;32(3):651-659. DOI 10.1519/JSC.0000000000002345. PMID 29466268. Alleen samenvatting (Europe PMC). Een derde-partij samenvatting beweerde wel groei; de primaire samenvatting niet.
- [B11] Pedrosa GF, Lima FV, Schoenfeld BJ e.a. Partial range of motion training elicits favorable improvements in muscular adaptations when carried out at long muscle lengths. *Eur J Sport Sci* 2022;22(8):1250-1260. DOI 10.1080/17461391.2021.1927199. PMID 33977835. Alleen samenvatting. Knie-extensie, 45 ongetrainde vrouwen: niet bij de borst.
- [B12] Wolf M, Androulakis-Korakakis P, Fisher J, Schoenfeld B, Steele J. Partial vs full range of motion resistance training: a systematic review and meta-analysis. *Int J Strength Cond* 2023;3(1). DOI 10.47206/ijsc.v3i1.182 (uit DOAJ). Preprint op SportRxiv, DOI 10.51224/SRXIV.198. Alleen samenvatting. Volgens de samenvatting is het bewijs voor het bovenlichaam te schaars om apart te analyseren.
- [B13] Kassiano W, Costa B, Nunes JP, Ribeiro AS, Schoenfeld BJ, Cyrino ES. Which ROMs lead to Rome? A systematic review of the effects of range of motion on muscle hypertrophy. *J Strength Cond Res* 2023;37. DOI 10.1519/JSC.0000000000004415. PMID 36662126. Alleen samenvatting.
- [B14] Maeo S, Wu Y, Huang M e.a. Triceps brachii hypertrophy is substantially greater after elbow extension training performed in the overhead versus neutral arm position. *Eur J Sport Sci* 2023;23(7). DOI 10.1080/17461391.2022.2100279. PMID 35819335. Alleen samenvatting. De titel in Europe PMC luidt anders ("A study comparing triceps brachii growth from elbow extension training with the arm overhead versus in a neutral position"); controleer de exacte titel bij gebruik. Lange kop +28,5 procent tegen +19,6 procent, MRI, 21 volwassenen, 12 weken.
- [B15] Solstad TE, Andersen V, Shaw M, Hoel EM, Vonheim A, Saeterbakken AH. A comparison of muscle activation between barbell bench press and dumbbell flyes in resistance-trained males. *J Sports Sci Med* 2020;19(4):645-651. PMID 33239937. DOI niet gezien; https://jssm.org/jssm-19-645.xml-abst. Alleen samenvatting.
- [B16] McKenzie A, Crowley-McHattan Z, Meir R, Whitting J, Volschenk W. Bench, bar, and ring dips: do kinematics and muscle activity differ? *Int J Environ Res Public Health* 2022;19(20):13211. DOI 10.3390/ijerph192013211. PMC9603242. Volledige tekst gezien (PMC-pagina, samengevat).
- [B17] Saeterbakken AH, Mo DA, Scott S, Andersen V. The effects of bench press variations in competitive athletes on muscle activity and performance. *J Hum Kinet* 2017;57:61-71. DOI 10.1515/hukin-2017-0047. PMC5504579. Volledige tekst gezien.
- [B18] Saeterbakken AH, Stien N, Pedersen H e.a. The effect of grip width on muscle strength and electromyographic activity in bench press among novice- and resistance-trained men. *Int J Environ Res Public Health* 2021;18(12):6444. DOI 10.3390/ijerph18126444. PMC8296276. Volledige tekst gezien.
- [B19] Marcolin G, Petrone N, Moro T, Battaglia G, Bianco A, Paoli A. Selective activation of shoulder, trunk, and arm muscles: a comparative analysis of different push-up variants. *J Athl Train* 2015;50(11):1126-1132. DOI 10.4085/1062-6050-50.9.09. PMID 26488636. Volledige tekst gezien (PMC4732391). Getallen staan alleen in een figuur; ik gebruik alleen de tekst.
- [B20] Schick EE, Coburn JW, Brown LE e.a. A comparison of muscle activation between a Smith machine and free weight bench press. *J Strength Cond Res* 2010;24(3):779-784. PMID 20093960. Alleen samenvatting; auteurs en DOI niet zelf gecontroleerd.
- [B21] Ebben WP, Wurm B e.a. Kinetic analysis of several variations of push-ups. *J Strength Cond Res* 2011;25(10):2891-2894. PMID 21873902. Overgenomen uit `Bronnen bij de uitleg van oefeningen, batch 3.md`; niet opnieuw opgezocht. Procenten uit `Calisthenics in apps en wetenschap.md`.

## Niet gevonden of twijfelachtig

- Chaves 2024: bestaat niet zoals genoemd. De bedoelde studie is Chaves e.a. 2020 [B1].
- Brandão 2020 zegt niets over de lange kop van de triceps apart zover ik kon zien; alleen de samenvatting is gezien [B4].
- Pedrosa 2022 gaat over de knie-extensie bij vrouwen, niet over de borst. Wolf 2023 liet het bovenlichaam weg wegens te weinig studies. Er is dus geen directe groeibewijs voor de lengtepositie bij borst, dips of flys; de lengte-bij-borst bewering is [Gok].
- Chaves 2020: kleine groep (10 per groep voor spierdikte), ongetrainden, Smith-machine, één keer per week. Of de uitkomst voor getrainden en met vrije gewichten geldt is onbekend.
- Albarello 2022 en Cabral 2022 zijn acute metingen (spieractiviteit en omvang kort na de set), geen groei; ik vond geen chronische vervolgstudie.
- Dell'Avanzi 2026 (dumbbell-bench tegen dumbbell-fly, 10 weken, 26 mannen): alleen gezien in een nieuwsartikel dat zelf geen tijdschrift of DOI noemt. Niet als bron gebruikt.
- Welsch 2005 (EMG van borst bij verschillende oefeningen) en Lehman 2005 (greepbreedte, isometrisch, PMID 16095407): alleen via latere artikelen en zoekresultaten gezien; niet geverifieerd.
- Intziegianni 2026 (diamond push-up, tijdschrift Muscles): alleen via een zoekresultaat; Nadzalan, Gouvali en Boudolos en Cogley zijn alleen via Marcolin en zoekresultaten bekend. Een verkeerde of tegenstrijdige vondst bij de borst is daarom mogelijk.
- Saeterbakken, van den Tillaar en Fimland 2011 (stabiliteit bij drie persvormen), Schwanbeck 2009 (stabiele tegenover instabiele machine): niet kunnen opzoeken (zoekbudget op). Dit is de belangrijkste lacune voor de machines.
- Kotajarvi 2004 (schouderkinematica bij dips): niet gevonden. De opmerking dat dips de voorkant van de schouder zwaar belasten komt uit [B16] (schouderextensie 62 tot 88 graden), niet uit een letselstudie.
- Pec deck-EMG (Schanke, Rocha Júnior): alleen via zoekresultaten; niet gecontroleerd.
- Neumann en Kendall: niet ingezien. Alle uitspraken over lengtepositie en spierwerking op basis van de aanhechtingen zijn [Gok].
- EMG voorspelt groei niet [B8]. Alle EMG-uitkomsten in dit document gelden als aanwijzing voor welk deel meedoet, niet voor hoeveel het groeit.
- Er is geen onderzoek gevonden dat hoort bij de gebruiker (leeftijd, ervaring, pijn); alle studies zijn bij jonge, gezonde mannen, bijna allemaal ongetraind of recreatief.

## Samenvatting in drie punten

Wat het onderzoek zegt: Bovenste borst groeit (één studie, 44 graden) meer bij schuin dan vlak; verder is bijna alles EMG. Bij 30 graden werkt de bovenste borst het hardst met minder voorste schouder dan bij 45 en 60 graden. De triceps groeit door bankdrukken alleen niet betrouwbaar. Push-ups en bankdrukken geven bij lage last gelijke groei, in één kleine studie. Dips activeren de borst en triceps meer aan de stang dan op de bank.

Wat het betekent voor de app: voorste schouder op 0,5 bij schuin drukken (nu 1 bij drie oefeningen), core op 0,25 bij push-upvarianten, triceps bij dips naar 1, support-hold van triceps 1 en chest 0,5 naar triceps 0,5 en chest 0. Voor 0,25, deelspier, regio en lengte zijn nieuwe velden nodig. Alles hier is een voorstel voor een engine-regel.

Wat nog onzeker is: groei per spierlengte bij borst, dips en flys; machines; push-upvarianten (alleen EMG); het gedrag van de lange kop van de triceps bij drukken; de hele toekenning van front_delts; en de bronnen onder Niet gevonden.
