// The coach on the Ascend page: are you on course? Looks at the last four finished weeks,
// counted as the week review does: rest, sick days and what ASCEND removed do not count, skipped
// ones do. The long run and mountain hike weigh extra. Fixed rules, and a line only says what is
// true.

import type { KeyFocus } from '../planning/keySession';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { PlanChangeProposal } from '../../models/planChange';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import { addDays, daysBetween, mondayOfWeek, resolveProgramWeek } from '../../utils/dates';
import { plannedByIdOf } from '../history/logDay';
import type { HeartRateSettings } from '../body/heartRateZones';
import type { IntensityCounting } from '../settings/intensitySettings';
import { buildWeekReview, type WeekReview } from '../week/weekReview';
import { isRacePhase } from '../planning/phaseNames';

export type CourseStatus = 'early' | 'on' | 'nearly' | 'behind';

export interface CourseAssessment {
  status: CourseStatus;
  headline: string;
  // For example "Laatste 4 weken: 18 van 20 trainingen, sleuteltraining 4 van 4".
  summary?: string;
  lines: string[];
}

interface CourseInputs {
  today: string;
  goalName: string;
  goalDate: string;
  program: Program | null | undefined;
  plannedSessions: PlannedSession[];
  logs: SessionLog[];
  templates: SessionTemplate[];
  planChangeLog: PlanChangeProposal[];
  illnessEpisodes?: IllnessEpisode[];
  // Holidays and treks you reported, and gym work without a gym: what stayed open there is not
  // missed (isAwayFor).
  leavePeriods?: LeavePeriod[];
  // What counts as key training, as on Ascend. Without it the long run or mountain hike.
  keyFocus?: KeyFocus;
  // The planned session with a Forge draft: still running, not missed.
  openDraft?: string;
}

const LOOKBACK_WEEKS = 4;
const MIN_WEEKS = 2;

// What the current phase is for, in one sentence.
const PHASE_FOCUS: Record<string, string> = {
  phase_1: 'De basis: rustige kilometers en kracht, zodat je lijf de opbouw straks aankan.',
  phase_2: 'Opbouw: je lopen worden elk blok langer, en als het goed gaat volgt een voorstel voor een extra training. Elke vierde week rust.',
  phase_3: 'Bergcapaciteit: meer hoogtemeters in je lange training. Die telt nu het zwaarst.',
  phase_4: 'Expeditieklaar: twee lange dagen achter elkaar, zoals op een meerdaagse tocht.',
  phase_taper: 'Afbouwen: minder doen, fris aankomen. Extra trainen helpt nu niet meer.',
};

function percent(done: number, planned: number): number {
  return planned === 0 ? 1 : done / planned;
}

// The count the coach and "Volgehouden" share: the last four finished weeks, Monday to Sunday,
// as the week review counts them.
export interface Adherence {
  reviews: WeekReview[];
  weeks: number;
  done: number;
  planned: number;
  keyDone: number;
  keyPlanned: number;
  // Enough weeks to say something.
  enough: boolean;
}

interface ReviewInputsLite { heartRate: HeartRateSettings; intensityCounting: IntensityCounting }
export type AdherenceInputs = Pick<CourseInputs, 'today' | 'program' | 'plannedSessions' | 'logs' | 'templates' | 'planChangeLog' | 'illnessEpisodes' | 'leavePeriods' | 'keyFocus' | 'openDraft'> & Partial<Pick<ReviewInputsLite, 'heartRate' | 'intensityCounting'>>;

export function recentAdherence(inputs: AdherenceInputs): Adherence {
  const { today, program, logs, templates, planChangeLog, illnessEpisodes } = inputs;
  // A fixed appointment of a sport (team football) does not count: ASCEND does not judge a team
  // roster. In the week view it does.
  const plannedSessions = inputs.plannedSessions.filter((s) => !s.fixed);
  const thisMonday = mondayOfWeek(today);
  const reviews: WeekReview[] = [];
  for (let i = 1; i <= LOOKBACK_WEEKS; i++) {
    const review = buildWeekReview({ plannedById: plannedByIdOf(plannedSessions), weekStart: addDays(thisMonday, -7 * i), plannedSessions, logs, templates, program, planChangeLog, asOf: today, illnessEpisodes, leavePeriods: inputs.leavePeriods, openDraft: inputs.openDraft, heartRate: inputs.heartRate, intensityCounting: inputs.intensityCounting, keyFocus: inputs.keyFocus });
    // A judgement about past weeks reads the planned week's count, so done and key training
    // cover the same sessions.
    if (review && review.plannedWeek.planned > 0) reviews.push(review);
  }
  return {
    reviews,
    weeks: reviews.length,
    done: reviews.reduce((n, r) => n + r.plannedWeek.done, 0),
    planned: reviews.reduce((n, r) => n + r.plannedWeek.planned, 0),
    keyDone: reviews.reduce((n, r) => n + r.keyDone, 0),
    keyPlanned: reviews.reduce((n, r) => n + r.keyPlanned, 0),
    enough: reviews.length >= MIN_WEEKS,
  };
}

// One sentence for the coach and "Je stand".
export function adherenceSummary(a: Adherence): string {
  return `Laatste ${a.weeks} ${a.weeks === 1 ? 'week' : 'weken'}: ${a.done} van ${a.planned} trainingen` +
    (a.keyPlanned > 0 ? `, sleuteltraining ${a.keyDone} van ${a.keyPlanned}` : '');
}

// One bar for the coach on Ascend and "Ritme" on Stand.
export function adherenceStatus(a: Adherence): Exclude<CourseStatus, 'early'> {
  const share = percent(a.done, a.planned);
  const keyShare = percent(a.keyDone, a.keyPlanned);
  return share >= 0.8 && keyShare >= 0.75 ? 'on' : share >= 0.6 && keyShare >= 0.5 ? 'nearly' : 'behind';
}

export function assessOnCourse(inputs: CourseInputs): CourseAssessment {
  const { today, goalName, goalDate, program, templates } = inputs;
  const byId = new Map(templates.map((t) => [t.id, t]));
  const weeksLeft = Math.max(0, Math.ceil(daysBetween(today, goalDate) / 7));
  const phase = program ? resolveProgramWeek(program, today)?.phase : undefined;
  const focus = phase ? (isRacePhase(phase) ? `${phase.name.charAt(0)}${phase.name.slice(1).toLowerCase()}: ${phase.description ?? ''}`.trim() : PHASE_FOCUS[phase.id]) : undefined;

  const adherence = recentAdherence(inputs);
  const { reviews, keyDone, keyPlanned } = adherence;

  if (!adherence.enough) {
    return {
      status: 'early',
      headline: 'Net begonnen',
      lines: [
        `Na twee volle weken zegt de coach hier of je op schema ligt voor ${goalName}.`,
        ...(focus ? [focus] : []),
      ],
    };
  }

  const keyShare = percent(keyDone, keyPlanned);
  const status = adherenceStatus(adherence);

  const summary = adherenceSummary(adherence);

  const lines: string[] = [];
  if (status === 'on') {
    lines.push(`Je doet wat er staat. Zo kom je goed voorbereid aan de start van ${goalName}.`);
  } else if (status === 'nearly') {
    lines.push(keyShare < 0.75
      ? 'Bijna: de sleuteltraining viel een paar keer weg. Die telt het zwaarst, dus geef hem voorrang als je moet kiezen.'
      : 'Bijna: er vielen een paar trainingen weg. Eén keer missen is niet erg, het gaat om het ritme.');
  } else {
    lines.push('Er viel de laatste weken veel weg. Inhalen hoeft niet: pak deze week de draad weer op, te beginnen met de sleuteltraining.');
  }

  // The same training missing again and again: a pattern, not bad luck.
  const missCount = new Map<string, number>();
  for (const r of reviews) for (const id of new Set(r.missedTemplateIds)) missCount.set(id, (missCount.get(id) ?? 0) + 1);
  const [oftenId, often] = [...missCount.entries()].sort((a, b) => b[1] - a[1])[0] ?? [];
  if (oftenId && often !== undefined && often >= 2) {
    lines.push(`${byId.get(oftenId)?.name ?? 'Eén training'} viel ${often} van de ${reviews.length} weken weg. Past een andere dag beter? Verplaats hem in Week.`);
  }

  // How much room is left.
  if (phase?.id === 'phase_taper') {
    lines.push(`Nog ${weeksLeft} ${weeksLeft === 1 ? 'week' : 'weken'}. Wat je nu nog kunt winnen, is rust.`);
  } else if (status !== 'on' && weeksLeft > 16) {
    lines.push(`Er zijn nog ${weeksLeft} weken. Tijd genoeg, als het ritme terugkomt.`);
  } else if (status !== 'on' && weeksLeft > 0) {
    lines.push(`Nog ${weeksLeft} ${weeksLeft === 1 ? 'week' : 'weken'}. De sleuteltrainingen tellen nu het zwaarst.`);
  }
  if (focus && phase?.id !== 'phase_taper') lines.push(focus);

  const headline = status === 'on' ? 'Op schema' : status === 'nearly' ? 'Bijna op schema' : 'Achter op schema';
  return { status, headline, summary, lines: lines.slice(0, 3) };
}
