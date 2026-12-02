# Rustige instap met een doel: na de twee weken een ladder, en kracht ook rustig

Datum: 2026-12-02
Status: aangenomen

## Besluit

1. Na de twee rustige weken (I-242, `src/engine/calmStart.ts`) groeit de lange duurloop zonder log dat meetelt hoogstens één stap per week vanaf de laatste grens van de instap (35 minuten): 10 procent, op 5 minuten afgerond en minstens 5 minuten erbij, dus 40, 45, 50 enzovoort tot het plan hem niet meer raakt. Een lichtere week van het plan zet de ladder niet terug; de stap volgt de kalender, zoals de maat na de beginnersstart (`plannedAfterStart`). Met een eigen log geldt de bestaande rem van 110 procent op je langste loop, en de bodem van Wennen komt nooit boven deze ladder.
2. In de twee rustige weken duurt een krachttraining hoogstens de krachtminuten van de beginnersladder in die week (35 en 45 minuten, `src/data/beginnerLadder.ts`). Daarna weer het plan.

## Reden

I-264 (Lookout, 1 december): na de instap sprong de lange duurloop van 35 naar 70 minuten in week 3, en kracht bleef 75 minuten met Benen A in de rustige weken. Het besluit van 15 november (`2026-11-15-beginner-tien-procent.md`) zegt voor een beginner: hoogstens 10 procent per stap, "elke week iets meer". Wie in de start zegt dat hij weinig sportte, krijgt met een doel dezelfde stap. Voor kracht in de rustige weken bestond geen besluit; de ladder van heel licht heeft al minuten met een bron, dus die nemen we over in plaats van een nieuw getal.

## Alternatieven

De stap tellen vanaf de vorige geplande week in plaats van de kalender (een lichtere week zou de ladder terugzetten en de opbouw onnodig vertragen); kracht na de instap verder op de ladder laten groeien (55, 65); Benen A in de rustige weken vervangen door een lichter sjabloon. Niet gekozen: de minuten zijn genoeg om de week rustig te maken, en een ander sjabloon raakt de rollen en de 48 uur tussen beendagen.

## Bron

I-264 in `docs/backlog.md`; `docs/beslissingen/2026-11-15-beginner-tien-procent.md`; `src/data/beginnerLadder.ts`. Gekozen door de bouwer op de planner, 2 december, met het bestaande besluit als maat.

## Vervangt

Niets. Vult de rustige instap van I-242 aan (er was geen besluitbestand voor).

## Terugdraaien

`calmLongRunAfter` en `calmStrengthCap` in `src/engine/calmStart.ts` geven dan niets terug; `resolveEffectiveFullDuration` in `src/engine/substitutions.ts` leest ze op twee plekken.

Forge neemt dezelfde grens mee: `capForTemplate` in `src/engine/forgeTimeCap.ts` neemt de laagste van de eigen grens, de tijd per training en `calmStrengthCap`, zodat Week en Forge in de rustige weken allebei 35 en 45 minuten zeggen.

## Niet gedaan

Hoe de inhoud van een krachttraining verder bij de tijd past (welke oefeningen, buiten het inkorten van Forge) hoort bij I-240.
