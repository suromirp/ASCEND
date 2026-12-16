// ASCEND: wat het ene moment na een training zegt bovenop de feiten (I-34, docs/visie/Ontwerp Na een loop één moment.md).
// Het moment (components/CompletionMoment.tsx) toont dit direct na afloop; de Terugblik (DebriefSheet) is weg.
// Rekent zelf niets nieuws: leest testState, pacesFromLogs/testMeaning, extractEvidenceFromLogs en de adviezen.
//
// Volgorde: een test die op Telt mee wacht staat bovenaan (keuze 2 van het ontwerp), daarna de rijen van wat
// je test betekent, één rij Telt mee voor en het advies bij dit log als laatste.

import type { SessionLog } from '../models/training';
import type { Advice } from './adviceShared';
import { capabilityKeyLabel } from '../data/baselineQuestions';
import { formatCapabilityValue } from '../models/units';
import { extractEvidenceFromLogs, keyId } from './capability';
import { TEST_TEMPLATE_ID } from './raceBlock';
import { testMeaning, type TestMeaning } from './racePaces';
import { pacesFromLogs, testState } from './testJudgment';
import type { TestJudgmentOptions } from './racePrediction';
import type { TrainingGoal } from '../models/goals';
import type { GrowthChoice } from '../data/goalGrowth';
import { gapGoalOf, newTestSentence, type GapMode } from './gapMoments';

export interface AfterRunMomentInput {
  log: SessionLog | undefined;
  logs: SessionLog[];
  judgment: TestJudgmentOptions;
  advice: Advice[];
  // Krachtwerk telt dan buiten ASCEND mee (instelling): geen regel Telt mee voor bij kracht.
  strengthExternal: boolean;
  // Het gat tot je doeltijd (engine/gapMoments.ts, moment 2): zonder dit zegt het blad niets over het gat.
  gap?: { goals: readonly TrainingGoal[]; today: string; mode: GapMode; growth: GrowthChoice; afterShortNight?: boolean };
}

export interface AfterRunMoment {
  // De test die gelezen is en de vraag Telt mee kan krijgen: bovenaan het moment.
  testLogId?: string;
  meaning?: TestMeaning;
  // Eén rij Telt mee voor, met wat dit log laat zien.
  counted?: string;
  adviceIds: string[];
}

export function afterRunMoment({ log, logs, judgment, advice, strengthExternal, gap }: AfterRunMomentInput): AfterRunMoment {
  if (!log) return { adviceIds: [] };
  const isTest = log.templateId === TEST_TEMPLATE_ID;
  const paces = isTest ? pacesFromLogs(logs, judgment).paces : undefined;
  const meaning = paces && paces.test.logId === log.id ? withGap(testMeaning(paces), log, logs, judgment, gap) : undefined;
  const state = isTest ? testState(logs, judgment, log.id) : undefined;
  const testLogId = state ? log.id : undefined;
  // Een test die op Klopt dit? wacht telt nog niet: Telt mee voor komt pas na het antwoord (I-300).
  const awaiting = state?.standing === 'pending' || state?.standing === 'held';
  const seen = new Set<string>();
  const evidence = extractEvidenceFromLogs([log]).filter((e) => (seen.has(keyId(e.key)) ? false : (seen.add(keyId(e.key)), true)));
  const countedLines = awaiting || (log.type === 'strength' && strengthExternal) ? [] : evidence.map((e) => `${capabilityKeyLabel(e.key)}: ${formatCapabilityValue(e.measured)}`);
  return {
    testLogId,
    meaning,
    counted: countedLines.length > 0 ? countedLines.join(' · ') : undefined,
    adviceIds: advice.filter((a) => a.relatedLogId === log.id && !changesPlan(a)).map((a) => a.id),
  };
}

// Moment 2 van het gat tot je doeltijd: één zin extra, alleen met "Op vaste momenten" en als de verwachte tijd van je
// doel echt verschuift of in de band komt. Dezelfde tests als hierboven, de vorige zonder deze log.
function withGap(meaning: TestMeaning, log: SessionLog, logs: SessionLog[], judgment: TestJudgmentOptions, gap: AfterRunMomentInput['gap']): TestMeaning {
  if (!gap || gap.mode !== 'moments') return meaning;
  const goal = gapGoalOf(gap.goals, gap.today);
  if (!goal) return meaning;
  const now = pacesFromLogs(logs, judgment, goal.km).paces;
  const previous = pacesFromLogs(logs.filter((l) => l.id !== log.id), judgment, goal.km).paces;
  const sentence = newTestSentence({ paces: now, previous, km: goal.km, targetMinutes: goal.targetMinutes, raceDate: goal.raceDate, today: gap.today, growth: gap.growth, afterShortNight: gap.afterShortNight });
  return sentence ? { ...meaning, gap: sentence } : meaning;
}

// Een advies dat de planning of een doel verandert, opent bij Akkoord zijn eigen voorstelblad. Het moment ligt
// daarboven (z-60), dus zo'n advies blijft als kaart op Vandaag staan, met Akkoord daar (Warden I-34).
export function changesPlan(a: Advice): boolean {
  return Boolean(a.proposal || a.options?.length || a.restWeekSkip || a.repeatWeek || a.goalChange || a.goalTargetTime || a.noGoalWaves || a.beginnerLadder || a.raceLeadIn || a.reentry);
}
