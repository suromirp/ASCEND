# De feitregel van het Krachtblok noemt het einde, geen weekteller

Datum: 2026-12-04
Status: aangenomen

## Besluit

De feitregel van het Krachtblok zegt "3 keer per week, blok tot 29 januari 2027" (met focus: "3 keer per week, focus rug, blok tot 29 januari 2027"), niet "week 3 van 8". Een voorbij blok blijft "blok voorbij sinds 21 november" zeggen; een open blok zonder einde noemt geen einde. Het jaar staat er alleen als het einde in een ander jaar valt. Het blok dat op 4 december opnieuw begon blijft staan.

## Reden

De app heeft één weekteller: die van je opbouw (week 6 van 18). Een tweede teller voor het blok liep ernaast en liet iemand in week 6 van de opbouw "week 1 van 8" zien zodra een blok opnieuw begon. Een einddatum zegt hetzelfde zonder te concurreren, en is een droog feit.

## Alternatieven

"Blokweek 1 van 8": houdt een tweede teller. Niet gekozen. Het blok terugzetten als voorbij: dan vraagt de app meteen om een nieuw blok, terwijl de planning niet veranderd is. Niet gekozen.

## Bron

Bouwopdracht `docs/onderhoud/2026-12-04-krachtblok-fix-ontwerp.md` (E1, vraag 1 en 2), besluit van de coördinator op advies van de ontwerper.

## Vervangt

Deels `2026-12-03-krachtblok-een-plek.md`: alleen het voorbeeld van de feitregel ("week 3 van 8"). De rest van dat besluit blijft.

## Terugdraaien

In `src/engine/strengthBlock.ts#strengthBlockView` de regel `blok tot ...` weer vervangen door `week n van m`. De velden `week` en `weeks` bestaan nog.
