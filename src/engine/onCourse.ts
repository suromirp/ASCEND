// ASCEND — the coach on the Ascend page: are you on course for your goal?
//
// Looks back at the last four finished weeks of the program, counted the
// same way as the weekly review (engine/weekReview.ts): rest days, sick
// days and sessions ASCEND itself took out don't count, skipped ones do.
// The long run and the mountain hike weigh extra: they carry the build-up
// toward a long day in the mountains. Fixed rules, no AI, and a line only
// says what is true.
//
// Pure: no React, no IndexedDB.

import type { KeyFocus } from './keySession';
import type { PlannedSession, SessionLog, SessionTemplate } from '../models/training';
import type { Program } from '../models/program';
import type { PlanChangeProposal } from '../models/planChange';
import type { IllnessEpisode } from '../models/illness';
import type { LeavePeriod } from '../models/leave';
import { addDays, daysBetween, mondayOfWeek, resolveProgramWeek } from '../utils/dates';
import { plannedByIdOf } from './logDay';
import type { HeartRateSettings } from './heartRateZones';
import type { IntensityCounting } from './intensitySettings';
import { buildWeekReview, type WeekReview } from './weekReview';
import { isRacePhase } from './phaseNames';

export type CourseStatus = 'early' | 'on' | 'nearly' | 'behind';

export interface CourseAssessment {
  status: CourseStatus;
  headline: string;
  summary?: string; // "Laatste 4 weken: 18 van 20 trainingen, sleuteltraining 4 van 4"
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
  // Vakanties en tochten die je zelf meldde, en zonder sportschool wat de sportschool nodig heeft: wat daar open bleef
  // telt niet als gemist (engine/leave.ts#isAwayFor).
  leavePeriods?: LeavePeriod[];
  // Wat de sleuteltraining is (engine/keySession.ts), zoals op Ascend. Zonder: de lange duurloop of de bergtocht.
  keyFocus?: KeyFocus;
  // De geplande sessie waar nog een concept van in Forge ligt (engine/sessionStatus.ts#openDraftId): loopt nog, niet gemist.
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

// De telling die de coach (Ascend) en "Volgehouden" (Je stand) allebei
// gebruiken: de laatste vier afgeronde weken, van maandag tot zondag, op de
// manier van de weekterugblik. Wat je oversloeg telt als niet gedaan; rustdagen,
// zieke dagen en wat ASCEND zelf uit het plan haalde tellen niet. Eerder
// telde Je stand de laatste 28 dagen en liet overgeslagen trainingen weg, zodat
// de coach "12 van 17" zei en Je stand "14 van 14" voor dezelfde weken.
export interface Adherence {
  reviews: WeekReview[];
  weeks: number;
  done: number;
  planned: number;
  keyDone: number;
  keyPlanned: number;
  enough: boolean; // genoeg weken om iets over te zeggen
}

type ReviewInputsLite = { heartRate: HeartRateSettings; intensityCounting: IntensityCounting };
export type AdherenceInputs = Pick<CourseInputs, 'today' | 'program' | 'plannedSessions' | 'logs' | 'templates' | 'planChangeLog' | 'illnessEpisodes' | 'leavePeriods' | 'keyFocus' | 'openDraft'> & Partial<Pick<ReviewInputsLite, 'heartRate' | 'intensityCounting'>>;

export function recentAdherence(inputs: AdherenceInputs): Adherence {
  const { today, program, logs, templates, planChangeLog, illnessEpisodes } = inputs;
  // Een vaste afspraak van een sport (voetbal op dinsdag) telt hier niet: ASCEND beoordeelt geen teamrooster
  // (docs/visie/Sporten die meetellen.md, vraag 2). In Je week telt hij wel.
  const plannedSessions = inputs.plannedSessions.filter((s) => !s.fixed);
  const thisMonday = mondayOfWeek(today);
  const reviews: WeekReview[] = [];
  for (let i = 1; i <= LOOKBACK_WEEKS; i++) {
    const review = buildWeekReview({ plannedById: plannedByIdOf(plannedSessions), weekStart: addDays(thisMonday, -7 * i), plannedSessions, logs, templates, program, planChangeLog, asOf: today, illnessEpisodes, leavePeriods: inputs.leavePeriods, openDraft: inputs.openDraft, heartRate: inputs.heartRate, intensityCounting: inputs.intensityCounting, keyFocus: inputs.keyFocus });
    // Een oordeel over voorbije weken leest de telling van de geplande week, zodat gedaan en de sleuteltraining over
    // dezelfde trainingen gaan (docs/beslissingen/2026-11-23-telt-op-dag-van-uitvoeren.md).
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

// "Laatste 4 weken: 12 van 17 trainingen, sleuteltraining 3 van 4". Eén zin voor
// de coach en voor Je stand.
export function adherenceSummary(a: Adherence): string {
  return `Laatste ${a.weeks} ${a.weeks === 1 ? 'week' : 'weken'}: ${a.done} van ${a.planned} trainingen` +
    (a.keyPlanned > 0 ? `, sleuteltraining ${a.keyDone} van ${a.keyPlanned}` : '');
}

// Op koers, bijna of achter: dezelfde lat voor de coach op Ascend en Ritme op Stand.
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
        `Na twee volle weken zegt de coach hier of je op koers ligt voor ${goalName}.`,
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

  const headline = status === 'on' ? 'Op koers' : status === 'nearly' ? 'Bijna op koers' : 'Achter op schema';
  return { status, headline, summary, lines: lines.slice(0, 3) };
}
