# Slaap als eigen doel, buiten de trainingsdoelen

Datum: 2026-12-14
Status: voorgesteld

## Besluit

De eigenaar kan op verzoek een slaapdoel kiezen: "X van 7 nachten minstens Y uur" (advies 5 van 7 en 7 uur), één tegelijk, standaard uit. Het is geen `TrainingGoal`: geen datum, het plant niets, wordt nooit hoofddoel en de planner leest het nergens (zoals de Vaardigheid). Eigen opslag (`sleepGoal`, ook in de back-up) en afgesloten weken als append-only rijen. Geen reeks, geen score, geen percentage, geen fasen, geen melding. Zonder slaapgegevens van een bron telt het doel niet.

## Reden

De eigenaar wil slaap als doel kunnen kiezen. Het onderzoek ziet slaapverlenging als best onderbouwde ingreep, en waarschuwt dun maar reëel voor sturen op een horlogecijfer (orthosomnie). Nachten per week boven een grens beloont regelmaat zonder dat één lange nacht het doel haalt. Een eigen soort houdt de planning en "het doel blijft het doel" buiten schot.

## Alternatieven

Een `TrainingGoal` met soort slaap: haalt datum, hoofddoel en Je week erbij. Een gemiddelde als doel: schuift met één nacht. Een reeks of score: druk, en een gebroken reeks straft. Handmatige uren: de ochtendcheck kent alleen een gevoel, en een tweede bron maakt het doel onbetrouwbaar.

## Bron

`docs/onderzoek/Slaappatroon en doeltijd 2026-12-14.md` deel 2, `docs/visie/Ontwerp Slaap en doeltijd 2026-12-14.md`, `docs/beslissingen/2026-11-09-calisthenics-vaardigheidsdoel.md` (het precedent), gesprek met de eigenaar (I-433).

## Vervangt

Niets.

## Terugdraaien

Weghalen zet `removedAt`; gehaalde weken blijven staan. Een oudere app verbergt en bewaart het veld ongewijzigd. De migratie `migrateSleepGoal` laat een beschadigde rij weg.
