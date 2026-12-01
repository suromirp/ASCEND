# Spiergewichten: groei verandert, vermoeidheid en opwarmen blijven gelijk

Datum: 2026-12-01
Status: aangenomen voor vermoeidheid, opwarmen en de bergspier-keuze (AL-3, besluit van de coördinator onder de keuzelijst); voorgesteld voor de tijdsgrens (de zeven oefeningen hieronder), de coördinator neemt het aan of draait het terug

## Besluit

I-240 stap 1 legt alleen het groeigewicht vast (`src/data/exercises.ts`: primary 1, secondary 0,5, light 0,25; `src/engine/muscleVolume.ts#weightOf`). Wat over belasting gaat leest tot een eigen vermoeidheidsveld de oude indeling in hoofd- en hulpspieren, bevroren op de stand van main van 1 december 2026 in `src/data/loadMuscles.ts` (`loadMusclesOf`):

- de vermoeidheid tussen oefeningen (`src/engine/forgeCrossFatigue.ts#muscleShare` en `setsBefore`);
- de warming-up (`src/engine/warmup.ts#warmthOf` en `noteWorked`, `src/engine/forgeWorkout.ts#doneBefore`);
- welke oefening Spieren voor de berg kiest en of een bergspier al in je plan staat (`src/engine/mountainMuscles.ts#mountainPickFor` en `mountainMuscleProposal`). Hoofdspier betekent daar de oude primary. Met de nieuwe lijsten had de zittende kuitheffing de kuit niet meer als hoofdspier en de split squat, de step-down en de lateral band walk de bilspieren niet, en kwam er een melding voor een spier die al in je plan staat.

Wat de groeigewichten wel volgt: het weekvolume per spier, de figuur, Ruilen (`topMuscles`, `servesMuscle`) en de reden bij Ruilen.

De tijdsgrens bij een bergdoel (`src/engine/forgeTimeCap.ts#servesMountainMuscle`) beschermt nu een oefening die een bergspier bedient met minstens 0,5, plus de evenwichtsoefeningen. Voor stap 1 was het "bergspier is hoofdspier". Daardoor beschermt hij zeven oefeningen meer, alle met de bilspieren als helper (0,5): front-squat, hack-squat, leg-press-quad-biased, hip-abduction-band, cable-hip-abduction, hip-abduction-machine en side-lying-hip-abduction. Geen oefening valt eruit: de vier evenwichtsoefeningen (kuit nu licht, 0,25) blijven beschermd via hun patroon. De lijst staat vast in `src/engine/forgeTimeCap.test.ts`.

## Reden

AL-3 in `docs/onderzoek/Forge spierkaart open keuzes 2026-12.md`: "stap 1 legt alleen het groeigewicht vast en laat de vermoeidheid staan zoals nu". De groeigewichten verschuiven bij 118 van de 161 oefeningen iets in primary of secondary, bij 44 de hoofdspieren zelf. Zonder bevroren lijst veranderden de eerste set na een eerdere oefening, de opwarmsets en de bergmelding stil, zonder voorstel. Warden (I-240 stap 1) gaf dat als Moet.

De tijdsgrens is een gevolg van de nieuwe betekenis van "bedient een spier": een helper met 0,5 telt in het weekvolume voor die spier, dus is het logisch dat hij bij een bergdoel als laatste sets inlevert. Het verandert alleen de volgorde van inkorten, nooit de planning of een log.

## Alternatieven

- Vermoeidheid en opwarmen meteen op de groeigewichten: dat is de stille gedragsverandering die AL-3 uitsluit.
- Een vermoeidheidsveld per spier nu al: AL-3 zegt uitdrukkelijk niet in deze stap; er is nog geen onderzoek naar de getallen.
- De tijdsgrens ook op de bevroren lijst: kan, en is de manier om terug te draaien (zie onder). Niet gekozen omdat de tijdsgrens het bergvolume beschermt, en dat volume telt nu met de groeigewichten.

## Bron

`docs/onderzoek/Forge spierkaart open keuzes 2026-12.md` (AL-3 en het besluit van de coördinator eronder), `docs/visie/Forge zonder vast schema.md` deel 8, de Warden-review van I-240 stap 1.

## Vervangt

Niets. Aanvulling op het besluit onder de keuzelijst van 1 december 2026.

## Terugdraaien

Tijdsgrens: in `servesMountainMuscle` `MOUNTAIN_MUSCLES.some((m) => loadMusclesOf(exercise).primary.includes(m))` in plaats van `servesMuscle`, en de test in `forgeTimeCap.test.ts` terug naar 45. De bevroren lijst vervalt pas met een eigen besluit over een vermoeidheidsveld (AL-3, later); dan lezen de aanroepers van `loadMusclesOf` dat veld.
