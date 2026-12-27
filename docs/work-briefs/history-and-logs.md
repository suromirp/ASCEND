# History and logs

History is append-only: what a log is, the nine exceptions on request of the owner, how a log is saved, and what a
backup may write.

## Files
- `engine/history/sessionStatus.ts#deriveSessionStatus` derives done from the presence of a `SessionLog`, never from a
  flag.
- `state/logSession.ts#runLogSession` writes a new log; `state/logSave.ts#saveLogWithin` is how a screen reads its answer,
  with a time limit.
- `storage/core/databaseRepos.ts#SessionLogsRepo` holds the logs; its `add` looks and writes in one transaction.
- `engine/integrations/watchAlign.ts#restoreManual`, `engine/history/trimLog.ts#undoTrim` and
  `engine/integrations/sourceCorrection.ts#restoreSourceUpdate` are the ways back for measured numbers.
- `engine/week/missedTraining.ts#linkLog` and `unlinkLog` link a loose log and undo it;
  `storage/week/missedTraining.ts#linkLogNow` writes the link.
- `engine/forge/exercises/exerciseCorrection.ts#effectiveStrengthData` and
  `engine/forge/exercises/gymCorrection.ts#effectiveGymProfileId` read a strength log with its corrections on top.
- `components/history/logForm/manualLog.ts#buildManualLog` makes the log of a form filled in by hand.
- `engine/history/logDay.ts#logDay` says on which day a log is shown;
  `engine/history/trainingDay.ts#trainingDay` which day a new one gets, through `finishDayDefault` in Forge.
- `engine/history/dayCorrection.ts#correctDay` and `undoDayCorrection` are "Dag wijzigen" and its way back.
- `engine/history/valueCorrection.ts#correctValues` and `undoValueCorrection` correct the duration and rating of a log
  made by hand, and undo it; `canCorrectValues` says for which log.
- `storage/goals/milestoneClearing.ts#recordClearedMilestones` adds the line of a cleared milestone.
- In `storage/integrations/`: `backupFile.ts#backupFileText` writes a backup, `backupOpen.ts#openBackupText` reads one and
  `backupApply.ts#applyImportPlan` imports it.
- `engine/forge/program/replacedRows.ts#replacedByPlanRows` says which planned rows, never logs, the planning run may
  remove.

## Never
- Never rewrite an existing `SessionLog` or `MilestoneProgress` because the planning changes, or to put something right.
- Never store completed as a flag, on `PlannedSession` or anywhere else.
- Never make a tenth exception without a request of the owner, a decision in `ascend-admin/docs/decisions/` and its own way
  back. Merging, topping up and another kind (`kindFrom`) are planning, not exceptions: they touch no log.
- Never change the kind of a training that has a log.
- Never change a measured number, a date or an existing reference when a log is linked afterwards: fill only an empty
  `plannedSessionId`.
- Never write new source numbers over a trimmed log: they are only offered.
- Never let load, leg index or planning read the shown day of `logDay`: they keep `completedDate`.
- Never let a deleted activity at the source change a log.
- Never put a backup of the owner in the repository.

## Traps
### Saving a log
- "Yes" of `logSession` means the log is stored, also when a later step fails; that error goes to the banner. A step that
  can fail between the write and that yes makes a screen save again, which gives a loose training a second log.
- "No" can mean that the log was already there, that the write failed or that an earlier attempt still runs. Never throw
  away a draft on it: `state/logSession.ts#settleLogOutcome` looks whether the log is there.
- `LogNotSaved` can come while an earlier attempt still succeeds. Throw nothing away on it, and write nothing that a
  stored log would contradict.
- Read `logSession` through `saveLogWithin`: `saved`, `already`, `failed` or `slow`. After `slow` the log can still land
  (`onLate`), so close or clear nothing.
- Write a new log through `add`, never with `getAll` and then `put`: the lists in memory are not shared between two tabs.
  Wait inside that transaction only for IndexedDB, or it closes.
- Do not put a read-only check before `add`: it reads all logs twice and guarantees nothing extra.
- A loose training has a key only while an attempt runs (`looseInFlight`: same training, same day). Keep its button off
  until saving is done, and free the key only when the row is still its own, or a third attempt writes beside the second.
- An activity of the watch that is on its way is held on `externalId`, also with a `plannedSessionId`; otherwise it lands
  once linked and once loose.
- What a screen does with an outcome is a pure function in `state/logSave.ts` (`formAfterSave`, `cardAfterSave`), not
  logic in the component.
- Use the function made for the place: `tickOff` for one tap on Vandaag and Week, `saveOnCard` for a card,
  `saveOnLogger` for the training screen, `logOrAlready` for the form. The last one keeps "already there" from reading as
  failed.
- A late no after the screen is gone is lost without `reportIfGone`, with a ref that flips on unmount. Only `autoTickLog`
  is silent on purpose.
- On a card, in view means that the screen exists, still shows this activity and is not closing (`onLeave` of
  `useSheetClose`).
- No without a write error on a planned training means still running, never failed: say `LOG_STILL_RUNNING_NOTE` or the
  sentence of the limit, not an advice to try again.
- A notice that suggests tapping again needs a visible outcome for that second tap. When the log lands after all,
  `withdrawStorageNotice` takes the waiting notice back.
- Leaving while saving never clears a draft (`closeClearsDraft`), because the late answer can be no. A late yes clears it
  only when it did not change (`utils/loggerDraft.ts#clearDraftIfSame`).
- Never tell a form to close the app: the draft does not survive that. The way out is Sluiten, and Opslaan goes on again
  by itself (`state/logSave.ts#waitForEarlierSave`), also in `components/forge/session/forgeFinishLog.ts`.
- Switching the kind of a loose training keeps the draft of the first one and never writes a second log
  (`components/history/AdHocLogSheet.tsx#AdHocLogFlow`).

### Reading a log
- Reading `strengthData` or `gymProfileId` straight from a log misses the corrections. Use the selectors, or stand with a
  reason in `exerciseCorrection.scan.test.ts` or `gymCorrection.scan.test.ts`. An import of the selector does not prove
  that the rest of the file uses it.
- The sport that counts comes from `engine/history/sportOfLog.ts#sportOfLog`. `countedSport` or `customSport` alone misses
  older logs that name their sport only in the `templateId`.
- The template of a loose sport comes from `withCountingSports`, never from storage, or the sentence after Gedaan does not
  know the sport (`engine/today/coach.ts`).
- Derived fields (`detail`, `bestEffort`, `runDetail`, `zone2Pieces`, `heightCheck`, `hrTime`, `forgeLog`) belong to the
  totals they were read for. Drop a damaged one without losing the log, and never let one change a measured number.
  The first four stay after `restoreManual`: ask `runClimb.ts#isOnOwnNumbers` first; the weather still counts.
- Check `engine/history/hrTime.ts#isStaleHrTime` before showing `hrTime`. Another gap setting (`maxStepSec`) reads only
  that field again from the kept series.
- A done training shows the duration of the log (`engine/history/sessionStatus.ts#rowMinutes`), never that of the plan;
  without a usable duration it shows no number.
- Opslaan is off under one minute only where the field Duur is visible (`durationTooShort`), or nobody sees why.
- A short training is only text (`engine/today/shortTraining.ts`): it still counts as done, and a log without work sets
  or duration is never called short.

### Dates
- `completedDate` and `completedAt` may never lie a day apart: whoever chooses the first passes the second too
  (`engine/forge/session/forgeSession.ts#finishCompletedAt`).
- Compare the day of a log with a source through `isOnDay` or `madeOn`: "Dag wijzigen" replaces the day.
- A new log can have a `completedAt` in the past. Never count new since a moment on it; compare with what is there, as
  `storage/integrations/backupPreview.ts#logsNotInBackup` does.
- A total per day or week reads the day of a log with `linkedLater`, not that of the plan, and stores nothing for it.
  Then `unlinkLog` puts everything back by itself (`engine/running/shortTest.ts#shortTestDone`).

### Changing and undoing
- A new write over a log without its own way back breaks the agreement. Looking and writing go in one transaction,
  and undoing several goes all or nothing (`storage/week/missedTraining.ts#unlinkLogsNow`).
- Undoing an import removes only loose logs with the same print
  (`engine/integrations/oldRunsImport.ts#oldRunEditPrint`). A new field that the user can change on such a log belongs in
  that print, or undo throws the change away.
- A change record that joins another notice needs its own reverting record (`alsoReverts`), or the Logboek keeps it.
  Test undo for a joined notice too.
- A log the app makes with a `modality` takes the environment of that way of training, not the activity; indoor gets no
  `environment`.
- The fixed id of a milestone line belongs to the milestone, not to the log. Write with `addOnce` and
  `milestoneProgressId`, delete with `deleteIfFromLog`, or you delete another log's line.

- `durationMinutes` stands on the log and in its `cardioData` or `outdoorData`: change and undo both.
- A correction of duration or rating writes no milestone row: the ladder reads the log itself. A row from before
  stays, also when the corrected numbers no longer reach it.
- A closed goal holds its own copy of the time of its log (`engine/goals/goalClosing.ts`): a correction does not reach it.

### Backup and stored shape
- The copy made before an import is plain and whole (`createPreImportSnapshot`); only the file is compact.
- Write a backup file with `backupFileText`, never `JSON.stringify`: repeated texts are stored once. A proposal never
  gets an object with only the key `$tekst`: that is a reference.
- The id of a built-in template never goes away: a file can hold only that id.
- An import writes history as new rows only (`onlyNew` in `storage/core/databaseBackupWrites.ts#applyBackupWrites`). Never
  write the list of `loadCurrentData` back: between the preview and Akkoord a log can be trimmed or unlinked.
- Full restore puts a preference that the backup does not know back to the advice. The list comes from the declared
  settings (`storage/integrations/backupMerge.ts#resetWhenMissingKeys`), not by hand. Data, answers and history stay; a
  choice that steers a running plan goes into `NOT_RESET`.
- Renaming stored templates is a start step, safe to run twice, with exact old names and only for `tpl_kb_` ids. It is no
  schema step and touches no log.
- A start step runs again at every version. Turn one back with a new step that replaces it, and put the old one in
  `engine/core/bootWatch.ts#RETIRED_BOOT_MIGRATIONS`; two side by side undo each other.
- A new state that does not count as missed must pass every total of past without a log: see the brief on Week.
- Test data is made up. Make data that shows the same fault, and name the test after the case.

## Testing
- While working: `npx vitest run engine/history/ storage/history/ state/log logForm trimLog watchAlign sourceCorrection`
- Missed trainings, drafts and corrections: `npx vitest run week/missedTraining loggerDraft exerciseCorrection.scan gymCorrection.scan`
- For a backup: `npx vitest run storage/integrations/ storage/core/`
- `storage/planning/planGolden.test.ts` does not move for this topic; only a planning change moves it (reason in the
  commit), never scenarios A or C.
- `npm run app-map:compare` when a screen changes.

## Read more
- `docs/architecture/history-and-logs.md`
- `2026-10-22-garmin-takes-precedence.md`
- `2026-10-25-corrections-from-intervals.md`
- `2026-11-01-training-did-not-happen.md`
- `2026-11-12-double-log.md`
- `2026-11-14-saving-remainder.md`
- `2026-12-01-this-was-actually.md`
- `2026-12-03-backup-missing-preferences.md`
- `2026-12-22-lean-backup.md`
- `2026-12-10-replaced-trainings-removed.md`
- `2026-12-13-correct-the-gym-of-a-log.md`
- `2026-12-24-a-training-counts-on-the-day-it-began.md`
- `2026-12-27-correct-the-numbers-you-typed.md`
