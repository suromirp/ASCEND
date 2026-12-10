# Vervangen trainingen gaan echt weg

Datum: 2026-12-10
Status: aangenomen

## Besluit

Een geplande training die het plan zelf verving (een voorstel met Akkoord, een nieuw krachtblok, de weekplanning) en die nooit gedaan is, gaat uit de planning, ook uit de opslag. Wat je zelf oversloeg of deed blijft altijd staan; een rij met een log verdwijnt nooit.

## Reden

De eigenaar zag in Week grijze trainingen met een kruisje tussen de echte trainingen (I-351, I-356): "Mogen weg want ga dat niet meer doen". Zo'n rij was nooit een training van hem; hij stond alleen nog als overgeslagen omdat het plan iets anders neerzette.

Het onderscheid komt uit wat er al bewaard is (`src/engine/replacedRows.ts#replacedByPlanRows`): overgeslagen, geen log, geen slot van jou, en een aangenomen voorstel (niet ongedaan gemaakt) haalde hem weg op of voor zijn dag. Een voorstel dat een voorbije training opruimt laat hem staan (dat is gemist), net als ziek, pijn, een periode, Minder en een test of wedstrijd. Bij twijfel blijft de rij. De planningsronde (`src/storage/databaseHorizon.ts`) haalt de rijen weg, ook die van voor dit besluit en uit een oude back-up; Ongedaan maken van de melding blijft werken (`touched`).

## Alternatieven

Verbergen achter een regel "Vervangen (n)" in Week (het eerste advies in I-351): de eigenaar wilde ze echt weg. Bij elke bron van een verwijdering `discard` zetten: veel schrijfwegen, en de rijen van voor nu bleven dan staan. Een migratiestap: de vorm van de opslag verandert niet, dus niet nodig; oude back-ups blijven importeerbaar.

## Bron

Gesprek met de eigenaar, 10 december (I-351), en de melding van de tester planning (I-356).

## Vervangt

Niets. Historie blijft append-only: logs en mijlpalen worden niet geraakt.

## Terugdraaien

Een back-up van voor de opruimstap bevat de rijen nog (leesbare JSON). De stap zelf weghalen is één aanroep in `syncProgramHorizon`.
