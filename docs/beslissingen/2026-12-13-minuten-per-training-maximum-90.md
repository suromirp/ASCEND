# Minuten per training in de Krachtblok-wizard: hoogstens 90

Datum: 2026-12-13
Status: aangenomen

## Besluit

De stap Tijd van de Krachtblok-wizard kiest van 30 tot 90 minuten in stappen van 15 (standaard 60), met een stepper. De eigenaar vroeg om meer ruimte (I-343, advies 30 tot 120); 105 en 120 zijn niet gebouwd.

## Reden

Proefberekening met `weekFromRules` over de doelen kracht en hypertrofie en 2 tot 5 dagen, 30 tot 120 minuten. Bij 3 tot 5 dagen is de week vanaf 75 minuten identiek, de langste training blijft rond 58 minuten (kracht) of 70 (hypertrofie, 4 dagen). Bij 2 dagen groeit hij door tot 90 en zijn 105 en 120 gelijk aan 90. De planner vult de week met het weekdoel per spier, dus meer minuten geven geen langere training. `durationVariants.full` zou die minuten wel reserveren in de planning. Daarom 90 als maximum; de regel onder de minuten zegt hoe lang de langste training echt duurt als de week eerder vol is (`minutesLine`).

## Alternatieven

30 tot 120 zoals in het advies: 105 en 120 doen niets en reserveren tijd die de training niet vult. Het weekdoel per spier ophogen bij lange trainingen: dat is een planningswijziging en hoort niet stil mee te komen.

## Bron

Backlogpunt I-343, proefberekening met `draftPreview` en `weekFromRules`, werkbriefje forge.

## Vervangt

Niets (de eerdere opties waren 45, 60 en 75).

## Terugdraaien

`DRAFT_MINUTES` in `src/engine/krachtblokDraft.ts` terug naar de oude lijst; opgeslagen concepten en blokken met 45, 60 of 75 blijven geldig.
