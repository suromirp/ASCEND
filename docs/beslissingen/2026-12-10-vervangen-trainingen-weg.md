# Vervangen trainingen gaan echt weg

Datum: 2026-12-10
Status: aangenomen

## Besluit

Een geplande training die het plan zelf verving (een voorstel met Akkoord, een nieuw krachtblok, de weekplanning) en die nooit gedaan is, gaat uit de planning, ook uit de opslag. Wat je zelf oversloeg of deed blijft altijd staan; een rij met een log verdwijnt nooit. Een rij die een regel nog leest blijft ook staan.

## Reden

De eigenaar zag in Week grijze trainingen met een kruisje tussen de echte trainingen (I-351, I-356): "Mogen weg want ga dat niet meer doen". Zo'n rij was nooit een training van hem; hij stond alleen nog als overgeslagen omdat het plan iets anders neerzette.

Het onderscheid komt uit wat er al bewaard is (`src/engine/replacedRows.ts#replacedByPlanRows`). "Door het plan weggehaald" heeft één definitie, gedeeld met de telling (`src/engine/weekLogs.ts#leftOutOfCount` via `planRemovalTriggers` en `isRemovedByPlan`): het laatste aangenomen remove-voorstel voor de rij heeft een andere trigger dan `session_skipped` of `session_missed`. Daardoor tellen zulke rijen nu al niet mee, en veranderen "3 van 5", streak en terugblik achteraf niet.

Daarbovenop blijft een rij staan bij twijfel:
- het laatste aangenomen voorstel dat de rij raakte is geen remove (een latere add, move of herstel), is ongedaan gemaakt, of komt uit je eigen situatie (ziek, pijn, een periode);
- een slot van jou, ook als een voorstel hem later weghaalde (`PlanLock.wasYours`), of een verplaatste rij;
- een rustrij (REST-BACK in `src/engine/restDayBack.ts` leest de overgeslagen Herstel-rij met voorstelslot), een test of wedstrijd, Minder, een vaste of inhaalrij, een onbekend sjabloon;
- een rij met een open Forge-concept;
- een voorstel dat een voorbije training opruimt (dat is gemist).

## Herstel

De planningsronde (`src/storage/databaseHorizon.ts`) haalt de rijen weg. Bij de eerste opruiming verschijnt één melding, bijvoorbeeld "12 vervangen trainingen weggehaald"; Ongedaan maken daarin zet de rijen terug als van jou, zodat de ronde ze niet opnieuw weghaalt. Elke weggehaalde rij komt daarnaast als kopie in meta (`replacedRowsArchive`), en die kopie gaat mee in de back-up (leesbare JSON). Er is geen scherm om die kopie terug te zetten.

Een import van een oude back-up brengt de rijen terug; de volgende planningsronde ruimt ze opnieuw op, zonder tweede melding, en de kopie groeit zonder dubbelingen.

## Alternatieven

Verbergen achter een regel "Vervangen (n)" in Week (het eerste advies in I-351): de eigenaar wilde ze echt weg. Bij elke bron van een verwijdering `discard` zetten: veel schrijfwegen, en de rijen van voor nu bleven dan staan. Een migratiestap: de nieuwe velden zijn optioneel en additief, dus het schemanummer blijft; oude back-ups blijven importeerbaar.

## Bron

Gesprek met de eigenaar, 10 december (I-351), de melding van de tester planning (I-356) en de review van Warden op de eerste versie.

## Vervangt

Niets. Historie blijft append-only: logs en mijlpalen worden niet geraakt.

## Terugdraaien

Ongedaan maken in de eerste melding, of de kopie uit `replacedRowsArchive` in de back-up. De stap zelf weghalen is één blok in `syncProgramHorizon`.
