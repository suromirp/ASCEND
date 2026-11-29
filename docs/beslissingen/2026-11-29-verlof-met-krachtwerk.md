# Spieren voor de berg: een week met verlof en krachtwerk telt mee

Datum: 2026-11-29
Status: aangenomen

## Besluit

Een week met vakantie, een tocht of zonder sportschool valt alleen uit het venster van Spieren voor de berg als je die week geen krachtwerk deed. Staat er minstens een werkset in een krachtlog van die week, dan telt de week gewoon mee, voor alle vier de rijen en voor Ruilen in Forge. Een rustweek uit het programma valt altijd weg, zoals eerst.

Ruilen zegt in de reden het echte aantal weken dat meetelde ("de laatste drie weken"), niet vast vier.

## Reden

Warden zag op 14 november dat één dag verlof de hele week weghaalde, ook als je die week twee keer trainde. Dan rekende het gemiddelde zonder sets die je echt deed, en kon een voorstel komen of verdwijnen door één vrije dag. De regel van 14 november was bedoeld voor weken zonder Forge; een week met krachtwerk is dat niet.

## Alternatieven

- Alleen noemen in de i dat zo'n week wegvalt: eerlijk, maar de telling blijft dan fout voor wie in een korte vakantie toch traint.
- Per dag rekenen (verlofdagen eraf, de rest naar rato): preciezer, maar lastig uit te leggen en de sets zijn per week.

## Bron

De review van Warden van 14 november (backlog, "Spieren voor de berg, rest", advies: een week met krachtwerk telt mee), `docs/beslissingen/2026-11-14-bergspieren-zonder-vakantieweek.md`.

## Vervangt

Deels `docs/beslissingen/2026-11-14-bergspieren-zonder-vakantieweek.md`: een week weg telt nog steeds niet mee, behalve als je er krachtwerk deed.

## Terugdraaien

In `src/engine/mountainMuscles.ts#countedWeeks` de controle op `strengthWeeks` weghalen; de zin achter de i terugzetten naar "Een rustweek en een week met vakantie, een tocht of zonder sportschool tellen niet mee".
