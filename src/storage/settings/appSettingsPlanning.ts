// The settings of the planning: rest days, the week, free days, sports, goals and planning without a goal.
// AppSettings joins them with the other groups, and its head says what an absent field means.

import type { LeavePeriod } from '../../models/leave';
import type { WeeklyIntention } from '../../models/checkIn';
import type { SportRestOffer } from '../../engine/history/sportRestOffer';
import type { SportId } from '../../data/sports';
import type { PhaseLengthOverrides } from '../../engine/planning/programLayout';
import type { KindAmountMap } from '../../data/trainingKinds';
import type { CustomSport } from '../../engine/history/customSport';
import type { SportCounting, SportHandlingMap } from '../../engine/history/sportRole';
import type { WeekShape } from '../../engine/history/sports';
import type { RestWeekday } from '../../engine/week/restDay';

export interface PlanningSettings {
  // How fast runs and hikes build up (engine/goals/ambition.ts). Absent = standaard.
  ambition?: 'rustig' | 'standaard' | 'stevig';
  // Real rest, or a light recovery day of 20 to 30 minutes (data/restDayCopy.ts).
  restDayMode?: 'rest' | 'active';
  // Monday to Friday (engine/week/restDay.ts). Absent = Monday.
  restDay?: RestWeekday;
  // Leg strength and a hard run on one day, at least 6 hours apart
  // (engine/planning/scheduler.ts#setHardSameDayAllowed).
  hardSameDay?: boolean;
  // Leg strength the day after the long run, 24 hours instead of 48 (engine/planning/scheduler.ts#setLongRunThenLegs).
  // Absent = off.
  longRunThenLegs?: boolean;
  // Hills on Saturday and the long run on Sunday back to back on purpose (engine/week/weekendBlock.ts). Absent = on.
  weekendBlock?: boolean;
  // The card about a fresh start was closed at this ISO time.
  freshStartDismissedAt?: string;
  // A marathon goal of the older shape, which engine/goals/goalMigration.ts turns into a goal of its own. Without
  // raceType there is no such goal.
  marathonRaceType?: 'half' | 'full';
  // An ISO date.
  marathonTargetDate?: string;
  marathonTargetTimeMinutes?: number;
  // How plan changes reach the calendar (engine/planning/changeImpact.ts). Absent = 'auto_small'.
  changeApplyMode?: 'always_ask' | 'auto_small' | 'auto_all';
  // Which sports ASCEND may plan. Logging is never restricted. Absent =
  // engine/history/sports.ts#DEFAULT_ENABLED_SPORTS.
  enabledSports?: Record<SportId, boolean>;
  // Per sport its role ('plan', 'fixed', 'count', 'off') and for a fixed day the appointments
  // (engine/history/sportRole.ts). Absent: a sport that is on is planned, one that is off does nothing, and a sport
  // ASCEND does not plan has no role yet. Cleaned on import (migrations.ts#migrateSportHandling).
  sportHandling?: SportHandlingMap;
  // Whether to ask at a new sport and how heavy it was, and the rest after a heavy sport
  // (engine/history/sportRole.ts#resolveSportCounting). Cleaned on import (migrations.ts#migrateSportCounting).
  sportCounting?: Partial<SportCounting>;
  // Less or more per kind of training; the normal amount is not stored (engine/history/kindAmount.ts). Cleaned on
  // import (migrations.ts#migrateKindAmount).
  kindAmount?: KindAmountMap;
  // Your own sports: the type at the source, where you feel it and whether it counts (engine/history/customSport.ts).
  // Cleaned on import (migrations.ts#migrateCustomSports).
  customSports?: CustomSport[];
  // Times per week per sport (engine/history/sportFrequency.ts). For a sport that is missing here the weekly pattern
  // and the planning decide.
  sportFrequency?: Partial<Record<SportId, number>>;
  // The shape of your week from the first questions (engine/week/weekShape.ts). Absent = the full default pattern.
  weekShape?: WeekShape;
  // The long Sunday from Bergcapaciteit on (engine/planning/programLayout.ts). Absent = 'hike'.
  longSundaySession?: 'hike' | 'run';
  // Your own estimate in minutes per template id (engine/history/durationLearning.ts). ASCEND uses what it learns from
  // your logs once there are enough.
  sessionDurationEstimates?: Record<string, number>;
  // Your own phase lengths toward the goal (engine/planning/programLayout.ts#PhaseLengthOverrides). Absent =
  // automatic.
  programPhaseOverrides?: PhaseLengthOverrides;
  // Days off, holidays and treks (engine/week/leave.ts). Only added and removed with Akkoord on the proposal that goes
  // with it. Cleaned on import (storage/core/migrations.ts#migrateLeavePeriods).
  leavePeriods?: LeavePeriod[];
  // A training that moves for a holiday or a trek (engine/week/leaveSpacing.ts): 'drop' (absent = drop) lets it go
  // rather than put it right before or after its own next time, 'shift' moves it to any day of that week that fits.
  leaveCrowding?: 'drop' | 'shift';
  // A duration or kind that would change because of a sport (engine/week/weekValidator.ts#CheckInput.sportChange):
  // 'propose' (absent = propose) makes it a proposal with Akkoord in Week, 'auto' changes it with a notice.
  sportDurationChange?: 'propose' | 'auto';
  // Around a holiday (engine/week/leaveAround.ts): 'wide' (absent = wide) looks for the best arrangement over all
  // workable days of the weeks around it, also over the week border. 'little' leaves it to the week check, which moves
  // a training to the nearest day of its own week.
  leaveAround?: 'wide' | 'little';
  // How far back you can record or extend a period away (engine/week/leave.ts#validateLeaveDraft). Absent = four
  // weeks. 'off' only allows a period that still runs or is to come.
  leaveBackfill?: 'four_weeks' | 'two_weeks' | 'eight_weeks' | 'off';
  // The starting choice for a new period without a gym (engine/forge/exercises/noGym.ts): 'bodyweight' (absent =
  // bodyweight) puts a short session in place of a gym session, 'drop' lets it go. The period keeps its own choice, so
  // changing this never changes a plan.
  noGymStrength?: 'bodyweight' | 'drop';
  // After the main goal (engine/planning/programLayout.ts#planEndDay): 'stop' (absent = stop) plans nothing until you
  // choose a new goal, 'maintain' plans maintenance weeks once the trip is over. During the trip itself nothing is
  // planned either way.
  afterMainGoal?: 'stop' | 'maintain';
  // A goal without a date (engine/goals/wishGoal.ts): 'wait' (absent = wait) does not let it steer the planning,
  // 'steer' does. Cleaned on import (storage/core/migrationsPlanning.ts#migrateGoalWithoutDate).
  goalWithoutDate?: 'wait' | 'steer';
  // The direction you chose without a goal (engine/goals/direction.ts), the Monday it started, and your own week
  // budget: minutes, times of strength and whether hard minutes count double. Absent = nothing chosen. Cleaned on
  // import (storage/core/migrations.ts#migrateDirection).
  direction?: 'maintain' | 'improve' | 'stronger' | 'easy';
  directionStart?: string;
  weekBudget?: { minutes?: number; strength?: number; doubleHard?: boolean };
  // The beginner start without a goal (engine/planning/beginnerStart.ts): 'auto' (absent = auto) reads it from your
  // logs. Cleaned on import (migrations.ts#migrateWaveSettings).
  beginnerStart?: 'auto' | 'ja' | 'nee';
  // The build-up of the start (engine/planning/beginnerStart.ts#resolveBeginnerBuild). 'licht' is the advice: walking
  // and jogging instead of the easy and the long run. Absent = 'gewoon' until your Akkoord, so a running start does
  // not change silently; the first proposal and choosing a direction set 'licht' in their Akkoord. Cleaned on import
  // (migrationsPlanning.ts#migrateWaveSettings).
  beginnerBuild?: 'licht' | 'gewoon';
  // Your Akkoord on the ladder of the very light start (engine/planning/beginnerStart.ts#resolveStartBuild,
  // data/beginnerLadder.ts). Without it such a start keeps the lengths from before the ladder, until the proposal on
  // Vandaag (engine/forge/program/beginnerLadderOffer.ts). It is an answer to a proposal, no flag on a training.
  // Cleaned on import (migrationsPlanning.ts#migrateWaveSettings).
  beginnerLadder?: 'agreed';
  // Absent = on; `false` means no strength training in your planning (engine/forge/program/strengthTraining.ts). Only
  // stored with Akkoord. Cleaned on import (cleanPlanningSettings.ts).
  strengthTraining?: false;
  // What you chose at the start for a setting with an advice (engine/planning/firstPlan.ts). While the setting still
  // equals it, it is your choice and no difference from the advice (engine/settings/settingsDiff.ts#fromStart). A new
  // start replaces it. Cleaned on import (migrationsPlanning.ts#migrateStartChoices).
  startChoices?: { beginnerStart?: 'ja' | 'nee' };
  // The Monday on which a plan with a calm start began (engine/today/calmStart.ts). The first two weeks from here have
  // nothing hard and a shorter long run. Only set by your answer at the start, and a new start replaces it. Cleaned on
  // import (migrationsPlanning.ts#migrateCalmStart).
  calmStart?: string;
  // Your Akkoord on the ladder toward a race or a trek (data/raceLadder.ts), given with the first proposal. 'gentle' is
  // the ladder of now (engine/today/calmStart.ts#CalmLadder); 'steady', 'hikes' and 'agreed' are from before that.
  // Absent = the calm start of two weeks. So a plan that already runs does not change silently. Cleaned on import
  // (cleanPlanningSettings.ts).
  calmLadder?: 'agreed' | 'hikes' | 'steady' | 'gentle';
  // Who lifts regularly but does not run yet has the ladder for the runs only (engine/planning/firstPlan.ts). Absent =
  // strength is short too. Cleaned on import (cleanPlanningSettings.ts).
  calmStrength?: 'full';
  // When the plan of a beginner had hikes toward a trek (engine/running/ladderRaces.ts#hikePeriods); the last one has no
  // end while the plan has them. The app notes it itself. Cleaned on import (cleanPlanningSettings.ts).
  calmHikes?: { from: string; until?: string }[];
  // The most minutes per training (engine/planning/sessionCap.ts). Absent = no fixed limit, the advice. A race, a
  // test, a calibration hike and a row with a fixed length of its own stay as they are. Cleaned on import
  // (migrationsPlanning.ts#migrateSessionCap).
  sessionCap?: 30 | 45 | 60 | 75 | 90;
  // The waves without a goal (engine/planning/waves.ts#resolveWaveSettings): the length in weeks (absent = 4) and
  // whether the last week is lighter (absent = yes).
  waves?: { length?: 3 | 6; lightWeek?: false; review?: false; weeksForStep?: number };
  // The Monday on which the wave began for which you already chose in the review (engine/planning/waveReviewCard.ts).
  // An answer, no flag on a training.
  waveReviewDone?: string;
  // Your Akkoord on neutral waves for a plan that already existed (engine/goals/noGoalWaves.ts). Without it the
  // planning run leaves a plan that does not run in waves as it is. An answer to a proposal, no flag on a training.
  // Cleaned on import (migrations.ts#migrateWaveSettings).
  noGoalWaves?: 'agreed';
  // Your Akkoord on phases that count back from a trek besides the main goal, with free days on that trek
  // (engine/planning/trekPhases.ts). Without it a plan from before that stays as it is. Cleaned on import
  // (cleanPlanningSettings.ts).
  trekPhases?: 'agreed';
  // Your Akkoord on the build-up around several races and the taper of a Top (engine/running/raceBuildUp.ts). Without it
  // a plan from before that stays as it is. Cleaned on import (cleanPlanningSettings.ts).
  raceBuildUp?: 'agreed';
  // Your Akkoord on the calm days around a race (engine/running/calmGoalDays.ts). Without it a plan from before that
  // keeps its trainings. Cleaned on import (cleanPlanningSettings.ts).
  calmGoalDays?: 'agreed';
  // Your Akkoord on hikes that follow the route of your trek (engine/planning/trekRoute.ts). Without it a plan keeps its
  // written hikes. Cleaned on import (cleanPlanningSettings.ts).
  trekRoute?: 'agreed';
  // Your Akkoord on a short walk instead of a hike or a long run on the day before your main trek
  // (engine/planning/walkBeforeMain.ts). Without it a plan keeps that training. Cleaned on import
  // (cleanPlanningSettings.ts).
  walkBeforeMain?: 'agreed';
  // Your Akkoord on the next trek while the one before it is over but not closed: a trek that ended before this day no
  // longer counts in the phases. Cleaned on import (cleanPlanningSettings.ts).
  trekPhasesFrom?: string;
  // When a proposal removed your rest day and that day is empty again, ASCEND proposes to put it back, with Akkoord
  // (engine/week/restDayBack.ts). Absent = on.
  restDayBack?: boolean;
  // When you put a training on your rest day, ASCEND proposes to move the rest day to the day that came free, with
  // Akkoord (engine/week/restDayFollows.ts). Absent = on.
  restDayFollows?: boolean;
  // When you do train on your rest day and another day that protects the heavy weekend was free nearly always for
  // eight weeks, ASCEND proposes that day, with Akkoord (engine/week/restDayAdvice.ts). Absent = on.
  restDayRhythm?: boolean;
  // A public holiday within your planning becomes a proposal for a day off, with Akkoord
  // (engine/week/publicHolidays.ts). Off fetches nothing. Absent = on. Cleaned on import
  // (storage/core/migrationsSettings.ts#migrateHolidaySettings).
  publicHolidayOffers?: boolean;
  // An ISO 3166-1 alpha-2 code from engine/week/publicHolidays.ts#HOLIDAY_COUNTRIES. Absent = NL; an unknown value is
  // dropped on import.
  publicHolidayCountry?: string;
  // When a day fell away and the rest of your week is too full, ASCEND asks which training may go, with an advice
  // (engine/week/fullWeek.ts, rule WEEK-FULL). Off: no question, and Week says it in a plain line. Absent = on.
  fullWeekAsk?: boolean;
  // What stays in a week with only what matters most (engine/week/weekFloor.ts): the number of strength trainings
  // ('plan' or absent = two when the plan holds three or more a week, otherwise one) and the long training (absent = yes).
  floorStrength?: 'plan' | 0 | 1 | 2 | 3;
  floorLong?: boolean;
  // What ASCEND does with a training that is past without a log (engine/week/missedTraining.ts): 'ask' (absent = ask)
  // asks once on Vandaag, 'auto' marks it as skipped with a notice and undo, 'off' does nothing. `missedTrainingDays`:
  // after how many days (absent = 2). `missedLink`: a log from a source on another day becomes a proposal to link it
  // (absent = on).
  missedTraining?: 'ask' | 'auto' | 'off';
  missedTrainingDays?: 1 | 2 | 3;
  missedLink?: boolean;
  // What is wrong in a week and ASCEND may not repair itself, because you or an accepted proposal fixed that training,
  // gets a proposal with Akkoord. Off only removes the proposal; the notice and the lines in the rows stay. Absent =
  // on.
  weekFixProposal?: boolean;
  // Dragging trainings in Week (components/week/useWeekDrag.ts). Absent = on; off removes the grips.
  dragWeek?: boolean;
  // Dropping on another training in Week (engine/week/dropOnTraining.ts): 'swap' (absent = swap) swaps their days,
  // 'together' puts both on that day.
  dropOnTraining?: 'swap' | 'together';
  // The notice in Week after your own choice (engine/week/weekKept.ts): 'mine' (absent = mine) says that you chose to
  // leave a training, 'plain' keeps the plain notice with its button.
  weekAfterChoice?: 'mine' | 'plain';
  // A test that puts your goal time out of reach, or makes it far too easy, gets a proposal to change it (rule
  // TARGET-TIME). One Liever niet holds for every later test until the goal time changes. Absent = off: the
  // goal page says whether the time is realistic.
  proposeTargetTime?: boolean;
  // 'speed' (absent = speed) lets speed weigh most in the number of a race with a goal time, 'equal' weighs every
  // meter the same (engine/goals/raceReadiness.ts).
  readinessWeighting?: 'speed' | 'equal';
  // 'average' (absent = average) works with the middle of the growth band, 'careful' with the lower end. The meter,
  // the line and the proposal read the same growth (data/goalGrowth.ts).
  goalGrowth?: 'average' | 'careful';
  // When ASCEND says how far your expected time is from your goal time (engine/planning/gapMoments.ts): on a few fixed
  // moments ('moments', absent = moments), only when you set or change the goal time ('setting'), or never. Never a
  // question.
  gapMoments?: 'moments' | 'setting' | 'never';
  // The margin below a time limit in percent (engine/goals/limitReadiness.ts). Absent = 'ten'.
  limitMargin?: 'ten' | 'five' | 'none';
  // A line on Week when a training falls away clearly more often on one weekday (engine/week/weekdayPattern.ts).
  // Absent = on.
  weekdayPattern?: boolean;
  // Decided proposals older than this many months are summarised (engine/planning/proposalTidy.ts). Absent = 3; 0 is
  // off.
  proposalTidyMonths?: 0 | 3 | 6 | 12;
  // Answers to the question of the week, which is gone. Kept, backed up and shown in the week
  // review; nothing adds to it any more (engine/week/weeklyQuestion.ts).
  weeklyIntentions?: WeeklyIntention[];
  // The proposals after a heavy sport (engine/history/sportRestOffer.ts). Only added to: one line per cause when you
  // saw it and one with the outcome. The last line per id counts, and lines older than 30 days drop out when read.
  // Cleaned on import (storage/core/migrations.ts#migrateSportRestOffers); a restore only adds new rows
  // (backupMerge.ts).
  sportRestOffers?: SportRestOffer[];
  // Such a proposal stays until you choose ('blijft', absent = blijft) or lapses when the day is over ('vanzelf').
  sportRestKeep?: 'blijft' | 'vanzelf';
}
