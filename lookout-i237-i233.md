# Lookout: I-237 en I-233

Telefoonbreedte 390 px, vaste klok van de standen (31 oktober 2026, trainingsdag 29 oktober), Chromium met touch en 4x vertraagde processor, nagemaakte stand `state-kracht`. Afdrukken op schaal 2 (de kit). Alleen demodata en een verzonnen plaats (Teststad).

## A: claude/i237-oefening-erbij: OK
- Knop Oefening: 86x44 px, onder de laatste oefening. Blad en alle tikdoelen: niets onder 44 px, geen tekst onder 12 px, geen horizontale overloop.
- Zoeken: bij Benen A staan bovenaan onder "Past bij deze training" de familie en de zelfde spier (zoek "squat": Front, Goblet, Hack, Pause Back, Split Squat eerst; "hamstring" en "curl": de drie hamstringcurls eerst, daarna "Andere oefeningen"). Oefeningen die al in de training zitten staan er niet in.
- Toevoegen (Lying Leg Curl): komt als laatste oefening met "Extra", set gelogd, teller loopt naar 25 sets. Na herladen en de training opnieuw openen staat de oefening en de gelogde set er nog.
- Afronden: na Gedaan en Verder komt precies één vraag "Vaker in deze training?" met Nee (169x52) en Ja (175x52). Ja: plan van volgende week bevat Lying Leg Curl. Nee: plan ongewijzigd. Geen consolefouten.
- Toetsenbord: niet echt te testen in headless. Bij een scherm van 500 px hoog (toetsenbordstand benaderd) staat het zoekveld op y=288 en blijft in beeld.

## B: claude/i233-dagweer: PROBLEEM (klein)
- Open-Meteo is gemockt (het netwerk geeft 429): een eigen antwoord in Open-Meteo-vorm per scenario, geen echte voorspelling. De fixtures uit de tests zijn niet gebruikt; de mock is nagebouwd in de scratchpad.
- Weerstrook OK op een droge dag (13 tot 15°, droog, "Jas of dikke trui."), een regendag (9 tot 15°, "11 tot 16 uur, 6 mm", "Regenjas mee.") en een vorstdag. Trainingsdag (Testloop 5 km, regen): tweede regel "Training: ..." staat er. Tik opent #/weer. Strook is 44 px hoog (80 px met trainingsregel), geen overloop, niets onder 12 px.
- Schakelaar "Weer van de dag" staat onder Weer en kleding, standaard aan; uit zetten haalt de strook van Vandaag. 
- Niet getest: "Weer in de ochtendvraag". Hij verschijnt alleen als de telefoon de ochtendmelding kan sturen; in headless staat Meldingen op "Niet mogelijk".
- PROBLEEM 1: met vorst van 7 tot 9 uur en 's avonds om 21 uur (overdag 2°) staat er "de hele dag" naast het vorstpictogram. Het stuk loopt van het eerste tot het laatste vorstuur (public/day-weather.js, spanText), dus een dag zonder vorst in het midden leest als vorst de hele dag. [Likely] komt in de winter vaak voor.
- PROBLEEM 2 (nit): "-3 tot 2°" toont het min-teken met een spleet ("- 3"). Alleen een afdruk, niet op andere letters nagegaan.
