// The two lines after a run or trek: one that went better and at most one to watch. Arithmetic is
// runMetrics.ts, material runComparison.ts. A difference counts from 1.5 times the noise of the
// measure; weather that can explain it gives no verdict. Never a diagnosis or a plan change.
// Descending gives facts only. "Beter" never says "je wordt fitter", and a pain report or
// "Slechter" on the training keeps "Let op" quiet. Pure.

import type { SessionLog, SessionTemplate } from '../../../models/training';
import { logSport } from '../../history/sports';
import { idHasRole, idIsTestOrRace } from '../../planning/templateRoles';
import { pacingLine, type PacingLineKind } from '../runDetailRules';
import { isStaleRunDetail } from '../detail/buildRunDetail';
import { runCompareText } from '../../../text/runCompare';
import { addDays } from '../../../utils/dates';
import { formatPace } from '../aerobicTrend';
import { resolveRunInsight, type InsightTopicSwitch } from '../runInsightSettings';
import { MIN_BASELINE, isEasyPlanned, type ComparisonContext, type InsightTopic, type NotComparable } from '../runComparison';
import { LONG_RUN_SEC, EFFICIENCY_BLOCK, steadyBlock, whyNoBlock } from '../runMetrics';
import { minutesText } from '../../integrations/activityText';
import { num, rounded, type TopicResult, efficiencyTopic, driftTopic, climbTopic, descentTopic, formTopic } from './insightTopics';
import type { InsightLine, RunInsightInput, RunInsight } from './insightModel';

const BRAKE_DAYS = 14;
const BRAKE_FURTHER = 0.5;

const TOPIC_SWITCH: Record<InsightTopic, InsightTopicSwitch> = {
  efficiency: 'efficiency',
  drift: 'longDays',
  climb: 'climbing',
  descent: 'climbing',
  form: 'form',
};

// Tie order between topics.
const ORDER: InsightTopic[] = ['drift', 'efficiency', 'climb', 'descent', 'form'];

// Which topics apply. An easy run under 60 minutes: efficiency, form. Long: drift, efficiency on the first
// 40 minutes, form. Trek with a climb: climbing, descending. Tempo, interval, test, race, strength and
// treadmill: none.

export function topicsFor(log: SessionLog, ctx: Pick<ComparisonContext, 'templates' | 'program'>): InsightTopic[] {
  const sport = logSport(log);
  if (!log.detail) return [];
  const treadmill = (log.cardioData ?? log.outdoorData)?.environment === 'treadmill';
  if (treadmill) return [];
  if (sport === 'hiking') return log.detail.stretches.length > 0 ? ['climb', 'descent'] : [];
  if (sport !== 'running' || !isEasyPlanned(log, ctx)) return [];
  return log.detail.movingSec >= LONG_RUN_SEC ? ['drift', 'efficiency', 'form'] : ['efficiency', 'form'];
}

// Words.

export type Trainings = 'runs' | 'hikes';

/** With a count the reason is about the trainings before this one, and the words say so. */
export function reasonText(reason: NotComparable, kind: Trainings): string {
  const { own, earlier } = runCompareText;
  const n = reason.count;
  const trainings = runCompareText[kind];
  switch (reason.code) {
    case 'temperature': {
      const d = reason.diffC;
      if (d === undefined) return runCompareText.otherWeather;
      return d >= 0 ? runCompareText.warmer(d) : runCompareText.colder(-d);
    }
    case 'tooFew':
      if (!n) return runCompareText.noneYet(trainings);
      return n === 1 ? runCompareText.onlyOne(kind === 'hikes' ? runCompareText.hike : runCompareText.run, MIN_BASELINE) : runCompareText.tooFew(trainings, n, MIN_BASELINE);
    case 'heartRateSource':
      return runCompareText.heartRateSource;
    // Only ever about the earlier ones.
    case 'noMatch':
    case 'otherDistance':
    case 'outdoor':
      return earlier[reason.code](trainings, n ?? 1);
    case 'windy':
    case 'rainy':
      return own[reason.code];
    case 'legsTired': {
      const cause = reason.cause ?? 'index';
      return n !== undefined ? earlier.legs[cause](trainings, n) : own.legs[cause];
    }
    case 'treadmill':
    case 'noDetail':
    case 'otherKind':
      return n !== undefined ? earlier[reason.code](trainings, n) : own[reason.code];
    case 'unavailableMetric': {
      const metric = reason.metric === undefined || reason.metric === 'noDetail' ? 'tooShort' : reason.metric;
      if (metric === 'otherHeartRate') return earlier.otherHeartRate(trainings, n ?? 1);
      if (metric !== 'noSteadyBlock') return n !== undefined ? earlier[metric](trainings, n) : own[metric];
      const { minutes, after, within } = reason.flat ?? { minutes: EFFICIENCY_BLOCK.minSec / 60, after: EFFICIENCY_BLOCK.afterSec / 60 };
      return n !== undefined ? earlier.flatPiece(trainings, n, minutes, after, within) : own.flatPiece(minutes, after, within);
    }
  }
}

// One reason for the note. A topic this training was good enough for comes first, the one closest to a comparison:
// then nothing was wrong with today, and the sentence must not say so.
function noteReason(all: { reason: NotComparable; text: string; found: number }[]): string | undefined {
  const ready = all.filter((x) => x.reason.count !== undefined).sort((a, b) => b.found - a.found);
  return (ready[0] ?? all[0])?.text;
}

// The choice.

// The dry facts of a long run with no flat, even stretch of 15 minutes. Undefined when there is one.
function longRunFacts(log: SessionLog): string | undefined {
  const detail = log.detail;
  if (!detail || detail.movingSec < LONG_RUN_SEC) return undefined;
  // Without heart rate no piece is eligible: the reason is then the heart rate, not the route.
  if (detail.quality.heartRateCoveragePct < 80) return undefined;
  if (steadyBlock(detail, EFFICIENCY_BLOCK) || whyNoBlock(detail, EFFICIENCY_BLOCK) !== 'noSteadyBlock') return undefined;
  // Distance and time from the same profile, so the pace fits.
  const km = detail.slices.reduce((n, x) => n + x.distanceM, 0) / 1000;
  if (!(km > 0)) return undefined;
  const withHr = detail.slices.filter((x) => x.heartRate !== undefined);
  const hrSec = withHr.reduce((n, x) => n + x.sec, 0);
  const heartRate = hrSec > 0 ? rounded(withHr.reduce((n, x) => n + (x.heartRate as number) * x.sec, 0) / hrSec) : undefined;
  const facts = runCompareText.longFacts(num(km, 1), minutesText(detail.movingSec / 60), formatPace(detail.movingSec / km), heartRate);
  const why = runCompareText.own.flatPiece(EFFICIENCY_BLOCK.minSec / 60, EFFICIENCY_BLOCK.afterSec / 60);
  return `${facts} ${runCompareText.note(runCompareText.runs, why)}`;
}

// The brake: the same topic and tone only after 14 days and half a noise unit further.
function braked(line: InsightLine, input: RunInsightInput): boolean {
  return (input.shown ?? []).some(
    (s) => s.logId !== input.log.id && s.topic === line.topic && s.tone === line.tone && input.today < addDays(s.date, BRAKE_DAYS) && Math.abs(line.strength) < Math.abs(s.strength) + BRAKE_FURTHER,
  );
}

// Tempo and interval training carry the role 'blocks'; other hard trainings have none.

export function pacingKindOf(log: SessionLog, templates: SessionTemplate[]): PacingLineKind | undefined {
  if (idIsTestOrRace(log.templateId, templates)) return 'test';
  return idHasRole(log.templateId, 'blocks', templates) ? 'blocks' : undefined;
}

export function runInsight(input: RunInsightInput): RunInsight {
  const s = resolveRunInsight(input.settings);
  if (!s.enabled || !input.detailsOn) return {};
  const kind = pacingKindOf(input.log, input.templates);
  // Kilometres read for other totals than the log has now say nothing.
  const d = input.log.cardioData ?? input.log.outdoorData;
  const rd = input.log.runDetail;
  const fresh = !!rd && !isStaleRunDetail(rd, d?.distanceKm ?? 0, d?.durationMinutes || input.log.durationMinutes);
  const pacing = kind && !input.log.trim && fresh ? pacingLine(rd, kind) : undefined;
  if (!input.log.detail) return pacing ? { pacing } : {};
  const ctx: ComparisonContext = {
    logs: input.logs,
    templates: input.templates,
    program: input.program,
    hr: input.hr,
    legs: input.legs,
    chestStrap: s.chestStrap,
    excludedLogIds: input.excludedLogIds,
  };
  const topics = topicsFor(input.log, ctx).filter((t) => s.topics[TOPIC_SWITCH[t]]);
  if (topics.length === 0) return pacing ? { pacing } : {};
  const which: Trainings = logSport(input.log) === 'hiking' ? 'hikes' : 'runs';
  const noun = runCompareText[which];

  const results = new Map<InsightTopic, TopicResult>();
  for (const t of topics) {
    results.set(
      t,
      t === 'efficiency' ? efficiencyTopic(input, ctx) : t === 'drift' ? driftTopic(input, ctx) : t === 'climb' ? climbTopic(input, ctx) : t === 'descent' ? descentTopic(input) : formTopic(input),
    );
  }

  const quiet = input.log.subjectiveFeel === 'worse' || (input.log.painReports?.length ?? 0) > 0 || (input.log.painAreas?.length ?? 0) > 0;
  const lines = topics
    .map((t) => results.get(t)?.line)
    .filter((l): l is InsightLine => !!l)
    .filter((l) => !(quiet && l.tone === 'watch'))
    .filter((l) => !braked(l, input));
  const byOrder = (a: InsightLine, b: InsightLine) => ORDER.indexOf(a.topic) - ORDER.indexOf(b.topic);
  const better = lines.filter((l) => l.tone === 'better').sort((a, b) => b.strength - a.strength || byOrder(a, b))[0];
  const watch = lines.filter((l) => l.tone === 'watch' && l.topic !== better?.topic).sort((a, b) => a.strength - b.strength || byOrder(a, b))[0];
  const fact = !better || !watch ? lines.filter((l) => l.tone === 'fact' && l.topic !== better?.topic && l.topic !== watch?.topic)[0] : undefined;

  const out: RunInsight = {};
  if (pacing) out.pacing = pacing;
  if (better) out.better = better;
  if (watch) out.watch = watch;
  if (fact) out.fact = fact;

  const notCompared = topics.flatMap((t) => {
    const reason = results.get(t)?.reason;
    return reason ? [{ topic: t, reason, text: reasonText(reason, which) }] : [];
  });
  if (notCompared.length > 0) out.notCompared = notCompared;

  if (!better && !watch && !fact) {
    // A long run without a flat easy stretch gets its own figures, only when nothing was compared and no topic was
    // held up by the earlier runs alone.
    const own = topics.includes('drift') && !topics.some((t) => results.get(t)?.compared) && !notCompared.some((x) => x.reason.count !== undefined) ? longRunFacts(input.log) : undefined;
    if (own) {
      out.note = own;
      return out;
    }
    const weather = topics.map((t) => results.get(t)?.weather).find((w) => !!w);
    if (weather) out.note = weather;
    else if (topics.some((t) => results.get(t)?.compared)) out.note = `Gelijk aan je laatste ${noun}.`;
    else {
      const why = noteReason(notCompared.map((x) => ({ ...x, found: results.get(x.topic)?.found ?? 0 })));
      if (why) out.note = runCompareText.note(runCompareText[which], why);
    }
  }
  return out;
}
