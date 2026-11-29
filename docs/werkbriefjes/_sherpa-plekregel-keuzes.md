# Sherpa Plekregel: eigen keuzes (I-173, I-174, engine-deel)

Tijdelijk: de keuzes van de bouwer voor de coördinator en de UI-Sherpa. Na de squash gaat wat blijft naar een besluit en mag dit bestand weg.

## Bestanden
- `src/engine/placeAdvice.ts#placeAdvice` met test; de API staat bovenaan het bestand. `placeAdviceText` maakt de zinnen.
- `src/engine/routeTarget.ts#hillRepeatsFor` en `firstLoopStyle`; `src/engine/routePlanner.ts#repeatsHill`; test `src/engine/routeLoopForm.test.ts` (de brug).
- De instelling `rijden-advies` in `src/engine/settingsDefs/vandaag.ts`, `src/engine/settingsSummary.ts`, `src/engine/settingsDiff.ts`, `src/storage/databaseSettings.ts`, `src/storage/backupClean.ts` en `src/components/settings/groups/VandaagGroup.tsx`.

## Nooit
- De plekregel plant niets en verplaatst niets. De zin van regel 0 "maak hem langer en rijd" is nog geen voorstel; dat is een eigen voorstel met Akkoord, later.

## Valkuilen
- `RouteTarget.hillRepeats` is een veld in het geheugen, niet opgeslagen: geen migratie. Ontbreekt het (een doel zonder hoogtemeters), dan geldt de oude som en de instelling Welke lus eerst.
- Voor de UI-Sherpa: `components/useRouteSearch.ts` zet nu `resolveRouteStyle(settings.routeStyle)` als eerste lus; vervang door `firstLoopStyle(target, settings.routeStyle)` en geef `modalityKey` mee aan `routeTarget` (heuvel op en af wandelen). `RoutePanel.tsx` en `TrainingBriefing.tsx` hebben een eigen `STYLE_NAME` met Simpel en Avontuurlijk: gebruik `src/engine/sessionRoute.ts#ROUTE_STYLE_NAME` (nu Heen en weer en Rondje). De componenttest `trainingBriefing.render.test.ts` en `routeBlock.render.test.ts` noemen de oude namen nog.
- De plekregel wil `tripDate` uit `src/engine/descentClock.ts#descentClockContext` (de eerste tocht) en de gekozen lus als `loop`.

## Testen
- `npx vitest run src/engine/placeAdvice src/engine/routeLoopForm src/engine/routeTarget src/engine/settingsFoto src/engine/settingsDiff`

## Lees verder
- Keuzes die de opdracht openliet:
  - Herhalingen alleen bij de rol `hills`, de rol `descent` bij een loop (heuvelsprints en afdalen) en de manier `walking_hill_repeats`. Al het andere met hoogtemeters krijgt een Rondje.
  - Bij een duurloop houdt `dropFarOff` het Rondje, ook ver onder de afstand: Heen en weer is daar geen beter alternatief.
  - `firstLoopStyle`: de soort training gaat voor de instelling Welke lus eerst zodra de training hoogtemeters vraagt. "Naar de training" is geen nieuwe optie bij die instelling (de opdracht vroeg precies één nieuwe instelling).
  - De titels van de planner ("6 × de helling op en af", "Heen en terug over hetzelfde pad") noemen geen naam en bleven zoals ze waren. De bestandsnaam en de koersnaam van de GPX volgen de nieuwe namen (`ascend-route-rondje-...`, "ASCEND Rondje 8,2 km").
  - Geen stand `here`: haalt de lus vanaf de start minstens 75 procent, dan is het `none` met oorzaak `fits` en de getallen.
  - Regel E telt pijn van 3 of meer (of erger onderweg, of op het bot, `significantPain`) in de laatste 14 dagen, ook in de achillespees. Pijn van 1 of 2 houdt niets tegen, zoals elders in de app.
  - Regel D: meer dan 16 weken een termijn van 42 dagen, dan 28, dan 14; de laatste 10 dagen geen rit vanwege de afdaling (de ruime kant van 7 tot 10). De klok rekent vanaf de dag van de training.
  - Regel A is absoluut: ook heuvelsprints en afdalen (rol `descent`) krijgt nooit een rit; de klok geldt voor wandelingen en duurlopen.
  - Regel C geldt voor elke wandeling met hoogtemeters, ook zonder bergdoel: dan telt alleen de daling boven het plafond van 150 m, de klok loopt niet.
  - Een sleuteltocht (generale repetitie, eerste keer met tochtgewicht) herkent de regel nog niet; geen veld daarvoor.
  - Een trail of heuvelachtige wedstrijd als doel (regel B punt 2) is een vlag in de invoer, `hillyRaceGoal`; wie hem zet beslist de UI-Sherpa.
  - Een heuvel dichterbij: geen trap, minstens 10 m per klim, lopend of hoogstens 15 minuten rijden (en binnen Rijtijd naar heuvels). Rijden waard: geen trap, wel bergaf, en 30 m per klim of een plek voor een lange tocht; ook een bewaarde plek via `suggestPlace`.
