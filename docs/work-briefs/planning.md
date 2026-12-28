# Planning

How the plan comes about and who may touch a planned session: the planning run, free days, treks,
a pause and planning without a goal.

## Files
- `engine/planning/planPass.ts#planPass` the run that closes every planning: fixed sports, amount per kind, then up to
  `MAX_TURNS` times race block, leave blocks and week check
- `engine/week/weekValidator.ts#lockLevel` who may touch a session; `weekRepair.ts#repairWeeks` the repairs
- `engine/week/dayRules.ts#dayRules` the one rule whether something may stand on a day; `dayRules.ts#mayPropose` the gate
  of every proposal
- `engine/planning/scheduler.ts#legSpacingDays` the hours between heavy leg days; `scheduler.ts#respectsHeavySpacing`
  the check for a chosen day
- `engine/planning/scheduleFit.ts#computeScheduleFit` a free day after a changed setting, the rest day last
- `engine/running/raceBlock.ts#applyRaceBlocks` the race block, the calm start, the lead-in and the recovery after a goal
- `engine/planning/programLayout.ts#layoutPhases` phases and waves; `programLayout.ts#directionSwaps` the swaps
- `engine/planning/substitutions.ts#resolveEffectiveFullDuration` the minutes of a session, with every duration register
- `engine/goals/mainGoal.ts#mainGoal` the main goal; `engine/planning/templateRoles.ts#hasRole` what a training is
- `storage/core/databaseHorizon.ts#syncProgramHorizon` writes the plan; `state/planningSync.ts#horizonKey` when it runs
- `storage/planning/horizonPlan.ts#computeHorizonPlan` computes a proposal, `horizonApply.ts#applyHorizonPlanNow` writes it
- `storage/planning/weeklyPrescriptionStep.ts#keptByPlanningRound` what the weekly prescription may change
- `engine/planning/firstPlan.ts#buildFirstPlan` the first proposal; `engine/planning/beginnerStart.ts#resolveStartBuild`
  and `engine/planning/beginnerPlan.ts#startWeekOn` the beginner start
- `engine/week/leaveProposal.ts#planLeaveChange` free days, holidays, treks and no gym as a proposal;
  `engine/week/leaveAround.ts#planAroundLeave` the arrangement around them
- `engine/forge/exercises/noGym.ts#applyNoGymDays` days without a gym; `engine/forge/exercises/noGymGuard.ts` the guard
- `engine/body/reentry.ts#proposeReentry` the calmer return after a pause
- `engine/week/kindChoice.ts#canChangeKind` another kind of run; `engine/week/kindAsks.ts#kindAsks` what it clashes with
- `engine/route/descentClock.ts#descentAdvice` the descent clock; `engine/route/calibrationTrek.ts#calibrationAdvice` the
  calibration hike
- `engine/today/adviceCompute.ts#computeAdvice` all advice of today and its order

## Never
- Change the planning without a proposal with Akkoord; that includes goals, labels, direction, waves, ill, holiday, trek.
- Let the automatic planning move a session with your lock, history, a test or a race; only a proposal may.
- Recognise a training by a list of template ids, or count sets without `engine/forge/session/workSets.ts#isWorkSet`.
- Place two leg-heavy sessions within 48 hours, or within 72 after a mountain hike with descent, except the weekend
  block, a sport day with its own rest and the settings listed in `docs/architecture/planning.md`.
- Make a program or planning at start: ask first, then propose (`engine/planning/firstPlan.ts`).
- Store weeks: they are derived.
- Write prescriptions anywhere but in `storage/planning/weeklyPrescriptionStep.ts`
  (`src/trainingPrescriptions.scan.test.ts` checks it).
- Plan a mountain hike, hiking day or backpack ladder without a goal.
- Store an illness, free period or trek before the user gives Akkoord.

## Traps

### Reproducing and testing
- An error only with real data needs `state/planningSync.ts#primePlanningRegisters` and
  `TZ=Europe/Amsterdam` (skill `replay`). Without the registers the planning uses other durations than the app.
- Several starts in one test file share registers: call `primePlanningRegisters` again, or give `applyHorizonPlanNow` `prime`.
- A new rule can undo itself in the next run. Test `planPass` twice and three openings in a row
  (`storage/planning/openingPingPong.test.ts`); test an Akkoord with three openings after it.
- A fix can already exist, or miss the cause. Replay it, compare dates.
- A test on the kind of a tempo run or intervals outside a block proves nothing: the race block converts them.
- A fixture without logs sees two silent weeks and gets the calmer return. To test catching up, set
  `reentry: { choice: 'off' }`.
- A boot step that runs along in a preview needs a state in which it does something: limited days, or a race on a day
  outside your days.
- After a new import of `dayRules`, run the whole folder `src/engine`. A file early in that chain
  (`engine/history/sports.ts`) cannot import it: `FATIGUE_THRESHOLDS` is then still empty and whole suites fail on load.
- `SessionTemplatesRepo.getAll` gives the light start's step (`planning/strengthStart.ts`); a backup reads `stored`.
- `engine/planning/beginnerPlan.ts` may not import `engine/forge/session/forgeTimeCap.ts` (a circle).

### The planning run
- The route per training is left out of `horizonKey` on purpose. It is a list by the id of the planned session
  (`storage/route/sessionRoutes.ts`), not a field on it.
- A new check on a day goes through `dayRules` (`dayRulesScan.test.ts`). That scan sees names only, not your period check.
- The week check can move a row and put it back in one run. Report the net change (`databaseHorizon.ts#changedNet`).
- A change by hand is alone (`yourMoves.ts`).
- The race block runs again in every turn. A rule there that reverses the week check makes them shift in turns; let the
  race block accept it (`legSwaps.ts#restoreLegSwaps`).
- `until` in `planPass` is only the window of the week check for finding a proposal. `previewPlanPass` drops
  it. What places rows counts to the goal day.
- Always pass `sportChange` to `planPass` in the app, or the preview differs from the opening.
- A repair that changes kind or length for a sport carries that sport in the finding
  (`weekValidator.ts#Finding`, field `sport`). On "Eerst een voorstel" the run does nothing and Week makes the proposal.
- What the run changes in kind or minutes goes in `engine/forge/program/repairAudit.ts`.
- `horizonKey` decides whether the run happens. A new setting or register that the planning reads belongs in it.
- Days freed by a goal that moves fill once, from `Program.trekDays`, `planEnd`, the race row.
- Boot work never waits for the sync. What changes the planning does wait for the queue, and then reads the stored plan.
- A rebuild (`databaseSeed.ts#layOutAgain`) compares rows with the stored templates, never `buildDefaultProgramData()`.
- It gives no planned week more strength (`rebuiltSlots.ts#openSlots`).
- A length on an item of a horizon proposal is only text: `applyHorizonPlanNow` lets the run set the row.
- `engine/goals/horizonChange.ts#diffHorizon` looks at rows from today on. A proposal that brings a missed row forward
  (`startItems`) shows it only because that row is handled apart.
- A repair never fills a week's last free day, except with a holiday, free days or a trek.

### The weekly prescription
- The prescription and the run can work against each other over several openings. The prescription keeps only what the run
  leaves in place (`keptByPlanningRound`, `engine/planning/weeklyPrescriptionDiff.ts#changesTheRoundKeeps`).
- In a week without a free day an addition names the row it replaces (`replacesSessionId`). A filter that drops the
  addition must drop that removal too (`weeklyPrescriptionDiff.ts#withoutOrphanedRemovals`), or the week loses a training.
- The reverse holds too: a pair of removal and addition falls away on both sides (`withoutOrphanedAdds`), and the
  recount goes on until the run removes nothing more (`settleWithRound`).
- A safety net that reads the logbook can hold back a rightful training. Test that too.
- A new prescription (`replace`, `reduce`) is no change while the row stays equal: no notice and no logbook line
  (`weeklyPrescriptionDiff.ts#realPlanChanges`). If a screen starts to show the prescription, it is.
- A new template without a fixed day becomes a candidate by itself (`weeklyPrescriptionBuilder.ts#rankCandidateTemplates`)
  and enters the freshness chart. Test the standard week; exclude it by role when only a proposal may place it.

### Choosing a day
- A rule that places a training on your chosen day checks it with `scheduler.ts#respectsHeavySpacing`, also
  against what is logged. A lock from a proposal keeps the run from repairing it afterwards.
- An Akkoord that leaves a week against the 48 hours is repaired at the next opening. The swap
  (`engine/week/weekReconciliation.ts#pickSwapCandidate`) therefore checks the spacing next to `dayHasRoomFor` and never
  gives up a test, race, long run or hike.
- A day for a row that must leave goes through `isOpen` and the spacing around a test, and what is fixed gets no
  proposal (`scheduleProposals.ts#proposeNoTimeToday`). A fallback keeps those rules: with only a day next to a test left, skip it.
- Give `asOf` to `scheduleProposals.ts#dayHasRoomFor`, or a past empty day counts as a free way out. Check holidays and
  the leg rule apart. A finder of your own asks `openDays.ts#dayIsOpen`.
- In the evening nothing new goes on today. Whoever places something starts at
  `engine/today/eveningBefore.ts#placementStartDate` (`placeFrom`), never a bare `todayISO()`. The field does nothing by
  itself: search your rule for `>= today`. Missed still turns at midnight.
- Read the time budget through `engine/week/timeBudget.ts#effectiveTimeBudget` or `timeBudget.ts#planningAvailability`,
  never from `availability.dailyTimeBudget`, or the setting that turns it off does nothing. Off means `MINUTES_OFF` per
  day; code that treats a day without budget differently uses `timeBudget.ts#countedBudget`.
- A clash on one day is reported from the side that is still open. With a logged strength session the open training
  carries LEG-SPACING.
- `repairWeeks` moves nothing heavy or long to a day with a logged training and never moves strength without heavy legs next to
  other strength. A leg day beside upper body stays possible.
- Neighbours in another week are read by planned day, not by the day you did them. A past training without a log and a
  skipped row do not count for the 48 hours.
- The pseudo row `looselog:` is in no list of planned sessions. Every reader of `sessionIds` in a finding recognises it
  with `isLooseLogSession` and looks it up with `looseLogIdOf`, or it gets the wrong name and day.

### Weekend block and strength block
- The weekend block (hills on Saturday, long run on Sunday) is the one deliberate exception to the 48 hours, and it can be
  switched off (`weekendBlock`). Not every deliberate pair is the weekend block: filter with
  `engine/week/weekendBlock.ts#isWeekendBlockPair` and test with an Expeditie weekend.
- A repair that tries the partner first may not fall through to the long run when that fails. With the block off the hills
  move, or nothing does.
- The strength block wizard (`engine/forge/program/weekFromRules.ts#placeDays`) must follow the rules of the planner, or it
  promises a week whose last training silently disappears. It never picks a day the planner refuses, it gives a note;
  test with at most two free days.
- The days of the wizard are a preference (`preferredWeekdays`) that only decides at equal cost
  (`engine/planning/candidatePlacement.ts#PlacementRequest`), never against a hard rule. A list with one invalid day does
  not count at all, or the order of the others flips.
- A guard against saving a block twice checks whether the earlier block is untouched (created in the window, no logs),
  never only `updatedAt`: an edit does not make an old block new.
- What hangs on a block id (`forgePlan`, templates `tpl_kb_<id>_`, the draft) follows the id under which the block is
  really stored. Whoever can change that id moves the data in the same step
  (`engine/forge/program/strengthBlockMerge.ts#moveForgePlanEntry`).
- Templates of a merged second proposal carry the new block id but belong to the updated block. Read `sessionTemplateIds`,
  not the id in the name.
- Activations and `applyStrengthPlacementToCommittedRange` run in one queue
  (`storage/forge/strengthBlockWrite.ts#serialActivation`). A write outside it can cross another one.
- `engine/forge/program/strengthScheduling.ts#buildPlan` plans only weeks that start before `plannedEndDate`. Without that
  limit a lone week months later also gets block rows.
- A logged training outside the block with the same name counts as the one of the block. The match goes by name without the
  number, so a renamed block template no longer matches and a second one appears.

### Free days, holidays and treks
- A row that is put back gets no lock and no fixed length, or it stays stuck. This also holds for the rest day proposal:
  its rows are `restore`, and a lock of yours on the new rest day drops the advice.
- A row that a period shortened and you then moved gets its length back when the period goes. Removing only the mark leaves
  it short (`planLeaveChange`, a `keep` with `restore`).
- Changing a period first undoes the old one. What the new period still touches may not get its length back.
- A proposal that lets a row of yours go with the mark of a period: test removing and shortening that period too. Putting
  back does not restore a row with your lock by itself, and your lock stays only on the day where you placed the row.
- A proposal that changes only the length is a `keep` with `plannedMinutes`. A `move` to the same day sets the status to
  moved and Week shows it as moved. A row with your own lock gets no such proposal.
- The score of `planAroundLeave` is a whole number that depends only on the arrangement, plus a thousandth for staying
  close. A term that depends on where a training stood before the run makes the next run shift again.
- The daily run without a proposal (`leaveReshuffle` off) only looks for a day for what stands on a holiday. Do not let it
  rearrange the rest.
- The role `long` includes the mountain hike. A rule about only the long run filters on sport and leaves out short versions
  and trek days (`isLongRun` in `leaveAround.ts`).
- A free day moves a training on that day away. At a public holiday do not test that the training stays, but that the
  proposal shows the move and that undo restores everything.
- A free day, holiday or trek day of yours gets no strength block and no move by the week check
  (`engine/week/leave.ts#isPlanLeaveDay`). A new path that places sessions reads that register too; only the leave step
  itself puts a walk there, by proposal.

### Without a gym
- Read whether a day is without a gym through `dayRules` (`noGymPeriod`), not with a check of your own on the periods.
- `tpl_bodyweight` is a strength template without a fixed day. Every list of gym templates goes through
  `engine/planning/templateRoles.ts#isGymStrengthTemplate`, or it is guessed along.
- Another choice for hills nearby changes the planning, so it is a proposal. Only the note is words and stored at once
  (`engine/week/leaveEdit.ts#leaveEditScope`).
- Own-weight strength never stands within 48 hours of another strength session. Put new rules about strength in
  `applyNoGymDays` and test with `storage/forge/withoutGymBetter.test.ts`.
- The step converts only what the system planned. Every path that moves a training (days offered, drag, date, swap,
  proposal) goes through `noGymGuard.ts`; a new path gets a case in
  `engine/week/withoutGymMoved.test.ts`.
- A new reason in `engine/week/moveSuggestions.ts#keptDayReason` that only asks comes after the reasons that block (goal
  day, ill). Test every combination.
- Without a gym is no pause for what counts as missed: only what needs the gym is away
  (`engine/week/leave.ts#isAwayFor`). Whoever passes periods passes the templates too.

### Pauses and return
- A pause takes a day out of the count only when nothing is logged on it. Give `loggedIds` to
  `engine/week/weekLogs.ts#leftOutOfCount`, and `{ leave, illness }` to `deriveSessionStatus` for a past day; test with a
  log on an ill day and with the last day of the illness.
- The invariant in the app map about let go against missed needs a state with days before the report (`ziek-eerder`).
  Without such a line it fails rather than staying silently empty.
- A pause counts from the last real training, not from the end of a reported period. The return is over once you have
  trained after it, not when the calendar is a week further.
- The id of a proposal belongs to the cause (the day of return), the window to the day you choose. An id per day brings it
  back after Liever niet; a window from the cause lies partly in the past; one that expires in a few days is never seen.
- A new cause within the same pause (extended, recorded afterwards) does not ask again after Liever niet.
- A limit on how often ASCEND proposes holds for the proposal, not for one cause: test the day just after every window,
  with an earlier Liever niet and an earlier Akkoord.
- Test a proposal that expires after a pause also with no log after the pause and with a rest day on the first day
  (`engine/body/reentryRestDay.test.ts`).
- The day view gives the illness rule only for today (`engine/week/dayPlan.ts#weekPlan`). What it holds back is in
  `illHeld` and may not be named as "Training"; later days stay until "Weer beter" removes them.

### Proposals beside each other
- A recovery row in a proposal has the name Week gives it, not that of its template (`proposalPreview.ts`).
- A proposal names every change (`laterChanges.ts`, `lengthChanges.ts`). Count with `changeCounts.ts`.
- A day that is over keeps its length (`engine/planning/passedLengths.ts`); ask `lengthKnown` first.
- Protection around a race is one function (`engine/today/adviceShared.ts#raceWeekGuard`), never a window of your own.
- Advice with equal priority sorts by id, and Vandaag shows only the first. A rule that must go first gets a tie-break in
  `computeAdvice`; a rule that must give way is not computed, so it does not count in the used sessions either.
- Advice that is not computed protects nothing. The return carries `heldCatchUpIds`, read by
  `adviceShared.ts#adviceBusyIds`; otherwise missed sessions are skipped silently.
- Advice that waits for another (`blockedBy`, in `waiting`) is not in the list but does protect its sessions. A reader of
  busy sessions goes through `adviceShared.ts#withWaiting`.
- What is not in the combined list, such as the proposal after a hard sport, gets the sessions of the list as `taken`
  (`engine/today/oneAnswerPerDay.ts#adviceTouchedSessions`).
- A rule that gives way to every other proposal reads the days from the result of `computeAdvice`. `plannerAdvice`,
  `wavesOffer` and the mountain muscles join only in `state/adviceAndWeek.ts` and fall outside it.
- Two pieces of advice on one log become one (`engine/today/oneVoice.ts#oneVoicePerLog`). A new rule with `relatedLogId`
  gets a place in `VOICE_RANK`.
- HARD-THEN-SPACE does not count a test or race. A test that needs a second proposal beside TEST-RETRY uses a loose hard
  run.
- A rule that skips a kind of log picks the newest log first: test a skipped newest log.
- An opening sheet takes its id from the cause, or it comes back every day.
- Test the boundary day of the descent clock itself, with the training of the first proposal already planned. A sentence
  that promises a term uses the same constant as the id (`descentClock.ts#DECLINE_QUIET_DAYS`; the calibration hike has
  its own constant with that name).
- A setting is visible once its proposal can come: it asks the same question as the advice (`descentClockContext`).
- A calibration hike is linked only on its own day, or a walk near it becomes the measurement. A new place that links gets
  the exception of `plannedMatch.ts#candidatePlanned` and `engine/week/missedTraining.ts#linkCandidates`.
- Never compare moving time with the duration of a log with breaks.
- A new template of type recovery that is not recovery (`tpl_walk`, role `plain_walk`) reads as "Herstel" by default. Check
  `engine/history/sports.ts#sessionKindLabel`, the moment after "Gedaan", the facts, the Logboek and
  `engine/history/logbookMonth.ts#emptyMonthTitle`.

### Numbers in a proposal
- Minutes of a planned training in a sentence come from `substitutions.ts#plannedMinutesOf`, never `progressionTarget`: that
  is the bare step. When the number stays equal, name one (`engine/week/repeatWeek.ts#costSentence`).
- The first proposal names the week of the preview, not the chosen shape. A new sentence about the week goes
  in `firstPlan.ts#firstPlanLines`, not in `buildFirstPlan`; `beginnerWeekOneLine` also reads the planned week.
- A name in the day line can hold brackets ("Benen A (zwaar)"): never match with `[^)]`.

### Durations and the start
- The beginner ladder comes after the amount per kind in `resolveEffectiveFullDuration`, or Week and the proposal
  differ. It also limits the recovery walk and the recovery run.
- The limit after the beginner start has three branches: a log from the start, a log of your own, no log. Test a new rule on
  the week the first own log arrives and on the day the last log of the start leaves the 30 days.
- Return weeks count from before the pause (`maximaBefore`).
- `afterStartStep` adds at least 5, because 110% of 20 rounds back to 20.
- Keep `tpl_walk_jog` and `tpl_walk_jog_long` apart, so `programLayout.ts#templateForPhase` puts back the right run after the
  start, and out of the weekly prescription (role `start_only`).
- The swap of hills to a recovery run belongs to every beginner start; only walk and jog (`BEGINNER_ONLY_SWAPS`) belongs to
  the very light build. `directionSwaps` keeps them apart.
- `PATTERN_SWAPS` act only with a mountain or trek goal (`engine/forge/muscles/mountainMuscles.ts#plansHikes`). A running
  goal keeps its long run up to the race, and its extra training is never a backpack walk.
- After the calm start the long run grows one step per calendar week (`calmStart.ts#calmLongRunAfter`), or it leaps.
- The race ladder reads its races from goals and logs: a changed goal needs own registers (`horizonDiff.ts#scopeFor`).
- Never remove a row around a race (`raceEase`). A race that becomes a trek asks the beginner question again.
- Test per week, race 32 and 52 weeks away: after the ladder, after a race, a beginner's hikes (`beginnerHikes.ts`).
- Several races: `raceBuildUp.ts`.
- Around a goal: `easeGoalDays.ts`. Test Wednesday, Friday, Saturday and Sunday, as main goal and added. No `noun` in
  `afterGoalWindows.ts` is a running race. `calmGoalDays.ts` imports only `goalLabels.ts`, or the start breaks.
- A limit counts from the day of the training, never from the goals still ahead: test daily openings over a goal.
- `thirdRun.ts` and its way back leave rows free; `raceEase` survives Andere soort.
- A trek (`trekPhases.ts`, `trekRoute.ts`): test days, closing, moving, renaming, a no for a past one.
- A proposal that runs the pass itself: `settledPass`, `rowMarks`, four openings. `walkBeforeMain.ts`: own consent.
- Made short stays (`madeShort.ts`); past goal: `planPassed`.
- An addition is asked; Liever niet holds per kind (`plannerCard.ts`).
- The time per training (`sessionCap.ts`) never stretches silently (`sessionCapLine`).
- A swapped leg day keeps its quiet Saturday by its own mark (`raceBlock`): the test can go.
- The preparation of a race (`racePrep.ts`) lies over the race block; its text comes from a simulation. A changed row
  keeps its old kind in `raceEase` after its day: open every day (`raceLeadInDaily.test.ts`).
- The mark `steady` on that register (`steadyRuns.ts`): the run after the long one moves, the hard run follows by `cost()`.
  Only by Akkoord on a preparation from before; there the test keeps its day.
  `steady` equal to `from` marks a new preparation. Test: `steadyRuns.test.ts`.
- A finder of its own for the day of a run asks the week without a gym, the time per day and the distance to the race too, not
  only off, trek and light.

### Rows that belong together
- The route of a training hangs on the id of the planned session, not on a field in it: a swap, proposal or undo writes a
  whole row and would lose the field. A path that makes a new id follows `catchUp.fromId`, and cleaning up reads the same
  chain (`engine/route/sessionRoute.ts#routesOfSessions`). A route never changes minutes or day.
- A row with a merged guest (`forgeAdd`, kind merge) is heavy on the axes of both templates. Every 48-hour check after
  Akkoord reads that or drops the merge; test with the merged row, with each template alone, with
  `adviceShared.ts#leavesNextHardFresh` and in a taper.
- Catching up and merging in one proposal read the planning with the catch-up in it
  (`engine/today/adviceWeek.ts#missedAdvice`). The merged list counts only while the guest reads as merged
  (`engine/forge/session/forgeSlots.ts#SlotRow`, field `merged`).
- A missed training that is topped up is not merged as well (`engine/history/mergeSessions.ts`, `al_bijgevuld`), and not
  caught up.
- A row fixed on its own day, or put back by you, keeps `wasYours` after moving and back
  (`engine/running/testMoveRestore.ts`).
- Phase names for a race without mountains exist only in `engine/planning/phaseNames.ts#displayProgram`. Never pass the
  program from the context to something that stores it.

## Testing
- `npx vitest run engine/planning storage/planning storage/week weekValidator dayRules`
- Free days, illness, missed trainings and changed goals:
  `npx vitest run engine/week/leave vacationSickMissed week/missedTraining horizonChange trainingPrescriptions.scan`
- Descent clock and calibration hike: `npx vitest run engine/route/descentClock engine/route/calibrationTrek`
- Return after a pause and no gym: `npx vitest run engine/body/reentry engine/body/return withoutGym noGym`
- `src/storage/planning/planGolden.test.ts` may only move with the reason in the commit.
- `npm run app-map:compare` when a screen changes; commit the updated map with a new row on a screen.

## Read more
- `docs/architecture/planning.md`, `ascend-admin/docs/knowledge-index/planning.md`
- `2026-10-25-ask-first-then-plan.md`
- `2026-11-02-48-hours-around-long-run.md`
- `2026-11-09-planner-around-holiday.md`
- `2026-11-09-no-gym-hill-run.md`
- `2026-11-15-gym-training-moved-into-no-gym-period.md`
- `2026-11-11-descent-clock.md`
- `2026-11-12-do-not-propose-week-plan-again.md`
- `2026-11-16-one-rule-for-exceptions.md`
- `2026-11-23-one-plan-first-proposal.md`
- `2026-11-23-one-voice-per-log.md`
- `2026-11-23-return-first-day.md`
- `2026-11-23-return-before-catch-up.md`
- `2026-11-25-return-rest-day.md`
- `2026-11-26-important-advice-as-sheet.md`
- `2026-11-26-calibration-trek.md`
- `2026-11-28-calibration-trek-counts-only-when-designated.md`
- `2026-12-03-recovery-in-the-planner.md`
- `2026-12-10-second-strength-block-shortly-after-first.md`
- `2026-12-10-weekend-block-adjustable.md`
- `2026-12-14-different-run-type.md`
- `2026-12-14-rest-day-from-behaviour-build-choices.md`
- `2026-12-14-training-time-on-off.md`
- `2026-12-16-free-day-closed-for-trainings.md`
- `2026-12-18-phase-names-without-mountain.md`
- `2026-12-22-beginner-with-a-race.md`
- `2026-12-23-light-start-with-strength.md`
