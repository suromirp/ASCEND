# Sherpa I-449: rijen na de race na het archiveren van de tocht

Tak `claude/goal-removed-na-race`. Klaar: punt 2 van I-449. Punt 3 apart (zie onder), punt 4 hoort bij I-448.

## Oorzaak

Nagespeeld met een nagemaakte stand: een tocht op 31 juli, een 10 km op 18 april als Voortop en Na je hoofddoel op onderhoud.
- Een race zonder ladder is geen hoofddoel (`mainGoal` vraagt een ladder). Na het archiveren geeft `planEndDay` dus niets.
- Het plan rolt dan in de indeling zonder doel: `layoutPhasesWithoutGoal`, 16 weken vanaf de start, met een horizon van 12 weken.
- De ronde haalt alleen rijen weg op of na de einddag. Die is er niet, dus de rijen van de tocht voorbij het einde van het programma bleven staan: 13 Bergtochten, 10 Heuvelintervallen en 4 keer Wandeldag tot 29 juli.
- Het voorstel goal_removed vergeleek wel alle rijen, maar de ronde haalde ze niet weg. Het vermoeden in de backlog klopte dus niet helemaal.

## Oplossing

- `src/engine/rollingEnd.ts`: zonder einddag is het einde het einde van het programma, of de dag na de laatste wedstrijd met een blok als die later valt.
- Open rijen van het systeem op of na dat einde (lockLevel 3, een overgeslagen rij van het systeem) gaan eraf.
- Dat gebeurt alleen met `releaseAnchors`, dus in een voorbeeld van een voorstel en bij zijn Akkoord. De sync op zich doet het nooit.
- Van jou, tests, wedstrijden, logs en wandelingen van een periode blijven altijd staan.
- Het voorstel noemt elke rij met de reden "Hoort niet meer bij je plan. Je plan vult zich week voor week aan." In de melding staat "valt na het einde van je plan".
- Nagespeeld: het archiefvoorstel haalt 88 rijen weg. De weken voor de race en de race blijven. Een volgend voorstel en de sync vinden niets meer.

## Voor de stand van de eigenaar (al geaccepteerd)

- De sync ruimt niet stil op. Het eerstvolgende voorstel met Akkoord noemt de rijen en haalt ze weg; dat legt de test vast.
- Wil hij het nu: Ongedaan maken van het archiveren (als dat nog kan) en opnieuw archiveren.
- Of elk ander voorstel. Wil de coördinator een eigen voorstel hiervoor, dan wordt dat een nieuw backlogpunt.

## Punt 3, voorstel voor een nieuwe backlogregel (niet gebouwd)

De fasenamen Basisfase, Opbouw, Bergcapaciteit en Expeditieklaar komen uit `layoutPhasesWithoutGoal`. Elk plan zonder einddag dat niet in golven loopt krijgt ze, ook een vers plan met alleen een 10 km (nagespeeld). Ze hernoemen raakt dus alle plannen met alleen een race zonder ladder, en mogelijk de scenario's en de app-kaart. Dat is te groot om mee te bouwen.

Voorgestelde regel: "Een plan met alleen een race (geen ladder, dus geen einddag) krijgt de fasen van een plan zonder doel: Bergcapaciteit en Expeditieklaar. Geef zo'n plan eerlijke namen of een eigen indeling naar de race. Eerst Cartographer voor de namen. Engine, Warden nodig."

## Controles

Groen: tsc, lint (0 fouten, 1 oude waarschuwing), de volle vitest (1070 bestanden, 15442 tests, golden A en C ongewijzigd), build, kaart:vergelijk (121 schermen gelijk, geen schendingen) en kennisindex:vergelijk.
Niet gecontroleerd: de echte back-up (niet in deze sessie), en het voorstelblad met 88 regels op de telefoon (dat is voor Lookout).
