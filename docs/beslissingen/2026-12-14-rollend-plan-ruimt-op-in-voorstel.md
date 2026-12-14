# Een rollend plan ruimt rijen voorbij zijn einde op, in het voorstel

Datum: 2026-12-14
Status: aangenomen door de coördinator

## Besluit

Heeft het plan geen einddag (geen hoofddoel met een dag), dan rolt het: het programma loopt een vast aantal weken
vooruit en de planningsronde vult elke nieuwe week. Rijen van het systeem die voorbij dat einde staan, gaan eraf, maar
alleen in een voorstel en bij zijn Akkoord, nooit in de sync op zich. Een wedstrijd met een eigen blok houdt zijn
weken: alles tot en met de laatste wedstrijd blijft. Wat je zelf vastzette, een test of wedstrijd, een gelogde
training en een wandeling van een periode blijven altijd.

## Reden

I-449: na Akkoord op het archiveren van een tochtdoel, met alleen een 10 km over, bleven alle rijen na de race tot de
oude tochtdag staan (elke zondag een Bergtocht, Heuvelintervallen, vier keer Wandeldag 1 van 2). Een race zonder ladder
is geen hoofddoel, dus het plan kreeg geen einddag en de bestaande regel (niets na de dag van je hoofddoel) greep niet.
Een vers plan met alleen die race heeft die rijen nooit. Zonder doel geen bergtocht of wandeldag; het doel blijft het
doel, dus opruimen hoort in het voorstel zelf, met een eigen reden per regel ("Hoort niet meer bij je plan. Je plan vult
zich week voor week aan.").

## Alternatieven

Opruimen in elke sync: stil, en dat mag niet. Alleen bij het voorstel goal_removed: een stand die al zo staat (de
back-up van de eigenaar) zou dan nooit meer schoon worden; nu noemt het eerstvolgende voorstel het. Een eigen voorstel
voor de stand van nu: meer werk dan nodig, Ongedaan maken van het archiveren en opnieuw archiveren doet hetzelfde.

## Bron

Backlog I-449, nagespeeld met een nagemaakte stand (`src/storage/goalRemovedPastRace.test.ts`). Code:
`src/engine/rollingEnd.ts`, `src/storage/databaseHorizon.ts` (`releaseAnchors`), `src/engine/horizonChange.ts`.

## Vervangt

Niets. Vult `2026-10-23-planning-nooit-stil.md` aan.

## Terugdraaien

Haal in `src/storage/databaseHorizon.ts` de regel met `rollingCutoff` weg; dan blijven die rijen weer staan.
