# Ontdubbelen en Zoveel keer per week houden de 48 uur van de weekcontrole

Datum: 2026-12-14
Status: aangenomen door de coördinator (I-445, I-446)

## Besluit

`engine/scheduleFit.ts#computeScheduleFit` kiest bij het ontdubbelen alleen dagen die de 48 uur van de weekcontrole houden (`scheduler.ts#respectsHeavySpacing`, regel LEG-SPACING, ook voor het bovenlichaam). Een regelbreuk is dus geen kandidaat meer: dan gaat de training naar de schone rustdag, en is die er niet, dan blijft hij staan en staat hij in `stuck`.

`engine/sportFrequency.ts#computeSportFrequencyPlan` zoekt op dezelfde manier: eerst een vrije dag die de 48 uur houdt, dan de rustdag (`searchRestDayLast`, gedeeld met het ontdubbelen). Pas als dat nergens past de oude zoekactie, met de waarschuwing "dicht op andere zware beenbelasting" in het voorstel, zoals voorheen.

Een rustdag is de dag van de instelling plus elke dag met een rustrij. Een rustrij is een herstelsjabloon zonder de rol `plain_walk`: de Herstelwandeling telt, een gewone Wandeling niet (`restDatesOfWeek`).

## Reden

Nagespeeld met een nagemaakte week (geen echte gegevens): rustige duurloop maandag, Benen A dinsdag, Upper A woensdag, zaterdag Heuvelintervallen en Upper B, rustdag vrijdag. Het ontdubbelen zette Upper B op donderdag. De zoekactie in `candidatePlacement.ts` noemt twee zware dagen voor hetzelfde bovenlichaam op een dag afstand nog `clean` (een enkele as haalt de drempel van `compromised` niet). Na Akkoord heeft Upper B status `moved` en dus jouw slot, en de weekcontrole verzette daarom Upper A naar maandag, naast de rustige duurloop. Dat stond niet in het bevestigblad. Met deze regel gaat Upper B naar vrijdag en verzet de weekcontrole niets (`ontdubbelenVrijeDag.test.ts`).

Gevolg voor de week uit I-443 (Upper A woensdag): Upper B gaat daar nu naar de rustdag, niet naar donderdag. Dat volgt het besluit `2026-12-14-vrije-dag-voor-rustdag.md`: alleen een regelbreuk over, de rustdag schoon, dan de rustdag.

## Alternatieven

- De verplaatsing van de weekcontrole in het bevestigblad tonen: verworpen als eerste keus, de training zou dan alsnog naast een zware dag voor dezelfde spieren landen en een tweede training verschuiven.
- De drempel voor `compromised` in `candidatePlacement.ts` verlagen: verworpen, dat raakt elke plaatsing in de app en de golden scenario's.

## Bron

Backlog I-445 (Warden bij I-443) en I-446 (Lookout bij I-443). `src/engine/scheduleFit.ts`, `src/engine/sportFrequency.ts`, `src/engine/ontdubbelenVrijeDag.test.ts`, `src/engine/sportFrequency.test.ts`.

## Vervangt

Niets. Vult `2026-12-14-vrije-dag-voor-rustdag.md` aan.

## Terugdraaien

In `scheduleFit.ts` de toets `respectsHeavySpacing` uit de kandidaten halen; in `sportFrequency.ts` `search` met `spaced` op false en `restDay` niet meer meegeven.
