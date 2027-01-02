# Running and tests

How a run is read, how a test sets the paces, and how the route for a run is chosen. The traps are in
`docs/work-briefs/running-and-tests.md`.

## Heart rate on the watch
ASCEND's zones (`engine/body/heartRateZones.ts#zoneBpm`) follow the standard split of Garmin on the threshold: 66 to 81,
81 to 89, 89 to 96 and 96 to 101 percent. A workout sent to intervals.icu carries ASCEND's own beats as whole percentages
of the threshold (or maximum) set there, so the watch shows the range the app judges by. When a whole percentage ends up
more than one beat off, the zone name is the fallback (`engine/integrations/watchHeartRate.ts#resolveWatchHr`).

With the setting "Rustige loop: ruime grens" an easy step runs from the start of zone 1 to the end of its own zone.
Intensity 4 runs up to the maximum, or to 110 percent of the threshold without one.
Walking gets a fixed number of beats as text, never a zone (`engine/body/walkHeartRate.ts#walkBpm`).

With "Drempel gelijk houden" on, asked once with "Akkoord" and kept on this device only, every round makes the running
threshold in intervals.icu the one of ASCEND and moves its heart rate zones along
(`storage/integrations/watchWorkouts.ts#syncWatchWorkouts`). A refused write changes nothing: the percentages stay based on
the threshold that is there. After sending, the file intervals.icu made of each workout is read once and its beats are laid
beside the ones that were meant (`engine/integrations/watchBeats.ts#checkBeats`). That says nothing about the watch itself.

Decisions: `ascend-admin/docs/decisions/2026-10-25-heart-rate-on-the-watch.md`,
`ascend-admin/docs/decisions/2026-12-28-threshold-kept-in-intervals.md`,
`ascend-admin/docs/decisions/2026-11-15-walking-fixed-bpm.md`.

## Run in detail
The full series of a run or a trek live in their own store, `activityStreams` (key `logId`), as packed typed arrays
(`engine/integrations/streamPack.ts`). They go in the backup by default, because the source may stop handing the data out
and a restore could then not fetch them again. The copies made before an import (`backupSnapshots`) never hold them.
"Volledige reeks bewaren" decides whether they are kept at all. The track is never kept, only the wind against you per
kilometre that is worked out from it.

`SessionLog.runDetail` holds kilometres, laps, a line of about 150 points and the place of the best 5 km. It is derived and
append-only: added once, tied to the totals it was read for. `runDetailTried` is the fingerprint of totals that gave
nothing. The verdicts are pure functions in `engine/running/runDetailRules.ts`.

The screen (`src/components/running/runDetail/`) is one page for a beginner and a professional, in layers. The run stays in
view at the top and folds while you scroll: four numbers, heart rate with the zone the training asked for, pace, height and
a block per kilometre or lap. A finger over it reads one spot (`runReadout.ts`), a tap picks a block. Below it stand the run
in three stretches in words (`runStretches.ts`), tiles that open in place (`runTiles.ts`), the comparison with earlier runs
and the list. What stood open is remembered on the phone only (`useRemembered.ts`). Patterns and advice stand in the tile
they are about; without that tile they move to the first one, so nothing is lost.

A run of the last 14 days fetches its details when its sheet opens. An older run without kilometres shows
"Details ophalen", which fetches that one run within 15 seconds (`engine/integrations/detailFetch.ts#detailFetchMode`).

A test with a warm-up or cool-down has its verdict, spread and heart rate read on the best 5 km
(`detailView/runVerdict.ts#testFocusLine`). "Vrij gelijkmatig" is for a test whose halves differ less than 3.5 percent without a
kilometre that sticks out. Standing still before the first or after the last movement is read from the kept series
(`engine/running/detail/buildRunDetail.ts#edgePausesOfStreams`) and set apart on the screen only; without the series nothing is.

Decisions: `ascend-admin/docs/decisions/2026-10-27-run-in-detail-data.md`,
`ascend-admin/docs/decisions/2026-11-03-test-run-in-detail.md`.

## After a run
`engine/running/afterRunMoment.ts#afterRunMoment` decides what the moment after a session says on top of the facts: a test
that waits for an answer comes first, then what the test means, what the run counts for, the short test and the advice of
this log. Advice that changes the plan stays on Vandaag: the moment lies above the proposal sheet, which would open
underneath it.

One training has a screen of its own: `components/history/CompletionMoment.tsx` hands it to `components/history/done/DoneMoment.tsx`.
Every block answers one of three questions: did it do its job, am I getting better, what do I do now.
`engine/history/done/doneScreen.ts#doneScreen` builds the whole screen and the components only draw it:
- `doneVerdict.ts` one line and one sentence, only what can be calculated; else what you did beside the plan. "Alles
  gedaan" needs `doneAsked.ts`: the sets Forge opened with, held against the rows in the log. When those do not fit, it only
  counts the sets
- `doneChart.ts` heart rate, pace and height over the distance, from `runDetail.line`; `doneFigures.ts` the numbers, the time
  per zone and the repeats; `doneSets.ts` the sets, beside the last time in the same gym; on an
  assisted machine less help is heavier
- `engine/running/nextTime.ts#nextTime` one thing to do differently, on two rules: the heart rate above the zone for the last
  stretch at the same pace, or blocks begun too fast. Only when the heart rate is known almost to the end and the pace held in
  every half; a last block that was broken off is no ending. The limits stand in `NEXT_TIME` and are own assumptions
- `doneBetter.ts` the line "Beter" of the run insight; a tap opens the sheet "Waarom"
- `doneRoad.ts` a bar per week to the goal, in km, hours or sets, and calendar weeks for a strength block,
  which counts only its own strength trainings; the count of the week is the one of the weekly review (`plannedWeek.ts`);
  `doneTomorrow.ts` the plan of tomorrow with one verdict, from the fatigue status for the purpose of that training and the
  spacing rules of the planner. With pain, or when the coach note already asks for a calm day, only the plan

When the series is not there yet, the hook `components/history/done/useDoneScreen.ts` asks for it once, with the limit
`INSIGHT_LIMIT_MS`. Repeats under `MIN_REPEAT_M` have no pace worth comparing, so most hill repeats show the highest heart
rate and its fall in the minute after. Hills and fartlek have no role `blocks`: `doneScreen.ts` knows them by the
repeats in their plan. Until the series is there the chart, the zones and "Volgende ..." keep their place; after the limit
the first two say so and the last one folds away. "Je wordt beter" is only there when a run went better, and only that line
counts as shown for the brake of 14 days (`engine/running/meaningCard.ts#shownLinesOf`).

A camp, a recovery session and "Alles opslaan" with several trainings keep the older moment with the card of
`engine/running/meaningCard.ts#meaningCard`, at most five rows. The log sheet has that card too, with "Telt mee voor".
The insight about the run has a time limit (`INSIGHT_LIMIT_MS`). The calm moment (`showCalmMoment` in `state/logActions.ts`)
stands in its end state: no sound and no quote.

Decisions: `ascend-admin/docs/decisions/2026-11-29-one-moment-after-a-run.md`,
`ascend-admin/docs/decisions/2026-12-27-screen-after-a-training.md`.

## The test run and the paces
A test counts with the fastest unbroken 5 km of the series (`SessionLog.bestEffort`), and with the whole log when there is
none or the log is trimmed; the app says which. Paces, prediction, the check of the target time and the watch all read
`pacesFromLogs` and `countedTests`, so they never disagree.

`bestEffort` counts once `accepted` is set. That happens at once for a test that just came in, or when no pace changes;
a new test with stops that is faster than the whole run and changes a pace asks first. Otherwise it waits for Akkoord on
the old and the new paces. A test of the last 60 days without a best 5 km is read in the background at the opening. An
accepted one that an older version read is read once more into `bestEffortReread`, while the old one keeps counting.

A test waits for "Telt mee" or "Telt niet mee" when it is more than 3.5 percent slower than the last one that counts. For
tests from 4 December 2026 it also waits when it is not faster than the middle of the last three runs, or far faster than
the fastest of the last three steady runs. The answer is kept per log in `AppSettings.testJudgments` (60 at most, "Telt
niet mee" falls off last). With the setting `askDoubtTest` off, the latest test counts.

Standing still costs and gives nothing: the fastest 5 km counts moving time and moving distance. A stop is a pause with
almost no distance or a creep under 1 m/s. A jump right after a stop makes that stretch a hole, because the watch catches
up there. Above 60 seconds or 3 stops the app adds that the test is slightly flattering (`bestEffort.ts#manyStops`).
The setting `testStops` chooses between leaving stops out and counting them.

Decisions: `ascend-admin/docs/decisions/2026-10-27-reading-the-test-run.md`,
`ascend-admin/docs/decisions/2026-10-27-reading-the-test-run-addition.md`,
`ascend-admin/docs/decisions/2026-10-27-fastest-5km-for-earlier-tests.md`,
`ascend-admin/docs/decisions/2026-10-27-standing-still-in-test-run.md`,
`ascend-admin/docs/decisions/2026-10-27-standing-still-in-test-run-addition.md`.

## A new attempt after a test
TEST-DUE (`engine/today/adviceTestDue.ts`, setting `testWhenOld`) proposes a test on the day of a coming run when a race lies
ahead and the last counting test is missing or eight weeks old. It also asks two weeks after a long stop or illness, after
two ordinary runs above the threshold, and without a race when the margin of the threshold is wide. Every reason needs a way
out: a test that cannot change the number may not be asked again (`testHelps`). It moves no day, and gives way to TEST-RETRY and
TEST-MAKE-ROOM.

TEST-RETRY (`engine/today/adviceCompute.ts`, setting `newTestOnStops`) looks at the last test of the past 21 days. When it
has many stops or waits as a doubt, and no other test or race stands within 14 days, it proposes a new attempt: the first
hard run at least 3 days after the test and within 10 days becomes a 5 km test on the same day.

- What stands in the way moves in the same proposal: leg strength to after the test, a long or hard run of the day after
  to the next day where it fits. The smallest change comes first, with at most three options.
- The end state is judged by the leg index on the test day, against the same line as TEST-FRESH and TEST-MAKE-ROOM
  (`FATIGUE_THRESHOLDS`), so accepting leaves nothing for them to say.
- A session you locked is never moved by itself: the proposal names it. A hard run you locked never becomes the test.
- A long run that has to give way never moves into a week with a long run of its own: it goes, and the proposal names the
  one you keep (`longKept`).
- The last rest day of a week stays, or the lightest session of that week goes and the proposal says so.
- Holiday, trek, light and illness days are no candidates. The rule is silent while TEST-MAKE-ROOM speaks and in the
  recovery week after a race.

"Liever niet" holds per test. A retry that did not happen is asked once more, through the search for a missed test, and
then stays quiet until a new test is logged.

Decisions: `ascend-admin/docs/decisions/2026-10-28-new-test-attempt.md`,
`ascend-admin/docs/decisions/2026-10-28-new-test-attempt-makes-room.md`,
`ascend-admin/docs/decisions/2026-10-28-new-test-attempt-fixes.md`,
`ascend-admin/docs/decisions/2026-10-28-new-test-attempt-shift-first.md`,
`ascend-admin/docs/decisions/2026-10-28-new-test-attempt-rest-day.md`,
`ascend-admin/docs/decisions/2026-11-02-test-run-and-heavy-legs.md`,
`ascend-admin/docs/decisions/2026-11-02-long-run-dropped.md`.

## Rest before a test
A test (role `test`, not a race) stands at least 72 hours after the last heavy day for running or legs, or 48 with the
setting `testRest`. Heavy is leg-heavy or the role `long` (`scheduler.ts#isHeavyBeforeTest`). Every search that places or
moves a test reads the same rule, so dragging, swapping and the proposals agree.

In a test week the easy run is the test. When that run stands one or two days after the long run, or the day after a hard run,
the hard run of the week becomes the test instead (`testSlot.ts`, the row keeps `blockQuiet`), if its day is not right before
the long run or beside heavy legs. A test that already stands in a plan keeps its place. Whatever stores
or gives back a lighter row keeps the mark (`ladderRaceDays.ts#keepsSaturdayMark`), or the hard run never comes back.

The race block keeps it itself (`engine/running/legSwaps.ts#swapLegsBeforeHardRuns`). The leg day swaps to an earlier day
only when that gives the full rest; else it goes to a day after the test, and a Saturday session right after it becomes
the quiet run (`blockQuiet`). When nothing fits it stays before the test in its short version.

The week check reports TEST-REST only for Week (`reportYours`), and only when the heavy day is yours, a proposal's or done,
or when the test is locked: the rest the planning repairs itself. The fix is a proposal with Akkoord.

Decision: `ascend-admin/docs/decisions/2026-11-02-rest-before-a-test.md`.

## RPE at a test or race
At a test or race the effort is fixed at the maximum and the pace varies. The leg index therefore plans it at RPE 10
(`legFatigue.ts#PLANNED_MAX_EFFORT_RPE`), so a 10 is not a sign of tiredness.

A linked test arrives as one activity with warm-up and cool-down. `testEffortSplit` counts the 5 km at its RPE and the rest
at 3 at most, for a test only, with a usable best 5 km and no trim. It is derived and never stored. The week load, the
load per day and the leg index use it.

A test at RPE 7 or lower gets one quiet sentence (`engine/running/testJudgment.ts#testEffortRemark`); the paces stay. The morning after a
test or race the morning card asks about the legs without a guess from the leg index
(`engine/body/morningCard.ts#maxEffortYesterday`, setting `legsAfterEffort`).

Decision: `ascend-admin/docs/decisions/2026-11-02-rpe-in-a-test-run.md`.

## Threshold and heart rate history
`engine/body/thresholdEstimate.ts#lthrFromEffort` reads the last 20 minutes of an effort of 24 to 40 minutes from the kept
series, and asks for a chest strap during the test. Only without a series does it use kilometres 2 to 5 of the best 5 km.
`combinedLthr` takes the middle of the last three estimates within 12 months, so one odd day does not decide.

`thresholdFromRuns.ts#thresholdFinding` is the one place that says what the runs do to the threshold, and `thresholdPatch`
makes the change, from 3 beats and without Akkoord. A test or a proven race (`raceEffort.ts#raceEfforts`) goes up and down;
another race and two hard ordinary runs only raise. It runs in `storage/integrations/sourceAnchors.ts#syncSourceAnchors`, at
every opening and beside a test. `heartNotices.ts#heartNotices` is the line afterwards, with one tap back.

Beside a test `zoneUpdate.ts#zoneChange` shows the zones before and after. `zoneSteady` says in one line that the threshold
still fits, `zoneNotice` why a test does not count (with "Ik had hem wel om") and `zoneBlocked` why nothing changed when the
maximum is lower. `zoneAnswers` holds the answers to the proposal it once was; a number refused there stays refused.

`engine/body/heartAnchors.ts` keeps where the threshold and the maximum came from, in `heartRateHistory`. The accepted
`zoneAnswers` are read as its first entries. `engine/running/testReadiness.ts` says beforehand whether strap, recording
every second and beat-to-beat series are in order.

`engine/body/labTest.ts` holds the lab test: `applyLabTest` writes the threshold with its method and the first threshold
(`heartRate.lt1Hr`) as lines of source `labtest`. While `labThreshold` finds such a line for the current number, nothing
changes it and `zoneSteady` puts both numbers in one sentence. `heartRateZones.ts#usableLt1` decides whether the first
threshold sets the top of zone 2; everything that reads `zoneBpm`, the watch included, follows. `thresholdCourse` is the
list behind Verloop.

`engine/body/thresholdMargin.ts#thresholdMargin` says how sure the threshold is, in beats either way. It takes the best
measurement that agrees with the number, adds the months and the breaks of `trainingBreaks`, and stores nothing. `runFloor`
reads the lowest threshold that fits an ordinary run; `runsAboveThreshold` counts the days on which that is clearly higher.
All limits are in `MARGIN_RULES`.

Decisions: `ascend-admin/docs/decisions/2026-11-17-threshold-from-your-tests.md`, `ascend-admin/docs/decisions/2026-12-23-a-lab-value-goes-first.md`,
`ascend-admin/docs/decisions/2026-12-23-a-threshold-with-a-margin.md`, `ascend-admin/docs/decisions/2026-12-24-heart-rate-adjusts-itself.md`.

## Pace at zone 2
`engine/running/zone2Pieces.ts#stablePieces` finds stable, flat pieces in the series of any outdoor run except a test or race; `kmPieces`
is the coarse version from the kilometres. The pieces are stored without zones, so a new threshold needs no new reading.
`storage/running/zone2Pieces.ts#ensureZone2Pieces` fills them in for older runs, newest first, within a budget.

`aerobicTrend.ts#aerobicTrend` reads 12 weeks and counts one measurement per run. It makes a statement from 6 runs over
at least 28 days in at least 3 different weeks; before that it is a first estimate, and `firstRulePhrase` puts the threshold
in words. Runs above 25 degrees feels-like do not count, and a band that is too wide says nothing. All limits are in
`engine/running/zone2Rules.ts`. A run counts with its pieces from 15 minutes together. An easy run with less counts for half, with its
kilometres after the first ten minutes (`restOfRun`), and every run that does not count has one reason in `leftOut`.

**Where a run was.** Hills and soft ground make a run slower at the same heart rate, so only road runs make the number, the
line and the sentence; the others are shown with a shape of their own. `engine/running/runGround.ts#groundKindOf` decides: a hill
run from 10 m of climb per km, else your own answer to "Waar liep je?", else a trail run at the source, else the share
unpaved on the map (a quarter of the known part makes it trail). With less than 40 percent known it stays unknown.
`integrations/groundTiles.ts` reads the ways from the vector tiles of OpenFreeMap and the phone lays the track along them. Only
tile numbers go out, never the tiles with the start or the finish, only after a yes to the first route question and with
the setting "Ondergrond van je loop" on. The log keeps two shares in `ground`; the track is thrown away.
`storage/running/runGround.ts#ensureRunGround` fetches the track of older runs once more, a few per opening. A map says paved or
unpaved, not how soft; in a town it misses part of the unpaved paths, and a short run that stays near its start stays
unknown and gets the question. See `ascend-admin/docs/decisions/2026-12-27-pace-apart-from-trail.md`.

One short hard stretch blocks only itself and the ten minutes after it. A longer one, or more than one, blocks everything
from the first on.

The distance on Vandaag comes from your real pace in the last three runs of that session
(`recentRunPace.ts#ownRunPace`), and from the pace of the test when there are none. Without a test an easy or long run
still gets its distance from those runs, but no pace range (`engine/today/missionFacts.ts#trainingPace`).

Decisions: `ascend-admin/docs/decisions/2026-11-09-pace-stable-pieces.md`,
`ascend-admin/docs/decisions/2026-11-09-pace-chart.md`,
`ascend-admin/docs/decisions/2026-11-12-zone2-card.md`,
`ascend-admin/docs/decisions/2026-11-30-flat-stretch-smoothed-pace.md`,
`ascend-admin/docs/decisions/2026-12-21-one-short-hard-stretch.md`.

`easyAim.ts` decides what leads on the zone card of the Briefing: heart rate as long as that line says nothing, then the
measured pace. It is for zone 2 only, never for a recovery run (zone 1) or a done training. The watch, the length of a
route and the pace of a guided run do not read it.

## Easy run verdict
An easy run is too hard when more than 55 percent of it lies above the top of zone 2 plus the margin, or when it felt like
RPE 7 or more. Above the top but within the margin is near the limit. The margin is 3 beats by advice and widens with a low
RPE and with a flat heart rate in a long run; a rising heart rate cancels the feel. The settings `easyJudgeMargin`,
`easyJudgeFeel` and `easyJudgeDrift` are in the sheet Hartslag. `standing.ts#intensityMix` counts both kinds apart.

## Climb
Only `engine/route/elevation.ts` counts climb. A derived field carries `counter`, the version of the count, because an older
count gives lower numbers and needs other limits.

`runClimb` gives the number on the log, unless `watchClimbTrusted` refuses it; then the own count holds. `withClimbScale`
puts kilometres, laps and best 5 km on the same scale for the screen, so they add up to the total you see.
Limits on own climb: too hilly for a verdict at 15 m per km without a mark and 20 with one
(`runMetrics.ts#VERDICT_MAX_CLIMB_PER_KM`), flat for zone 2 at 5 and 10, a hilly route at 10 for both.

Decisions: `ascend-admin/docs/decisions/2026-11-12-climbing-metres-step-1.md`,
`ascend-admin/docs/decisions/2026-11-12-climbing-counter-on-log.md`,
`ascend-admin/docs/decisions/2026-11-14-climbing-metres-after-step-1.md`,
`ascend-admin/docs/decisions/2026-11-23-climbing-and-illness-signs.md`.

## The short test
After Akkoord the first easy run of each week of at least 25 minutes holds four minutes at a fixed pace. The heart rate at
that pace shows how you are, without a maximal test. `findShortTest` finds the piece in the series between minute 5 and 20.
It is valid when the start, the pace, the strap and the absence of a stop are in order.

`shortTestBaseline` is the middle of the last four to six valid tests in the same part of the day. From the fourth on
`shortTestVerdict` says "Normaal", "Beter" or "Let op". The series with its test pace is in `settings.shortTestSeries`.

`shortTestDone` reads from the logs what already happened, for Briefing, watch and log sheet together. Looking back,
`countedShortTests` takes the earliest valid test of a linked run per week. That is deliberately another rule than which
run gets the test, so an old result never moves. Without a result the card gives the reason
(`shortTestMissing.ts`), and claims only what was measured: the watch stood on pause in the middle, the test began too
early or too late, or your fastest four minutes with the test pace beside them. A pause (`seriesPauses.ts`) is a hole in
the clock itself without distance; its seconds and metres are cut out. It splits the test only with running at about
test pace on both sides. A split test found here is only words, no `ShortTestResult`, so it never counts in your middle.
On the link card
`linkShortTest.ts#linkShortTestShift` says that a link changes which test counts, and `linkShortTestLostRun` that a run
still to come loses its test.

Decisions: `ascend-admin/docs/decisions/2026-11-18-short-test.md`,
`ascend-admin/docs/decisions/2026-11-20-short-test-remainder.md`,
`ascend-admin/docs/decisions/2026-11-20-link-proposal-short-test.md`,
`ascend-admin/docs/decisions/2026-12-21-short-test-always-says-something.md`,
`ascend-admin/docs/decisions/2026-12-30-short-test-runs-on-heart-rate.md`,
`ascend-admin/docs/decisions/2026-12-30-short-test-split-by-a-pause.md`.

## Route for a run
`routeTarget.ts#routeTarget` turns a session into distance and climb. The shape follows the kind of session
(`hillRepeatsFor`, `firstLoopStyle`); on the screen the loops are called "Rondje" and "Heen en weer".

- A run on time is judged in time: the distance plus five metres for every metre of climb, at your own pace on the flat
  (`planner/runTime.ts`). A training that asks a distance keeps its distance.
- A race is as long as its goal says: the distance comes from the race goal of that date, or of one within a week of it
  (`engine/goals/goalLabels.ts#raceKmOn`), never from a later race further away. Without such a goal the minutes of
  the template decide, as for any run on time.
- How much longer a loop may be: for running the setting `routeRunOver` (advice 3 percent), for walking always 12
  (`loopScore.ts#overLimitOf`).
- How much longer for climb: `routeClimbPlan.ts#ascentLengthFor`, by advice not at all for running and 1.3 times the
  distance for walking. A chosen value holds for both.
- A lower climb you accepted (`engine/running/ascentAsk.ts#loweredAscentFor`) holds for that session on that date.
- The flat version (`engine/running/flatVersion.ts`) is a way of training you choose for one session, offered in the
  Briefing when the hills are not here. It asks no climb and keeps the minutes. Every screen reads the climb through
  `climbLimit`, and the leg index ahead counts no descent for it. A new training gets one with a way in `data/modalities.ts#isFlatWay`.
  The offer is one line with Akkoord and Niet nu; what you keep and miss shows after Akkoord.
- A run on time within 3 minutes or a tenth of the training gets no amber line, row mark or amber minutes
  (`engine/route/planner/loopBand.ts#timeOffMatters`); words only, the search still uses `closeOnTime` and `withinLoopBand`.
- The route of a session is stored per planned session. Routes of sessions that are gone are not shown, and the next
  write removes them from storage.

`engine/route/routeInfo.ts` adds what the loop already holds: back before dark, the profile (amber above 8 percent), the
surface and a point to cut it short. The surface comes from BRouter; Valhalla gives none.

The other loops on the map: `engine/route/routeAlternatives.ts` chooses them, writes the label with only the difference
and places it; `components/route/RouteLabels.tsx` draws the labels as buttons over the map.

Decisions: `ascend-admin/docs/decisions/2026-12-24-flat-version-of-a-hill-training.md`,
`ascend-admin/docs/decisions/2026-12-24-a-chosen-way-goes-along.md`,
`ascend-admin/docs/decisions/2026-12-24-other-loops-on-the-map.md`,
`ascend-admin/docs/decisions/2026-12-23-route-fits-the-time.md`,
`ascend-admin/docs/decisions/2026-11-22-route-info.md`,
`ascend-admin/docs/decisions/2026-11-26-routes-and-week-follow-up.md`,
`ascend-admin/docs/decisions/2026-12-13-climbing-proposal.md`.

## A route over the hill you start at
A run on time that asks climb and starts within a kilometre of the foot of a hill gets a route over that hill
(`planner/hillRoute.ts`), in place of "Heen en weer". The top and up to three ways up come from
`src/data/openPlaces/hills.json` (`hills.ts#hillAt`). One call to the route planner goes past all feet and the top; the
repeats are cut out of that line, so the map always draws real paths.

- The time of the training goes first. The climb is what fits in it, at most a tenth more than asked, and a route that
  would fill less than 70 percent of the time drops out.
- Two kinds come out of one search: `varied` takes another side where it can, `steepest` the side with the most climb.
  The choice you made last is kept (`routeHillKind`). Two routes that are nearly the same become one without a choice.
- No amber when the route gives what fits: a bar shows what fits in the time and what the training asks. After Korter or
  Langer the time is your own, so the bar goes. A step is then wide enough for one time up more (`hill.lapM`). With few
  times up one lap is a large part of the route, so a shorter route counts even when it is less than asked
  (`loopStep.ts`); when one lap fewer is no route at all, the line says so.
- On the map a route over a hill stays alone, with a triangle on the top and per way up how often you take it
  (`HillMarks.tsx`). A mark that moved aside for another one keeps a short line to its own way up. A kept route holds
  those marks too.
- A stretch you avoid takes away every way up whose foot lies on it; the next one becomes the first.
- A hill training, a walk and a hill abroad keep their own way.
- The times up on a place tile (`startPlaces.ts#climbFit`) are what fits in the time, by the same sum of distance and
  climb.

## Andere route
Each tap goes into the widest gap between the sides that are done (`routeOtherLoop.ts#nextHeading`). A side is done when you
saw a loop there, and also when it gave nothing: otherwise every next tap asks the same closed side. A planner without an
answer teaches nothing about a side. Only when no gap is left does the line say that no good route lies on another side.

## Height of a route
Two sources share the six seconds of a line, and what each of them sends stands in the privacy texts.
In the Netherlands the height comes from AHN, the bare ground (`ahn.ts`, `integrations/ahnHeights.ts#routeHeights`).
Elsewhere, and when PDOK is silent, it comes from the tiles of Mapterhorn, Lidar where there is one, with a threshold that fits the source
(`elevation.ts#lineThresholdM`). `elevationTiles.ts#withTileHeights` wraps the route planner within the time budget of the
search. The `height` of a proposal says where the height came from.

Decision: `ascend-admin/docs/decisions/2026-11-29-elevation-from-tiles.md`.

## Place advice
`placeAdvice.ts#placeAdvice` says for a session with climb whether to drive, use a hill nearby or stay home. It proposes and
moves nothing. Pain, repeats and the taper go first, then the key hike (`engine/goals/keyHike.ts#keyHikeOf`), then the
time since you last trained outdoors on hills (`outdoorClock`). Whether the drive is worth it (`routeDriveFactor`) holds
for all of them, also for a key hike.
All of it is derived from the logs.

The places are your own (`src/storage/route/ownSpots.ts`) and behind them the open places of the whole country
(`src/data/openPlaces/`, made by `scripts/training-places/`), joined in `openPlaces.ts#withOpenSpots`. They load as a
chunk of their own through `components/route/useGuideSpots.ts`; until then the advice says it is searching, and after
five seconds it goes on with your own places alone. Decision: `ascend-admin/docs/decisions/2026-12-22-training-places-for-the-whole-country.md`.

`longerForDrive.ts#longerForDriveOffer` is the exception that changes a session, as a proposal with Akkoord: only when a
longer session makes the drive worth it, never more than twice as long, and never on a session you locked, logged or
declined (setting `routeLongerForDrive`). The number of minutes is rounded up to 5 and is the same everywhere.

Decision: `ascend-admin/docs/decisions/2026-11-29-longer-and-drive-and-key-trek.md`.
