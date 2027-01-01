# Week

The Week tab: warnings, dragging, swapping, catching up, holidays, planning the week again and the week in review.

## Files
- `pages/Week.tsx#moveTo` is the one road for every move, from dragging and from the action sheet.
- `engine/week/dayPlan.ts#weekPlan` holds the rows, order, mission and rest day of each day, for Vandaag and Week alike.
- `engine/week/weekRow.ts#rowExtra` picks the one thing in the second line of a row; `engine/week/weekList.ts#weekBox`
  picks the one box above the days.
- `engine/week/weekConcerns.ts#weekConcerns` makes the points of "Let op"; `engine/week/weekFixProposal.ts#planWeekFix`
  makes the proposal for one, and `engine/week/fullWeek.ts#fullWeekAdvice` the one for a full week.
- `engine/week/weekDrag.ts#decideMove` applies a clean move at once and asks for the rest;
  `engine/week/weekSwap.ts#checkSwap` does the same for a swap.
- `engine/week/dayRules.ts` and `engine/week/moveSuggestions.ts#keptDay` say which day is closed or asks first.
- `engine/week/catchUp.ts#catchUpRows` makes the two rows of a catch-up; `storage/week/catchUpApply.ts#writeCatchUp`
  writes them.
- `engine/week/replanWeek.ts#replanWeek` lays the week again; `storage/week/weekReplan.ts#planWeekReplan` makes the
  proposal.
- `engine/week/missedTraining.ts` asks about a training that did not happen; `engine/history/sessionMerge.ts` merges and
  tops up.
- `engine/week/leaveWeek.ts#leaveWeek` makes the band of a holiday; `engine/week/leaveEdit.ts#leaveEditScope` says what
  an edit of it touches.
- `engine/week/weekLogs.ts` and `engine/week/weekReview.ts#buildWeekReview` count the week;
  `engine/history/changeLog.ts#weekAdjustments` says what ASCEND changed.
- `engine/today/todayCards.ts#arrangeToday` ranks the cards around the mission; `engine/history/skipReason.ts#skipReason`
  says why a training was skipped.

## Never
- Never solve a problem in the week silently: it is always a proposal with Akkoord. "Liever niet" leaves the card in
  place; the problem is never hidden.
- Never drag around `moveTo` and `decideMove`, and never move without the lock, `movedFromDate` and "Ongedaan maken".
- Never move history, or a past, logged, skipped, rest or race row, and never give one a handle.
- Never move a training that a period (holiday, trek, free days, no gym) placed or pushed aside without Akkoord, or
  without keeping the mark of that period (`engine/week/weekDrag.ts#dragEligibility`). `askAlways` holds for
  Verplaatsen in the action sheet too.
- Never move or swap a test or a race without Akkoord.
- Never rewrite a log to show its day: `engine/history/logDay.ts` is display only.
- Never let anything in Week move `storage/planning/planGolden.test.ts`. REST-DAY on a training with your lock reports
  only under `reportYours`, which is off by default.
- Never lay the base program beside an active strength block when the week is planned again.

## Traps
### Rows and "Let op"
- A row is 52 px, so that the week fits above the tab bar at 360 by 640. An extra pill or line costs that room: put the
  rest in the action sheet.
- A point of "Let op" that shows only in a row or a sheet gets missed. `rowNotes` shows one point per row; "Let op"
  always lists them all.
- A point without a proposal (`plain`) gets no button and does not count in "Nog n voorstellen open".
- Filtering "Let op" with `lockLevel >= 2` also hides rows of the system: test the level exactly, 2 is a test or race
  and 3 is the system (`engine/week/weekConcerns.ts#dedupeRestNoGym`).
- A test or race with your lock is level 1, so `level === 2` misses it: test the role with `hasRole`.
- The explanation of a test on an ill day follows the cause (ill, cold or building back), in
  `engine/week/weekConcerns.ts#illTestWhy`; one fixed sentence is wrong for the other two.
- Whether Vandaag covers a point depends on the trainings of the point itself (`engine/week/weekFixProposal.ts#TAKEN_LINE`),
  not on what the proposal of Week would touch as well. Such an option drops out through `clearOf`, without the word
  covered.
- The role `extra` does not say who placed a training: a race block and a wave week use it too. Read whether it came
  from an accepted proposal, and ask `engine/today/adviceShared.ts#isDone` whether it is done.
- "Begrepen" also stores `accepted`, so whether the advice for a full week was followed comes from `planChangeLog`
  (`engine/week/fullWeek.ts#fullWeekFollowed`).
- Your choice in Week comes from the outcome Vandaag shows (`morningConsequence`), never from the raw answer
  (`engine/week/weekKept.ts#markKept`).
- The word "aangepast" and the sheet about what ASCEND changed come only from `weekAdjustments`.
- The reason in the sheet and the word in Week and on Vandaag come only from `skipReason`, through
  `components/history/useSkipReason.ts`; never derive it in a component.
- A place that shows the length of a row reads `engine/week/weekRow.ts#weekRowMinutes`, or `plannedRowMinutes` without a
  log. The register of fixed lengths leaves out a skipped row, so `resolveEffectiveFullDuration` needs
  `session.plannedMinutes`, or the length of the template appears.
- In "verplaatst van do 12" the day must stay visible on a narrow phone: it belongs in the `tail` of the row.
- A separator that wraps leaves a loose dot. Use `Sep` with `data-sep` inside a `data-part`
  (`utils/looseSeparator.ts#watchLooseSeparators`).
- Weekday heads are ma di wo do vr za zo, never first letters: three of them repeat.

### One picture of the day
- A place that picks the rows of a day itself (`scheduledDate === today`, or its own filter on `leave.role`) drifts from
  the rest: read `weekPlan`, whose `hiddenFromDay` is the only filter. `components/core/dayView.scan.test.ts` refuses it.
- Week keeps a done training on its planned day ("gedaan wo 18") and the week strip shows it on the day it was done
  ("van do 19"). Say so in both.
- A card about what is done today counts on the day of doing (`allDone` and `anyDone` of `weekPlan`). Test it with a
  training of tomorrow that was done today, on both days.
- Tomorrow can lie in the next week: the line about it reads `weekPlan(...).day(...)` through
  `engine/today/yourDay.ts#tomorrowEntryOf`.
- A new card on Vandaag gets a place in `TODAY_CARD_RANK`, never a spot of its own.

### What counts as missed
- Missed comes from `engine/history/sessionStatus.ts#deriveSessionStatus`, and one word, "gemist". Totals go
  through `engine/week/weekLogs.ts#leftOutOfCount`, and a card counts the rows that say it
  (`engine/week/weekList.ts#missedInWeek`).
- "x van y" of a planned week: `engine/week/plannedWeek.ts`, skipped is not done; empty can be illness.
- Every caller passes `leave`, `illness`, `races`, `openDraft` and `programStart`, or it differs from Week. `engine/week/draftStillRunning.test.ts` counts the callers for the open draft.
- A training with an open draft in Forge says "loopt nog", also inside a pause: check `isDraftOpen` before `isPausedFor`.
- A row before the start of the program has its own state `before` ("voor de start"). No pause, does not lapse;
  the review leaves it out.
- Without a gym only what needs the gym is excused: use `engine/week/leave.ts#isAwayFor`. `isAwayDay` belongs only in
  `reentry.ts` and `repeatWeek.ts` (`engine/week/weekCount.test.ts`).
- A new exception to missed also goes to `engine/week/fullWeek.ts#weekLoss`, to every caller of `buildWeekReview`, and to
  the other voices about missed: TEST-MAKE-ROOM and the strength hint read `isPausedDay` or `isTaperDay`. Test it
  with another training that stays missed.
- A state that does not count as missed must also pass every total that combines `scheduledDate < today` with a set of
  logged rows (readiness, reentry, link candidates, weekday pattern). `engine/history/sessionMerge.scan.test.ts` catches
  the two on one line only; check one over two lines yourself.
- A done training still has status `planned`. A rule that calls a row missed or lapsed also looks at the logs, as
  `engine/history/sportRestOffer.ts#lapsedSportRests` does.
- Whoever sets a race to skipped writes a lock with the moment: `raceDatesOf` reads from it whether the race was called
  off or "Niet gedaan". An answer about the race itself may not flip its window.

### Counting
- Every total (minutes, "x van n", strip, load, leg index) counts on the day of doing: `engine/week/weekLogs.ts#countDayOf`
  and `weekExecutionShift`. A total that uses the planned day counts a training in two weeks or in none.
- Give the week strip the whole plan, not only the week, or a training from another week is lost (`stripSessionsByDay`).
- A judgement about the planned week (repeat the week, key training, rhythm) reads `plannedWeek` of the review; `done`
  and `planned` there are for display. Pass `plannedById` to every `buildWeekReview`.
- The review does not count the skipped old row of a catch-up (`movedOn`), or the same training stands there twice.
- A list in the review that takes over a word of a row needs a comparison over random states
  (`engine/week/weekCountEdges.test.ts`), with a state that hits every condition of its filter.
- When a loose log stands in for an open training, the load comes from the log and the leg day stays that of the planned
  training (`engine/week/weekProfile.ts#dayLoads`).
- The week check reads the sport of a log with `engine/history/sportOfLog.ts#sportOfLog`. A bare `log.countedSport`
  misses older logs.
- "Let op" gives a past training without a log no load, only under `reportYours`; the planning run does count it
  (`engine/week/weekValidator.ts`).

### Moving, swapping and dragging
- Dragging, the suggested days, swapping and the date picker read one context, `state/moveActions.ts#moveContext`. A road
  that leaves out a field leaves that day open without a word.
- A new kind of day that asks gets `skipRules`, or the headline of "Let op" stands behind the question. The date picker
  reads `keptRefusal` and `keptAsk`, dragging reads `keptDay`.
- The short sentence of a clash replaces only the clash, never the reason of `askAlways`.
- Dragging onto your rest day gives one sheet, with the rest day that follows in it
  (`engine/week/restDayFollows.ts#withRestDayFollow`). A second Akkoord would take over the undo of the first.
- A proposal that follows your move is worked out before `applyProposal`, on the plan with the changes in it: afterwards
  the list in the closure is still the old one. A follow-up gives no follow-up of its own.
- A move or swap that cannot be written needs a visible outcome (`applyOrTell`); an outdated proposal says that the week
  changed. `components/core/silentCatch.scan.test.ts` refuses a catch that only logs.
- `components/core/useVerticalDrag.ts` is shared with the goals on Ascend: a change there changes both.
- `components/week/weekDragShown.ts` shows the handles by the setting and the year view only; an open sheet turns off
  dragging through `enabled`, or the handles flash to empty circles.
- The closing layer of a sheet fades to nothing (`growOpacity`), or an empty box stays there.
- The floating row hangs above the day under your finger (`engine/week/weekDrag.ts#ghostTop`), or it covers its label. It
  slides only when the day changes; without a day it follows the finger without a transition.
- The chip of the target day hangs half over its top edge, never over the pill or the handle.

### "Niet fit" on the mission card
- The mission card has two equal outlined buttons under the main button: Verplaatsen and Niet fit. Neither is ever a
  filled button. Niet fit is absent while an illness is reported.
- Niet fit asks one reason in one tap (`engine/today/notFit.ts`, `NOT_FIT_REASONS`) and the person starts it: no rule
  speaks here by itself. The reason is not stored.
- Tired and no time show the nearest move that needs no further question (`bestMove`, from the same list as
  Verplaatsen, so the same day rules) with every touched day before and after (`movePreview`), and it happens only
  after Akkoord. A day that asks a question stays with "Andere dag kiezen".
- Pain leads to Lichaam and illness keeps its own choices and words: the safety paths are never replaced by a move.
- The rule file holds no sentence: every text is in `src/text/notFit/`, Dutch and English in the same change.
- The line above the mission (`coachLineForToday`) speaks only on a test day, a race day and after pain yesterday.
  An ordinary day has no tip.

### Catching up, merging and topping up
- A missed training that goes to a later day is a new row with your lock and `catchUp`, and the
  old row is skipped. Week hides the old one; it says Verplaatsen, Toch verplaatsen.
- Every road that brings back a missed training goes through `engine/week/catchUp.ts#catchUpEligibility`, with the pause
  (`catchUpPause`) and what was merged or topped up. A road without it, such as
  `engine/body/reentry.ts#reentryCatchUp`, excludes `mergedGuestIds` and `toppedUpIds` itself.
- Moving a missed row to today or later opens it again: a merge or top-up that points at it lapses, with the same date
  test as `mergedGuests` (`engine/history/sessionMerge.ts#topUpLapsedFor`).
- One day never gets two catch-ups. The advice brings back at most one key training
  (`engine/today/adviceWeek.ts#missedAdvice`), never beside another hard run
  (`engine/running/hardRunApart.ts#weekAccepts`), with the 48 hours read across the edge of the week.
- Leave the rest day of tomorrow while a training of today is open, as in Week (`adviceShared.ts#findRestDayToUse`).
- A text about the long training, and `engine/week/restDayBack.ts`, read the focus from `keySession.ts`.
- Moved to a week that has the training already: `twiceInWeek.ts`. `movedFromDate` does not say who chose.
  The drag reads `weekConcerns` too: hide a point only in `shownConcerns`.
- The catch-up advice title names days, never its own number: it looks three days back, the row at the whole week.

### Planning the week again
- What stays takes its place in the pattern, also a variant (`engine/week/replanWeek.ts#patternSlotOf`); or a second
  hill training appears.
- A row that stays takes the place of its pattern training only when its own training is not in the pattern. A catch-up
  of an earlier week takes no place in this week.
- The active strength block counts: the pattern lays only strength trainings of that block, a block row without a
  place stays, or returns when it lapsed (`blockTemplateIds`, `lapsedIds`).
- "Ook wat je zelf verplaatste gaat terug naar het plan." needs `hadYours`.
- "Alleen het belangrijkste" (`engine/week/weekFloor.ts#planWeekFloor`) starts only with a tap of the user. Every step that
  fills a day or asks for more skips such a week (`engine/week/floorWeeks.ts#isFloorWeek`).

### Cleaning up
- A new reason to drop a training that is about your situation, such as illness or pain, goes into `OWN_SITUATION` of
  `engine/forge/program/replacedRows.ts`, or the planning run removes the row. Test with a logged row and a row of yours.
- A step that removes skipped rows uses the same definition as `leftOutOfCount` and leaves every row a rule still reads:
  REST-BACK reads the Herstel row with the lock of a proposal. Test with an Akkoord on REST-SWAP and then a planning run.
- A catch-up chain that the plan replaced on both sides goes only as a whole, with the catch-up lock between both
  proposals. A later lock of yours is no reason: undoing the clean-up also sets one.
- Before removing the source row of a catch-up, check that no other row points at it with `catchUp.fromId`; an orphan
  shows up in Week again.

## Testing
- While working: `npx vitest run engine/week/ storage/week/ components/week/ engine/today/todayCards dayView`
- Prescription, day plan and scans: `npx vitest run weeklyPrescription onePlanDay sessionMerge.scan silentCatch.scan`
- `storage/planning/planGolden.test.ts` does not move for this topic; only a planning change moves it (reason in the
  commit), never scenarios A or C.
- `npm run app-map:compare` on screen changes; explain each difference.

## Read more
- `docs/architecture/week.md`
- `2026-10-28-warnings-in-week.md`
- `2026-10-28-dragging-in-week.md`
- `2026-10-29-catch-up-missed-training.md`
- `2026-11-05-catching-up-is-called-moving.md`
- `2026-11-12-week-minimal.md`
- `2026-11-12-week-after-missed-days.md`
- `2026-11-15-missed-and-replanning.md`
- `2026-11-23-one-plan-day-view.md`
- `2026-11-23-counts-on-day-performed.md`
- `2026-12-12-merging-basis.md`
- `2026-12-23-week-back-to-essentials.md`
