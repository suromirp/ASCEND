# Rondje: een lus binnen de band gaat voor een schonere lus erbuiten

Datum: 2026-12-02
Status: aangenomen (eigenaar, I-266)

## Besluit

Bij Rondje kiest de planner (`routePlanner.ts#betterLoop`) in deze volgorde: eerst een echte lus (schoon, of zonder tak en hooguit 25 procent dubbel, `LOOP_HALF`), dan binnen de lengteband, dan schoon, dan het kleinste verschil, dan het minste dubbel. Een lus binnen de band met 12 procent dubbel gaat dus voor een schone lus op +24 procent; het aandeel dubbel staat dan als getal in amber. Heen en terug (meer dan een kwart dubbel) is geen echte lus: ligt alleen die binnen de band, dan blijft de schone lus erbuiten staan. Er is één band (`loopBandOf`, 10 procent), geen tweede grens naast I-232.

De witte ring halverwege de lus is het afhaakpunt (`bailPoint`). In de Briefing staat naast de afstand dezelfde ring met "1,2 km" hemelsbreed terug, in plaats van het pijltje; geen extra tekst.

## Reden

Een Rondje toonde +1,3 km in amber (6,8 km bij ongeveer 5,5): de keuze zette schoon boven de band, dus een schone lus ver buiten de band won van een echte lus erbinnen. De band stuurde de keuze niet.

## Alternatieven

- Niets veranderen: amber klopte alleen als er binnen de band geen echte lus lag; dat was hier niet zo.
- Een tweede, eigen grens voor Rondje: afgevallen, er is één band.

## Bron

I-266 (melding van de eigenaar op 1 december, schermafdruk blijft buiten de repo); test op nagemaakte kandidaten in `src/engine/routeLoopRing.test.ts`.

## Vervangt

Vult `2026-12-01-echte-lus.md` aan en past daarin de zin "een schone lus wint altijd van een lus die beter op lengte ligt maar niet schoon is" aan: binnen de band gaat voor schoon, mits het een echte lus is.

## Terugdraaien

De volgorde in `betterLoop` en `isRealLoop` terugzetten; geen opgeslagen vorm verandert.
