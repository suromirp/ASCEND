De regel dat historie nooit herschreven wordt, met de uitzonderingen op verzoek van de eigenaar en het append-only patroon.

**Never rewrite historical logs when schedules change.** Completion is
never stored as a flag — a session is "done" the moment a `SessionLog`
exists that references the `PlannedSession` (`engine/sessionStatus.ts`).
One deliberate exception, at the owner's explicit request: a log made by hand
takes over the measured numbers of the watch and keeps its own in
`SessionLog.manualMeasured`, so it can be put back
(`docs/beslissingen/2026-10-22-garmin-is-leidend.md`). A second, of the same
kind: an existing strength log takes over the duration, sets and reps in
reserve of a MacroFactor workout, in the same field (its `strength` part) and
put back with the same `restoreManual`
(`docs/beslissingen/2026-10-22-macrofactor-leidend-voor-kracht.md`, which
refers to the first and leaves it as it was). A new log from a MacroFactor workout
whose file duration is too long (over 300 minutes) takes a duration the user sets in "Duur aanpassen"
when it is made (never empty, so load and leg index keep counting it), and keeps the file's minutes in `SessionLog.fileDurationMinutes`;
nothing existing is rewritten (`engine/macrofactorDuration.ts`,
`docs/beslissingen/2026-10-29-mf-training-te-lang.md`). A third: a log from the watch
can be cut at the beginning and the end (a drive home with the watch still on),
which replaces its duration, distance, climb and heart rate and keeps the old
ones in `SessionLog.trim`, put back by `engine/trimLog.ts#undoTrim`
(`docs/beslissingen/2026-10-24-activiteit-inkorten.md`).
A fourth: a log tied to an intervals.icu activity follows that activity when it is
corrected there. Its measured numbers (duration, distance, climb and descent, heart
rate, cadence) are replaced only when they differ from the fingerprint of the source
kept at linking (`SessionLog.sourceSync.seen`, bound to the activity by `externalId`),
so a change at the source is told apart from something ASCEND did itself. The numbers
from before stay in `sourceSync.updated` and are put back by
`engine/sourceCorrection.ts#restoreSourceUpdate`; a hand-made log keeps (and extends)
its `manualMeasured`; a log cut here (`trim`) is never written over, the new numbers are
only offered; a deleted activity changes nothing. Switch "Correcties uit intervals.icu
overnemen" (`docs/beslissingen/2026-10-25-correcties-uit-intervals.md`).
The same append-only pattern applies to `MilestoneProgress` (the record of
when an Ascent Ladder milestone was actually cleared, vs. the static
`Objective` / `MilestoneDefinition` ladder).
Derived additions to a log follow it too: `detail`, `bestEffort`, `runDetail`, `heightCheck` (the pair of watch climb and map climb along the track, `models/heightCheck.ts`, `docs/beslissingen/2026-11-29-hoogte-ijken.md`), `hrTime` (the seconds per heart rate for the zone bar as a result, zones applied only when read, `models/hrTime.ts`, `docs/beslissingen/2026-11-29-tijd-per-zone.md`) and `forgeLog` are added once, belong to the totals they were read for, and never change a measured number. A damaged one is dropped on import without losing the log.
Which day a log is shown on (`engine/logDay.ts`) is read only: the day of its planned training for a MacroFactor log when that is exactly the day after `completedDate`, else `completedDate`; nothing is stored or rewritten, and everything that computes load, legs or planning keeps `completedDate` (`docs/beslissingen/2026-10-29-dag-van-een-training.md`).
A fifth, at the owner's request ("koppelt hij als voorstel aan de geplande training"): a loose watch or MacroFactor log linked to its planned training after Akkoord (`engine/missedTraining.ts#linkLog`). It only fills an empty `plannedSessionId` on a log from the watch or MacroFactor that hung nowhere, after Akkoord, and keeps the moment in `SessionLog.linkedLater`; no measured number, date or existing reference is ever changed, and undo removes only what was added (`unlinkLog`, `docs/beslissingen/2026-11-01-niet-doorgegaan.md`). Skipping a training that did not happen is a status of the PlannedSession, never a log.

A sixth, at the owner's request (I-235, accepted 1 December 2026): "Dit was eigenlijk", correcting which exercise a strength log entry really was. `strengthData` is never changed; the correction is a layer in `SessionLog.exerciseCorrections` (`entryIndex`, `wasExerciseId`, `nowExerciseId`, `at`) that only applies while the fingerprint still matches, read everywhere through `engine/exerciseCorrection.ts#effectiveStrengthData`, written and undone in one transaction (`storage/exerciseCorrection.ts`, `undoExerciseCorrection`), decision `docs/beslissingen/2026-12-01-dit-was-eigenlijk.md`.
A seventh, at the owner's request (I-415, accepted 13 December 2026): "Sportschool wijzigen", correcting which gym a strength log was really done in. `gymProfileId` is never changed; the correction is a layer in `SessionLog.gymCorrection` (`wasGymProfileId`, `nowGymProfileId`, `at`) that only applies while the fingerprint still matches (`gymProfileId` is still `wasGymProfileId`, absent counts), read everywhere through `engine/gymCorrection.ts#effectiveGymProfileId` (history per exercise, calibration, machine weights; `countsForProfile` and `gymView` then see the gym as it applies), written and undone in one transaction (`storage/gymCorrection.ts`, `undoGymCorrection`), decision `docs/beslissingen/2026-12-13-sportschool-van-een-log-corrigeren.md`. During a running workout the gym can be switched too: sets already done stay, the rest is planned again with the new gym (`engine/gymSwitch.ts`), and the log made at the end gets the gym that is active then. That is a new log, not an exception.
Mornings (`RecoveryMetric`: sleep, resting heart rate, HRV) are not logs: a fetched morning is overwritten by its source at every round, and a morning without a source from an old backup gives way to one with a source on the same day (`engine/morningDouble.ts`, `docs/beslissingen/2026-11-20-ochtend-dubbel.md`, `docs/beslissingen/2026-11-20-ochtend-zonder-bron.md`). That is no exception to the rule above.
