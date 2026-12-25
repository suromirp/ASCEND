// What the moment after a training says on top of the facts. Calculates nothing new.
// Order: a test waiting for "Telt mee" first, then what the test means, then one row "Telt mee voor",
// and the advice on this log last.

import type { SessionLog } from '../../models/training';
import type { Advice } from '../today/adviceShared';
import { capabilityKeyLabel } from '../../data/baselineQuestions';
import { formatCapabilityValue } from '../../models/units';
import { extractEvidenceFromLogs, keyId } from '../goals/capability';
import { TEST_TEMPLATE_ID } from './raceBlock';
import { testMeaning, type TestMeaning } from './racePaces';
import { pacesFromLogs, testState } from './testJudgment';
import type { TestJudgmentOptions } from './racePrediction';
import type { TrainingGoal } from '../../models/goals';
import type { GrowthChoice } from '../../data/goalGrowth';
import { SHORT_TEST_RUN_ID } from './shortTest';
import type { ShortTestView } from './shortTestOutcome';
import type { RunHabit } from './raceForecast';
import { gapGoalOf, newTestSentence, type GapMode } from '../planning/gapMoments';

export interface AfterRunMomentInput {
  log: SessionLog | undefined;
  logs: SessionLog[];
  judgment: TestJudgmentOptions;
  advice: Advice[];
  // Strength is tracked outside ASCEND (setting): no "Telt mee voor" for strength.
  strengthExternal: boolean;
  // The short test of this run, read from the stored series by the caller.
  shortTest?: ShortTestView;
  // The gap to your goal time (engine/planning/gapMoments.ts); without it the sheet says nothing about it.
  gap?: { goals: readonly TrainingGoal[]; today: string; mode: GapMode; growth: GrowthChoice; habit?: (raceDate: string) => RunHabit | undefined; afterShortNight?: boolean };
}

export interface AfterRunMoment {
  /** A test that can get the question "Telt mee". */
  testLogId?: string;
  meaning?: TestMeaning;
  /** What this log shows, for the row "Telt mee voor". */
  counted?: string;
  /** The short test of this run, or why there was none. */
  shortTest?: { headline: string; note: string };
  adviceIds: string[];
}

export function afterRunMoment({ log, logs, judgment, advice, strengthExternal, gap, shortTest }: AfterRunMomentInput): AfterRunMoment {
  if (!log) return { adviceIds: [] };
  const isTest = log.templateId === TEST_TEMPLATE_ID;
  const paces = isTest ? pacesFromLogs(logs, judgment).paces : undefined;
  const meaning = paces && paces.test.logId === log.id ? withGap(testMeaning(paces), log, logs, judgment, gap) : undefined;
  const state = isTest ? testState(logs, judgment, log.id) : undefined;
  const testLogId = state ? log.id : undefined;
  // A test waiting for "Klopt dit?" does not count yet, so "Telt mee voor" comes after the answer.
  const awaiting = state?.standing === 'pending' || state?.standing === 'held';
  const seen = new Set<string>();
  const evidence = extractEvidenceFromLogs([log]).filter((e) => (seen.has(keyId(e.key)) ? false : (seen.add(keyId(e.key)), true)));
  const countedLines = awaiting || (log.type === 'strength' && strengthExternal) ? [] : evidence.map((e) => `${capabilityKeyLabel(e.key)}: ${formatCapabilityValue(e.measured)}`);
  return {
    testLogId,
    meaning,
    shortTest: shortTest && log.templateId === SHORT_TEST_RUN_ID ? { headline: shortTest.headline, note: shortTest.facts.join(' ') } : undefined,
    counted: countedLines.length > 0 ? countedLines.join(' · ') : undefined,
    adviceIds: advice.filter((a) => a.relatedLogId === log.id && !changesPlan(a)).map((a) => a.id),
  };
}

// One extra sentence about the gap, only with "Op vaste momenten" and when the expected time of the goal
// really shifts or comes within the band.
function withGap(meaning: TestMeaning, log: SessionLog, logs: SessionLog[], judgment: TestJudgmentOptions, gap: AfterRunMomentInput['gap']): TestMeaning {
  if (!gap || gap.mode !== 'moments') return meaning;
  const goal = gapGoalOf(gap.goals, gap.today);
  if (!goal) return meaning;
  const now = pacesFromLogs(logs, judgment, goal.km).paces;
  const previous = pacesFromLogs(logs.filter((l) => l.id !== log.id), judgment, goal.km).paces;
  const sentence = newTestSentence({ paces: now, previous, km: goal.km, targetMinutes: goal.targetMinutes, raceDate: goal.raceDate, today: gap.today, growth: gap.growth, habit: gap.habit?.(goal.raceDate), afterShortNight: gap.afterShortNight });
  return sentence ? { ...meaning, gap: sentence } : meaning;
}

// Advice that changes the plan or a goal opens its own proposal sheet on "Akkoord". The moment lies above
// it (z-60), so such advice stays a card on Vandaag.
function changesPlan(a: Advice): boolean {
  return Boolean(a.proposal || a.options?.length || a.restWeekSkip || a.repeatWeek || a.goalChange || a.goalTargetTime || a.noGoalWaves || a.beginnerLadder || a.planUpdate || a.raceLeadIn || a.reentry);
}
