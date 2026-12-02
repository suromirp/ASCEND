# Een beantwoorde pijnvraag komt niet terug, en Niet gedaan? blijft kort

Datum: 2026-12-02
Status: aangenomen

## Besluit

- Wat je over een klacht beantwoordde, vraagt ASCEND niet opnieuw. Na een antwoord op het voorstel PAIN-SPOT (ook Liever niet) komt INJURY-LEGS niet terug voor dezelfde klacht (`engine/adviceCompute.ts`, `engine/adviceLoad.ts#injuryAdvice`). En de ochtendvraag "Eerst nog één vraag over je knie" komt niet terug als je die plek een eerdere ochtend na het log al beantwoordde; nieuwe pijn bij een later log brengt hem terug (`engine/wellbeing.ts#recentPainSpot`, met de ochtenden als derde argument).
- De weekterugblik en de reactie na het afvinken zeggen "Het staat bij Lichaam, daar houdt je planning er rekening mee" als de pijn al als klacht op Lichaam staat, in plaats van "Meld het bij Lichaam" (`WeekReview.painKnown`).
- De vraag Niet gedaan? staat hoogstens 2 dagen, geteld vanaf de dag dat hij komt (het aantal dagen uit de instelling plus 2), en niet meer zodra dezelfde training (hetzelfde sjabloon) weer aan de beurt is geweest, dus vandaag of eerder. Daarna blijft de training gemist in Week en de terugblik, zonder kaart. Een koppelvoorstel voor een log van je horloge houdt zijn week.

## Reden

Testpersonen en Lookout (I-251, I-263): de vraag over de knie bleef weken terugkomen, de terugblik vroeg om iets te melden dat al op Lichaam stond, en Niet gedaan?-kaarten stonden een week of langer. Het antwoord werd onthouden per voorstel (`pain:<klacht>:<ernst>`) maar niet per klacht, en de ochtendvraag onthield niets over eerdere ochtenden. Een kaart over iets van een week terug is geen herinnering meer, het is ruis; na twee dagen weet je het niet precies meer en de volgende training van dat soort is een nieuw moment.

## Alternatieven

- Niet gedaan? tot de volgende training van dat soort, zonder grens. Niet gekozen: bij een training die één keer per twee weken staat is dat net zo lang als nu.
- Soort als sport of type (alle krachttrainingen). Niet gekozen: Bovenlichaam A zou dan verdwijnen door een Benen-training; het sjabloon is precies genoeg.
- Het antwoord op de ochtendvraag per klacht bewaren in een eigen lijst. Niet gekozen: de ochtend (`MorningCheckIn.spot`) bewaart het al, per dag; er verandert geen opgeslagen vorm.

## Bron

Backlog I-251 en I-263 (1 december); verwant I-155. Toetsen in `src/engine/painProposal.test.ts`, `wellbeing.test.ts`, `missedTraining.test.ts`, `weekReview.test.ts`.

## Vervangt

Niets. De week voor het koppelvoorstel uit `2026-11-01-niet-doorgegaan.md` en `2026-11-14-vakantie-en-ziek-niet-gemist.md` blijft; alleen de vraag zelf is korter dan zijn "niet ouder dan een week".

## Terugdraaien

Zet `MISSED_ASK_DAYS` in `engine/missedTraining.ts` op 5 en haal `nextCame` weg; laat de derde parameter van `recentPainSpot` weg; geen opgeslagen vorm verandert.
