// The settings of running: heart rates and zones, tests, the race and the verdict on a run.
// AppSettings joins them with the other groups, and its head says what an absent field means.

import type { ZoneAnswer } from '../../models/zoneAnswer';
import type { AnchorEntry } from '../../models/heartAnchor';
import type { ShortTestSeries } from '../../models/shortTest';
import type { RaceLeadIn, RaceLeadInMode } from '../../engine/running/raceLeadIn';
import type { SaidRaceTime } from '../../engine/running/saidRaceTime';
import type { TestJudgment } from '../../models/testJudgment';
import type { RunInsightSettings } from '../../engine/running/runInsightSettings';

export interface RunningSettings {
  // At least this many hours between the last heavy day for running or legs and a test
  // (engine/planning/scheduler.ts#setTestRestHours). Absent = 72.
  testRest?: 48 | 72;
  // Your own heart rates; the training screens then show the zones in bpm (engine/body/heartRateZones.ts). `lt1Hr` is the
  // first threshold from a lab test and sets the top of zone 2.
  heartRate?: { maxHr?: number; lthr?: number; lt1Hr?: number; restingHr?: number };
  // Only for a first estimate of your maximum while there is no number (engine/body/ageMax.ts). Cleaned on import.
  birthYear?: number;
  // How fast the long run grows toward a running race (engine/running/runGrowth.ts). Absent = 'weekly'. 'wave' grows
  // per block of four weeks.
  longRunGrowth?: 'weekly' | 'biweekly' | 'wave' | 'firm' | 'fast';
  // The lead-in to the race block that you stored with Akkoord: goal, race date, the Monday it starts and the choice
  // (engine/running/raceLeadIn.ts). applyRaceBlocks reads it; without it there is no tempo work before the block, and
  // one for another goal or date does not count. Cleaned on import (migrationsPlanning.ts#migrateRaceLeadIn).
  raceLeadIn?: RaceLeadIn;
  // The advice is threshold and hills. 'plan' never proposes a lead-in.
  raceLeadInMode?: RaceLeadInMode;
  // A test run that came out clearly slower than the one before waits for your answer before it changes your paces.
  // Absent = on.
  askDoubtTest?: boolean;
  // A time you gave at the start (engine/running/saidRaceTime.ts): your paces and the expected time read it until your
  // first test run counts. Cleaned on import (cleanRunningSettings.ts).
  saidRaceTime?: SaidRaceTime;
  // A test run with a lot of standing still, or one that waits for your answer, gets a proposal for a new attempt in
  // place of the next hard run. Absent = on.
  newTestOnStops?: boolean;
  // A race ahead and no counting test, or one of eight weeks or older: a proposal for a test run. Absent = on.
  testWhenOld?: boolean;
  // 'skip' (absent = skip) leaves a stop at a traffic light out of the fastest 5 km, 'count' keeps the clock as it
  // ran. Read together with the series; what is stored stays as it was.
  testStops?: 'skip' | 'count';
  // The questions after a training from your watch (engine/running/afterRun.ts): 'short' (absent = short) puts
  // feeling, pain and effort first and the rest behind a button, 'all' asks everything in one step.
  afterRunQuestions?: 'short' | 'all';
  // Your threshold heart rate follows your tests and races (engine/body/thresholdFromRuns.ts). Absent = on; false = you
  // set it yourself (engine/body/heartMode.ts).
  zonesAfterTest?: boolean;
  // The answers to the proposal it once was, per test (logId). Cleaned on import (storage/core/migrations.ts#migrateZoneAnswers).
  zoneAnswers?: ZoneAnswer[];
  // The history of your threshold and your maximum with their origin (engine/body/heartAnchors.ts). Only added to.
  // Cleaned on import (storage/core/migrationsHeartAnchors.ts#migrateHeartRateHistory).
  heartRateHistory?: AnchorEntry[];
  // No longer used: the origin of a number shows after a tap. Kept so that an old back-up stays whole.
  anchorLines?: boolean;
  // Your maximum from your own runs with a chest strap (engine/body/ownMaxHr.ts): 'auto' (absent = auto) adjusts it,
  // 'off' means that you set it yourself, and so does 'show' of an older version.
  ownMaxHr?: 'auto' | 'show' | 'off';
  // The part of your average heart rate over the last 20 minutes of a test that becomes your threshold
  // (engine/body/thresholdEstimate.ts): 98 percent ('careful', absent = careful) or 100 percent ('friel').
  lthrFactor?: 'careful' | 'friel';
  // A test without a chest strap does not count for your threshold ('skip', absent = skip), or counts with a margin of
  // 10 beats once two tests agree ('margin').
  noStrapTest?: 'skip' | 'margin';
  // The tests (logId) where you said that you did wear the strap. A list next to the logs, 60 at most. Cleaned on
  // import (storage/core/migrationsLogs.ts#migrateStrapWorn).
  strapWorn?: string[];
  // One line in the Briefing when something is missing for your test (engine/running/testReadiness.ts). Absent = on.
  testReadyLine?: boolean;
  // Every week a short test at the start of your first easy run, only after Akkoord on the proposal
  // (engine/running/shortTest.ts). Absent = on.
  shortTest?: boolean;
  // The easy run with that test goes to your watch with the test as a step. Absent = on.
  shortTestWatch?: boolean;
  // Your answer to that proposal, with the fixed test pace of the series. Cleaned on import
  // (storage/core/migrationsSettings.ts#migrateShortTestSeries).
  shortTestSeries?: ShortTestSeries;
  // The pace at zone 2 reads the stable pieces of every outdoor run (engine/running/aerobicTrend.ts#tempoPiecesOn).
  // Absent = on; off takes the average per easy run.
  tempoStablePieces?: boolean;
  // What food to take from 90 minutes of running or walking on, and per day of a trek (engine/running/fuelOnTheGo.ts).
  // Absent = on.
  fuelOnTheGo?: boolean;
  // The race day sheet in the last week before a 10 km race, and a review the day after (engine/goals/raceDay.ts).
  // Absent = on.
  raceDay?: boolean;
  // A line below the weather of a run when it is warm or humid (engine/running/heatPace.ts). Absent = on.
  heatPace?: boolean;
  // The fastest 5 km or 3 km of your usual runs next to the last test that counts, as a check
  // (engine/running/paceCurve.ts). The test stays the source of the paces. Absent = on.
  paceCurve?: boolean;
  // Your own metres per hour up and down, once there are six climbs from three treks (engine/running/climbPace.ts).
  // Absent = on.
  climbPace?: boolean;
  // Your own verdict per test run, whether it counts (engine/running/testJudgment.ts). The log never changes. Read
  // defensively on import (storage/core/migrations.ts#migrateTestJudgments) and merged per log on a restore.
  testJudgments?: TestJudgment[];
  // Whether your minutes count by heart rate ('heartrate', absent = heartrate) or by the plan
  // (engine/settings/intensitySettings.ts).
  intensityCounting?: 'heartrate' | 'plan';
  // The verdict on an easy run (engine/running/easyRunVerdict.ts): the margin around the top of zone 2 in beats
  // (absent = 3), and whether your effort and your drift weigh in (absent = on).
  easyJudgeMargin?: 0 | 3 | 5;
  easyJudgeFeel?: boolean;
  easyJudgeDrift?: boolean;
  // The most seconds one reading counts in the time per zone (engine/history/hrTime.ts#resolveHrGapSec). Absent = 10.
  hrTimeMaxGapSec?: 5 | 10 | 30;
  // The two lines after a run or trek, the weather lookup and the chest strap (engine/running/runInsightSettings.ts).
  // Missing keys mean the advice.
  runInsight?: RunInsightSettings;
}
