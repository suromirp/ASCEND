# Goals

The Ascend tab as goals and how far you are: order, labels, conflicts, readiness, a race with a goal time, closing a goal, skills, and Je week without a goal.

## Files
- `pages/Ascend.tsx` the tab: the goal list, one card per goal, or Je week without a goal
- `components/goals/live/useGoalScreen.ts#useGoalScreen` a race (`run/`) and a trek (`trek/`) as one live proposal
- `engine/goals/goalList.ts#moveGoal` the order of goals, with `goalList.ts#listedGoals` for what the list shows
- `engine/goals/goalLabels.ts#sortedForList` the one sort key, also for `engine/goals/goalConflicts.ts#goalConflicts`
- `engine/goals/goalReadinessFor.ts#goalReadinessFor` which calculation belongs to which kind of goal, in one place
- `engine/goals/gr5Readiness.ts#computeMainGoalReadiness` the one percentage for a trek
- `engine/goals/raceReadiness.ts#computeRaceReadiness` speed as the main meter, and `raceReadiness.ts#expectedRaceTime`
- `engine/running/racePaces.ts#raceOutlook` the one calculation for "does the goal time fit", also for TARGET-TIME
- `engine/running/raceForecast.ts#raceForecast` the expected time as a range and whether the goal fits
- `engine/goals/goalCaution.ts#goalPageCautionKind` whose caution the goal page shows
- `engine/goals/goalClosing.ts#closingRow` closing a goal, with `engine/goals/goalClosingState.ts#awaitsClosing`
- `engine/route/trekShelter.ts#needsShelterCheck` huts, tent or both: one choice on the goal
- `engine/goals/skillGoal.ts#clearedSkillSteps` a skill read from the logs; storage in `storage/goals/skillGoals.ts#recordSkillSteps`
- `engine/goals/standing/goalStanding.ts#goalStanding` the one answer of Je stand; a new state gets a case in its test
- `engine/week/yourWeek.ts#yourWeek` Je week without a goal, one ring
- `state/goalActions.ts#useGoalActions` where goals are written

## Never
- A new label, a goal added or changed, "In hutten" or "Met tent", or an order that shifts a conflict without a
  proposal with Akkoord.
- A second percentage or an "x van y" for progress towards a goal: extend the engine function instead.
- A verdict, a score or a number of days on Je stand that is not in the logs, the plan or a proposal.
- The GR5 percentage on Je stand; it is shown on Ascend only.
- Je week next to a goal, or a percentage in the review after a wave.
- Changing a goal time or asking for it by default: the app only says if it is realistic.
- Race day that plans or stores anything, or names another expected time than `raceReadiness.ts#expectedRaceTime`.
- Applying a direction, weekly budget or wave choice silently: it is a proposal with Akkoord
  (`components/goals/ascend/useDirectionChange.tsx`).
- Closing a goal by itself: a goal whose day has passed waits until the owner closes it, and a trek closes only with
  "Gelopen", "Ingekort" or "Niet gegaan".
- Rewriting `MilestoneProgress` or `SkillStepProgress`: what you cleared stays cleared.

## Traps

### Readiness
- A component that picks its own calculation contradicts the card. Read `goalReadinessFor`, and use
  `goalReadinessFor.ts#usesMilestoneReadiness` only to show an explanation, never to choose a percentage.
- A meter without weight must never become "Hier is nog het meeste te winnen" and must not keep the number under 100.
- Without a test, or while the fastest 5 km waits for Akkoord, speed does not count. Say so in one line; do not show an
  empty meter.
- The proposal of TARGET-TIME is the smallest whole minute that fits (`wholeMinutes` of `raceOutlook`), so the
  card agrees. Off by default.
- One "Liever niet" on TARGET-TIME holds for every later test, because the id contains the goal time. The proposal
  returns only when the goal time changes.
- A milestone cleared under an earlier requirement stays cleared (`gr5Profile.ts#keepClearedMilestones`).

### Times and dates
- A goal time is typed as 49:30 or 1:45:00 (`engine/goals/raceTimeInput.ts#parseRaceTime`) and stored in minutes with
  a fraction (49.5). Read it back with `raceTimeInput.ts#raceTimeText`, otherwise the seconds are lost.
- `SessionLog.durationMinutes` is whole minutes, so never show it as mm:ss. Seconds come from
  `engine/goals/raceDay.ts#raceTimeOf`.
- A goal has no start time. An hour from the plan is an estimate and is never shown as a fact.
- An active goal always has a date. A goal such as "10 km without walking" does not exist as a kind.
- The marathon goal is recognised by its slot (`engine/goals/mainGoal.ts#isMarathonGoal`), not by its name: the name
  follows the distance.
- The season strip rounds the weeks between two goals (24 days is 3). `weeksUntil` is only for "nog N weken" from today.

### The screen of a race
- Read what it shows from the proposal (`HorizonPlan.input`, `runRoad`), not the draft: the plan can change a taper or a
  label (`components/goals/run/screenEqualsStored.test.ts`). `HorizonPlan.hikes` is in neither the items nor `lengths`. Count with `changeCounts`.

### Trek and shelter
- Never import `data/gr5StagePaths.ts` statically, only through `data/gr5Tracks.ts`: the track lands in the bundle.
- An entrance to a trek screen (`/reis`, `/reis/paklijst`, `/etappes`, `/onderweg`) exists only with
  `engine/goals/journeyAccess.ts#hasTrekGoal`, not with `programAnchorDate`.
- A main goal without a kind counts as a trek (`journeyAccess.ts#effectiveGoalKind`); another goal without a kind does not.
- Only the GR5 has stages: ask `engine/route/trekStages.ts#stageRouteOf`.
- The goal heading, the pack list and the trip planner read the shelter from `trekShelter.ts`, never the kind apart.
- A new single source for something that came from the kind changes what existing goals show. Replay it with a migrated
  goal (`trek_hut` without a tent night) and ask once, never silently.
- A one-time question stores its answer only when the outcome is there (Akkoord or "Liever niet"), never at the tap. Its
  card has a test that it only starts a proposal (`components/route/journey/ShelterCheck.test.ts`).

### Stored shape
- Keep what this version does not know (a ladder, a kind) unchanged and hide it when showing; a read and write back
  route must never drop it.
- A migration of an optional field validates in order to show, never to clean up: storage keeps the raw value.

### List and closing
- The season strip and the list read the same order. `goalList.ts#orderPatch` numbers the whole visible list; numbering
  only the goal that moved leaves the two out of step.
- A waiting goal is still in the list on Ascend (`listedGoals` with `withOpenClosing`), but the planner reads the plain
  list. Giving the planner the waiting goal moves the golden scenarios.
- Race day shows nothing on the day after for a waiting goal: the closing row takes over.
- A stored `later` as the next step is an old value and keeps the old end day; do not offer it again.

### Key session
- The key session depends on the kind of the main goal (`engine/planning/keySession.ts#keyGoalOf`), never on the order of
  the list and never simply on the longest session. Every place that uses the word reads `keySession.ts#keyFocusOf`.
- Catching up never puts two caught-up sessions on one day, and the 48 hours look across the week boundary.

### Skills
- A skill is not a `TrainingGoal` and has no `GoalMilestone`; otherwise it counts in the main goal and in Je week. Its
  progress is the staircase of `goalReadinessFor.ts#skillReadinessFor`, never a percentage.
- The general goal (`SkillGoal.general`, ladder `general`) follows five ladders. It stays out of
  `skillGoal.ts#liveSkillGoals` and never gets `SkillStepProgress`, because the key of goal and step would clash between
  ladders. "Hoger" counts against `generalBaseline`.
- The proposal for a ladder that is in no training writes only `addedExercises`: no template and no date. Show one
  proposal at a time, because a screen has one mint accent.
- An added ladder step (`plus:`) gets no step proposal. `skillGoal.ts#planStartSteps` must read the additions, otherwise
  the row keeps saying "Staat nog niet in je trainingen." after Akkoord.
- Ongedaan maken removes only the added step (`engine/forge/session/addedExercises.ts#withoutAddedSlot` on the current
  model). Restoring a snapshot wipes a change you made to the same training in between.
- The single-leg squat goes to a heavy leg day first: the 48-hour rule reads only the template, not `addedExercises`.
- `engine/forge/muscles/mountainMuscles.ts#mountainPickFor` never picks a ladder step, otherwise the step gets the
  starting dose of 3 times 5.

## Testing
- While working: `npx vitest run engine/goal goals/gr5Readiness goals/raceReadiness running/racePaces planning/gapMoments week/yourWeek forge/program/ladderAddProposal components/goals/ascend`
- Closing a goal in storage: `npx vitest run storage/goals/goalClosing`
- Never let these move: `storage/planning/planGolden.test.ts`. Change what `engine/goals/gr5Readiness.test.ts` records only
  with a reason.
- Run `npm run app-map:compare` when the tab or a card changes.

## Read more
Decisions: `ascend-admin/docs/knowledge-index/goals.md`.
- `docs/architecture/goals.md`
- `2026-10-26-ascend-tab-as-goals.md`
- `2026-11-14-race-day-10km.md`
- `2026-11-15-huts-or-tent-question.md`
- `2026-12-14-target-time-fixed-moments.md`
- `2026-12-24-one-screen-for-a-running-goal.md`
