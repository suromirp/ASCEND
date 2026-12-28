# History and logs

A log says what really happened, so nothing rewrites it. This page explains that rule, its nine exceptions and the
append-only pattern for everything added later.

## Done is a log, not a flag

A session is done the moment a `SessionLog` points at its `PlannedSession`
(`engine/history/sessionStatus.ts#deriveSessionStatus`). Nothing stores completed. The planning can therefore change
freely without touching history, and a training that did not happen is a status of the planned row, never a log.

The same pattern holds for `MilestoneProgress`, the record of when a milestone was cleared: lines are only added, with a
fixed id per milestone, and the ladder itself stays separate.

## The nine exceptions

Each exists on request of the owner, touches only the fields it names, and has its own way back.

1. **The watch leads.** A log made by hand takes over the measured numbers of the watch and keeps its own in
   `manualMeasured`. `engine/integrations/watchAlign.ts#restoreManual` puts them back; from then on what was derived from the source (profile, best effort, own climb count) no longer speaks for the log (`engine/running/runClimb.ts#isOnOwnNumbers`).
   Decision: `ascend-admin/docs/decisions/2026-10-22-garmin-takes-precedence.md`.
2. **MacroFactor leads for strength.** A strength log takes over duration, sets and reps in reserve of the workout, and
   keeps its own in the `strength` part of the same field, with the same way back.
   Decision: `ascend-admin/docs/decisions/2026-10-22-macrofactor-takes-precedence-for-strength.md`.
3. **Trimming.** A log from the watch can be cut at the beginning and the end. `trim` keeps the old duration, distance,
   climb, heart rate and profile; `engine/history/trimLog.ts#undoTrim` restores them.
   Decision: `ascend-admin/docs/decisions/2026-10-24-trim-activity.md`.
4. **Corrections at the source.** A log tied to an intervals.icu activity follows a correction made there, explained
   below. Decision: `ascend-admin/docs/decisions/2026-10-25-corrections-from-intervals.md`.
5. **Linking afterwards.** A loose log from the watch or MacroFactor is linked to its planned training after Akkoord. This
   fills only an empty `plannedSessionId` and keeps the moment in `linkedLater`;
   `engine/week/missedTraining.ts#unlinkLog` removes exactly that. When the link shifts the short test of the week, the
   proposal says so beforehand (`engine/running/linkShortTest.ts#linkShortTestShift`).
   Decision: `ascend-admin/docs/decisions/2026-11-01-training-did-not-happen.md`.
6. **"Dit was eigenlijk".** A layer in `exerciseCorrections` says which exercise an entry really was; `strengthData` stays
   as it was. `storage/forge/exerciseCorrection.ts#undoExerciseCorrection` removes the layer.
   Decision: `ascend-admin/docs/decisions/2026-12-01-this-was-actually.md`.
7. **"Sportschool wijzigen".** A layer in `gymCorrection` says in which gym a strength log really was; `gymProfileId`
   stays as it was. `storage/forge/gymCorrection.ts#undoGymCorrection` removes the layer.
   The machine weights of that training move to the other gym only after Akkoord; that writes the gym profiles, no log.
   Decisions: `ascend-admin/docs/decisions/2026-12-13-correct-the-gym-of-a-log.md` and
   `ascend-admin/docs/decisions/2026-12-22-machine-weights-move-with-the-gym.md`.
8. **"Dag wijzigen".** The owner puts a finished training on another day. `completedDate` and `completedAt` are replaced
   and `dayCorrection` keeps the old ones; `engine/history/dayCorrection.ts#undoDayCorrection` puts them back.
   Decision: `ascend-admin/docs/decisions/2026-12-24-a-training-counts-on-the-day-it-began.md`.
9. **"Duur en zwaarte".** The owner corrects the duration and the rating (`rpe`) of a log made by hand. Both are replaced
   and `valueCorrection` keeps the first ones, only of what was corrected;
   `engine/history/valueCorrection.ts#undoValueCorrection` puts them back. Not while the watch or MacroFactor leads
   (`canCorrectValues`): what they took over holds the corrected numbers, and the way back returns with those.
   Decision: `ascend-admin/docs/decisions/2026-12-27-correct-the-numbers-you-typed.md`.

### How a correction at the source is recognised

`sourceSync` keeps the numbers the source gave last, as a fingerprint bound to the activity. A number that differs from
the fingerprint changed at the source and is taken over; a number that differs only from the log was changed by ASCEND
and is left alone. A log without a fingerprint only gets one.

The numbers from before stay available for `engine/integrations/sourceCorrection.ts#restoreSourceUpdate`. A trimmed log is
never written over: the new numbers are offered in its sheet. A field that is gone at the source stays, and a deleted
activity changes nothing.

### How a layer works

A correction holds the old and the new value and applies only while its fingerprint still matches: the entry still has the
old exercise, or the log still has the old gym. Otherwise it is ignored without an error and can still be removed. Every
calculation reads through `engine/forge/exercises/exerciseCorrection.ts#effectiveStrengthData` or
`engine/forge/exercises/gymCorrection.ts#effectiveGymProfileId`.

A few places read the raw data on purpose, such as the course of a Forge workout, the comparison with a MacroFactor file
and the steps of a skill goal: what they store may not depend on a correction that can be removed.

## What is no exception

- Merging, topping up, an exercise that comes back (`forgeAdd`, `mergedInto`) and another kind of run (`kindFrom`) change planned rows only.
- Switching gym during a workout keeps the sets you did and plans the rest again
  (`engine/forge/exercises/gymSwitch.ts#regymWorkout`). The log at the end gets the gym that is active then.
- The planning run may remove a skipped row that the plan itself replaced and that was never done
  (`engine/forge/program/replacedRows.ts#replacedByPlanRows`). A row with a log is never removed. A row of yours goes only
  as part of a catch-up that the plan replaced on both sides.
- Mornings are not logs. A fetched morning is overwritten by its source, and a morning without a source gives way once
  another one of that day holds all its numbers (`engine/body/morningDouble.ts`).

## Derived additions

`detail`, `bestEffort`, `runDetail`, `zone2Pieces`, `heightCheck`, `ground`, `hrTime` and `forgeLog` are added once and belong to the
totals they were read for. They never change a measured number, and a damaged one is dropped on import without losing the
log. `hrTime` keeps seconds per heart rate; zones are applied when it is read, so a new threshold changes no log.

`ground` holds only the shares paved and unpaved of a run, never a place. `groundAnswer` is your own answer to "Waar liep
je?" beside it: it changes nothing else, goes before the map and the same tap takes it away.

`leftOut` names the exercises a Forge training left without a ticked work set, written together with the log and never
changed after it. An older log lacks it, which means unknown and not none.

`fileDurationMinutes` keeps the minutes of a MacroFactor file whose duration was too long to be true. No screen sets it,
and logs that carry it keep it.

## The day of a log

`engine/history/logDay.ts#logDay` shows a MacroFactor log on the day of its planned training when that is exactly the day
after `completedDate`: begun before midnight, finished after. Only display uses it. Load, leg index, readiness
and planning stay on `completedDate`.

A new Forge log gets the day the training began, within 60 days back, or the planned day when the training touched it:
begun or ended on it, or begun before 04:00 in the night after it (`engine/history/trainingDay.ts#trainingDay`). Without a
ticked set it gets the planned day when that has passed, else today. A watch activity follows the same rule for the night.

## The planned length behind you

A log says what was done; what was planned is worked out from the program. `engine/planning/passedLengths.ts` therefore
keeps the planned minutes of a day that is over, under the meta key `passedLengths` and as an optional field in the
backup. It is no history of what you did: no log holds it or is changed by it. Of a day from before the app kept them
`lengthKnown` says no, and nothing is shown or judged.

## Saving

`state/logSession.ts#runLogSession` answers yes as soon as the log is stored; milestones and pain follow after that. The
repository looks and writes in one transaction, so two tabs cannot store the same training twice. A screen waits at most
ten seconds and then says that saving still runs; a form waits up to thirty seconds more for the earlier attempt
(`state/logSave.ts#waitForEarlierSave`).

After a training that the watch ticked off, `components/integrations/WatchAskSheet.tsx` asks how it went and adds only the
answer. `engine/integrations/activityFit.ts` judges whether an activity fits the planned training by duration, walking pace
and heart rate; it never changes one. Walking begins at 10:00 per km, or past your own easy pace when a slow test puts that
beyond it, and at 12:00 for everybody.

## The screen after a training opens by itself

For a training the watch ticked off, the full screen opens by itself on Vandaag
(`engine/history/done/doneAuto.ts`, `components/history/done/DoneAutoHost.tsx`): once per training, only of today or
yesterday, oldest first, never over a sheet, moment or running training. The setting "Scherm na je training" switches it
off. A recovery session has no such screen.

- "Once" is `shown` on the note of the tick-off (`AutoLogged`), device only like the note itself: no backup field and no
  migration. A training that never got its turn, because the screen was closed first, comes at the next start.
- The question how it felt writes only `subjectiveFeel`, through the same `setLogFeedback` as the sheet. The other
  questions, and "Klopt niet" while the note is still `asking`, are in that sheet, opened from the screen.
- The card on Vandaag stays while the note is `asking`, also after that answer: it names the answer and opens the sheet
  with it filled in. A partial answer never closes the only way to the other questions (effort, pain).
- Whether the screen asks is judged when it opens, so nothing on it disappears while you read.
- It takes no taps for its first 600 ms (`AUTO_TAP_GUARD_MS`).

After strength the verdict and the rows must add up by eye (`engine/history/done/doneAsked.ts`, `doneSets.ts`):

- Every asked set done: "Alles gedaan". Some missing: the asked sets you did ("16 van 24 sets gedaan"), under it the
  asked exercises with at least one work set. Without a known plan: only the sets done.
- A set you added and an added exercise are in neither number; their row says "extra", also beside a set of the plan
  you skipped.
- A row says "3 × 6" only when every set did 6 reps and Forge asked no other number. One weight stands once; different
  weights stand per set, under their reps, at most six in a row. A set without a known weight leaves its place empty,
  never zero, and a row without one real weight has no line of weights.
- The screen speaks with one voice about tomorrow (`engine/history/done/doneTomorrow.ts`). Work added by this screen
  is only what this training left out and comes back tomorrow; an earlier leftover changes nothing. Then "Morgen" names
  it (the minutes stay on the card), says neither "gewoon trainen" nor "houd het rustig", and legs that are not fresh
  stay said.
- The note of the coach then loses only its advice (`engine/today/coach.ts#noteBesideAddedWork`): "Houd het morgen
  rustig" after "Slechter", "Houd je volgende training rustig" after a hard run (with nothing worth saying left there is
  no note). "Morgen liever geen zware beendag" after a sport always stays. The note keeps the room of the longer one, so
  "Ongedaan maken" moves nothing under the finger.

## A done training opened again

A tap on a done training (calendar, logbook, Week, week review, Vandaag, the test line) opens `LogView`: the screen
after a training, looking back, or the log sheet for a recovery session
(`engine/history/done/doneLookBack.ts#opensDoneScreen`).

- Looking back has no queue, tap guard, `shown` note, quote or brake record, and the main button is "Sluiten". The tile
  about tomorrow stands only under a log of today (`engine/history/done/doneTomorrow.ts#doneTomorrow`).
- How it felt can be answered only while the card after a tick-off would still ask (`lookBackFeel`); an older answer is
  one line.
- The advice for next time stands only under the newest run of its template or kind
  (`engine/history/done/doneScreen.ts#doneScreen`, `lookBack`).
- An older run fetches no series by itself (`mayAskSeries`).
- Everything you can change stays in `components/history/LogDetailSheet.tsx`, behind "Aanpassen en meer" with `manage`:
  without what the screen already says. A new function of that sheet belongs there too, and a verdict you have to see
  also stands on the screen (`components/history/done/DoneMoment.tsx`).

## Backup and history

An import only adds history: logs, milestones, proposals, series and mornings are written as new rows, checked in the same
transaction. A backup file stores repeated texts of proposals once and puts one record on a line, so it stays readable.
Before an import the app keeps a copy of the device, so an import can be undone.
