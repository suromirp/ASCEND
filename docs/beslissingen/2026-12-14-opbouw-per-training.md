# De opbouw begrenst ook de training

Datum: 2026-12-14
Status: aangenomen

Grond: aangenomen door de coördinator, binnen de opdracht van de eigenaar van 14 december om de backlog vannacht op te pakken; geen apart antwoord van de eigenaar.

## Besluit

Tijdens de opbouw van een Krachtblok groeit een training per week hooguit 2 sets of het ingestelde percentage, gerekend op wat je de laatste keer in die training deed; de strengste van deze grens en de bestaande grens per spier wint. Dit geldt alleen voor een opbouw die na de bouw is aangenomen (`forgePlan[blok].ramp.perTraining`); een oudere opbouw rekent zoals hij deed. Dit is stap 1 van I-430; de voorstellen Opbouw starten en Vastzetten en het lezen van het niveau zijn nog geen besluit.

- Week 1 van een nieuw blok: de mediaan van je werksets per krachttraining over de laatste vier weken, plus de stap. Zonder historie geldt in week 1 geen grens en blijft het 1 set per oefening. Een training zonder log sinds de start valt terug op die mediaan.
- Past een training niet binnen de grens, dan gaan sets weg in de volgorde extra, bijwerk, kern (de oefening met de meeste sets eerst), nooit onder 1 set per oefening en nooit een oefening weg. Dit is niet de volgorde van de instelling Wat eerst weggaat, omdat Week per spier en het overzicht van de wizard geen spierstand kennen.
- Eén telling: Forge, Week per spier en het overzicht van de wizard rekenen met dezelfde functie (`strengthRamp.ts#rampSlots`).
- Geen nieuwe instelling. Hoeveel erbij per week geldt voor beide grenzen; de zin zegt het. De regel boven de training noemt getallen ("Opbouw, week 3. 13 sets, het volle blok is 23.") en de knop wordt "Deze week volle volume: 23 sets".
- Opgeslagen vorm: een optioneel veld `perTraining` op de opbouw, alleen erbij, gelezen via `cleanRamp`. Een migratiestap is niet nodig; een oude back-up leest ongewijzigd in.

## Reden

De opbouw van 12 december begrenst de stap per spier. Per training kan hij veel groter zijn: één set erbij op een kleine basis, afronden naar boven per oefening en een oefening die zijn verste hoofdspier volgt. Op het standaardprogramma (23, 22 en 23 sets) ging een training vanaf niets van 7 naar 14 naar 20 naar 23 sets (I-430). De eigenaar zag trainingen waarin het aantal sets in één stap bijna verdubbelt.

## Alternatieven

- Alleen de afronding per oefening verbeteren. Lost de sprong van 1 naar 2 sets per oefening niet op.
- De grens ook op lopende opbouwen toepassen. Niet gekozen: dan verandert een lopend blok stil.
- Alleen 1 set per training erbij. Nog rustiger, maar de 2 sets sluiten aan bij de stap van 2 sets die `stepTargets` al kent. De 2 sets zijn een gok.

## Bron

`docs/visie/Ontwerp Forge volume en eerlijkheid 2026-12-14.md` (hoofdstuk 2) en `docs/beslissingen/2026-12-12-opbouw-krachtblok.md`. Melding van de eigenaar, I-430. Het ontwerp gaf "alleen voor nieuwe opbouwen" als advies bij een open vraag; de eigenaar heeft daar niet apart op geantwoord. Naar een veilig opbouwtempo in sets is geen onderzoek.

## Vervangt

Niets. Het vult `2026-12-12-opbouw-krachtblok.md` aan: de grens per spier blijft, de grens per training komt erbij.

## Terugdraaien

Geen `perTraining` meer schrijven bij een nieuwe opbouw zet elk nieuw blok terug; een bestaand veld mag blijven staan en doet dan alleen iets bij die opbouw. Verwijderen van het veld uit een opbouw laat hem rekenen zoals voor dit besluit.
