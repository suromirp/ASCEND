# I-385: uitslag van de bouw (opbouw van een nieuw Krachtblok)

Datum: 2026-12-12. Tak `claude/i385-volume`, gestart op `claude/i393-opruimen`. Besluit: `docs/beslissingen/2026-12-12-opbouw-krachtblok.md`.

## Wat er gebouwd is

- `src/engine/strengthRamp.ts` (nieuw): de ene rekenregel. Week 1 is per spier de mediaan van de laatste vier weken met logs (`currentLevel`), daarna per week hooguit het percentage of 1 set erbij op wat je de week ervoor echt deed, nooit lager dan de week ervoor, nooit boven het volle volume van het blok. Geen minimum van 4. Een week zonder krachtlog houdt het doel. Een lichte week of rustig terug gaat voor.
- Het weekdoel per spier: `muscleWeekTargets.ts` kreeg `ramp` (plafond per spier); `forgeSlim.ts#weekAimTargets` rekent de opbouw en geeft hem door. Forge slim en Week per spier lezen dus hetzelfde getal.
- Forge bij Vast en Slim: `PlanContext.ramp` in `forgeWorkout.ts`; elke oefening krijgt het deel van zijn hoofdspier van de werksets (`rampSlot`, minstens 1 set). Week per spier toont dezelfde sets (`useMuscleWeek.ts`).
- Boven de training: "Opbouw, week n." en de knop "Deze week volle volume" (`ForgeIntro.tsx`). Die schrijft `forgePlan[blok].rampFull` via dezelfde weg als Stoppen met rustig terug (`useRestartStop.ts`, nu met de algemene `useForgeStop`), met tijdsgrens en zichtbare uitkomst, en rekent opnieuw zolang niets is afgevinkt.
- Wizard: in het overzicht een blok Opbouw met Rustig opbouwen (advies) of Meteen vol en één regel uitleg; de opbouw gaat mee in het Akkoord (`draftStrengthModel`, `mergeForgePlan`, `moveForgePlanEntry` bij I-350). Stap 2 geeft het advies op je echte opkomst (`krachtblokWizard.ts#strengthAttendance`, `attendanceAdvice`), alleen tekst; het aantal en het doel blijven wat je kiest.
- Instellingen bij Forge, Rekenmodel: Rustig opbouwen bij een nieuw blok (advies aan) en Hoeveel erbij per week (10, 15, 20 procent, advies 20). Verklaring, uitleg, waarde, verschillenlijst en groepspagina.
- Opgeslagen vorm: `ramp`, `rampFull`, `rampOn`, `rampStep`, alles optioneel. Gelezen door `cleanForgePlan` en `normalizeStrengthSettings`, net als de lichte week van fase 5; geen migratiestap nodig, oude back-ups blijven gelijk.

## Controles

- `npx tsc -p tsconfig.app.json --noEmit`: groen.
- `npm run lint`: groen, één bestaande waarschuwing (`LegFatigueCard.tsx`).
- `npx vitest run`: 1010 bestanden, 14799 tests groen, waaronder `planGolden.test.ts` (A en C bewegen niet). Nieuwe tests: `strengthRamp.test.ts` (18), opkomst in `krachtblokWizard.test.ts`, historie in `krachtblokAccept.test.ts`. Aangepast: de testmock van `useWizard.test.ts` kreeg `sessionLogs`, de lijst "alles anders" in `settingsDiff.test.ts` de twee nieuwe instellingen, en de instellingenfoto is ververst (alleen de twee rijen erbij, de rest verschuift in nummering).
- `npm run build`: groen.
- `npm run kaart:vergelijk`: alleen het blad Rekenmodel verschilt, met de twee nieuwe rijen (verklaard); 118 schermen gelijk, geen schendingen. De kaart is daarna ververst met `npm run kaart`.
- `npm run kennisindex:vergelijk`: geen verschil.
- Lookout (360, 390, 412 px, vertraagde processor, touch): vaste doorloop Forge en Vandaag groen (geen overloop, geen te kleine tikdoelen of tekst, geen consolefouten). Gericht: stap 2 toont het opkomstadvies, het overzicht toont Opbouw met de keuze, Akkoord werkt, de training toont "Opbouw, week 3." met 1 set per oefening bij Vast, en "Deze week volle volume" haalt de regel weg en rekent met alle sets. Gevonden en verholpen: het overzicht zei "geen kracht" terwijl stap 2 een training per week telde (een oefening die de lijst niet kent telt wel als training, niet als sets per spier); de zin zegt nu dat er geen sets telden voor de spieren van dit blok.

## Niet gecontroleerd of open

- Niet nagespeeld met de back-up van de eigenaar (geen pad gekregen).
- "Deze week volle volume" heeft geen Ongedaan maken; de markering geldt alleen die week. Wil de eigenaar terug, dan is dat een klein vervolg.
- De Vandaag-kaart toont het voorschrift van het blok zonder opbouw, net als bij de lichte week; alleen Forge en Week per spier volgen de opbouw.
- Een spier die je de laatste vier weken niet trainde begint op 0 (1 set per oefening) en stijgt 1 set per week; dat kan langer duren dan het blok. Het overzicht zegt dat eerlijk.
- Week per spier "volgende week" rekent het doel met de opbouw van deze week, zoals het doel daar al altijd met vandaag rekende.
- Geen Warden-review gedraaid; voor main nodig (engine en opslag).
