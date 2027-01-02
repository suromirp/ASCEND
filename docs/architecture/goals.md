# Goals

How the Ascend tab, readiness, a race with a goal time, closing a goal, skills and a period without a goal work. The traps are in `docs/work-briefs/goals.md`.

## The Ascend tab

The tab is your goals (`pages/Ascend.tsx`, `components/goals/ascend/`, `engine/goals/goalList.ts`): goals in the order
you choose, the first one open, a sheet per goal, and a season strip on the sky (setting "Seizoensstrook tonen").
`/ascend/doelen` redirects to the tab.

The order lives in `order` of `TrainingGoal`. One sort key, `goalLabels.ts#sortedForList`, serves the list, the strip and
the conflicts. A move gives every goal in the visible list its place and writes the numbers that changed.
A new goal before your last Top is proposed as Voortop. After it the goal gets the highest label that leaves enough days
(`goalDraft.ts#suggestPriority`), so it has a build-up of its own. A trek after your last Top stays
Verkenning while another trek stands that is Top or Voortop, because the phases count back from one trek.
Moving up takes the label of the goal below, moving down that of the goal above, and the main goal stays among the Tops.
`goalList.ts#moveOutcome` decides what a move is: only a label, nothing, a direct save, or a proposal. A new label, a goal
added or changed, a change of shelter and an order that shifts a conflict are always a proposal with Akkoord.

The training split (`components/planning/TrainingSplitSheet.tsx`) opens from Je stand, not from this tab.

## One percentage per goal

"Klaar voor je doel" is one percentage, and Ascend is the only screen that shows it. Which calculation belongs to
which goal lives in `goalReadinessFor.ts#goalReadinessFor`, read by the card and the sheet:
- the main goal, when it is `trek_hut`, `trek_tent` or has no kind: `gr5Readiness.ts#computeMainGoalReadiness`;
- a running race: `raceReadiness.ts#computeRaceReadiness`;
- getting stronger: `engine/forge/program/strengthReadiness.ts#computeStrengthReadiness`;
- a trail or a day hike: `engine/goals/limitReadiness.ts#computeLimitReadiness`;
- everything else: `engine/goals/goalReadiness.ts#computeGoalReadiness`.

The change over four weeks ("+x in 4 weken") shows only when the goal already had a value four weeks ago and both
moments use the same meters. `engine/goals/readiness.ts#computeReadiness` holds separate, simple formulas over the last
28 days; only the weekly prescription reads them, and they are never shown as progress towards a goal.

## Je stand

`pages/Standing.tsx` gives one answer to "are you going to make it", with one picture or one next step and at most three
rows. The choice is `engine/goals/standing/goalStanding.ts#goalStanding`, pure, and the first that holds wins: ill, the day
itself, pain of the last fourteen days, a plan that has yet to begin, a pause, a goal that waits for closing, and only
then how you are doing. After that the kind of goal decides: a race (`raceAnswer.ts`: how long you jog without a walk, else the
goal time against the forecast, else the longest run), a trek (`trekAnswer.ts`: your longest hike beside a day of it), strength
(`liftsAnswer.ts`: the exercises you do most against six weeks ago) or a week without a goal (`directionAnswer.ts`).
A spot that hurts comes in the order and with the day of the proposal PAIN-SPOT (`openPain.ts`), and "nu" reaches as far back as the
meters on Ascend (`weekLines.ts`), so no two screens name another spot or another training.
It works nothing out twice: the forecast, the meters, the adherence and the proposals come from the engine that already
has them. A button is there only when something can be done, and it opens a proposal or a setting. Every other number is on
`/stand/alles` (`components/goals/standing/AllNumbers.tsx`), and the lines of the coach are on `/stand/ritme`.

## The trek

The percentage is the average of four meters over 56 days: "Rugzak", "Langste dag", "Stijging en daling" and "Dagen
achter elkaar". Each is capped at 100% and shown with the sentence it is made of. The milestones stay a ladder, never a
second progress number. `Gr5ReadinessSheet` opens from "Waar staat dit op?" in the goal sheet, only for a main goal with
the milestone calculation. The coach on Ascend and "Ritme" on Je stand count with the same function,
`engine/route/onCourse.ts#recentAdherence`.

Sleeping in huts, a tent or both is one choice (`shelter` in `GoalDetails`); tent and both give the kind `trek_tent`.
It is asked at the start with tent as advice, and in the settings under "Slapen onderweg" as a proposal
(`components/settings/useShelterChange.tsx`). The goal heading (`trekShelter.ts#goalKindName`), the pack list
(`engine/goals/packList.ts#resolvePackItems`, `trekShelter.ts#packListNote`) and the trip planner
(`engine/goals/journey.ts#tasksForShelter`) all read it. A paused trek goal opens no trek screens.

## A race with a goal time

For 5 km, 10 km and the half marathon, a goal time makes speed the main meter: speed 60%, longest run 20%, weekly
volume 20% (`raceReadiness.ts#RACE_SPEED_WEIGHTS`, setting "Weging bij een doeltijd"). Without a goal time nothing changes.

The gap between the expected time, from the test that counts, and the goal time is expressed as weeks of work at
average growth (`data/goalGrowth.ts#growthPer`, `engine/goals/goalGap.ts`). The fill is 10 / (10 + weeks), so ten weeks of
work is half full. For running the average is 0.55% a week, the middle of a band of 0.3 to 0.8% that comes from several
sources; do not attribute it to one study. The setting "Groei bij het rekenen" chooses the middle or the bottom.

`racePaces.ts#raceOutlook` answers whether the goal time fits, for the card, the sheet and TARGET-TIME together:
- `fits` is strict and sets the whole minute of the proposal;
- `holds` also accepts a goal time within the spread of the prediction (`PREDICTION_SPREAD`, 2.5%), so the card does not
  contradict an Akkoord a day later;
- up to and including 10 km the expected time is a clock, above that whole minutes (`racePaces.ts#outlookSaid`).

The card shows the expected time on race day as a range and says whether the goal time is realistic
(`engine/running/raceForecast.ts`); the sheet adds what helps most and what the range rests on. The fast end is the
outlook above, the slow end grows at the bottom of the band for the share of the planned runs you really did in the last
eight weeks. "Hier is nog het meeste te winnen" is the meter with the biggest weighted gap, so number, meters and
sentences agree. TARGET-TIME comes only with the setting "Doeltijd aanpassen voorstellen" on; it is off by default,
because the goal time is the user's.

`engine/planning/gapMoments.ts` says the gap in one dry sentence, never a question, at three moments: when you set the
goal time, after a new test that shifts the expected time by more than 3.5%, and from eight weeks before the race week.
The setting "Het gat tot je doeltijd noemen" chooses these moments, only when setting the time, or never.

### The screen that sets it
A race is set and changed on `components/goals/run/RunGoalScreen.tsx` and a trek on `components/goals/trek/TrekGoalScreen.tsx`;
the other kinds keep `GoalFormSheet.tsx` (Sterker worden has its own screen too, below). What they share is in `components/goals/live/`: `useGoalScreen.ts` holds the goal
as you are choosing it, the proposal and Akkoord, `GoalStage.tsx` draws the frame, `goalRows.tsx` the rows every goal has. Every
choice goes to `planHorizonChange` again, one run at a time and only the last choice after it (`useLiveProposal.ts`). The
questions of the sheet, a fixed race day and two goals close together, are on the screen itself (`goalPlan.ts`, shared with
`useHorizonChange.tsx` through `horizonOutcome.ts`). `roadTo` asks the proposal for the road to one goal
(`storage/planning/roadPlan.ts`): the longest run of every week for a race (`engine/running/runRoad.ts`), the longest run or hike
for a trek (`engine/planning/hikeRoad.ts`). It holds the weeks that are stored, and past a rolling end the weeks the plan gets
when the calendar moves on, laid out in memory with `HorizonOverrides.through`. Those are drawn dashed. Decisions:
`ascend-admin/docs/decisions/2026-12-24-one-screen-for-a-running-goal.md` and `ascend-admin/docs/decisions/2026-12-24-one-screen-for-a-trek.md`.
On the mountain of the trek screen the flag reads the draft and the road the stored proposal; `road.weeks[0]` can have no
minutes, so the first measured week is not always now (`engine/goals/trekGoalView.ts#trekMountain`).

The first point of that line is the week of today: a finished run counts with the minutes of its log, and of the plan only what
is still to come. `plannedMinutesOf` works the length of a row out from the program of now, so for a day that is over another
goal would show another length, although `Akkoord` changes no finished training.

The line above `Akkoord` counts with `engine/planning/changeCounts.ts`: every item of the proposal plus every training that only
gets another length (`HorizonPlan.lengthRows`), each once. With two goals close together `Akkoord` waits for your answer, and
until then the plan and the label on screen are the ones you chose. A goal time belongs to its distance
(`runGoalView.ts#changedDetails`): another distance empties it, and the stored distance has the stored time again.

Another pack changes the hikes also without a route, and only at the sync after `Akkoord`: read `HorizonPlan.otherHikes`, because
`hikesChange` and the outcome `unchanged` do not know it.

Two traps of the trek: the longest training of a week can be walking and jogging, or absent, so read `walkJog` before a text says
running; and a route requirement can be `PER_DAY`, so never write a total into it (`goalDraft.ts#applyGoalEdit`).

## Race day and eating on the way

`engine/goals/raceDay.ts#raceDayView` serves a 10 km race. In the last week there is one row on Vandaag and one in the goal
sheet; the sheet has start, back home, warm-up and pace, and the day after a look back. It is text only, does not judge
the goal time, and uses 10:00 when the plan gives no start hour. `engine/running/fuelOnTheGo.ts#fuelFor` gives grams of
carbohydrate from 90 minutes of running or walking and per trek day. It is text only: nothing is recorded and no body
weight is used (setting "Eten onderweg").

## Strength and time limits

### The screen of Sterker worden
`components/goals/stronger/StrongerGoalScreen.tsx` opens on a ready proposal in the frame of a race and a trek (`live/`), new or
changed. "Je volgende stap" comes from `engine/forge/program/strengthNextStep.ts#nextSteps`: at most three of your own big
exercises with a weight, one per movement first, each with the heaviest work set of the last four weeks, the best weight per
week as a small line and the next weight your gym can make (`strengthNextStep.ts#kgBeside`: where plus goes in Forge, from
stand to stand on a machine that has them). The step is the first such weight the meter does not count as reached already
(`strengthReadiness.ts#strengthNow`), because a set with reps left shows more strength than the weight on the bar. A goal
holds eight targets at most and no set of more than thirty reps, as storage reads them back. A tap takes a step or leaves it out; "Zelf een gewicht kiezen" sets another weight for an exercise you trained in
twelve weeks. Without such a training it asks nothing. A step is a target (`GoalDetails.strengthTargets`): only the meter
reads it, it changes no training and promises no date, and one exercise is never converted to another.

The week comes from the strength block wizard (`useWizard({ aim: 'kracht', apart: true })`): the block of now with the aim
Maximale kracht, apart from the draft the page Krachtblok keeps. Only a number of trainings that fits is offered
(`blockRoom.ts`). One Akkoord stores the goal through the horizon pipeline first and the block after it, because a block is
placed on the plan as it stands. The block's notice joins the goal's (`engine/goals/goalBlockNotice.ts#joinGoalAndBlock`), so
one Ongedaan maken puts back the goal, the settings, the block and the rows in one transaction
(`storage/history/undoPlanChange.ts`) and reverts the record of both in the change log (`BlockUndo.joined`). The joined notice
always has one line that says what moved (without it the notice would count its lines as trainings), never that the
planning stayed the same when one of the two moved trainings. A block that cannot
be stored takes the goal back and the screen stays open on a sentence that nothing changed. A half stored block, or a goal
that was stored late, keeps the goal: the screen closes on a sentence that says so, because a screen that stayed would offer
to add the same goal again. The bar names the strength trainings that come and go (`BlockEffect.headline`) and a run that
falls away or moves before anything else; the tile "Wat verandert aan je krachttrainingen" lists the first week as the page Krachtblok does, without the sentence that this
and next week stay when the goal's own plan changes them. Without a running block the strength trainings the plan takes off
are named as going (`useWizard.ts`). While Akkoord saves and the screen closes it keeps showing what you agreed to. With strength training off, or with a block that already has this aim, only
the goal is stored. Test: `components/goals/stronger/goalAndBlock.test.ts`. Decision
`2027-01-02-goal-stronger-one-akkoord.md`.

"Sterker worden" speaks the same language of weeks of work. The level comes from the length of your own history on the
exercise and is never beginner. A goal holds at most eight targets (`strengthTargetsDraft.ts`). An exercise is
recognised by name, id or alias. It follows "Weging bij een doeltijd" too.

The meter for pace belongs to a day hike with a time limit or an ultra with a cutoff. It reads hikes and long runs of
at least 90 minutes in 56 days, with a margin of 10%, 5% or none (setting "Marge bij een tijdslimiet"). A cutoff belongs
only to an ultra, also when editing.

## Closing a goal

A goal whose day has passed waits. It gets one row on Vandaag (`components/goals/GoalClosingLine.tsx`) and "Afsluiten" on
its card. Both say that your plan stays as it is until you close it. The sheet (`components/goals/ascend/GoalClosingSheet.tsx`, `components/goals/ascend/useGoalClosing.tsx`) asks for
the result, the recovery and what comes next, and closes as a proposal with Akkoord (`state/horizonActions.ts`, trigger
`goal_closed`). The proposal counts the real plan lines that change.

Next is a new goal, staying fit or planning nothing. Staying fit sets the direction from the Monday after the recovery,
with the waves in the same Akkoord. Planning nothing ends the plan on its last day
(`engine/planning/programLayout.ts#closingEndDay`). The planner schedules the recovery from the sheet: rest, easy, back.

The result is stored raw in `closing` of `TrainingGoal` and read through `goalClosingState.ts#readGoalClosing`. Under
"Eerder" you can change the result without a proposal, because it moves no plan.

## Skills

A skill follows a ladder of steps read from your logs; a cleared step is stored once and only added. "Algemeen sterk met
eigen gewicht" follows five ladders: push-up, pull-up, dip, pistol squat and L-sit
(`goalReadinessFor.ts#generalReadinessFor`, `components/goals/ascend/GeneralStrengthCard.tsx`).

A ladder that is in no training can get a proposal to add its step to a strength training
(`engine/forge/program/ladderAddProposal.ts#ladderAddProposals`, `components/goals/ascend/useLadderAddProposal.ts`). The
single-leg squat prefers a heavy leg day, the L-sit prefers a training that is not one. "Liever niet" is remembered per
ladder on this device (`utils/ladderAddDeclines.ts#rememberLadderAddDecline`).

## The key session

`engine/planning/keySession.ts#keyFocusOf` says which session matters most in a week, by the kind of the main goal. The
first matching tier wins, and within a tier the longest. The direction "Rustig aan" has none.

## Without a goal

With no goal and a plan, the tab shows Je week and Je richting instead of the list. Je week is one ring: minutes against
the weekly budget, with strength as a separate count (`engine/week/yourWeek.ts`, `engine/goals/direction.ts`,
`engine/week/weekBudget.ts`). It is the only number then; with any goal it disappears, so there is always one progress
language. After each wave the card "Golf klaar" appears (`engine/planning/waveReviewCard.ts`).

A direction, another weekly budget while a direction is followed, and a choice after a wave that changes the plan are
proposals with Akkoord. Only the answer to the wave review is stored directly (`waveReviewDone` in `AppSettings`).
