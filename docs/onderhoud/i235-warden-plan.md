# I-235: oordeel van Warden over het plan van Pathfinder (1 december)

Getoetst: het plan van 30 november (A: correctie "Dit was eigenlijk", B: blok "Ook op een ander toestel") tegen de code in `/home/user/ascend` (alleen gelezen, niets gewijzigd). Gelezen: `.claude/agents/reviewer.md`, `CLAUDE.md`, `docs/kennisindex/README.md`, `docs/werkbriefjes/historie-en-logs.md`, `docs/architectuur/historie-en-logs.md`, de I-235-regels in `docs/backlog.md` en `.claude/coordinator/overdracht.md`. Niet gedraaid: tests, lint, build (er is nog geen code).

Oordeel: het plan is goed van opzet (een overlay naast `strengthData`, geen herschrijven, pure selector, terugzetbaar). Het is nog niet akkoord om te bouwen: zes Moet-punten hieronder. Met die zes erin: akkoord voor de bouw.

## Wat de code zegt

Lezers van log-oefeningen (`strengthData`, `exerciseId`, `exerciseName` op een log) die niet in het plan staan:

- `src/engine/skillGoal.ts#logsOnLadder` en `clearedSkillSteps` lezen `e.exerciseId` uit logs. Via `goalReadinessFor.ts` en `storage/skillGoals.ts#recordSkillSteps` wordt daaruit een blijvende rij `SkillStepProgress` geschreven (append-only, zonder verwijzing naar het log).
- `src/engine/sportKind.ts#isBodyweightLog` leest `x.exerciseId`; de functie erboven matcht op `exerciseName`. Gebruikt door `components/logbook/sportLook.ts#lookOfLog` (icoon en label in het logboek).
- `src/engine/trainingStyle.ts`, `ladderAddProposal.ts` en `skillStepProposal.ts` lezen logs via `ladderState` (skillLadder). Gedekt zodra skillLadder de selector gebruikt, maar ze horen in de testlijst.
- `src/engine/forgeWorkout.ts#planState` roept `exerciseHistories` en `crossHistory` aan; `src/pages/Forge.tsx` (r. 77) en `src/components/stand/StandList.tsx` (r. 41) ook. Gedekt als de selector binnen strengthHistory en forgeCrossFatigue zit, niet als hij alleen bij een scherm zit.
- `src/components/forge/useForgeStands.ts` en `StandList` geven logs aan `toestelStanden.ts#usedKgFromLogs`; `storage/machineStands.ts#seedStandsNow` schrijft daar eenmalig standen uit (blijvend).
- `src/components/LogDetailSheet.tsx` r. 69 toont de namen uit `strengthData`; r. 479 geeft `log.strengthData` aan `ForgeLogSheet` (`engine/forgeLog.ts#linesPerSet` koppelt het verloop aan oefening en rij).
- Planner-routes in `src/storage/` lezen logs rechtstreeks met `SessionLogsRepo.getAll()` en voeren ze aan de engine: `weeklyPrescriptionStep.ts`, `databaseHorizon.ts`, `horizonPlan.ts`, `weekLoadPlan.ts`. Een selector die alleen in `state/` of in een scherm zit, mist die.
- Alleen tellers, id-ongevoelig (mogen rauw blijven): `completionSummary.ts`, `durationLearning.ts`, `sessionActions.ts`, `shortTraining.ts`.
- Moeten rauw blijven (ze werken met wat er echt staat of met het bronbestand): `macrofactorSame.ts` (matcht op `exerciseName` tegen het MacroFactor-bestand), `macrofactorEnrich.ts` (per index), `macrofactorLead.ts`, `macrofactorLink.ts`, `macrofactorSets.ts`, `watchAlign.ts` (restoreManual), `storage/macrofactor.ts`, `state/logSession.ts`, `components/logForm/manualLog.ts`, `forgeFinishLog.ts`, `storage/migrationsLogs.ts`, back-up en export, en het verloop in `ForgeLogSheet`.
- `weekReview.ts` (weekterugblik) leest geen oefeningen: niet nodig.

Routes die `strengthData` van een bestaand log vervangen, zodat `entryIndex` naar iets anders kan wijzen: `macrofactorLead.ts` (MacroFactor neemt kracht over, r. 76 en 77), `watchAlign.ts#restoreManual` (r. 230 tot 232, zet de oude terug), `storage/macrofactor.ts` r. 177 (aanvullen), en de importschoonmaak in `migrationsLogs.ts` (`migrateLogSets`, `cleanSet*`).

Opslag: `SessionLog` krijgt alleen een optioneel veld. Precedent: `linkedLater`, `forgeLog`, `fileDurationMinutes` kwamen zonder hoger `schemaVersion` (`CURRENT_BACKUP_SCHEMA_VERSION = 6` in `storage/backupTypes.ts`) en zonder IndexedDB-versie; elk veld heeft een eigen schoonmaak in `migrationsLogs.ts`, doorgegeven in `migrations.ts` r. 57 en in de keten van `storage/backupNormalize.ts` r. 68. Samenvoegen bij import schrijft logs met `onlyNew` (`databaseBackupWrites.ts` r. 118 tot 120): een log dat al op het toestel staat wordt niet overschreven, dus een correctie uit een back-up komt bij samenvoegen niet aan op een toestel dat dat log al heeft. Zo werken `trim` en `linkedLater` ook.

Golden: `src/storage/planGolden.test.ts` gebruikt alleen loop-logs zonder `strengthData`. Met een selector die bij geen correctie hetzelfde teruggeeft bewegen A en C niet.

## Moet (blokkerend)

1. Vingerafdruk op elke correctie. `entryIndex` alleen is broos: MacroFactor-overname, `restoreManual` en aanvullen vervangen `strengthData`. De selector past een correctie alleen toe als `strengthData[entryIndex].exerciseId === wasExerciseId` (en de nieuwe id bestaat in de lijst, `exerciseById`); anders negeert hij haar zonder fout, zoals `sourceSync.seen` werkt. De correctie blijft dan staan en is nog terug te zetten. Hooguit één correctie per `entryIndex`; opnieuw corrigeren is terugzetten plus nieuw, in één transactie. Tests: correctie, daarna MacroFactor-overname en restoreManual, de selector doet niets verkeerds.

2. De selector zet ook `exerciseName`. Lezers vallen terug op de naam (`strengthHistory.ts#exerciseKey`, `sportKind.ts`, `toestelStanden.ts#usedKgFromLogs` via exerciseKey). Met alleen een nieuwe id en de oude naam toont het logboek de verkeerde oefening en kan een naamtak de oude kiezen. De selector geeft de lijstnaam van de nieuwe oefening en houdt de oude id en naam apart bij voor "was X" in LogDetailSheet. Bij geen correctie geeft hij exact dezelfde array terug (zelfde referentie): golden, memo's en `checkDataKey` blijven gelijk.

3. Eén plek, plus een bewakingstest. Het plan noemt lezers één voor één en mist er al een paar (skillGoal, sportKind/sportLook, LogDetailSheet-namen). Zet de selector in de engine bij de ingang van elke berekening (strengthHistory, forgeCrossFatigue, skillLadder, skillGoal, sportKind, muscleVolume, capability, mountainMuscles, strengthReadiness, forgeCalibration, toestelStanden, prescriptionCheck via strengthHistory), zodat ook de planner-routes in `storage/` hem krijgen. Voeg een test toe die elk niet-testbestand in `src/` dat `.strengthData` leest vergelijkt met twee lijsten: gebruikt `effectiveStrengthData`, of staat op de lijst van rauwe lezers hierboven met een reden. Een nieuw bestand zonder plek op een lijst laat de test falen.

4. Blijvende afgeleiden. Een correctie naar een ladderstap kan via `recordSkillSteps` een `SkillStepProgress` schrijven die geen bron heeft en dus niet terug te zetten is; de terugzetfunctie moet alles weghalen wat de correctie toevoegde (regel uit het werkbriefje). Kies één: (a, advies) de correctie bewaart de ids van de stapregels die erdoor ontstonden (`clearedSkillStepIds`, zoals `manualMeasured.clearedProgressIds`) en terugzetten haalt precies die weg, in dezelfde transactie; of (b) `recordSkillSteps` leest bewust rauw en dat staat in het besluit. Ook vastleggen: `seedStandsNow` neemt standen maar één keer over; een correctie verandert al gezaaide standen niet (in het besluit noemen, niet bouwen).

5. Schrijven en terugzetten in één readwrite-transactie over `sessionLogs` (en de meta-sleutel `skillGoals` bij 4a), naar het voorbeeld van `storage/missedTraining.ts#linkLogNow` en `unlinkLogsNow`: lezen, vingerafdruk toetsen, schrijven; alles of niets, met een test met een fout halverwege. Nooit `getAll` gevolgd door `put` buiten de transactie. Terugzetten haalt alleen de eigen correctie weg (op `id` of `entryIndex` plus `at`), nooit een ander veld. De terugzetfunctie heet en staat in het besluit en het werkbriefje.

6. Opslagvorm. Optioneel veld zonder hoger `schemaVersion` en zonder IndexedDB-versie, met een schoonmaak `migrateLogExerciseCorrections` in `migrationsLogs.ts`, doorgegeven in `migrations.ts` en toegevoegd aan de keten in `backupNormalize.ts` r. 68: elke regel heel (geheel getal `entryIndex` vanaf 0, niet-lege strings, `at` een moment, unieke `entryIndex`), een kapotte regel valt weg, een lege lijst laat het veld vallen, het log blijft altijd. Back-up gaat via `backupFileText` (vanzelf). Tests: een oude back-up zonder het veld importeert gelijk; een bewerkte met rommel verliest alleen het veld; vervangen neemt de correctie mee; samenvoegen met `onlyNew` laat het log op het toestel staan (gedrag zoals `trim`, in het besluit noemen).

## Mag (niet blokkerend)

- Keuzelijst bij "Dit was eigenlijk": eerst dezelfde familie (`FAMILY` in `data/exerciseFamilies.ts`), dan zoeken. Een ladderstap uit `FAMILY_ONLY` alleen binnen de eigen familie, zoals Ruilen (`forgeWorkout.ts` r. 1202).
- Een correctie naar een oefening die al in hetzelfde log staat: test dat `exerciseHistories` twee ingangen van één sleutel in één log goed optelt.
- Raak: `comparisonRows` zoekt het voorschrift op sleutel; na een correctie vindt hij de nieuwe sleutel meestal niet in het sjabloon, dus geen rij. Leg dat vast in een test in plaats van een aparte uitzondering te bouwen; alleen als de test faalt een expliciete uitsluiting.
- Planning: een correctie verandert invoer van de weekprescriptie zoals een nieuw log dat doet; de bestaande route (vragen of toepassen in `weeklyPrescriptionStep.ts`) blijft de enige. Geen nieuwe stille route; één zin in het blad dat Forge de volgende gewichten erop aanpast.
- Verloop (`ForgeLogSheet`) blijft rauw: het zegt wat er in Forge gebeurde. Eventueel een regel "Later aangepast naar X".
- B: het blok leest ook via de selector (een gecorrigeerde set staat bij het juiste toestel). Geen verhouding, geen verschil in kilo, geen lijn, geen sortering op gewicht; per toestel de laatste sessie met kilo en herhalingen zoals ze waren. Lichaamsgewicht-oefeningen en ladderstappen (`FAMILY_ONLY`) niet als "ander toestel" tonen. Nuance (`hinged`, `single`, `preacher`) als ondertitel. I-236 (verhouding) blijft later.
- De terugzetknop met een vaste zin en zichtbare uitkomst, met tijdsgrens (CLAUDE.md: elke knop die wacht).
- Instelbaar: het blok B kan aan of uit in Forge-instellingen (`settingsDefs/forge.ts`, standaard aan), als de coördinator dat een keuze van de app vindt.

## Documenten

- Nieuw besluit `docs/beslissingen/2026-12-0x-dit-was-eigenlijk.md` (sjabloon): zesde uitzondering, op verzoek van de eigenaar (I-235, 30 november), veld, vingerafdruk, terugzetfunctie, keuze bij Moet 4, gedrag bij import. Plus een regel in `docs/kennisindex/bronnen.json` en `npm run kennisindex`.
- Werkbriefje `historie-en-logs.md`: bij Bestanden de engine- en opslagfunctie; bij Valkuilen de vingerafdruk en de lijst rauwe lezers. Architectuur `historie-en-logs.md`: alinea "A sixth".
- `CLAUDE.md` ("Vijf uitzonderingen") niet aanraken; de coördinator vraagt de eigenaar met een vraagkaart en past het pas na akkoord aan. Tot dan noemt het besluit dat CLAUDE.md achterloopt.

## Golden en tests

- Bewegen nooit: `src/storage/planGolden.test.ts` (A en C). Geen correctie toevoegen aan de golden-fixtures.
- Raken (draaien en waar nodig aanvullen): `src/engine/strengthHistory.test.ts`, `prescriptionCheck.test.ts`, `forgeCalibration.test.ts`, `muscleVolume.test.ts`, `capability.test.ts`, `skillLadder.test.ts`, `skillGoal.test.ts`, `skillGoal.midnight.test.ts`, `skillGoalGeneral.test.ts`, `mountainMuscles.test.ts`, `strengthReadiness.test.ts`, `forgeCrossFatigue.test.ts`, `toestelStanden.test.ts`, `macrofactorLead.test.ts`, `macrofactorEnrich.test.ts`, `forgeLog*.test.ts`, en de werkbriefjeslijst: `npx vitest run src/engine/watchAlign src/engine/trimLog src/engine/sourceCorrection src/engine/missedTraining src/state/logSession src/state/logSave src/storage/trim src/storage/sourceCorrection src/storage/missedTraining src/storage/backup`.
- Nieuw: `src/engine/exerciseCorrection.test.ts` (selector: identiteit zonder correctie, vingerafdruk, naam, onbekende id), `src/storage/exerciseCorrection.test.ts` (transactie, fout halverwege, terugzetten, skillstap bij 4a), schoonmaaktest bij de back-uptests, de bewakingstest van Moet 3, en een test voor het pure blok B.
- `npm run kaart:vergelijk` (LogDetailSheet en ExerciseHistorySheet veranderen).

## Bouwlijst voor Sherpa (opus)

1. `git log origin/main --grep "I-235"` en `--grep "I-234"`: I-234 moet op main staan (de schijvenpers is het hoofdgeval). Branch `claude/i235-ander-toestel`, eigen worktree.
2. Model: `ExerciseCorrection { entryIndex, wasExerciseId, nowExerciseId, at }` (plus `clearedSkillStepIds?` bij 4a) en `SessionLog.exerciseCorrections?` in `models/training.ts`, met commentaar zoals de andere velden.
3. Engine: `src/engine/exerciseCorrection.ts` met `effectiveStrengthData(log)` (Moet 1 en 2), `correctExercise(log, …)` en `undoExerciseCorrection(log, …)` als pure functies, plus tests.
4. Schoonmaak: `migrateLogExerciseCorrections` in `migrationsLogs.ts`, export in `migrations.ts`, keten in `backupNormalize.ts`, tests (Moet 6).
5. Lezers omzetten volgens Moet 3, met de bewakingstest erbij; `checkDataKey` neemt de correcties mee (volgt vanzelf als de sleutel uit de effectieve data komt; test het).
6. Opslag: `src/storage/exerciseCorrection.ts` met `correctExerciseNow` en `undoExerciseCorrectionNow` in één transactie (Moet 4 en 5), tests met fout halverwege.
7. UI A: knop bij Oefeningen in `LogDetailSheet.tsx`, keuzeblad door `useSheetClose` met `SheetGrip`, alleen tokens en `ui.tsx`; namen via de selector met "was X"; terugzetten met zichtbare uitkomst en tijdsgrens.
8. B: pure functie (bijvoorbeeld `engine/otherDevice.ts`) en het blok onder de lijst in `ExerciseHistorySheet.tsx`, volgens de Mag-regels.
9. Documenten: besluit, `bronnen.json`, `npm run kennisindex`, werkbriefje en architectuur; CLAUDE.md niet.
10. Controles: `npx tsc -p tsconfig.app.json --noEmit`, `npm run lint`, `npx vitest run` (golden ongewijzigd), `npm run build`, `npm run kaart:vergelijk`, `npm run kennisindex:vergelijk`; zoek op U+2013 en U+2014 in de wijziging. Commit met `Klaar: I-235`. Daarna Warden en Lookout op de code.

Niet akkoord voor de bouw zoals het plan nu staat; akkoord zodra Moet 1 tot 6 in het plan zijn opgenomen.
