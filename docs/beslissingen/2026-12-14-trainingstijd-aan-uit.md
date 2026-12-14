# Trainingstijd per dag aan of uit

Datum: 2026-12-14
Status: aangenomen door de coördinator op verzoek van de eigenaar van 14 december (I-442); geen apart antwoord van de eigenaar op de details hieronder

## Besluit

Er komt een instelling Trainingstijd per dag meetellen (Aan of Uit, advies en standaard Aan, `availability.dailyTimeBudgetEnabled`, een ontbrekend veld is Aan). Aan is precies het gedrag van voor dit besluit. Uit laat de minuten per weekdag buiten de planning: het budget blijft opgeslagen, zodat Terug naar Aan niets kwijt is. Een wissel is altijd een voorstel met Akkoord of een melding met ongedaan maken, volgens Wijzigingen, langs dezelfde route als het budget zelf (`usePlanSettingChange#setBudgetOn`, `scheduleFitFor`).

## Wat Uit doet (de kleinste consistente lezing, gekozen door de bouwer)

- Een lege dag mag altijd. Een tweede training op een dag mag alleen als de week geen andere vrije trainingsdag heeft; een derde nooit (`scheduler.ts#dayHasRoomFor`). De bestaande instelling Twee trainingen per dag blijft de baas: Nee (never) is één per dag, ook bij Uit; Automatisch, Ja en Alleen als het moet gedragen zich bij Uit gelijk.
- Een andere vrije trainingsdag is een dag die in `allowedDays` staat, niet de rustdag is, nog niet voorbij is (waar de aanroeper `asOf` kent) en geen niet-overgeslagen training heeft. Een gesloten of niet toegestane dag blijft gesloten en telt niet als uitweg.
- De zware dingen, loop eerst en de beenregel blijven gelden: die toetsen de aanroepers zelf, zoals bij elk budget. Een vrije dag die door zo'n regel niet kan, telt hier wel als vrij; dan blijft de training liever onbehandeld dan dat hij naast een andere komt. Dat is de bekende beperking.
- Vorm in de code: `engine/timeBudget.ts#effectiveTimeBudget` geeft bij Uit elke toegestane dag behalve de rustdag een budget van `MINUTES_OFF`. Alle plekken die al op "heeft deze dag een budget" kijken lezen dat zonder aanpassing; alleen `dayHasRoomFor` kent het teken. Plekken die een dag zonder budget anders behandelen (verslepen op verzoek, krachtblokwizard, afdaalklok, ijktocht, weekreparaties) gebruiken `countedBudget` en zien Uit als "geen budget". De rustdag en een niet toegestane dag krijgen geen teken.
- Nagelopen: `dailyTimeBudget` wordt alleen in de planningsplekken gelezen (planner, advies, ijktocht, afdaalklok, week, Ochtend). Doelhaalbaarheid (`feasibility.ts`, `goalReadiness.ts`) en `weekFromRules` lezen het budget niet; die veranderen dus niet. De samenvatting van de rij Trainingstijd per dag toont het opgeslagen budget, ook bij Uit.
- Opgeslagen vorm: een optioneel veld in `GoalEngineConfig.availability`, dus geen migratiestap; oude back-ups blijven importeerbaar en lezen als Aan. Logs worden nooit herschreven.

## Reden

Aanleiding (14 december): op een zaterdag stonden Heuvelsprints en afdalen plus Upper B terwijl donderdag vrij was. Dat komt doordat een dag met een budget twee trainingen toelaat als de minuten passen. De eigenaar wil automatisch plannen houden, met twee op een dag alleen als het nodig is, zonder dat de minuten meetellen. Twee trainingen per dag op Nee lost dat niet op: dat verbiedt ook de gevallen waarin het mag.

## Alternatieven

- Uit als "onbeperkt": een tweede training zonder voorwaarde. Verworpen, het geeft precies de zaterdag zonder reden.
- Uit als "geen budget" (leeg): één per dag en nooit een tweede. Verworpen, dat is Twee trainingen per dag op Nee en niet wat de eigenaar wil.
- Een nieuw veld door alle 38 bestanden geven: verworpen, de afgeleide kaart houdt de wijziging op één plek.

## Bron

Backlog I-442 en het gesprek met de eigenaar van 14 december. Geen onderzoek nodig.

## Vervangt

Niets. Vult de beschrijving van `dayHasRoomFor` in `2026-10-31-richting-en-weekbudget.md` en de instelling Twee trainingen per dag aan.

## Terugdraaien

Zet Trainingstijd per dag meetellen op Aan; het budget stond al opgeslagen. Het veld weghalen uit de code is veilig: een ontbrekend veld leest als Aan.
