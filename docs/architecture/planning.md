# Planning

How the planning works and why: the main goal, the scheduler, the planning run, who may touch a session, the first plan,
free days and treks, the return after a pause, and planning without a goal. What goes wrong here is in
`docs/work-briefs/planning.md`.

## Main goal, roles and sets
The main goal is found in one place, `engine/goals/mainGoal.ts#mainGoal`, with the scopes `active`, `live` and
`activeFirst`. A rule that needs a kind of training asks for a role on the template
(`engine/planning/templateRoles.ts#hasRole`, built-in table in `data/templateRoles.ts`), so a new template joins the rules
without a change in them. Sports are data in `data/sports.ts`; every list of sports is derived from it
(`ascend-admin/docs/decisions/2026-10-26-strength-and-mountain-for-everyone.md`).

Everything that counts sets goes through `engine/forge/session/workSets.ts#isWorkSet`: a warm-up set is stored but never
counted (`ascend-admin/docs/decisions/2026-10-22-strength-per-set.md`).

`src/storage/planning/planGolden.test.ts` freezes the planning of seven fixed situations, A to G: a trek, a race, a plan
without a goal, and the weeks after a closed goal.

## The scheduler and the 48 hours
`engine/planning/scheduler.ts` is deterministic: no AI, no guessing. Its central rule keeps two leg-heavy sessions 48 hours
apart (`scheduler.ts#legSpacingDays`). The long run counts as leg-heavy, in both orders. After a hike with descent the gap
is 72 hours. A session logged with an RPE of 9 or more adds a day, and so does an unusually long one, unless the plan
itself asked for those minutes (`scheduler.ts#requiredSpacingDays`). A move into a conflict becomes a proposal
(`components/week/RescheduleDialog.tsx`), never a silent change.

Three settings change the rule:
- The weekend block (hills on Saturday, long run on Sunday) is free, only in that order and on its own days. It is on by
  default and can be switched off by proposal; then the hills move first. The sentence under the load per day names the worst
  pair first and says a breach honestly (`engine/week/weekProfile.ts#ridgeSentence`, `engine/week/weekendBlock.ts`,
  `ascend-admin/docs/decisions/2026-12-10-weekend-block-adjustable.md`).
- With "Beenkracht de dag na de lange duurloop" (`longRunThenLegs`, off by default) leg strength may stand 24 hours after
  the long run, never the other way round, and not when the day before the long run is leg-heavy already.
- `hardSameDay` lets leg strength and a hard run share a day.

The run repairs only what the system planned. When you put the weekend block outside its own days, Week reports it and the
run leaves it (`ascend-admin/docs/decisions/2026-11-02-48-hours-around-long-run.md`). After a changed setting
`engine/planning/scheduleFit.ts#computeScheduleFit` looks for another free day first and for the rest day last.
Training time per day and two trainings a day are read by every planning run, how often a sport by the weekly prescription.
`components/settings/usePlanSettingChange.tsx` stores all three with Akkoord only (`engineConfig` in
`storage/planning/horizonTypes.ts`): stored earlier, the next opening would move trainings nobody saw. What you put on its
day yourself stays there.

## Who may touch a planned session
`engine/week/weekValidator.ts#lockLevel` gives four levels:
- 0, history: logged or past. Nobody moves it.
- 1, yours: a lock from your own move or skip or from an accepted proposal, or the status `moved`. The automatic planning
  leaves it alone.
- 2, a test or race: only a proposal may move it.
- 3, everything else the system planned: free.

A row that is put back gets no lock and no fixed length, because it returns to how the system had it
(`ascend-admin/docs/decisions/2026-10-22-restoring-without-lock.md`).

Whether something may stand on a day is one rule, `engine/week/dayRules.ts#dayRules`. It weighs the causes in a fixed order,
from history, goal and illness to rest day and fixed appointment, and answers per step: place, add, move, catch up, add a
set, propose, count or do. A row with your lock gets only a warning
(`ascend-admin/docs/decisions/2026-11-16-one-rule-for-exceptions.md`).

## The planning run
Every planning ends with the same run, `engine/planning/planPass.ts#planPass`:
1. fixed appointments of your sports, then the amount per kind of training;
2. up to four turns of the race block, the leave blocks, the arrangement around a holiday (first turn only) and the week
   check, until nothing changes any more.

The week check repairs only the system's own sessions, and only when the week becomes demonstrably better. What it changes
is announced as "Planning bijgewerkt" with undo, and only when something changed on balance. The preview of a proposal runs
the same steps, so what it shows is what you get.

An opening never repairs what came by itself on an agreed plan (`weekRepair.ts#cameByItself`): two leg days too close
because of what you logged, or legs not fresh enough for a test. Week asks it, with a proposal. While you are ill and just
after it, no run or preview makes a training heavier than it stood (`planPass.ts#nothingHeavierWhileIll`). Why:
`ascend-admin/docs/decisions/2026-12-27-a-leg-day-is-asked-not-moved.md`.

A training you changed by hand takes no other one along: the run is then done twice, with and without your changes, and a
row only changes when both runs change it (`engine/planning/yourMoves.ts`,
`ascend-admin/docs/decisions/2026-12-24-a-change-by-hand-stays-one-change.md`).

`storage/core/databaseHorizon.ts#syncProgramHorizon` writes the result. It runs whenever its key changes
(`state/planningSync.ts#horizonKey`): the date, a fingerprint of the planned sessions, the phases, the goals and the
settings the planning reads. The app shows the stored data first and syncs in the background, because opening may never wait
for the planning. What changes the plan does wait for that queue
(`ascend-admin/docs/decisions/2026-10-22-opening-does-not-wait-for-planning.md`).

The weekly prescription (`storage/planning/weeklyPrescriptionStep.ts`) proposes changes per week and tries them in a trial
run first. It keeps only what the run leaves in place, so both do not undo each other at every opening
(`ascend-admin/docs/decisions/2026-11-12-do-not-propose-week-plan-again.md`).

The days you train on are one rule, `engine/week/openDays.ts#dayIsOpen`, and every step that looks for a day asks it. Rows the
run itself makes go to those days first (`engine/planning/adaptiveReplanner.ts#madeOnOpenDays`), or are not made. What stands on
another day already stays (`ascend-admin/docs/decisions/2026-12-24-training-days-are-one-rule.md`).

## Weeks, phases and durations
A week is seven days from a Monday. Its phase and number follow from `Program.startDate` and the length of the phases
(`utils/dates.ts`), and are never stored. The phases are counted back from the day of the main goal
(`engine/planning/programLayout.ts#layoutPhases`): a taper right before it and no empty weeks. What follows the goal depends
on the setting "Na je hoofddoel" and on the choice when you close the goal. Without a main goal they count back from the trek
with the highest label, and the plan goes on after it (`engine/planning/trekPhases.ts#phaseDay`, with the consent `trekPhases`;
`ascend-admin/docs/decisions/2026-12-22-a-trek-beside-a-race-counts.md`). The days of such a trek stay empty: `Program.trekDays` holds them, so
they fill again when it moves.

For a race without mountains the phases have other names on the screen (`engine/planning/phaseNames.ts#displayProgram`). The
layout stays the same and the names are never stored (`ascend-admin/docs/decisions/2026-12-18-phase-names-without-mountain.md`). With the ladder of a beginner the weeks on the ladder are one
"Rustige opbouw" (`ascend-admin/docs/decisions/2026-12-22-race-plan-phase-names-with-the-ladder.md`).

The minutes of a session come from `engine/planning/substitutions.ts#resolveEffectiveFullDuration`: the step of the plan, or
the fixed length of the row, then ambition, amount per kind, the ladder of the start, and the limit of 110% of your longest
session in 30 days. The settings behind it are registers. `state/planningSync.ts` sets them, and a proposal passes its own
values in a scope (`substitutions.ts#withDurationScope`), so preview and planning count with the same numbers.

A run also has a limit over all your running together (`engine/running/backToRunning.ts#runMeasure`): one step above the
longest run of any kind in 30 days. It counts once the log holds a run of longer ago than those
30 days, and your answer at the start counts beside it for its first 30 days. When those days hold no run it is half of the longest before the break, between 20 and
45 minutes; a hike of an hour and a half or more in those days makes 45 minutes possible. The floor of 50 minutes never lifts
a run above it. It never counts for a race, a test or a length of your own. A race
goal in a plan whose log never held a run starts at 50 minutes (`ownRunStart.ts#shortStartFor`).

A run on a day to come is measured as on that day itself, with every run of the plan before it done at the length it shows
(`engine/planning/trainedAhead.ts`, `substitutions.ts#onItsOwnDay`), so Week shows in March what that day in April asks. It
walks the rows the reader passes with `withFixedMinutesOf`, so a preview has its own. The plan itself speaks for whoever
never logged a run and past the last run of the plan. One gap is known: the steps back after a race of a half marathon or
longer only count once the race is run, so the weeks after such a race ahead still show another number,
mostly too much. Hikes and strength keep the old way: their logs count for the next two weeks and later weeks show the bare plan. The length depends on the rows you pass: pass the whole plan. A change early in the plan can therefore change runs far ahead; the proposals of a
goal, an illness and a holiday name those lengths (`lengthChanges.ts`).

In a plan with the smaller hiking weekends (`Program.weekendStep`) the Sunday of a weekend of two hiking days goes at most a
fifth above the longest hike you logged in 30 days (`engine/planning/loggedHikes.ts`), and the Saturday keeps its share. A
hike of 30 to 56 days ago counts without a step, never below the first hike of two hours, and a light week keeps its share.
Whoever never logged a hike of an hour and a half follows the plan. When it does not bind, the limit is Infinity and not the
bare plan, or it would cut "Meer" and the ambition.

The time per training (`sessionCap`: 30, 45, 60, 75 or 90 minutes, or no limit) is the last register. It does not touch a
race, a test, a calibration hike or a row with its own length. Forge takes the lowest of this limit and its own
(`engine/forge/session/forgeTimeCap.ts#capForTemplate`).

The daily training time counts by default and can be switched off (`engine/week/timeBudget.ts#effectiveTimeBudget`). Off
gives every allowed day except the rest day room, and the budget you filled in stays stored
(`ascend-admin/docs/decisions/2026-12-14-training-time-on-off.md`).

## The label of a goal
The label (Top, Voortop, Verkenning; `engine/goals/goalLabels.ts`) sets the taper of a race: Top the full taper of its
kind (`data/goalKinds.ts#taperDaysFor`) with the last week as short as that of a Voortop, Voortop the short one, Verkenning
none, while the race stays on its day. The recovery
follows the kind and the distance (`data/goalKinds.ts#recoveryDaysFor`), never the label, because the body does not know how
important the race is (`ascend-admin/docs/decisions/2026-10-26-planning-with-labels.md`).

Goals that come too close (`engine/goals/goalConflicts.ts`) are named in plain words in the proposal, in a fixed order:
shorten the taper, one label lower, say it honestly. "Toch allebei" is kept on the goal (`conflictAccepted`), and the limits
between heavy leg days stay.

Toward a race with Top or Voortop the long run grows one step per week by default, also in a program toward a trek
(`engine/running/runGrowth.ts#programRunBuild`, setting `longRunGrowth`). The 110% limit on your own logs stays, except on the
setting that goes faster than the research. In the first week after a race the long run is at most half the race
(`ascend-admin/docs/decisions/2026-10-26-long-run-growth.md`).

## More than one race
`engine/goals/trekDay.ts` turns the route of a trek into the end of the build-up: minutes, metres and days in a row. With the consent
`trekRoute` the planning run copies it to `Program.trekDay`, and `engine/planning/trekHikes.ts` (or `beginnerHikes.ts`) grows the hikes to
it in the usual steps. `engine/planning/trekRoute.ts` measures what that changes, on the rows of both plans; `HorizonPlan.road` holds every
hike of a proposal for a screen (`ascend-admin/docs/decisions/2026-12-23-your-route-decides-the-hikes.md`).

`engine/running/raceBuildUp.ts` holds the rules around several races: no test, tempo or intervals of one race in the week of
another or in the recovery after it, a long run that builds to the longest race ahead (`Program.runBuild.races` has a taper per
race), and after the recovery a long run that comes back from the one before the taper. They count only with the consent
`raceBuildUp`, given on a goal proposal, with a first plan, or on the offer of `engine/planning/planUpdateOffer.ts`. Without it a
plan stays exactly as it was, with the race week as the taper of a Top and 10 days after a marathon
(`ascend-admin/docs/decisions/2026-12-23-races-in-one-build-up.md`).

`raceBuildUpOffer.ts` says what changes. In a proposal it compares the stored rows with those of the planning run, never two
rules. Vandaag only predicts whether there is something to offer. A race row stands in the plan months ahead, so the planned
weeks end at the first gap and not at the last row. What the rules bring after that is named, but is no reason to offer.

## Recovery after a goal
After a race, trek or closed goal `engine/running/afterGoalWindows.ts` gives the recovery: first rest days, with
only recovery or a walk, then easy and short, then back to the plan. Heavy leg strength falls away for the whole recovery
after a closing, and hard runs become easy and return afterwards. The week check does this with the rule AFTER-GOAL and
touches only the system's own sessions. The closing proposal counts with the same rule
(`ascend-admin/docs/decisions/2026-12-03-recovery-in-the-planner.md`).

## The days around a race or a trek
`engine/running/easeGoalDays.ts` keeps the days right around every race and trek calm, also without the accepted preparation: at
most 30 minutes on the day before and the two days after, no hard run, hike or heavy legs close to it, a short hike and no
run with descents in the last week. It is the last step of the race block, so the preparation and the ladder of a beginner go
first; of that ladder it only takes out hikes, and shortens them before a trek. A row keeps what it was in `raceEase`, and easing never makes a training longer. `Program.calmBefore` holds the day of
the main goal, which has no block. The same consent (`calmGoalDays`, `engine/running/calmGoalDays.ts`) holds the long run at 90
minutes toward a race of up to 10 km, from the day after a longer race or a trek in between (`Program.runBuild.longCap`). An older plan gets it on a goal proposal or on one card on
Vandaag (`calmGoalDaysOffer.ts`), which shows its rows first and rides along with the build-up and the preparation.
After a race the hikes toward a trek go on from the first step the race took away (`growOnFromEased`).
The week check never moves a training over the day of a race or trek (`weekRepair.ts#crossesGoal`)
(`ascend-admin/docs/decisions/2026-12-25-calm-days-around-a-goal.md`).

## The preparation of a race
A race with a target time that steers the plan gets one proposal for all its runs up to and including the week after it
(`engine/running/raceLeadInOffer.ts`, from fourteen days before race week). `engine/running/racePrep.ts` lies over the race
block: one hard run a week on the freshest day, threshold and intervals in turn, a limit on the long run, no heavy legs in
the last seven days, a short run with strides in race week and an easy week after. A row it changes remembers what it was
(`raceEase`), so every round starts from the plan underneath. The register `raceLeadIn` holds what you accepted, for that
goal, date and distance only; the setting `raceLeadInMode` on the plan removes it. An older register, only for the weeks
before the block, still runs in weeks with three runs or more. With a beginner's ladder there is no such preparation
(`ascend-admin/docs/decisions/2026-12-23-preparation-for-a-race.md`). When the build-up around races is open too,
`oneRaceQuestion` makes one card of the two; `withAnswer` stores the answer under both, the second one with `with`
(`ascend-admin/docs/decisions/2026-12-24-one-question-per-race.md`).

## A third run with four days
Four days with strength hold three runs and one training for the whole body (`tpl_full_body`) toward a race of 10 km or longer
(`engine/running/thirdRun.ts`). A new plan starts with it; a running plan gets it as an offer on Vandaag, which puts
the new run in place of the upper body training without a lock. After the race it offers the way back (`moreStrengthChange`, one question per `weekShape.thirdRunFor`,
`ascend-admin/docs/decisions/2026-12-23-a-third-run-with-four-days.md`).

## First ask, then plan
A new installation plans nothing. The app seeds only the templates (`storage/core/databaseSeed.ts#seedIfEmpty` with
`withProgram: false`), and "Alles verwijderen" ends the same way. As long as there is no program and no planning
(`engine/planning/freshStart.ts#needsFirstPlan`, derived from the data, never a flag) Vandaag offers "Nieuw beginnen" or
putting back a backup.

Until the plan stands the answers are kept on the phone (`engine/planning/startDraft.ts`, 14 days, only while the goals are
the same), because the phone can close the app halfway.

The answers become what the planning already reads: goal, rest day, allowed days, strength block and
`AppSettings.weekShape`, the fixed sessions with their day (`engine/history/sports.ts#parseWeekShape`). The plan is always a
proposal through `storage/planning/horizonPlan.ts#computeHorizonPlan`; Liever niet leaves the app empty. Its sentences come
from the first full week of the preview (`engine/planning/firstPlan.ts#firstPlanLines`): the days, the number of strength
sessions the plan really has, a walk as a walk, and the rest day Week shows: the recovery row, or else the fixed rest day
when nothing stands on it. When the direction asks for more, that stands beside it
(`ascend-admin/docs/decisions/2026-10-25-ask-first-then-plan.md`,
`ascend-admin/docs/decisions/2026-11-23-one-plan-first-proposal.md`).

No day is on before you choose one: a tap chooses the day you train on, and the number of days is how often you train, two
at least and six at most. "Kies jij maar voor mij" is no preference (`StartAnswers.allowedDays` empty): the advice for the
number, and every day may be used.
Every training stays on the chosen days, except a race, which has its own day.

You begin this week or next Monday (`firstPlan.ts#startMonday`). Next week is not offered when a goal comes before that
week is over. The program, the direction, the calm start and the strength block then start on that Monday, so the plan is
the one you would have made on the day itself (`storage/planning/startNextWeek.test.ts`). Nothing stands before it, nothing
counts as missed, and Vandaag, Week and the week card say when you begin (`freshStart.ts#notStartedYet`).

The start asks what you do now, so the plan begins there (`engine/planning/startNow.ts`,
`ascend-admin/docs/decisions/2026-12-28-start-asks-what-you-do-now.md`):
- Toward a race the kilometres of a week and your longest run. Under 5 km it is walking and jogging; from there the longest
  run counts in minutes (`ownRunStart.ts#ownRunFor`), at 6 minutes per kilometre so it is never too long. Around an hour the
  ordinary wave fits, so that answer changes nothing. The kilometres of a week decide the number of running days, not the
  minutes of a week. The proposal repeats your answers (`startNow.ts#runLines`).
- Toward a trek one of three examples of a day, stored on the goal as the trek screen does, and the length of your hikes.
  That is asked only within fourteen weeks of the trek (`startNow.ts#hikeCounts`): the hiking weekends read it
  (`weekendHikes.ts#weekendStepFor`), the single hikes before them start at two hours for everybody.
- Strength at home is a period without a gym of twelve weeks, with your own weight and the runs as they are. Never over a
  period of your own; the proposal then says so. After it the gym comes back into the plan, and the proposal names that day.
- A recent time is a setting and no log (`engine/running/saidRaceTime.ts`): your paces and the expected time read it until
  a test counts, and the trainings do not change. You correct it in Instellingen, Mijn doel.
- Pain becomes a complaint on Lichaam after your Akkoord; the lighter trainings are the ordinary proposal that follows.
  The first proposal announces it only when the preview has a training it changes (`startNow.ts#painLine`). The complaint
  answers "Hoe voelt je lijf?" for that week. "De rest overslaan" still asks what hurts.

The choices of the start are an upper limit. A week shape can hold four strength sessions; choosing a direction in a running
plan sets at most three (`engine/goals/directionStrength.ts#strengthTargetFor`) and changes the week shape with it.
`seedIfEmpty()` without options still fills the full default program, for the tests and the demo data only.

## The beginner start
Without a goal the first weeks can be the phase "Rustig beginnen". The build is very light or normal
(`engine/planning/beginnerStart.ts#resolveStartBuild`):
- Very light replaces the easy and the long run with walk and jog, and follows a ladder per week (`data/beginnerLadder.ts`):
  strength at most the minutes of that week, walk and jog exactly the minutes, recovery at most the short session. In
  weeks 5 and 6 of a six-week start walk and jog stays on the last step.
- The ladder needs its own Akkoord. A very light start without it keeps 20 and 30 minutes until you accept the proposal on
  Vandaag (`engine/forge/program/beginnerLadderOffer.ts`).
- Without the setting the build is normal. The first proposal and choosing a direction include the advice, very light.

In both builds the hills become a recovery run. After the start the runs grow from what you did in it, or from the last week
of the plan when nothing is logged.

With a race as goal, a yes on the beginner question gives a ladder of twelve weeks (`data/raceLadder.ts`,
`ascend-admin/docs/decisions/2026-12-22-beginner-with-a-race.md`):
- Walk and jog on the place of the easy and the long run, a walk on Saturday, nothing hard, also not in the race block. The
  lengths are derived per day (`engine/today/calmStart.ts#raceLadderMinutes`) and never stored on the row.
- Every race on or after the start (`engine/running/ladderRaces.ts`) has calmer days around it
  (`engine/running/ladderRaceDays.ts`). Those rows do store their length or become a walk, with `raceEase` as what they were.
- The ladder waits in race week and the two weeks after it, and goes on where it was. Four weeks lead out of it
  (`calmStart.ts#raceLadderRamp`).
- It needs `calmLadder`, the Akkoord on the first proposal. A race plan without it keeps the two calm weeks below.
- No way into a plan with a race or a trek goes around the question (`engine/planning/beginnerQuestion.ts`): not the shortcut
  of the start, and not a goal added later in the goal form (`ascend-admin/docs/decisions/2026-12-22-the-beginner-question-is-never-skipped.md`,
  `ascend-admin/docs/decisions/2026-12-22-a-trek-asks-the-beginner-question-too.md`).

With a trek as goal, a yes gives the same twelve weeks without anything hard
(`ascend-admin/docs/decisions/2026-12-22-beginner-with-a-trek.md`), also for a trek beside a race:
- Four weeks of walking and jogging, then the long training is a mountain hike. `engine/running/ladderHikes.ts` sets the row,
  `engine/planning/beginnerHikes.ts` the minutes, climb and pack, and the numbers are in `data/trekLadder.ts`.
- A hike grows from the hikes before it, never above the ordinary plan. The step is a limit (`ProgressionTarget.limit`).
- The six days before departure are eased like those before a race.
- It needs `calmLadder` with the value `hikes`; `agreed` is the ladder toward a race from before the hikes. The register
  (`calmStart.ts#LadderHikes`) knows since when the plan has hikes (`ladderRaces.ts#hikePeriods`, stored as `calmHikes`),
  so hikes that come in later start from the first one. A trek that joins a ladder with `agreed` makes it `hikes`, in the
  proposal (`beginnerQuestion.ts#hikesJoin`).

The value `gentle` is what a new plan gets (`ascend-admin/docs/decisions/2026-12-23-strength-stays-gentle-on-the-ladder.md`). It holds
everything here, and strength at 55 minutes until two weeks after the ladder, no first tempo run right before a race
(`calmStart.ts#tempoTooLate`) and runs per 5 minutes. A plan with an older value, or with only two calm weeks that still run,
gets it from the offer on Vandaag.

Toward a race the start asks what you run now in place of the beginner question
(`ascend-admin/docs/decisions/2026-12-23-start-from-your-longest-run.md`). `Program.ownRun` holds the longest run you named, and
`engine/running/ownRunStart.ts` caps or raises the first wave of the long run with it. An hour stores nothing.

The value `steady` of `calmLadder` is from before `gentle`, and it holds everything above
(`ascend-admin/docs/decisions/2026-12-22-long-run-after-the-ladder.md`, `ascend-admin/docs/decisions/2026-12-22-every-race-of-a-beginner.md`):
- After the ladder the long run grows from the longest one the plan had in four weeks (`engine/running/ladderLongRun.ts`), also
  when nothing is logged. `engine/planning/longestBeforeRace.ts` reads the longest training before the race for the warning.
- A trail run and a triathlon count as a race (`ladderRaces.ts#ladderRaceOf`), without a race block.
- A plan with `agreed` or `hikes` gets it from the offer on Vandaag (`engine/planning/planUpdateOffer.ts`).

A plan with a goal from before `calmLadder` has a calm start of two weeks (`engine/today/calmStart.ts`): what the system
planned hard becomes easy, the long run is at most 30 and 35 minutes and strength 35 and 45. Then the long run grows one step
per week (`ascend-admin/docs/decisions/2026-12-02-calm-start-build-up.md`).

## Another kind of run
An open run can become another kind (`engine/week/kindChoice.ts#canChangeKind`), not one that is past, logged, skipped,
merged, topped up or a fixed appointment. The row gets your lock and remembers the kind of the plan (`kindFrom`), so you can
go back. A proposal that puts another training on the row ends your choice, so there is nothing to go back to. When the new kind clashes with the week or a near race, the app asks first (`engine/week/kindAsks.ts#kindAsks`). A
steady kind of yours counts as the steady training of the week (`ascend-admin/docs/decisions/2026-12-14-different-run-type.md`).

## Ill and better again
Reporting illness and "Weer beter" are proposals when the planning changes (`engine/body/illness.ts#planIllnessChange`): the
period is stored only on Akkoord. When neither a training nor a length changes, the period is stored at once. Undo puts the
periods back together with the planning (`ascend-admin/docs/decisions/2026-10-27-sickness-as-proposal.md`). The first day for something
heavy comes from `engine/body/illness.ts#calmDays`; every step that looks for a day asks `openDays.ts#dayTakes`, which knows it
(`ascend-admin/docs/decisions/2026-12-24-one-date-for-heavy-after-illness.md`). Building back after fever or stomach flu lasts at
least three days, so heavy never returns after one day; ill again while building back keeps the later of the two dates
(`engine/body/illness.ts#recoveryRamp`). The card Weer opbouwen asks about complaints before heavy returns, names the signs for a doctor and
reports ill again with one tap. `openDays.test.ts` holds the list of files that may ask `dayIsOpen` without a training. Removing
a holiday or changing the rest day asks `tooEarlyFor` before it puts something back.

## Free days, holidays and treks
Periods live in `AppSettings.leavePeriods` and stand on Week as "Vrije dagen en vakanties". There are four kinds
(`models/leave.ts#LeaveKind`):
- `no_training`: no training on those days. What stood there moves to an empty day or is let go.
- `free_days`: more time. The long training moves there when its own day is tight, or an easy backpack walk joins, only
  where the week check finds nothing new.
- `trek`: a walk on every day, and light days around it.
- `no_gym`: running goes on, strength changes; see below.

`engine/week/leaveBlock.ts` puts things in, and the week check takes things out with the rules LEAVE-OFF and LEAVE-LIGHT.
Adding, changing or removing a period is a proposal (`engine/week/leaveProposal.ts#planLeaveChange`). A session that a period
moved, let go or placed carries a mark, so removing the period can put it back. A change puts the old work back first and
returns a session on its own row, so nothing is doubled. What is logged, past, locked by you, or a test or race stays, and
the proposal says so.

Around a holiday `engine/week/leaveAround.ts#planAroundLeave` looks for the best arrangement, also across the week boundary. It never
puts three trainings on a day, and gives a week at most one training more than your weeks usually have; what does not fit is let go.
A sixth training day in a row weighs more than two trainings on one day and letting one go costs more than one such day and less than two, unless most of your weeks
have six training days.
It rearranges only when you add a period without training or without a gym
(`ascend-admin/docs/decisions/2026-11-09-planner-around-holiday.md`).

A period can be recorded afterwards, up to the limit of the setting `leaveBackfill`, four weeks by default
(`engine/week/leave.ts#validateLeaveDraft`). Free days in the past cannot: they no longer give time. A public holiday within
the plan is offered as a free day (`engine/week/publicHolidays.ts#holidayOffer`), and Liever niet holds for that one holiday
(`ascend-admin/docs/decisions/2026-11-26-public-holidays-as-proposal.md`).

## Treks as goals of their own
A trek period can carry details (`engine/goals/trek.ts`) and plans through the same run. As a goal it gets two light days
before it for one day, three for two or three days and four for longer; otherwise one
(`engine/goals/trekTaper.ts#trekLightDaysBefore`). On flat terrain each day is an easy backpack walk, elsewhere a mountain
hike. The pack weight of a trek is information only (`ascend-admin/docs/decisions/2026-10-22-treks-as-goals.md`).

A heavy leg day after a trek first looks for a day beyond 72 hours, full or short. With `trekLegRest` on soft, the default,
the short version may stand after 48 hours. Only then is it let go, with the reason
(`ascend-admin/docs/decisions/2026-10-22-heavy-leg-day-after-trek.md`).

## Without a gym
In a period without a gym `engine/forge/exercises/noGym.ts#applyNoGymDays` turns gym strength into own-weight strength or lets
it go. Runs stay as planned on normal and become fewer and shorter on light. With hills on, one run becomes a hill training;
when there is none to change, one easy hill run joins on a free day, 48 hours from other leg-heavy days
(`ascend-admin/docs/decisions/2026-11-09-no-gym-hill-run.md`). A gym session you locked on such a day stays, and Week
reports NO-GYM with a fix (`ascend-admin/docs/decisions/2026-11-15-gym-training-moved-into-no-gym-period.md`).

## Return after a pause
After a pause of more than seven days the app proposes shorter trainings (`engine/body/reentry.ts#proposeReentry`), from the
day you choose. How long follows the pause (`engine/body/reentryLong.ts`): up to 14 days one week at three quarters (or the
half you chose), over 14 days a week at half and one at three quarters, over 28 days two weeks at half and one at three
quarters. Those weeks are a share of what you did before the pause. After more than 14 days the hard runs of the first week
and the test runs of all of them become easy runs, there is no catching up, and the later weeks stop before the taper and
the week of a race. The strength of a return of several weeks
teaches no new usual length (`durationLearning.ts#withoutReturnWeeks`). An easy
run of that week goes along as `keep`, or the preparation of a race gives it the hard part. The pause counts from your last real training. The
proposal comes in the first week after the return, and longer while you have not trained, once per pause. Three things belong
to the same Akkoord:
- when the first day holds only recovery, it swaps with the first strength or run (`reentry.ts#reentryFirstDay`);
- after a pause without illness, a light missed training may come on the first rest day (`reentry.ts#reentryCatchUp`);
- Forge is 5% lighter after more than ten days without strength.

Without Akkoord the rest day shows an honest line. While the proposal is open there is no advice to catch up or to repeat a
test: calm first, then catching up (`ascend-admin/docs/decisions/2026-11-23-return-after-break.md`,
`ascend-admin/docs/decisions/2026-11-23-return-before-catch-up.md`,
`ascend-admin/docs/decisions/2026-12-26-return-by-the-length-of-the-break.md`).

## Extra proposals of the app
- Extra training (`engine/history/extraRun.ts#proposeExtraSession`): not in a week that lost something and would be full
  because of it (`engine/week/fullWeek.ts#fullWithExtra`).
- Descent clock (`engine/route/descentClock.ts#descentAdvice`): after 21 days without a descent, or with a trek 7 to 14 days
  away, a stair descent on a free day, or else after an easy session (`ascend-admin/docs/decisions/2026-11-11-descent-clock.md`).
- Calibration hike (`engine/route/calibrationTrek.ts#calibrationAdvice`): with a mountain goal a fixed measurement every six or
  eight weeks, only on a free day, giving way to the descent clock. Only a log on `tpl_ijktocht` counts, linked on the day
  itself (`ascend-admin/docs/decisions/2026-11-28-calibration-trek-counts-only-when-designated.md`).
- Rest day from your rhythm (`engine/week/restDayAdvice.ts`): eight weeks back, at least six that count. It opens the normal
  rest day proposal, with one id per candidate day and block of eight weeks
  (`ascend-admin/docs/decisions/2026-12-14-rest-day-from-behaviour-build-choices.md`).
- Topping up missed sets and merging a missed strength session, both adjustable
  (`ascend-admin/docs/decisions/2026-12-12-top-up.md`, `ascend-admin/docs/decisions/2026-12-12-merging-basis.md`).
- A new strength block within ten minutes after the last untouched one updates that block
  (`ascend-admin/docs/decisions/2026-12-10-second-strength-block-shortly-after-first.md`).

Vandaag gives one answer per day or training (`engine/today/oneAnswerPerDay.ts#oneAnswerPerDay`) and one voice per log
(`engine/today/oneVoice.ts#oneVoicePerLog`); what gives way waits. A large proposal opens as a sheet
(`engine/today/adviceFirst.ts#firstSheetAdvice`, `ascend-admin/docs/decisions/2026-11-26-important-advice-as-sheet.md`).

Calisthenics per training (`engine/planning/trainingStyle.ts#styleChange`) changes only the exercises, never a planned
session, so the planning run does not read it.

## The backpack ladder
The backpack of the rucksack walk, the mountain hike and the first hiking day follows a ladder over the whole program
(`engine/goals/packLadder.ts`): light in the winter, then steps of 1 to 2 kg toward the target of the goal, and up to 1 kg
above it in the heaviest weeks. Pack and climb never rise in the same week, so the body gets one new load at a time. The
climb and duration are in `data/hikeLadder.ts`. Somebody who begins has a build-up of their own (`data/trekLadder.ts`).

The target comes from the goal and travels as `Program.packTargetKg`, set by the sync. A milestone you reached under an
earlier requirement stays reached (`engine/goals/gr5Profile.ts#keepClearedMilestones`).

## Without a goal
Without a goal and without an end day the program runs in waves of four weeks by default, counted from the Monday you chose
your direction (`engine/planning/programLayout.ts#layoutWaves`, `engine/goals/direction.ts#planDirection`). There is no
mountain hike, no hiking day and no backpack ladder: the swaps toward hikes act only with a mountain or trek goal
(`ascend-admin/docs/decisions/2026-10-31-no-goal-step-4.md`).

Past the end of a rolling plan the rows of the system go, in a proposal (`engine/planning/rollingEnd.ts`). A test or race
stays there only with a lock of yours or up to a race goal that still exists. Keeping the others in `databaseHorizon.ts`
changes nothing: the race block makes a loose test an easy run and takes off a race without a goal
(`ascend-admin/docs/decisions/2026-12-22-what-stays-past-the-rolling-end.md`). A race with your lock stays, and a change that takes its
goal asks about it before the proposal (`engine/goals/fixedRaceDays.ts`, `useHorizonChange.tsx`). Without a goal it has no
block, so a rule about race days reads those rows too (`engine/running/fixedRaceRows.ts`), and one you moved belongs to
its goal on its new day when the goal followed, else by `movedFromDate`. Test move, then follow, then archive. Closing
the race day is not enough: the week check then picks the day before, so that is closed for heavy legs too. Rows up to a last race can lie past the end; a proposal gives those weeks the phase they get once the plan has rolled that far
(`ascend-admin/docs/decisions/2026-12-23-a-fixed-race-day-stays-until-you-answer.md`).

An existing plan that does not run in waves stays as it is until you accept "Plannen zonder doel" on Vandaag
(`engine/goals/noGoalWaves.ts#wavesHeld`). Liever niet keeps it, and the proposal does not return. A proposal about a goal, a
direction or a wave review shows the waves beforehand and carries that Akkoord
(`ascend-admin/docs/decisions/2026-10-31-no-goal-waves-after-approval.md`).

The direction travels as `Program.direction`, set by every sync. "Rustig aan" and "Sterker worden" turn the hill session into
a recovery run: the first never trains hard, the second keeps the legs fresh for strength. Choosing a direction is a proposal
(`components/goals/ascend/useDirectionChange.tsx`). A goal with a date always decides the layout, so a direction does not
move a plan toward a goal.
With the advice, Fit blijven gives three equal weeks and a lighter fourth. Without a goal the sync never turns a planned
hike into the long run by itself; that takes Akkoord (`engine/forge/muscles/mountainMuscles.ts#plansHikes`).
