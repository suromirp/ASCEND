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
import { addDays } from '../../../utils/dates';
import { formatPace } from '../aerobicTrend';
import { resolveRunInsight, type InsightTopicSwitch } from '../runInsightSettings';
import { isEasyPlanned, type ComparisonContext, type InsightTopic, type NotComparable } from '../runComparison';
import { LONG_RUN_SEC, EFFICIENCY_BLOCK, steadyBlock } from '../runMetrics';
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

export function reasonText(reason: NotComparable, noun: string): string {
  switch (reason.code) {
    case 'temperature': {
      const d = reason.diffC ?? 0;
      return `het was ${Math.abs(d)} graden ${d >= 0 ? 'warmer' : 'kouder'}`;
    }
    case 'windy':
      return 'het woei veel';
    case 'rainy':
      return 'het regende veel';
    case 'legsTired':
      switch (reason.cause) {
        case 'legDay':
          return 'je had twee dagen ervoor een zware beendag';
        case 'descent':
          return 'je liep twee dagen ervoor veel bergaf';
        case 'pain':
          return 'je had pijn in je benen';
        default:
          return 'je benen waren niet uitgerust';
      }
    case 'heartRateSource':
      return 'je hartslag kwam niet altijd van dezelfde bron';
    case 'tooFew':
      return reason.count ? `er zijn nog te weinig vergelijkbare ${noun}` : `er zijn nog geen vergelijkbare ${noun}`;
    case 'treadmill':
      return 'een loopband heeft zijn eigen cijfers';
    case 'noDetail':
      // With a count it is about the trainings before this one.
      return reason.count ? `van je eerdere ${noun} ontbreken de details` : 'de details van deze training ontbreken';
    case 'otherKind':
      return 'dit was een andere soort training';
    case 'noMatch':
      return 'er is geen eerdere klim op dezelfde helling en met hetzelfde rugzakgewicht';
    case 'otherDistance':
      return 'je eerdere lopen van deze soort waren korter, langer of heuvelachtiger';
    case 'unavailableMetric':
      switch (reason.metric) {
        case 'noSteadyBlock':
          return 'er was geen vlak, rustig stuk van 15 minuten';
        // Also with an average on screen: the comparison needs heart rate along the way.
        case 'noHeartRate':
          return 'er is te weinig hartslag van onderweg bewaard';
        case 'hilly':
          return 'de route was te heuvelachtig';
        case 'outsideZone':
          return 'je hartslag lag buiten zone 2';
        case 'noStretch':
          return 'er was geen klim of daling om mee te vergelijken';
        case 'altitudeDisagrees':
          return 'de hoogtemeting wijkt te veel af van die van je horloge';
        case 'noDynamics':
          return 'je horloge gaf geen loopvorm';
        case 'paceChanged':
          return 'je tempo veranderde te veel';
        default:
          return 'de loop was te kort';
      }
  }
}

// The choice.

// The dry facts of a long run with no flat, easy stretch of 15 minutes. Undefined when there is one.
function longRunFacts(log: SessionLog): string | undefined {
  const detail = log.detail;
  if (!detail || detail.movingSec < LONG_RUN_SEC) return undefined;
  // Without heart rate no piece is eligible: the reason is then the heart rate, not the route.
  if (detail.quality.heartRateCoveragePct < 80) return undefined;
  if (steadyBlock(detail, EFFICIENCY_BLOCK)) return undefined;
  // Distance and time from the same profile, so the pace fits.
  const km = detail.slices.reduce((n, x) => n + x.distanceM, 0) / 1000;
  if (!(km > 0)) return undefined;
  const parts = [`Je liep ${num(km, 1)} km in ${minutesText(detail.movingSec / 60)} zonder stilstaan`, `gemiddeld ${formatPace(detail.movingSec / km)} per km`];
  const withHr = detail.slices.filter((x) => x.heartRate !== undefined);
  const hrSec = withHr.reduce((n, x) => n + x.sec, 0);
  if (hrSec > 0) parts.push(`hartslag gemiddeld ${rounded(withHr.reduce((n, x) => n + (x.heartRate as number) * x.sec, 0) / hrSec)}`);
  return `${parts.join(', ')}. Een vlak, rustig stuk van 15 minuten zat er niet in, dus geen vergelijking met je laatste lopen.`;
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
  const noun = logSport(input.log) === 'hiking' ? 'tochten' : 'lopen';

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
    return reason ? [{ topic: t, reason, text: reasonText(reason, noun) }] : [];
  });
  if (notCompared.length > 0) out.notCompared = notCompared;

  if (!better && !watch && !fact) {
    // A long run without a flat easy stretch gets its own figures, only when nothing was compared.
    const own = topics.includes('drift') && !topics.some((t) => results.get(t)?.compared) ? longRunFacts(input.log) : undefined;
    if (own) {
      out.note = own;
      return out;
    }
    const weather = topics.map((t) => results.get(t)?.weather).find((w) => !!w);
    if (weather) out.note = weather;
    else if (topics.some((t) => results.get(t)?.compared)) out.note = `Gelijk aan je laatste ${noun}.`;
    else if (notCompared.length > 0) out.note = `Niet te vergelijken met je laatste ${noun}: ${notCompared[0].text}.`;
  }
  return out;
}
