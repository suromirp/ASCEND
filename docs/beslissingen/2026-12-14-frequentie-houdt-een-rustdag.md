# Zoveel keer per week houdt een rustdag, en het ontdubbelen zegt waarom het de rustdag kiest

Datum: 2026-12-14
Status: aangenomen door de coördinator (Warden en Lookout bij I-445 en I-446)

## Besluit

`engine/sportFrequency.ts#computeSportFrequencyPlan` eet nooit de laatste rustdag op: na het toevoegen houdt de week een dag zonder training (een herstelwandeling of wandeling telt als vrij). Lukt dat niet, dan komt er die week een keer minder bij en zegt het voorstel dat ("een keer fietsen minder: anders blijft er geen rustdag over"); het resultaat telt die weken in `restKeptWeeks`.

Zet `engine/scheduleFit.ts#computeScheduleFit` bij het ontdubbelen een training op de rustdag, dan zegt het voorstel dat met de reden, bijvoorbeeld "Bovenlichaam B gaat naar je rustdag (vr 2 okt): donderdag ligt te dicht op Bovenlichaam A (woensdag) voor dezelfde spieren, de rustdag is de enige dag die past." Blijft een training staan, dan zegt het voorstel of geen dag vrij is of dat de vrije dagen te dicht op een zware training voor dezelfde spieren liggen, ook als alleen het terugtrekken iets verplaatst.

## Reden

Lookout zag met Wandelen 2x: Trap af op donderdag en op de rustdag vrijdag, daarna had de week geen vrije dag meer. Een frequentie is een wens, geen reden om de enige rustdag te laten verdwijnen; een keer minder met een zichtbare melding is eerlijker. Het ontdubbelen voegt niets toe en verplaatst alleen, dus daar houdt de week zijn aantal vrije dagen.

Warden en Lookout: een training op de rustdag zonder reden in het bevestigblad is een stille keuze.

## Alternatieven

- De zin in de regel zelf van het bevestigblad zetten: niet gekozen. De regels komen uit `changeImpact.ts#describeChanges`, dat de rustdag niet kent, en een veld erbij op `PlanChangeItem` verandert de opgeslagen vorm. De zin staat in de uitleg direct onder de regels (`consequences`).
- De rustdag bij een frequentie helemaal uitsluiten: verworpen, in een week met meer vrije dagen mag de rustdag de uitweg blijven zolang er een dag vrij blijft.

## Bron

Coördinator na Warden en Lookout bij I-445 en I-446. `src/engine/sportFrequency.ts`, `src/engine/scheduleFit.ts`, tests in `sportFrequency.test.ts` en `ontdubbelenVrijeDag.test.ts`.

## Vervangt

Niets. Vult `2026-12-14-ontdubbelen-houdt-48-uur.md` aan.

## Terugdraaien

In `sportFrequency.ts` `search` met `keepRest` op false; in `scheduleFit.ts` `restDayNote` uit de uitleg halen.
