# Echte lus bij Rondje

Ontwerpvoorstel van 1 december 2026. Onderzoek en metingen: `docs/onderzoek/Echte lus bij Rondje.md`. Besluitvoorstel: `docs/beslissingen/2026-12-01-echte-lus.md`. Er is nog niets gebouwd.

## Wat de eigenaar vroeg

Een Rondje is een echt rondje, zonder heen en weer. De lengte mag daarvoor iets meer of minder zijn, met een korte melding als het te lang of te kort uitvalt. Meestal is er wel een optie om gewoon te lopen. En minder tekst: een cijfer of een pictogram boven een blok tekst.

## De regel

**Vorm gaat voor lengte.** Een Rondje heet schoon als het aan twee getallen voldoet:

- **Nul takken.** `routeGeometry.ts#deadEnds` op de lijn die getoond wordt, met de drempel omlaag van 80 naar 30 m (`SPUR_MIN_M`). Een stompje van 30 m zie je op de kaart en voel je onderweg.
- **Hooguit 10 procent dubbel.** `repeatedShare` buiten de aanloop (`approachLength`): het stuk van de deur naar de lus telt niet mee, want dat is op veel plekken de enige weg.

Uitzondering: een punt dat je zelf koos met Via een punt. Daar mag een tak naartoe, dat is jouw keuze.

Een schone lus wint altijd van een lus die niet schoon is, hoe goed die laatste ook op lengte ligt. Pas tussen twee schone lussen telt de lengte.

## De lengte

- **Binnen 10 procent, korter of langer: geen melding.** Het getal van de lus zegt genoeg.
- **Tussen 10 en 25 procent:** de lus wordt getoond met het verschil als getal in amber naast de afstand: "+0,8 km" of "−0,6 km". Geen zin.
- **Meer dan 25 procent ernaast:** niet als Rondje aanbieden; zie Geen schone lus.

De instelling voor de ruimte naar boven (`RUN_OVER_VALUES`, nu 3, 8 en 12 procent, I-232) blijft bestaan en geldt voor Heen en weer en Vlak. Voor Rondje komt er een eigen keuze bij, zie Instelbaar.

De trainingsbelasting rekent met de lengte van de lus die je loopt, niet met de gevraagde. Dat is nu al zo.

## Hoe de lus gemaakt wordt

In `engine/`, deterministisch: dezelfde plek, afstand en kaart geven dezelfde lus.

1. **De cirkel is de ruggengraat.** Drie punten op een cirkel door het startpunt. De omtrek is de gevraagde afstand gedeeld door de omwegfactor (`DETOUR`). Dat geldt met en zonder kaart.
2. **De kaart trekt, hij bepaalt niet.** Is er een kaart, dan schuift elk cirkelpunt naar het dichtstbijzijnde pad of de dichtstbijzijnde helling binnen 0,35 keer de straal. Een doorgaand pad gaat voor een doodlopend. Is er niets, dan blijft het punt staan.
3. **De router zet punten recht.** BRouter krijgt `profile:correctMisplacedViaPoints=1`. Valhalla kent dat niet; daar doet stap 4 het werk.
4. **Altijd snoeien.** `withoutDeadEnds` op het antwoord, vanaf 30 m. De getoonde lijn, de afstand en het stijgen komen van de gesnoeide lijn.
5. **Nooit een punt laten vallen om een tak.** `viaAtDeadEnd` als reden om een punt te schrappen verdwijnt. Te kort of te lang na het snoeien: de straal schalen met gevraagd gedeeld door gekregen en opnieuw vragen.
6. **Drie richtingen.** De volgorde is vast: de richting met de meeste paden op de kaart eerst, zonder kaart 0, dan 120, dan 240 graden. Een aanroep per richting, hooguit drie in totaal, zoals nu.
7. **Stoppen bij de eerste die goed is.** Schoon en binnen 10 procent: klaar. Anders de volgende aanroep: bijsturen als de lus schoon is maar de lengte niet klopt, een andere richting als hij niet schoon is.
8. **Kiezen.** Van alle pogingen: eerst schoon, dan het kleinste verschil in lengte, dan het minste dubbel, dan de eerste richting in de volgorde. Dat laatste maakt de keuze vast.

In de meting gaf dit 16 van de 16 schone lussen en 15 van de 16 binnen 10 procent, met gemiddeld 1,7 aanroepen. Nu zijn dat 8 van de 16 schoon.

## Geen schone lus

Het komt voor: een dijk met één weg, een dal, een schiereiland.

- **Er is een schone lus, maar hij ligt 10 tot 25 procent naast de afstand:** tonen, met het getal in amber.
- **Er is alleen een lus met dubbel stuk:** tonen, met het aandeel als getal in amber: "18% dubbel". Daaronder twee knoppen: Heen en weer (dezelfde afstand over één pad, eerlijk benoemd) en Andere lus.
- **Er is niets binnen 25 procent:** Heen en weer wordt het voorstel, met één regel: "Hier ligt geen rondje van 10 km." Dat is een voorstel met een knop, geen stille wissel.

Nooit: een lus die als Rondje wordt getoond en voor de helft heen en terug is.

De rij Zonder heen en terug in het blad Andere lus (besluit 22 november) vervalt, want het is de standaard geworden. De andere rijen blijven.

## Trage kaart

De kaart van de omgeving mag de lus nooit ophouden en nooit slechter maken.

- Is de kaart er niet binnen de tijdsgrens (`TERRAIN_STEP_LIMIT_MS`), dan komt de lus meteen uit de kale cirkel. De meting laat zien dat die lus net zo schoon is.
- De lange oranje zin ("De kaart was er niet binnen N seconden en wordt nog opgehaald.") verdwijnt uit de kaart. In plaats daarvan: een klein kaartpictogram met een streep erdoor naast de afstand, in ijsblauw (status, geen waarschuwing), met het label "Zonder kaart" voor schermlezers.
- Tik je erop, dan staat de uitleg in het blad Route: wat er ontbreekt (hellingen en paden bij de keuze) en de knop Opnieuw.
- Komt de kaart later binnen, dan verandert de lus niet vanzelf. Opnieuw is jouw keuze.

Amber blijft voor wat aandacht vraagt: het verschil in lengte en het aandeel dubbel. Hooguit één amber getal tegelijk; dubbel gaat voor.

## Minder tekst op de kaart

- De afhaakregel ("Onderweg kun je hier afhaken: X km hemelsbreed terug.") wordt op de kaart een pictogram met het getal: "↩ 1,2 km". De zin verhuist naar het blad Route.
- De ouderdom van de kaart (`mapAgeLine`) staat alleen in het blad Route.
- Op de kaart staat dan: afstand, stijgen, hooguit één amber getal, hooguit één pictogram.

Niets kleiner dan 12 px; een pictogram dat iets doet heeft een tikdoel van 44 bij 44 px.

## Instelbaar

Volgens de vaste regel: elke keuze instelbaar, het advies als standaard, één zin uitleg. In `settingsDefs`, groep routes.

- **Ruimte in de lengte van een Rondje:** 5, 10 (advies) of 15 procent. "Zoveel mag een rondje korter of langer zijn voordat het verschil erbij staat."
- **Dubbel lopen in een Rondje:** 5, 10 (advies) of 20 procent. "Zoveel van een rondje mag over hetzelfde stuk gaan."

De drempel van 30 m voor een stompje en de grens van 25 procent zijn geen instelling: dat zijn meetregels, geen smaak.

## Bouwstappen

Elke stap is klein genoeg voor één bouwer en laat de app heel. Stap 1 tot 4 zijn engine: Warden en Lookout. Stap 5 en 6 zijn UI: Lookout, en Pathfinder kijkt mee bij stap 5 omdat er een knop bij komt.

1. **Maat en snoeien.** `routeGeometry.ts`: `isCleanLoop(points, opts)` (nul takken vanaf 30 m, dubbel buiten de aanloop onder de drempel) en `SPUR_MIN_M` naar 30. In `proposeAdventure` altijd `withoutDeadEnds` op het antwoord. Nog geen andere keuze van punten. Test: bestaande lussen in de tests hebben daarna nul takken; lengte en stijgen komen van de gesnoeide lijn.
2. **Router zet recht.** `integrations/brouter.ts`: `profile:correctMisplacedViaPoints=1` in de aanvraag. Test op de opgebouwde url. Valhalla blijft ongemoeid.
3. **Cirkel als ruggengraat, drie richtingen, geen punt laten vallen.** `routePlanner.ts`: de nieuwe volgorde van pogingen uit Hoe de lus gemaakt wordt, punt 1 en 5 tot 8. `viaAtDeadEnd` en `dropped` als reparatie eruit. `better()` wordt: schoon, lengte, dubbel, richting. Test met een nagemaakte router (zie Testgevallen).
4. **De kaart trekt.** Cirkelpunten schuiven naar pad of helling binnen 0,35 keer de straal. Test: met kaart nooit meer takken dan zonder kaart op dezelfde nagemaakte router.
5. **Lengteband en geen schone lus.** Band van 10 procent voor Rondje, het amber getal (verschil of dubbel), het voorstel Heen en weer als er niets is, de twee instellingen, de rij Zonder heen en terug weg uit Andere lus.
6. **Trage kaart en minder tekst.** Pictogram Zonder kaart, afhaakgetal, de zinnen naar het blad Route.

Stap 1 en 2 samen halen in de meting de takken al van 8 naar 2 van de 16 en kunnen los naar main. Stap 3 lost de te korte lus op.

## Testgevallen

Zonder netwerk: een nagemaakte router in de test die op een klein verzonnen wegennet antwoordt. De plekken zijn verzonnen roosters, geen echte coördinaten.

- **Rooster zonder doodlopende wegen, 5,5 km:** eerste aanroep schoon en binnen 10 procent; één aanroep.
- **Rooster met een doodlopend pad bij een cirkelpunt:** het antwoord heeft een tak van 200 m; na het snoeien nul takken; er is geen punt geschrapt; de lus heeft nog drie tussenpunten.
- **Stompje van 40 m:** telt als tak en wordt gesnoeid. **Stompje van 20 m:** blijft.
- **Barrière in het noorden (water):** de eerste richting geeft meer dan 10 procent dubbel; de tweede richting is schoon en wint, ook als de eerste dichter bij de afstand lag.
- **Te kort na het snoeien (min 14 procent):** tweede aanroep met een grotere straal; uitkomst binnen 10 procent.
- **Schoon maar 18 procent te lang, niets beters:** getoond met "+1,0 km" bij 5,5 km; geen zin.
- **Eén weg (dijk):** geen schone lus; het voorstel is Heen en weer met de ene regel; er staat nooit een Rondje met meer dan de helft dubbel.
- **Via een punt aan een doodlopend pad:** de tak naar dat punt blijft en telt niet als fout.
- **Kaart te laat:** lus uit de kale cirkel binnen de tijdsgrens; vlag Zonder kaart gezet; geen lange zin in het model van de kaart.
- **Vastheid:** tweemaal dezelfde invoer geeft dezelfde punten en dezelfde keuze.
- **Nooit meer dan drie aanroepen**, in elk geval hierboven.
- **Valhalla als router:** zelfde uitkomst op het punt van takken, door het snoeien alleen.

Daarnaast eenmalig met de hand, niet in de tests: de zestien gevallen uit het onderzoek opnieuw tegen de echte router, voor en na.

## Open keuzes

Zie **Vraag aan u** in het besluitvoorstel. Zonder antwoord geldt het advies dat hierboven staat.
