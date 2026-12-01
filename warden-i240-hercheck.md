OORDEEL: GROEN

# Warden hercheck I-240 stap 1 (tak claude/i240-stap1, HEAD a6eb7d7)

Datum: 1 december 2026. Review van `git diff origin/main...HEAD`, met nadruk op a6eb7d7. Niets aan de code gewijzigd.

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen (exit 0).
- `npm run lint`: groen (exit 0, één bestaande waarschuwing in LegFatigueCard.tsx, niet uit deze tak).
- `npx vitest run`: groen, 906 bestanden, 13481 tests.
- Golden A en C: `src/storage/planGolden.test.ts` en zijn snapshot zijn niet gewijzigd in deze tak en slagen. De planning beweegt niet.
- `npm run kaart:vergelijk`: niet afgerond; na 5 minuten afgebroken door mijn tijdsgrens, geen uitslag. De bouwer draait hem zelf.

## Eerdere bevindingen

1. Moet, forgeCrossFatigue: opgelost. Ik heb `data/loadMuscles.ts` met een eigen script naast `src/data/exercises.ts` van origin/main gelegd: alle 161 oefeningen hebben exact dezelfde primary en secondary als op main, geen ontbrekende, geen extra. Andere velden dan primary en secondary (patroon, loadsLegs enz.) zijn niet veranderd. `muscleShare` geeft voor alle 161 maal 161 paren dezelfde uitkomst als main (0 verschillen). `setsBefore` en `hasMuscles` gaan via dezelfde functie.
2. Moet, warmup: opgelost. Voor alle 161 maal 161 paren (eerst A gedaan, dan B) geven `warmupKind` en `warmthOf` dezelfde uitkomst als main (0 verschillen). `forgeWorkout.ts#doneBefore` leest de bevroren lijst op dezelfde manier als de oude code.
3. Zou, bergspier-logica: opgelost en expliciet. `mountainMuscles.ts:270` `mainMuscle` leest de bevroren primary, met uitleg erboven; `mountainPickFor` en de check "staat al in je plan" (`mountainMuscles.ts:295`) geven op main en op de tak dezelfde keuze voor kuit, scheen en bilspieren, met en zonder stang en met verschillende uitsluitingen. Swapreden en voorrang bij Ruilen volgen bewust de groeigewichten; dat staat in het besluit.
4. Zou, drempel 0,5 in de tijdsgrens: vastgelegd in `docs/beslissingen/2026-12-01-spiergewichten-gedrag-gelijk.md` en in `forgeTimeCap.test.ts`. Nagerekend: main beschermt 45 oefeningen, de tak 52; erbij front-squat, hack-squat, hip-abduction-machine, hip-abduction-band, side-lying-hip-abduction, cable-hip-abduction en leg-press-quad-biased; er valt er geen af. Klopt met het besluit.

## Nieuwe bevindingen

- Zou, `docs/beslissingen/2026-12-01-spiergewichten-gedrag-gelijk.md:4`: de status voor de tijdsgrens is "voorgesteld, de coördinator neemt het aan of draait het terug". Voor de squash naar main moet de coördinator dat expliciet aannemen (status bijwerken mag alleen nu het nog niet op main staat) of terugdraaien volgens de sectie Terugdraaien. Anders gaat een gedragsverandering naar main met een open besluit.
- Klein, `src/components/forge/ExerciseSheets.tsx:58`: de ondertitel in "Zelfde spier, anders" toont `o.primary`. Elf oefeningen hebben sinds stap 1 geen primary meer (seated-calf-raise, de vier evenwichtsoefeningen, support-hold, dumbbell-pullover, scapular-pull-up, pike-hold, wall-handstand-hold, free-handstand-hold). Daar is de spierregel leeg; alleen een eventuele reden blijft. `topMuscles(o)` uit `engine/muscleVolume.ts` lost het op. Niet in de diff, wel een gevolg ervan.
- Klein, `src/engine/forgeWorkout.ts:1114`: `swapScore` telt de hoofdspieren nu via `topMuscles`, maar de helpers nog via `e.secondary` en `current.secondary`. Bij een oefening zonder primary (de zittende kuitheffing) is de topspier zelf een secondary en telt een gedeelde kuit dan dubbel (3 plus 1). Alleen de volgorde in Ruilen, geen planning.
- Klein, `src/data/loadMuscles.ts:186`: `loadMusclesOf` zonder id valt terug op de nieuwe lijsten. Alle aanroepers in de engine geven een echte `Exercise` met id, dus geen fout nu; wel een valkuil voor een toekomstige aanroep met `{ primary }` alleen. De test in `loadMuscles.test.ts` legt het gedrag vast.

## Wat ik niet controleerde

- `npm run kaart:vergelijk` en `npm run build` (geen uitslag).
- Geen schermen bekeken (dat is Lookout): de nieuwe regel "Helpt licht mee" in ExerciseArtSheet en de lege ondertitel hierboven.
- De inhoud van de nieuwe groeigewichten zelf (de waarden per oefening) niet opnieuw tegen het onderzoek gelegd; dat viel buiten deze hercheck.

OORDEEL: GROEN
