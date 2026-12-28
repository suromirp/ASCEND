# Forge

Strength training: the session, the prescription per exercise, adjusting, the course and the block.

## Files
- `components/forge/session/forgeWorkout/ForgeWorkout.tsx#ForgeWorkout` the screen and the guard of the one session.
- `engine/forge/session/forgeWorkout/planExercise.ts#planWorkout` the prescription per exercise and its rows.
- `engine/forge/session/forgeShown.ts#forgeShown` the exercises Forge shows after time cap and ladder.
- `engine/forge/session/forgeSlots.ts#forgeSlotsFor` the exercises of a training with steps, additions and top-ups.
- `engine/forge/session/forgeSession.ts#activeSeconds` the clock as a sum, breaks, a training left open, the day.
- `utils/forgeSessionStore.ts#readSession` pointer and draft in localStorage;
  `components/forge/session/forgeDraft.ts#WorkoutDraft` is the shape of the draft.
- `engine/forge/session/forgeReckon.ts#reckonAfterTick` reckons along after each set;
  `forgeAdjust.ts#suggestLighter` and `forgeHeavier.ts#suggestHeavier`.
- `engine/forge/session/superset.ts#supersetTurn` a superset.
- `engine/forge/session/leftOutExercise.ts#planLeftOut` a left-out exercise comes back.
- `engine/forge/session/forgeLog/cleanForgeLog.ts#cleanForgeLog` the course of a training.
- `strengthModel/prescribe.ts#prescribe` estimated strength, fatigue and the weight for next time. Pass `fatigueStart`
  (`strengthHistory.ts#fatigueStartOf`), or a new exercise starts at 3%.
- `strengthSettings/strengthSettings.ts#resolveStrengthSettings` every Forge setting with its advice.
- `engine/forge/session/assumedSets.ts#confirmedAssumed` what a ticked set without an own RIR says.
- `exercises/learnedWeights.ts#learnedAfterTick` the weights of a machine;
  `gymDevice.ts#gymView` machines per gym.
- `engine/forge/exercises/gymGear.ts#regearWorkout` dumbbells, bars and plates corrected in a training.
- `engine/forge/session/forgeTimeCap.ts#capSlots` and `muscleBudget.ts#trimByBudget` shortening.
- `engine/forge/session/forgeSlim.ts#weekAimTargets` the weekly goal per muscle.
- `engine/forge/program/strengthBlock.ts#strengthBlockView` the block; `blockReview.ts` what it brought.
- `engine/forge/program/focusPlan.ts#focusPlan` emphasis; `weekFromRules.ts#weekFromRules` the week;
  `exerciseOrder.ts#exerciseOrder` the order within a training.
- `forge/strengthBlock/BlockScreen.tsx` Krachtblok; `storage/forge/strengthBlockAccept.ts#acceptStrengthBlock` its Akkoord.
- `engine/forge/program/strengthLevel.ts#levelNow` the level; `engine/forge/program/lightWeek.ts#lightRows` light weeks.
- `engine/goals/skillLadder.ts#ladderState` the calisthenics ladders; `engine/goals/stepSwaps.ts#withStepSwaps` steps.
- `engine/forge/muscles/mountainMuscles.ts#mountainMusclesShort` the mountain muscles.

## Never
- Write to an existing log. Afronden makes a new log, and there is at most one Forge session. A machine weight lives
  only in the gym profile, never in a log.
- Count sets without `isWorkSet` (`engine/forge/session/workSets.ts`). A warm-up set is stored but does not count.
- Leave out a warm-up set later in silence: on a warm pattern it stays, dimmed and with one sentence
  (`engine/forge/session/warmupLater.ts`). The fields `warmAlready` and `warmFrom` never go into the log.
- Change the planning or a template from Forge, also not from the block "Hoe goed kent Forge je". The time cap and
  Lichter touch only the screen. Exception: with Akkoord "Spieren voor de berg" may add an exercise and the step proposal
  may put an exercise on another ladder step; the running session does not change.
- Guess the RIR asked of an old set without `rirAsked`; such a set does not count for the prediction.
- Recognise a training by a template id: use `engine/planning/scheduler.ts#isLegHeavyTemplate` and roles.
- Put the drawings in `globPatterns` of `vite.config.ts`. A changed drawing keeps `public/exercise-art/LICENSE.md` and
  `public/exercise-art/ATTRIBUTION.md` true.

## Traps

### Session, draft and Afronden
- A session starts at the first real action, not at opening. A pointer whose template is gone or whose planned session
  is logged is dead and goes; a planned session that disappeared or was skipped does not.
- Drop the draft only when the log is stored or already was (`state/logSession.ts#settleLogOutcome`). After a write
  error the sheet and the draft stay, and `components/forge/session/FinishSheet.tsx` says so.
- While an earlier attempt runs, Opslaan is off
  (`components/forge/session/forgeFinishLog.ts#forgeExitLabel`). Trying again makes a new log, never overwrites one.
- An open training never disappears in silence. Verder and Afronden first make it a pause
  (`utils/forgeSessionStore.ts#parkSession`); Verwijderen needs a second tap.
- Forge without its own pointer never writes back (`utils/forgeSessionStore.ts#mayWriteDraft`). The flag "this
  session wrote before" follows the result of `writeSessionPointer`, not the attempt, or nothing is saved any more.
- A question the clock repeats remembers that you closed it
  (`engine/forge/session/forgeSession.ts#askBreakNow`).
- Afronden proposes the day of the last ticked set in the time zone of the phone, also when planned
  (`engine/forge/session/forgeSession.ts#finishDayDefault`). A log can have another `completedDate` than the planned day.
- That moment reads only ticked rows; a set ticked again counts the first time (`firstDoneAt`, draft only).
  With a chosen day the time is the last set of that day (`lastWorkMomentOn`), and 12:00 only without a set that day.
- The choice sheet of the pill keeps the session it opened for (`engine/forge/session/forgeSession.ts#pillSlot`).
- What Forge freezes in an open session (steps, additions, the accepted calibration set) also goes into the draft,
  or `mergeDraft` swaps an untouched exercise after a reload. "Uit deze training halen" removes it from the draft too.
- What Forge puts in at opening must survive a new plan (Lichter on or off, a replanned draft). A row of
  Forge is not a row of yours (`engine/forge/session/forgeInput.ts#touchedInDraft`).
- Count the exercises Forge shows only through `forgeShown`, also for the card on Vandaag. Vandaag shows no "Training starten" beside the pill.
- The time cap leaves an exercise you added to the running session alone, on purpose (`sessionExtras.ts`).

### Reckoning along, lighter and heavier
- During a training Forge raises a weight for that training alone, never on a set you changed or that is under way
  (`busyRows` in `tickActions.ts`); the step up for next time belongs to the prescription. `reckonAfterTick` and the back-off sets raise only reps.
- Whatever restores or raises after a tick must work on the rows from before `reckonAfterTick`, or take its change along
  (fixed order in `settleAfterTick` and `settleAfterRir`). Test the whole chain: tick, "Hoeveel over?", tick, "Hoeveel over?".
- In the course `bijgestuurd` is your choice, `meegerekend` Forge's.
- `estimateSet` keeps its limit. The capped estimate (`estimateSetAtLeast`) is only for heavier inside the training.
- The strength of a set is never less than its own prescription implies while no set of today went otherwise
  (`engine/forge/session/forgeReckon.ts#plannedStrength`); a new reader of that strength needs the same floor.
- After a tick Forge may lower the next open set it estimates below the range, but only a weight it carried itself. A
  weight you typed stays; `lighterForEstimate` has a proposal for that case, which no screen shows.
- The estimate never goes over the top of the range, nor in the set you changed. With equal sets every set you put
  on a new weight counts as changed; more than the limited `forgeReps` counts as better.
- A typed weight above Forge's own never asks more reps than Forge asked there. Forge writes a row only through
  `workoutRow.ts#forgeWrites`, or old `planReps` come back. In a log `repsAsked` and `weightKgAsked` can be of two weights;
  do not swap one.
- An open goal or a set to failure has no top: `OPEN_ROOM` keeps out a much lighter weight with many more reps.
- To failure or open: after a heavy set the next may be one rep under the bottom (`floorOf`), so the weight drops one
  step. A stack step landing well above the goal is refused (`JUMP_ROOM`).
- After Forge adjusted, never ask for Lichter. `forgeAdjust.ts#rowState` is the one calculation after a set
  that was too heavy, `setEstimate.ts#heaviestReaching` the one choice of weight.
- What comes back (`forgeAdd` `catchup`) never locks the row, adds its minutes, waits for pain
  and before a hard run, and lapses when its slot got another exercise.
- A set Forge adds after a proposal goes through `addSetLogged`, with a line in the course, never a bare `setExercise`.
- A warm-up set is at least 15 percent heavier than the one before; an own one is always lighter than the work set
  (`engine/forge/session/forgeWorkout/tickRow.ts#warmupWeightFor`).
- A sentence about an earlier exercise reads what is ticked, not the planned order (`warmNow`).

### RIR and what a set teaches
- The dot beside a set is an answer, also when you do not touch it. The log cannot tell a goal left on purpose from a
  set nobody looked at; never read `rirAssumed` as "the user does not fill in RIR", and never say so.
- `estimateSet` ignores `rirAssumed`, so such a set always counts in the estimated strength. Not in
  `learnFatigue`, `learnAfterHard`, the prediction and Klaar voor je doel, except as below.
- With "Gelaten doel telt als antwoord" (default on) a set you touched with fewer reps, or a heavier weight, counts as
  an own RIR (`assumedSets.ts#leftTargetAnswers`). It is a reading: the log is never rewritten, a log without
  `repsAsked` stays assumed, and a set with only Forge's own numbers confirms but is no new measurement.
- With that setting off, a too heavy prescription teaches Forge least. The amber sentence `RIR_QUICK_OFF_COST` shows only when "Hoeveel over na een set" is off as well.
- A confirmed set holds the strength only on the prescribed weight and not in the first training after a break; it is
  judged against `forgeKg` when Forge adjusted the weight. Only `analyseSessions` reads this, through `confirm`.
- The step up reads the RIR of a confirmed set with `confirmedRir`, and `allAtTop` accepts only sets that are confirmed
  or have an own RIR of at least the goal.
- Fatigue between exercises: an unknown set on the same muscles makes "normal" unknown, never zero, or every old backup
  gives "more than normal". Count today and normal the same way (`expectedHard`), or the same order gets lighter each time.
- `strengthKg` drops only when the first set was really adjusted. "Terugzetten" keeps the adjustment, and raak is
  calculated without it.
- A RIR of 3 from the quick question in logs dated before 2 December 2026 means "3 or more".
- Test `asksReserve` against `topReached` and `allAtTop`, also with "Afvinken telt als het doel" off. "Vaker vragen" stays a superset of the advice.
- `quickRir`, `quickRirMode` and `showPlates` stay out of `strengthModelKey`, or one tap in settings recalculates all
  history. `quickRir` follows `quickRirMode` and stays for old backups.
- An empty bar or a typing error below it never counts as today's strength (`engine/forge/session/barCheck.ts`).

### Screen, texts and course
- The role names come only from `forgeTimeCap.ts#roleLabel`. "Extra" means only the role; a weighted ladder step is
  called "+ kg".
- Texts with Plan, Over or Zwaarte go through `forgeLabels` or `effortWords` (`engine/forge/session/forgeWords.ts`). The
  template text `RPE 3-4` stays in the data, because the week review and the coach read it; store nothing from `effortWords`.
- A Forge sheet is `ForgeSheet` in `components/forge/session/parts.tsx`; an own sheet at a lower layer falls under the
  number pad. A sheet that changes its content scrolls to the top and takes the focus.
- Text only when rows, a number, an icon or a colour cannot say it; an explanation sits behind the icon, a warning or
  action is visible. A new appearing row gets `mx-row-in`: `animate-fade-in` still plays in Rustig.
- A weight that does not fit your gym is `notice`, never glued to `reason`. The reason under the name wraps,
  never `truncate`.
- The line under the clock reads active time and is absent in a pause, when viewing and with MacroFactor.
- "kan niet precies" always shows, also with `showPlates` off, without an empty line under the other sets.
- "weg door je tijdsgrens" counts against the slots after Lichter (`effSlots` in `capRemovedFor`). With Slim the core
  also gives up sets, so the lines count the core too and do not say "bijwerk".
- The number pad stays open at some taps (`forgeInput.ts#tapClosesDock`);
  `components/forge/session/dockKey.scan.test.ts` guards its key.
- A row that shows its own result may not vanish on saving: record its condition at opening.
- The calibration card jumps to settings before there is a session, so the way back lives in memory only
  (`rememberTrainingReturn`). A stored pointer gives a pill.
- The course sheet takes the end result from the rows or the logged sets, never from an event, and matches on `rowId`.
- An event after the training without a logged set is never a done set: show it dimmed, and no loose line for a spotter
  event. The set that caused `meegerekend` gets no such line itself.
- A new mark on a course line goes into `lineMarks`, `SHAPE` in `components/forge/session/ForgeLogMarks.tsx` and
  `LEGEND_ORDER`, with a test. `reason` stays filled for the screen reader.
- After Afronden with a set `onder` the message is `engine/today/coach.ts#UNDER_RANGE_TEXT`, never "Gedaan zoals gepland".
- Shortening a `note` in `engine/settings/settingsDefs/forge/` also removes search hits: read the snapshot diff.

### Rest and sound
- Rest comes from `estimatedRest`, never from a table in a component.
  After a work set only `restResult` chooses, and in a superset `supersetRest`.
- In a superset the turn and the rest follow from the ticked rows, never from a stored one (`superset.ts`). Judge
  whether an exercise is touched by the plan of its old place (`supersetPlan.ts`).
- Every call of `tickRow` or `tickAllRows` passes `restRuleOf(strength)`, or falls back to `ex.restSec`.
- An own rest per exercise goes before the length setting and is never scaled, nor is `programRest`. The rest at a switch
  reads "heavy" from the unscaled advice.
- A timer that gives a signal checks when it fires whether the moment is still right. A rest notice of an earlier time is dropped at start (`state/boot.ts`).
- A new sound goes into `REST_SOUND_GROUPS`, `rustgeluid` and an own vibration pattern. Add a
  recording to `REST_SOUND_FILES` only when the file is in `public/sounds/`.

### Machines, gyms and body weight
- Two writers for the stands of a machine: `engine/forge/exercises/machineWeights.ts#withMachineSetup` keeps writing the
  old list and range (a machine in pounds), while the sheet writes through `exercises/learnedWeights.ts#withLearnedWeightsSet`.
- The previous set and the number of trainings read `gym.own`, the prescription `gym.sessions`. A new
  reader must choose too.
- A gym switch also reckons the open sets Forge adjusted; ticked and own sets stay, also with nothing ticked (`regymOpen`).
- The dumbbells of a gym come only from `gymProfileEdit.ts#dumbbellWeights`, never from `startKg` or `maxKg`.
- Corrected gear moves an open set only when its weight is gone; ticked and typed stay.
- A weight from another gym that cannot be converted says so (`ignored` on `GymView`). An own weight and a way of
  loading count only from their day on: a log reads the rule of its day.
- A key in `exerciseStandsKg`, also an empty one, means "read in": a weight you removed does not come back. Without a key
  the old list and the range count as a closed list. Give `usedBefore` the exercise, or it misses the weights.
- A machine weight does not say if you typed it, so `exercises/gymWeightMove.ts#gymWeightMove` only proposes a move,
  only of weights the other gym really gets.
- Write machine weights through `exercises/useLearnedWeights.ts#useLearnedWeightsIo`, never straight to
  `SettingsRepo`, or the app runs behind. Every turn has a time limit, reading too.
- A machine weight comes only from one you typed or confirmed, never from one ticked through "Alle
  sets afvinken" (`exercises/learnedWeights.ts#ownWeightsTickedAll`). `learnStands` off means read nothing and remember nothing.
- `MachineWeights.tsx` has no `key`, or late data wipes input. Undoing "wissen" restores "no key" too.
- Body weight comes from `engine/body/weightTrend.ts#loadBodyKg`, never `currentBodyKg`, or Forge differs from the leg index.
- A `bodyweightFraction` needs a source in `data/bodyweightShares.ts`; holds and balance get none.
- Two dumbbells are read per hand (`strengthModel/readBasis.ts#onDumbbellBasis`); a source that logs totals (`totalSource`)
  counts for half. Derived, never stored; no supplier name in the engine.
- A bar or dumbbell exercise without a log starts from a related one (`exercises/relatedStart.ts`), with no sentence about
  "vorige keer". Any other one gets a hint, never a number (`engine/forge/session/forgeStartAdvice.ts#startAdvice`).

### Calibration set
- Vragen adds the set only after Akkoord, with the same id and rule as Automatisch. `calibratedAt` is written only at
  Afronden with that set ticked, never at opening.
- Never read from the current rows whether an accepted set must come back: Lichter removes it. The Akkoord is in the draft
  (`calAccepted`). Test Akkoord, Lichter on, Terugzetten as one path, also after reopening.
- `calibration.ts#calibrationWanted` decides whether the set belongs, and Uit is never, also in an old draft.
- `calibration.ts#calibrationBlock` is the one list of reasons to leave the set out (ill, no gym, trip, test, Lichter).

### Swapping, ladders and exercises
- Every exercise needs a family in `data/exerciseFamilies.ts` that shares a main muscle, or Ruilen takes the old list. At equal distance
  the order in `EXERCISES` decides, so put a variant next to its family.
- A nuance touches the swap list of every member of the family; check the short list of eight after adding one.
- A ladder step has its own id and stands in `FAMILY_ONLY`, or push-up variants push the real substitutes out of the
  list. `ladder` comes from `LADDER_PLACE`, never by hand; a new name is no alias of another exercise.
- A ladder step is never an exercise that also stands in an ordinary strength training: the step proposal would move it.
  A new step needs a `guide`, an own drawing, and a `bodyweightFraction` only with a measurement.
- An exercise a proposal can choose has a `guide`: three lines of at most 60 characters, Lees verder at most
  130 words, and `easier` and `harder` only existing ids. `GUIDE_CARE` is visible, never behind Lees verder.
- A hold is `hold` with `seconds`, never `timed`. It logs `seconds` with `reps: 1` and no RIR.
- A row with a band or seconds never goes into `estimateSet`, also not through `wentOtherwise`, `strengthFor` or
  `suggestLighter`, or 1RM and fatigue go wrong.
- Use `ladderRows` after "Stap lichter" or "Stap zwaarder" and for a hold, not at an ordinary swap or with the setting off.
  An early return in `planExercise` also skips `planStateBefore`.
- A chosen step (`stepSwaps`) and another exercise for a block (`exerciseSwaps`, by date) are not in the template, which is
  reset at every start: read `forgeSlotsFor`, never `template.exercises`. `from` must still match.
- An exercise slot whose id is an exercise id gets no step (`stepSwaps.ts#canHoldStep`): Forge recognises it by that id.
- `withStyleAccepted` and `withStepAcceptedIfRoom` give null when a step does not land (20 trainings, 6 slots). Save
  nothing then and say the plan did not change; `withStepAccepted` itself does not check.
- "Liever niet" on a step counts per ladder, from-step and to-step.
- Strength or calisthenics per training has no field of its own; it follows from the steps. A new family in
  `LADDERS_FOR_FAMILY` is only for the upper body; the leg day stays.

### Mountain muscles
- Balance exercises never count as a hard set and are never proposed for a muscle, or standing on one leg hides a
  shortage of calf work.
- Every caller of `mountainMusclesShort` passes `leave`, also Ruilen (`swapWindow`), and the reason names the real number
  of weeks. Forge and the week review take their words from `muscleNoticeText`.
- What makes the count less certain is visible on the screen, never only behind the i.

### Shortening, topping up and the weekly goal
- With Slim, surplus always goes first; a muscle below its goal gives nothing while another is above it, also with the
  order `rendement`. `VOLUME_PROFILE` never changes a goal.
- `keep` is only the tie-breaker with Slim. `muscleBudget.ts` never imports from `forgeTimeCap.ts`: take
  `prescribedSets` and `setsOf` from `engine/forge/program/prescribedSets.ts`, or there is an import cycle.
- A rule for the weekly goal belongs in `engine/forge/muscles/muscleWeekTargets.ts`. Its input of heavy running days and
  phase comes only from `weekAimTargets`, for Forge and Week per spier alike.
- `slimStrategy` needs `{ program, date }`, or the phase is missing and Meer for the legs is allowed in the mountain phase.
- Topping up never takes sets away elsewhere (`removed` is empty) and gives nothing with the aim `kracht`. It holds while
  the missed training has no log and is not merged.
- Test after every change of what counts with Vast each text that says something holds only with Slim.

### Strength block
- The fact line of the block comes only from `strengthBlockView`; Ascend, Forge, settings and the sheet read the same line.
  The word on the screen is Krachtblok, nothing else.
- Until Akkoord the screen writes nothing to the database. `forge/strengthBlock/strengthBlockPage.scan.test.ts` guards that
  and the words: no schema, split, indeling, strategie, prioriteit, programma or punten in a text of the screen.
- In the sheet only Slim or Vast counts at once. Aim, trainings and emphasis change only on the screen Krachtblok with
  Akkoord; a second way to save throws the levels away. The effect comes from `blockEffect`.
- Offer a number of trainings only through `blockRoom.ts`; `planHoldsBlock` is only for the block unchanged.
- On its last day the block still runs; the day after, it is over.
- Never import `strengthBlock.ts` in low modules such as `strengthTraining.ts`: that closes an import cycle. So
  `NO_BLOCK_LINE` lives there and `RUN_HILLS` in `aimBudget.ts`.
- `focusTargets` stays for a block without `levels`; removing it changes a running week in silence. With `levels` the old
  `focus` does not count.
- The day kinds of `focusPlan` and of the week come from the same `focusDayKinds`, or the plan promises sets the week does
  not have. It never switches without levels, or the snapshots break.
- Akkoord stores the resolved layout (`strengthBlockDraft.ts#resolveLayout`), never Automatisch; compare a draft through it.
- Push and pull days take exercises by main muscle (`fitsKind`): curls and triceps share a pattern.
  `push_pull_legs` is free text and stays Automatisch.
- Two orders exist on purpose: `byImportance` in `weekFromRules.ts` decides what gives up sets, `exerciseOrder` what you do
  after what. Two big exercises for the same muscle keep their mutual order, or their advised weights shift. Without
  `levels` only the first counts. `otherWeek` ignores the order, so a running block never changes for it.
- Never remake `weekFromRulesPhase1.test.ts.snap` or `weekFromRulesTrunk.test.ts.snap` to hide a difference. The deviations in
  `engine/forge/program/weekFromRulesPhase2.test.ts` are on purpose; do not bend the rule for them.
- `priority: 'core'` in a template is the core of a training, not the trunk; the trunk is the muscle `core`. Pallof press
  and plank count half for it. The plank is no hold in the data, so `TIMED` and `repsKindOf` give it seconds.
- Reps from the aim stand only in the slot; Forge reads them with `parseReps`. Do not change `workoutRow.ts` for them.
- Levels keep the order of the backup (`cleanFocusLevels`), or a round trip looks like a loss.
- The labels of the aim may change, the stored values never. `uiterlijk` is only read, through `readStrengthAim`.
- A made training is never overwritten or removed. `deleteGeneratedTemplate` is the only exception: putting back a failed
  Akkoord, only an id with `tpl_kb_`, and only when nothing can point at it.
- Putting back after a failed Akkoord touches only fields nobody changed since, and so does undo from the notice
  (`engine/forge/program/strengthBlockUndo.ts`). A new write in `activateStrengthProgram` must be undone there too.
- After an error in `activateStrengthProgram` or `refresh` the strategy and sessions may be written: remove nothing and
  report half a result (`ACCEPT_FAILED_HALF`). Only `false` means refused before anything was written.
- A made training always has `short` and `minimum`, or the planner skips it when shortening. `minimum` is never empty.
- Short and minimum also serve old templates and running blocks. Judge an old log with `legacyExercisesForVariant`,
  against its own plan.
- One way of counting sets: as you do them. `focusPlan` keeps group sets: running blocks read them. A shortfall is
  one only under 80 percent (`isRealShortfall`). Numbers in `setsInvariants.baseline.json` only go down.
- Check a new option in `DRAFT_MINUTES` with `draftPreview` over all aims and 2 to 5 days. Once the week fills, `durationVariants.full` reserves unused minutes.
- After Akkoord on the page nothing of the old block is left: memory, sessionStorage, read copy and id. Test with back after Klaar (`useWizard.test.ts`).
- Nadruk shows no free place that does not fit. Old step addresses redirect (`stepPath`).
- Calf and trunk stay outside `groupDayRoom` on purpose.

### Level and milestones
- The level is the list `levelHistory`, append-only. Write it only through `storage/forge/strengthLevelWrite.ts`.
- `updateSettings({ strengthModel })` writes only what changed; who reads first passes `strengthBase`.
- Never set it through `buildFirstPlan().settings`, which replaces the whole model; the start gives a `levelEntry`.
- A proposal for a higher level comes only from a row that counts for that level (`rowCountsFor`). Compare a choice and a
  milestone of the same day on the moment, never on the date.
- Milestones live under the meta key `strengthMilestones` and always merge at a restore, also with Vervangen.
- After a time limit never say nothing changed. Milestones after Gedaan have their own limit
  (`MILESTONES_AFTER_MS`); never loop over all weigh-ins per training.
- A test with `buildDefaultProgramData` and fixed dates fixes the clock first, or fails another day.
- With one level, or no known `levelMode`, no screen shows parts
  (`components/forge/strengthBlock/levelParts.render.test.ts`). The sheet names no numbers.
- A block reads the level only when `level` was recorded at its Akkoord; older blocks calculate as before.

### Light weeks, restart and ramp
- `forgePlan` holds history (`lightWeeks`, `lightAsked`, `restartAsked`, `rampFull`, `rampRows`, `rampAsked`, `undoneAt`).
  Write it fresh, through `writeStrengthPatch`, `levelOnly` or a change function, never the whole field from memory.
- Some screens still write the whole strength model from memory. Test a new reset line for these lists.
- Forge reads a light week only in `planWorkout` (`light` on `PlanContext`), never in `prescribe`: another RIR there lowers
  the weight, which must stay equal. Without a light week the training is byte for byte the same.
- The planner ignores light weeks (`engine/forge/program/lightWeek.scan.test.ts`). Week per spier uses the same factor
  and lowers the minimum. `lightWeekOn` needs the program: a plan rest week can be one, without a row.
- A restart gives only fewer sets, never a `weightFactor` or extra RIR: `lighterAfterBreak` already lowers the first
  training. Fewer sets lower the fatigue, so test that each work set exists in the ordinary plan.
- A switch off at Akkoord is an answer too: it writes `restartAsked`, or the restart comes back in the new block.
- A button that saves, then recalculates, reads the saved state from a ref
  (`components/forge/session/useRestartStop.ts`), or it wipes a set you ticked meanwhile.
- Forge, Week per spier and the overview all use the ramp of `engine/forge/program/strengthRamp.ts`. What holds on a day comes
  only from `rampOn`; a row counts only after the last Akkoord. Without `perTraining` there is no cap per training.
- Count missed weeks only through `engine/forge/program/strengthDoneWeeks.ts` with `leftOutOfCount`: plan removals and
  quiet weeks do not count.

## Testing
- While working: `npx vitest run forge/session forge/program forge/exercises forge/muscles storage/forge engine/goals/skill`,
  for the training style and the stored session `npx vitest run trainingStyle forgeSessionStore`,
  and for the screen `npx vitest run forge/strengthBlock`.
- Always along: `components/core/sheetDrag.scan.test.ts`.
- `storage/planning/planGolden.test.ts` does not move for this topic; only a planning change moves it (reason in the
  commit), never scenarios A or C.
- `npm run app-map:compare` when a Forge screen or the Je stand row changes.

## Read more
- `docs/architecture/forge.md`
- `2026-10-29-forge-workout-is-session.md`
- `2026-11-03-forge-calculates-along.md`
- `2026-12-12-forge-sets-heavier-itself.md`
- `2026-11-08-forge-ticking-off-counts-as-target.md`
- `2026-12-14-left-target-counts-as-answer.md`
- `2026-11-11-forge-core-visible.md`
- `2026-11-29-forge-prescription-in-the-row.md`
- `2026-12-12-machines-per-gym.md`
- `2026-11-09-forge-machine-settings.md`
- `2026-11-09-calisthenics-step-proposal.md`
- `2026-12-05-strength-block-wizard.md`, `2026-12-23-strength-block-on-one-screen.md`
- `2026-12-13-one-way-of-counting-sets.md`
- `2026-12-14-build-up-proposals.md`
