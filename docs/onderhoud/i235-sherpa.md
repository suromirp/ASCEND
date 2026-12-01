# I-235: verslag van Sherpa (1 december)

Gebouwd op `claude/i235-correctie` volgens `docs/onderhoud/i235-warden-plan.md`. Besluit: `docs/beslissingen/2026-12-01-dit-was-eigenlijk.md`.

## Open

- Akkoord van de eigenaar op de zesde uitzondering. Tot dan zijn `CLAUDE.md` ("Vijf uitzonderingen"), `docs/werkbriefjes/historie-en-logs.md` en `docs/architectuur/historie-en-logs.md` bewust niet aangepast (opdracht van de coördinator); het besluit noemt dat.
- Mag-punt instelbaar blok B (aan of uit in Forge-instellingen) niet gebouwd: aan de coördinator.
- Mag-punt regel "Later aangepast naar X" in het verloop van Forge niet gebouwd; het verloop blijft rauw.

## De zes Moet-punten

1. Vingerafdruk: `effectiveStrengthData` past een correctie alleen toe als op `entryIndex` nog `wasExerciseId` staat en `exerciseById(nowExerciseId)` bestaat; anders niets, en de correctie blijft terug te zetten. Hoogstens één per plek. Getest met MacroFactor-overname en `restoreManual`.
2. Naam: de selector zet id en lijstnaam van de nieuwe oefening; zonder geldige correctie dezelfde array (en `withEffectiveStrength` hetzelfde log). `shownCorrections` geeft "was X" voor het logblad. `checkDataKey` neemt de correcties mee (`correctionKey`).
3. Eén plek plus bewaking: de selector zit in de engine bij elke ingang (strengthHistory, forgeCrossFatigue, forgeWorkout, skillLadder, skillGoal, sportKind, muscleVolume, capability, mountainMuscles, strengthReadiness, forgeCalibration, toestelStanden), plus Forge.tsx, StandList en LogDetailSheet. `src/engine/exerciseCorrection.scan.test.ts` laat elk bestand dat `.strengthData` leest falen als het niet via de selector leest en niet met een reden op de lijst van rauwe lezers staat.
4. Blijvende afgeleiden: keuze b. `newSkillStepProgress` haalt de correcties weg voor het rekent (`withoutCorrections`), dus een correctie schrijft nooit een `SkillStepProgress`. Wat je ziet volgt de correctie wel. `seedStandsNow` staat in het besluit (niet gebouwd).
5. Transactie: `src/storage/exerciseCorrection.ts#correctExerciseNow` en `undoExerciseCorrectionNow`, één readwrite-transactie over `sessionLogs`, met vingerafdruk bij het schrijven en tests met een fout halverwege. Terugzetten haalt alleen de correctie met die plek en dat moment weg.
6. Opslagvorm: optioneel veld, geen hoger schemanummer, geen IndexedDB-versie. `migrateLogExerciseCorrections` in `migrationsLogs.ts`, doorgegeven in `migrations.ts` en in de keten van `backupNormalize.ts`. Getest: oude back-up gelijk, rommel verliest alleen het veld, vervangen neemt mee, samenvoegen laat het log op het toestel staan.

## Wat er is

- Model: `ExerciseCorrection` en `SessionLog.exerciseCorrections` in `src/models/training.ts`.
- Engine: `src/engine/exerciseCorrection.ts` (selector, correctExercise, undoExerciseCorrection, correctionChoices, shownCorrections) en `src/engine/otherDevice.ts` (blok B). `NUANCE_TEXT` in `forgeWorkout.ts` is nu geëxporteerd voor de ondertitel.
- UI A: in het blad van een krachtlog onder Oefeningen staat "Was X" onder een gecorrigeerde oefening en een tekstknop Dit was eigenlijk. Die opent `src/components/ExerciseCorrectionSheet.tsx` (via `Sheet`, dus `useSheetClose`, ref en `SheetGrip`): eerst welke oefening, dan Zelfde beweging en zoeken in de rest; een ladderstap alleen binnen zijn familie. Terugzetten staat in het blad. Schrijven heeft een grens van 15 seconden en een zichtbare uitkomst.
- UI B: onder de lijst in `ExerciseHistorySheet.tsx` het blok Ook op een ander toestel, met de zin dat kilo's van een ander toestel niet te vergelijken zijn.

## Golden

`src/storage/planGolden.test.ts` gebruikt alleen loop-logs zonder `strengthData`; de selector geeft zonder correctie dezelfde array terug. A en C bewegen niet (zie de uitslag van de volledige testronde in de commit).
