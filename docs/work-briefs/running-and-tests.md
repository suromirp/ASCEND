# Running and tests

Test runs and the paces they give, run in detail, zone 2, climb, the short test, the threshold and the route for a run.

## Files
- `engine/running/racePrediction.ts#countedTests` which tests count; paces, prediction and watch all read this
- `engine/running/testJudgment.ts#pacesFromLogs` paces from the logs; `#judgmentOptions` builds the options
- `engine/running/bestEffort.ts#bestEffortFromStream` fastest unbroken 5 km from the watch's series
- `storage/history/activityDetail.ts#ensureRecentTestEfforts` reads recent tests in the background
- `engine/running/detail/buildRunDetail.ts#buildRunDetail` kilometres, laps and line; verdicts in `runDetailRules.ts`, screen in
  `engine/running/detailView/runVerdict.ts#testFocusLine`
- `engine/running/afterRunMoment.ts#afterRunMoment` and `engine/running/meaningCard.ts#meaningCard` what a run means
- `engine/running/runClimb.ts#runClimb` the one climb number of a log; counting in `engine/route/elevation.ts`
- `engine/running/aerobicTrend.ts#aerobicTrend` pace at zone 2, from `engine/running/zone2Pieces.ts#stablePieces`,
  limits in `zone2Rules.ts`, chart and card sentence in `engine/running/zone2Chart.ts#zone2Chart`
- `engine/running/runGround.ts#groundKindOf` road, hills or unknown; tiles in `integrations/groundTiles.ts`, storing in
  `storage/running/runGround.ts`, bar and question in `components/running/GroundCards.tsx`
- `engine/running/easyRunVerdict.ts#easyRunVerdict` easy, near the limit or too hard
- `engine/body/thresholdFromRuns.ts#thresholdPatch` new threshold after a test or race (`raceEffort.ts`); estimate in `thresholdEstimate.ts`, history in
  `heartAnchors.ts`, lab test in `labTest.ts`, margin in `thresholdMargin.ts` (never changes the number)
- `running/shortTestOutcome.ts#shortTestView` the short test; limits in `shortTestRules.ts`, linking in `linkShortTest.ts`
- `engine/integrations/watchHeartRate.ts#resolveWatchHr` heart rate on the watch; workout in `watchWorkout.ts`
- `engine/running/testRest.ts#resolveTestRest` rest before a test; rule in `engine/planning/scheduler.ts#tooCloseBeforeTest`
- `engine/running/testEffortSplit.ts#testEffortSplit` a test with warm-up and cool-down in two parts
- `engine/today/adviceCompute.ts#testRetryAdvice` TEST-RETRY; `adviceTestDue.ts` TEST-DUE
- `engine/route/routeTarget.ts#routeTarget` what a run asks of a route; search in `engine/route/planner/`
- `engine/route/placeAdvice.ts#placeAdvice` drive, near, home; `openPlaces.ts`
- `engine/route/tileHeights.ts#elevateLine` height from tiles, fetched by `integrations/elevationTiles.ts`
- `engine/route/routeInfo.ts#surfaceLine` facts of the chosen loop; `storage/route/sessionRoutes.ts` stores the choice

## Never
- Read `tests.at(-1)` or make your own "last test": everything goes through `pacesFromLogs` and `countedTests`.
- Rewrite `bestEffort`, `runDetail` or `detail`: they are derived and append-only, added once.
- Let paces depend on whether a log was opened: `accepted` decides when the best 5 km counts.
- Estimate a threshold outside `thresholdEstimate.ts`, or decide about it outside `thresholdFromRuns.ts`. It adjusts itself,
  with a notice and one tap back (`2026-12-24-heart-rate-adjusts-itself.md`).
- Apply a new pace without Akkoord. A new test counts at once; Akkoord is for a pace change from a best 5 km found later,
  or from a new one with stops that is faster than the whole run. A race never changes the paces.
- Move a test or a race without a proposal.
- Let the short test change zones, threshold or planning: its verdict is text only. It enters a run only after Akkoord.
- Build your own set of logged sessions from `plannedSessionId` for the short test: read `engine/running/shortTest.ts#shortTestDone`,
  or a linked run counts on the wrong day.
- Cut `rrMs` by index or align it to `timeSec`: `engine/history/activityTrim.ts#sliceStreams` skips it.
- Show a climb of one log that does not come from `runClimb`. Totals over logs add the number on the log and are exempt.
- Store the scaled kilometres of `withClimbScale`, or use them in a rule with a limit on own climb.
- Keep the track of a run: only the wind per km is stored.
- Make a line half from tiles and half from the route planner: `elevateLine` gives all or nothing.
- Let the height wait until after the limit of the search: `withTileHeights` gets the budget.
- Let `planGolden.test.ts` move for this topic; scenarios A and C never move.

## Traps

- A new field on a draft must also be copied in `state/logSession.ts#writeLog`, which builds the log field by field;
  test it through `logSession`.

### Tests and paces
- A correction at the source changes the totals, so a stale `bestEffort` is read again. `bestEffortTried`
  stops endless fetching of a series that gave nothing: keep both tied to the totals.
- A doubtful test waits for "Telt mee" or "Telt niet mee" and the old paces hold until then. At most one quiet line about
  it on Vandaag.
- `bestFive.startSec` is clock time and `bestFive.sec` leaves out standing still: never add them. Read the end by
  distance from the series.
- `bestFive.startM` and `endM` are whole metres: look for the end with one metre of slack. A series that is
  there but does not fit rejects the test and never falls back on the kilometres.
- A proposal from kept series waits for all series. After a time limit, no other calculation as fallback.
- A yardstick from own runs needs steady runs: whole-log pace of walk-jog, trail or intervals is no endurance pace.
  The fast side of the check (`isFasterThanRuns`) reads the last three steady runs and says nothing with fewer.
- Pass own templates (`judgmentOptions(settings, templates)`) to every `countedTests` or `pacesFromLogs`.
  Without them `idHasRole` sees an own walk-jog as an ordinary run.
- Compare tests on a different basis (best 5 km, whole log) on the whole log.
- A new test proposal passes the end-state check of TEST-RETRY and TEST-MAKE-ROOM.
- The race block already says rest before a test.
- Number and text of a week bar about a test: one calculation.
- `sessionLoad` accepts the split of a test, but its only caller (`SportFeltBlock.tsx`) passes none. Week load and leg
  index read `standing.ts#LoadItem` with its `split`.
- Heat rule (`heatPace.ts`): slower, never lower. Repeats (`heatRunKind`) get no pace band and no heart rate advice; a
  test or race is not a repeat.
- A run template slower than about 10:00 per km needs a test with a watch log at that pace: the import makes it a
  walk (`proposeImport.ts#effectiveActivity`), not with role `start_only`. After a slow test that limit moves
  (`activityFit.ts#isWalkPaced`): pass `easyPace` along.

### Threshold
- The history only grows. A tap back is a new entry with `back` (`anchorStack`), never a deleted one.
- A number without an entry (old backup) gets a `baseline` entry at the first change.
- Pass the whole `settings.heartRate`: `lthr` alone loses `lt1Hr` and shifts zone 2.
- Cut the list only with `trimAnchors`: its line guards a lab value.

### Watch
- Every change in `buildWorkoutPlan` changes the fingerprint and silently resends the workout. Compare old and new
  over all sessions, also with Rustig and Minder, and put the numbers in the decision.
- A repeat is not always hard: walk and jog has `byTalking`.
- A workout steers on heart rate or on pace, never mixed. The easy run with the short test is therefore wholly a pace
  workout: the test on pace, the rest without a target.
- A change in `shortTestWorkoutText` may change the fingerprint of that one run a week only; all others stay
  equal byte for byte (`watchWorkoutShortTest.test.ts`).
- A new `WatchBuildOptions` option also goes in `WatchStatusContext` and `useWatchStatus.ts`. Test that the status
  reads sent after sending, or it keeps saying that a change is not sent.
- A setting title with "horloge" pushes Garmin out of the first five results for "horloge"
  (`settingsSearch.test.ts`).
- Several screens open the watch sheet: change its content through one hook, or one falls behind.

### Short test
- Which run gets the test depends on today and the logs: a missed run before today is not the first of its week. The
  offer stands only on the run that gets the test after an Akkoord of today (`nextShortTestRun`).
- What counts afterwards for the middle must not move with later logs. Test every change with an earlier run of the same
  week that is ticked off or linked only after the test.
- A loose watch log counts as neither done nor for the middle until it is linked. Only a log with `linkedLater` counts on
  its own day; every other log counts on the day of the plan.
- Briefing and watch read the same conditions (`shortTestFits`, `shortTestWay`). A new condition goes in
  `carriedShortTest` in `watchWorkout.ts` and in `shortTestBriefing`, nowhere else; test each way on both sides.
- To know what a link does to the short test, count twice with `countedShortTests` (without and with `linkLog`). Never
  write an own "earliest of the week". The log sheet reads the series with `shortTestsFound` too.
- A sentence that points to a question or card elsewhere is checked against the conditions of that card
  (`engine/week/missedTraining.ts#linkCandidates`). When the card is not always there, the sentence says so.
- Never search wider in `findShortTest`: that shifts old results. A test piece outside the window gives a reason
  (`locateShortTestOutside`), never a `ShortTestResult`.
- `missingView` speaks only for the first planned easy run of the week of at least 25 minutes. A second run or one without
  a planned session stays silent; do not widen that without a decision.
- Log sheet and moment read the series once, through `components/running/useShortTestView.ts`.
- The link card reserves the place of its line, so the buttons do not jump while the series load.

### Zone 2 and the easy run
- Apply zones only when reading and count one measurement per run: pieces of one run are one measurement together.
- Text, figures and `progressMoment` read only the statement of `aerobicTrend`. Below its threshold it is a first estimate.
- The slope per 30 seconds comes from height without the dead band: after the dead band a gentle slope shows too late.
- A background step at the opening that works from kept series stays within the window that is read, goes newest first,
  has a budget per opening and comes after the syncs.
- A chart draws one mark per run, on the card and behind the i, and a line only with a statement that says something. The
  shape says where the run was, never the colour alone. Headline, line and sentence come from road runs only.
- Hills, trail and unknown ground never enter the line. From 10 m of climb per km a run is a hill run, also after the answer
  "Weg". Your answer goes before the kind of the source, and that before the map.
- Never keep the track or a place for the ground: only two shares. Never ask for the tile with the start or the finish.
- Under 15 minutes in stable pieces an easy run counts with its whole kilometres for half (`restOfRun`), another run not.
- `aerobicTrend` reads `runDetail` only when it fits the log. The limit of 15 m per km, or 30 m with flat pace, is
  only for runs without a series.
- Test the cut after a hard stretch with a flickering line and a dropout.
- Near the limit is a fact without a verdict: on Je stand it never counts as too hard, and the verdict plans nothing.
- `engine/integrations/activityFit.ts#hardEffort` keeps its own 5 beats on the average heart rate. A run can be harder
  than easy there and near the limit on Je stand: never write that near the limit counts nowhere as too hard.
- Without a margin (0) the old verdict holds byte for byte: feel and drift weigh nothing. A falling heart rate
  (negative drift) counts as flat.
- The drift reads the stored kilometres first (`driftFromKms` on `log.runDetail`, never the scaled `shown`), else the
  profile (`driftOf`).
- Lichaam has a ceiling of 12 rows (`settingsLayout.test.ts`): a new heart rate setting goes in the sheet Hartslag
  (`place: { in: 'hartslag' }`).
- Check heart rate coverage before saying why there is no flat piece: without heart rate `steadyBlock` finds none.
- Pace smoothing reaches two slices each side: a block just before an acceleration can lose a slice.

### Climb
- Body weight and rucksack count only with an own climbing pace of known rucksack weight
  (`engine/running/climbPace.ts#packFactor`).
- `detail` and `runDetail` of one log can carry a different `counter`. A rule with a limit on own climb reads the mark of
  the field it counts from, never the other one.
- Choose the limit with `elevation.ts#climbLimitFor` and the side of the margin with `elevation.ts#gainSidesFor`. Never
  compare `counterMark(...) === undefined` yourself: a higher mark than the app knows is not old.
- Compare logs on the number of the watch, and own counts only with the same mark (`runComparison.ts`). A 0 or a number far
  from the own count does not hold; with an old mark only a number that is too high says something.
- A share in percent says little in flat country: a rule that distrusts the watch on percent also has a floor in metres
  (`elevation.ts#gainDisagreement`, 20 m).
- Without a number of the watch `climbPerKm` in `aerobicTrend.ts` takes the own sum, not 0. It keeps its own trust rule,
  apart from `watchClimbTrusted`, and like `HILLY_M_PER_KM` it does not look at the mark.
- The kilometres of a log without a mark can count far too low. Run in detail scales them to the total for display;
  the stored ones stay.
- `runDetailViews` gives `shown` and `rules`. `runVerdict`, `runPatterns`, `runAdvice`, `compareWithSimilar` and
  `formKeysOf` get `rules`; only what you see reads `shown`. With scaled kilometres a verdict disappears.

### Route and place
- A line about the loop reads only what the loop has: no extra call.
- With an indoor way the last search stays in the model: a row about a loop asks the chosen way first (`anotherRows`).
- Carry a new field of `RoutePoint` along in `cutAt`. `surface` belongs to the end of a piece and shifts one step in a
  turned loop, like `bigRoad`.
- A run on time: `firstLoop.ts` picks the loop; `loopStep.ts` judges Langer and Korter on the loop shown.
- Compare loops for a run with `planner/runTime.ts#loopSize`, never in km. "Je training" is never a moved length.
- A new `TerrainKind` also goes in the query of `integrations/overpass.ts`, the cache (older places miss it) and the text
  about what OpenStreetMap searches (`RoutePanel.tsx`, `settingsDefs/help/today.ts`).
- The choice between climb and distance works only with `PlanInput.loop`; without it `composeSimple` does the old sum.
  A new rule goes in `chosenRepeats` or `proposeSimpleChoices`, not in the old branch.
- Switching goes through `plansWithPriority`, without a new search. Never put the choice in the search key.
- Driving time comes from `engine/route/trainingSpots.ts#driveMinutes`.
- When the simple loop starts at the foot (`footStartM`), count from your place (`routeClimbPlan.ts#outdoorPlus`), not from
  `mapStartPoint`.
- A long run can ask for climb without being a hill session: repeats only when `hillRepeats` of the target is not `false`.
  Recognise a hill session by the role `hills` or the way, never by an id.
- Every target with climb that is no session sets `hillRepeats: false` itself (`walkPlan.ts#walkPlanTarget`).
- A real descent never reads `elevationLossM` alone: a treadmill or an indoor way sometimes has one.
- A route without `ele` on every point is `noElevation`, not `nothing`. A new reason in `PlanOutcome` needs a line in
  `failureLine` and a choice in `placeAdviceUi.ts#loopFailures`; `searchLines` then gives no count.
- A new distance limit for running goes in `overLimitOf`, not in `CLOSE_ENOUGH`. Every place that makes a target for
  running passes `overLimit`, saved routes included (`placeNeed`, `suggestPlace`).
- A setting with advice per sport shows both in the summary and on the group page; without a choice nothing is ticked.
- Whoever shows or uses the climb of a planned run reads `engine/running/flatVersion.ts#climbLimit` (lowered, or none in
  the flat version), never the template or the step of the week.
- A new way of training: test `chosenWayOf` and every caller of brief, plan and route search.
- Reading a session's route follows the chain of caught-up sessions: pass `plannedSessions` to `routeOfSession`.

## Testing
- `npx vitest run engine/running components/running storage/running engine/body adviceTestDue watchWorkout watchHeartRate`
- Charts, standing, walks, strap and test run:
  `npx vitest run zone2Chart runGround groundTiles goals/standing walkHeartRate strapWorn integrations/testRun`
- Reading and storing of series: `npx vitest run storage/history/activityDetail streamPack testStreams`
- Route and height: `npx vitest run engine/route integrations/elevationTiles storage/route`. The hill loop and the tiles
  in `src/test/fixtures/hillTiles.ts` are made up: never use a real place.
- `npm run app-map:compare` when the test card, the log sheet or Vandaag changes.

## Read more
- `docs/architecture/running-and-tests.md`
- `2026-10-27-reading-the-test-run.md`
- `2026-10-27-standing-still-in-test-run.md`
- `2026-10-28-new-test-attempt.md`
- `2026-11-02-rest-before-a-test.md`
- `2026-11-09-pace-stable-pieces.md`
- `2026-11-14-climbing-metres-after-step-1.md`
- `2026-11-17-threshold-from-your-tests.md`
- `2026-11-18-short-test.md`
- `2026-11-26-routes-and-week-follow-up.md`
- `2026-12-21-short-test-always-says-something.md`
- `2026-12-21-one-short-hard-stretch.md`
