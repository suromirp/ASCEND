// A heavy leg day on tired legs. Nothing changes silently: the training and the logs stay as they are. The numbers
// are derived, not measured. The planner and the week check read nothing from this file.

import type { Program } from '../../models/program';
import type { ExercisePrescription, PlannedSession, SessionLog, SessionTemplate, SetTarget } from '../../models/training';
import type { InjuryNote } from '../../models/injury';
import type { MorningCheckIn } from '../../models/checkIn';
import { MAX_LEG_EASE_DAYS, type LegEaseChoice, type LegEaseDay, type LegEaseReason } from '../../models/legEase';
import { addDays, daysBetween, weekdayLongNL } from '../../utils/dates';
import { formatNumberNL } from '../../utils/number';
import { r1 } from '../../utils/round';
import { cleanExerciseName } from '../forge/exercises/exerciseMatch';
import { FATIGUE_BAND, FATIGUE_THRESHOLDS, clampFactor, fatigueEvents, fatigueWord, legFatigueOn, sessionImpulse, type LegFatigueInputs } from './legFatigue';
import type { LegEaseHow, LegEaseMode } from '../settings/legEaseSettings';
import { isOpenOn, kindOf } from './injuryKind';
import { isLegSpot } from './legSpots';
import { legSorenessList, soreFromNotes, type Soreness } from './legSoreness';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { logSport } from '../history/sports';
import { exerciseKey, HARD_RUN_MINUTES, HARD_RUN_RPE } from '../forge/program/strengthHistory';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { checkInFor, morningSignals } from './wellbeing';
import { capitalize } from '../../utils/capitalize';

export { soreFromNotes } from './legSoreness';

/** Above this index there is a reason. The same limit as HEAVY_LEG_INDEX in bodyCheck.ts. */
export const LEG_EASE_INDEX = FATIGUE_THRESHOLDS.hard.fresh;
// Hours between an earlier run that day and the leg day when the time is not known.
const SAME_DAY_HOURS = 6;
/** At least this many reps in reserve with "Lichter"; extra light is one more. */
export const EASE_RIR = 3;
export const EASE_RIR_EXTRA = 4;
// An exercise with this many sets or more loses the last one.
const EASE_DROP_FROM_SETS = 3;
export { MAX_LEG_EASE_DAYS };

export interface EarlierToday {
  // What that run still leaves in the legs after `hoursApart`.
  points: number;
  label?: 'testloop' | 'loop';
  // The run started before noon; otherwise it is called "eerder vandaag".
  morning?: boolean;
  // The hard run is planned and not logged yet: the texts then say that you run it today, not that you ran it.
  planned?: boolean;
}

export interface EarlierDeps {
  logs: SessionLog[];
  templates: SessionTemplate[];
  plannedSessions?: PlannedSession[];
  program?: Program | null;
  bodyKg?: number;
  places?: LegFatigueInputs['places'];
  // The training this is about does not count as earlier.
  excludeId?: string;
}

/**
 * The leg index ignores a training of the same day on purpose; this fills that gap with the same half-lives:
 * intensity 12 hours, strength and impact 24 hours, muscle damage stays the first day. Only hard runs count, logged
 * or planned.
 */
export function earlierTodayPoints(date: string, deps: EarlierDeps, hoursApart = SAME_DAY_HOURS): EarlierToday {
  const byId = new Map(deps.templates.map((t) => [t.id, t]));
  const logById = new Map(deps.logs.map((l) => [l.id, l]));
  const events = fatigueEvents({ logs: deps.logs, plannedSessions: deps.plannedSessions ?? [], templates: deps.templates, today: date, program: deps.program, places: deps.places });
  let points = 0;
  let test = false;
  let morning = false;
  let any = false;
  let anyLogged = false;
  for (const e of events) {
    if (e.date !== date || e.id === deps.excludeId) continue;
    const t = byId.get(e.templateId);
    if (!t || t.type === 'strength') continue;
    if (e.logged) {
      const log = logById.get(e.id);
      if (!log || !isHardRunLog(log)) continue;
      anyLogged = true;
    } else if (!isHardRun(t)) continue;
    const imp = sessionImpulse(e, t, events, byId, deps.bodyKg);
    const damageLeft = hoursApart <= 24 ? 1 : 2 ** (-(hoursApart - 24) / 36);
    points += imp.intensity * 2 ** (-hoursApart / 12) + imp.strength * 2 ** (-hoursApart / 24) + imp.damage * damageLeft;
    any = true;
    if (hasRole(t, 'test')) test = true;
    const log = logById.get(e.id);
    if (log && startedBeforeNoon(log)) morning = true;
  }
  if (!any || points <= 0) return { points: 0 };
  return { points: r1(points), label: test ? 'testloop' : 'loop', morning, ...(anyLogged ? {} : { planned: true }) };
}

function isHardRunLog(log: SessionLog): boolean {
  if (log.type === 'strength' || log.type === 'recovery') return false;
  return logSport(log) === 'running' && (log.rpe ?? 0) >= HARD_RUN_RPE && log.durationMinutes >= HARD_RUN_MINUTES;
}

function startedBeforeNoon(log: SessionLog): boolean {
  const end = new Date(log.completedAt).getTime();
  if (!Number.isFinite(end)) return false;
  return new Date(end - log.durationMinutes * 60_000).getHours() < 12;
}

export interface LegDaySignals {
  date: string;
  // In the order soreness, hard run, index.
  reasons: LegEaseReason[];
  // The index of today plus what an earlier run today still counts.
  index: number;
  baseIndex: number;
  sore?: Soreness;
  earlier: EarlierToday;
  // Within the uncertainty of the index, so the text says "ongeveer".
  nearLine: boolean;
  // Open pain on a leg spot: then Lichter is not the tool and INJURY-LEGS works.
  pain: boolean;
}

/** Apart from the calculation, so that the limit can be tested. */
export function combineSignals(args: { date: string; sore?: Soreness; earlier: EarlierToday; baseIndex: number; pain?: boolean }): LegDaySignals {
  const index = r1(args.baseIndex + args.earlier.points);
  const reasons: LegEaseReason[] = [];
  if (args.sore) reasons.push(args.sore === 'flink' ? 'flink' : 'spierpijn');
  if (args.earlier.points > 0) reasons.push('harde-loop');
  if (index > LEG_EASE_INDEX) reasons.push('index');
  return {
    date: args.date,
    reasons,
    index,
    baseIndex: args.baseIndex,
    ...(args.sore ? { sore: args.sore } : {}),
    earlier: args.earlier,
    nearLine: reasons.includes('index') && index <= LEG_EASE_INDEX + FATIGUE_BAND,
    pain: !!args.pain,
  };
}

export interface SignalDeps {
  logs: SessionLog[];
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  program?: Program | null;
  bodyKg?: number;
  // Planned trainings before this day do not count.
  today: string;
  minutesOf?: LegFatigueInputs['minutesOf'];
  places?: LegFatigueInputs['places'];
  injuries: InjuryNote[];
  checkIns: MorningCheckIn[];
  // Always the safe factor, never below 1, because Lichter decides.
  factor?: number;
}

function fatigueInputsFor(deps: SignalDeps, plannedSessions = deps.plannedSessions): LegFatigueInputs {
  return {
    logs: deps.logs, plannedSessions, templates: deps.templates, today: deps.today, bodyKg: deps.bodyKg, program: deps.program, minutesOf: deps.minutesOf, places: deps.places, factor: Math.max(1, clampFactor(deps.factor)),
    soreness: legSorenessList(deps.checkIns, deps.injuries),
  };
}

export function legDaySignals(date: string, deps: SignalDeps, excludeId?: string): LegDaySignals {
  const inputs = fatigueInputsFor(deps);
  const baseIndex = legFatigueOn(date, inputs).index;
  const earlier = earlierTodayPoints(date, { logs: deps.logs, templates: deps.templates, plannedSessions: deps.plannedSessions, program: deps.program, bodyKg: deps.bodyKg, places: deps.places, excludeId }, SAME_DAY_HOURS);
  const sore = soreFromNotes(deps.injuries, deps.checkIns, date);
  return combineSignals({ date, sore, earlier, baseIndex, pain: legPainOpen(deps.injuries, date) });
}

// An open report of pain on a leg spot in the last 14 days.
function legPainOpen(injuries: InjuryNote[], date: string): boolean {
  return injuries.some((n) => kindOf(n) === 'pijn' && isLegSpot(n.bodyPart) && isOpenOn(n, date) && n.date <= date && n.date >= addDays(date, -14));
}

/**
 * On a morning of "op", or with two signals at once, only the rest advice speaks, so that no Lichter stands next to a
 * calm day.
 */
export function morningRestDay(today: string, checkIns: MorningCheckIn[] | undefined, logs: SessionLog[]): boolean {
  return morningSignals(checkInFor(today, checkIns), logs).rest;
}

/**
 * The training the leg card speaks for after a soreness report: the same choice as the card. MORNING-CHECK skips it,
 * so that one soreness does not give two cards. Without a card MORNING-CHECK speaks itself. After Liever niet both
 * are silent: the answer was given.
 */
export function legEaseCardSession(args: {
  mode: LegEaseMode | undefined;
  today: string;
  plannedSessions: PlannedSession[];
  templates: SessionTemplate[];
  logs: SessionLog[];
  injuries: InjuryNote[];
  checkIns?: MorningCheckIn[];
}): PlannedSession | undefined {
  if (args.mode !== 'voorstel') return undefined;
  if (legPainOpen(args.injuries, args.today)) return undefined;
  if (morningRestDay(args.today, args.checkIns, args.logs)) return undefined;
  return easeTarget(args.today, args.plannedSessions, args.templates, args.logs)?.session;
}

type EaseKind = 'beendag' | 'kwaliteit';

export interface EaseTarget {
  session: PlannedSession;
  template: SessionTemplate;
  kind: EaseKind;
}

/** A heavy leg day, or a hard run that is not a test or race. */
export function easeTargetOf(session: PlannedSession, template: SessionTemplate | undefined): EaseTarget | undefined {
  if (!template || template.type === 'recovery' || isTestOrRace(template)) return undefined;
  if (template.type === 'strength') return isLegHeavyTemplate(template) ? { session, template, kind: 'beendag' } : undefined;
  return isHardRun(template) ? { session, template, kind: 'kwaliteit' } : undefined;
}

/** The first heavy leg day of the day that is not logged or skipped, otherwise a hard run. */
export function easeTarget(date: string, plannedSessions: PlannedSession[], templates: SessionTemplate[], logs: SessionLog[]): EaseTarget | undefined {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const logged = new Set(logs.map((l) => l.plannedSessionId));
  const open = plannedSessions
    .filter((s) => s.scheduledDate === date && s.status !== 'skipped' && !logged.has(s.id))
    .map((s) => easeTargetOf(s, byId.get(s.templateId)))
    .filter((x): x is EaseTarget => !!x);
  return open.find((x) => x.kind === 'beendag') ?? open[0];
}

export interface EaseOffer {
  // 'offer': the card with buttons. 'line': only the line with the fact (the setting "regel"). 'eased': Lichter was
  // chosen.
  state: 'offer' | 'line' | 'eased' | 'none';
  kind?: EaseKind;
  // Lichter only exists for a heavy leg day; a hard run can only go a day later.
  canEase: boolean;
  canMove: boolean;
}

const NONE: EaseOffer = { state: 'none', canEase: false, canMove: false };

export function decisionFor(decisions: LegEaseDay[] | undefined, date: string, plannedSessionId: string): LegEaseDay | undefined {
  return (decisions ?? []).find((d) => d.date === date && d.plannedSessionId === plannedSessionId);
}

export function shouldOfferEase(
  signals: LegDaySignals,
  target: EaseTarget | undefined,
  mode: LegEaseMode,
  decisions: LegEaseDay[] | undefined,
  logs: SessionLog[],
): EaseOffer {
  if (mode === 'uit' || !target) return NONE;
  const { session, template, kind } = target;
  if (session.scheduledDate !== signals.date || session.status === 'skipped' || isTestOrRace(template)) return NONE;
  if (logs.some((l) => l.plannedSessionId === session.id)) return NONE;
  // The choice stays, also when the reason is gone by now.
  const decision = decisionFor(decisions, signals.date, session.id);
  if (decision?.choice === 'liever-niet') return NONE;
  if (decision?.choice === 'lichter') return kind === 'beendag' ? { state: 'eased', kind, canEase: false, canMove: false } : NONE;
  if (signals.reasons.length === 0 || signals.pain) return NONE;
  if (mode === 'regel') return { state: 'line', kind, canEase: false, canMove: false };
  return { state: 'offer', kind, canEase: kind === 'beendag', canMove: true };
}

/**
 * Logs of trainings made lighter on purpose: their leg exercises do not count in the comparison of strength
 * (comparisonRows). One day of room for the date, for a training that ends after midnight or is logged a day later.
 */
export function easedLogIds(logs: SessionLog[], decisions: LegEaseDay[] | undefined): Set<string> {
  const chosen = (decisions ?? []).filter((d) => d.choice === 'lichter');
  if (chosen.length === 0) return new Set();
  return new Set(logs.filter((l) => l.plannedSessionId && chosen.some((d) => d.plannedSessionId === l.plannedSessionId && Math.abs(daysBetween(d.date, l.completedDate)) <= 1)).map((l) => l.id));
}

/** One choice per date and training; the last MAX_LEG_EASE_DAYS stay. */
export function recordDecision(list: LegEaseDay[] | undefined, entry: LegEaseDay): LegEaseDay[] {
  const rest = (list ?? []).filter((d) => !(d.date === entry.date && d.plannedSessionId === entry.plannedSessionId));
  return [...rest, entry].sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at)).slice(-MAX_LEG_EASE_DAYS);
}

export function removeDecision(list: LegEaseDay[] | undefined, date: string, plannedSessionId: string): LegEaseDay[] | undefined {
  const next = (list ?? []).filter((d) => !(d.date === date && d.plannedSessionId === plannedSessionId));
  return next.length > 0 ? next : undefined;
}

export function makeDecision(signals: LegDaySignals, plannedSessionId: string, choice: LegEaseChoice, now = new Date()): LegEaseDay {
  return { date: signals.date, plannedSessionId, choice, reasons: signals.reasons, index: signals.index, at: now.toISOString() };
}

export interface EaseResult {
  slots: ExercisePrescription[];
  setsRemoved: number;
  // The number of exercises with more reserve than prescribed.
  lighter: number;
  // The names of what is dropped.
  dropped: string[];
  // The slots that got more reserve, for the line below them.
  raised: string[];
  rir: number;
}

/**
 * Only exercises that load the legs change. A set to failure becomes a normal set, an exercise of three sets or more
 * loses the last one, and an `optional` exercise drops out; `core` always stays. planExercise then calculates the
 * weights as usual, so they come from the same strength model.
 */
export function easeSlots(slots: ExercisePrescription[], how: LegEaseHow): EaseResult {
  const rir = how === 'extra' ? EASE_RIR_EXTRA : EASE_RIR;
  const dropSets = how !== 'alleen-gewicht';
  const out: ExercisePrescription[] = [];
  const dropped: string[] = [];
  const raised: string[] = [];
  let setsRemoved = 0;
  for (const slot of slots) {
    const exercise = exerciseKey(slot.id, slot.exerciseName).exercise;
    if (!exercise?.loadsLegs) {
      out.push(slot);
      continue;
    }
    if (dropSets && slot.priority === 'optional') {
      dropped.push(exercise.name);
      continue;
    }
    let next: ExercisePrescription = slot;
    let up = false;
    if (slot.setTargets && slot.setTargets.length > 0) {
      let targets: SetTarget[] = slot.setTargets.map((t) => {
        if (t.rir >= rir && !t.failure) return t;
        up = true;
        return { repsLow: t.repsLow, repsHigh: Math.max(t.repsHigh, t.repsLow), rir: Math.max(t.rir, rir), ...(t.restSec !== undefined ? { restSec: t.restSec } : {}) };
      });
      if (dropSets && targets.length >= EASE_DROP_FROM_SETS) {
        targets = targets.slice(0, -1);
        setsRemoved++;
      }
      next = { ...slot, setTargets: targets, sets: targets.length };
    } else {
      // Reserve follows from the prescribed RPE: 10 minus RPE.
      const rpe = Math.min(slot.rpe ?? 10, 10 - rir);
      up = rpe !== slot.rpe && (slot.rpe === undefined || 10 - slot.rpe < rir);
      let sets = slot.sets;
      if (dropSets && sets >= EASE_DROP_FROM_SETS) {
        sets -= 1;
        setsRemoved++;
      }
      next = { ...slot, rpe, sets };
    }
    if (up) raised.push(slot.id);
    out.push(next);
  }
  return { slots: out, setsRemoved, lighter: raised.length, dropped: dropped.map(cleanExerciseName), raised, rir };
}

const number0 = (n: number) => formatNumberNL(n, 0);

// "Beenindex 15", or on the limit "Beenindex ongeveer 13".
function indexWords(s: LegDaySignals): string {
  return s.nearLine ? `Beenindex ongeveer ${number0(s.index)}` : `Beenindex ${number0(s.index)}`;
}

/** At most two reasons, in the order soreness, hard run, index. */
export function easeFact(s: LegDaySignals): string {
  const clauses: string[] = [];
  if (s.sore === 'flink') clauses.push('je meldde flinke spierpijn in je benen');
  else if (s.sore === 'spierpijn') clauses.push('je meldde spierpijn in je benen');
  if (s.earlier.points > 0) {
    const when = s.earlier.morning ? 'vanochtend' : 'eerder vandaag';
    if (s.earlier.planned) clauses.push(s.earlier.label === 'testloop' ? 'je loopt vandaag ook je testloop' : 'je loopt vandaag ook hard');
    else clauses.push(s.earlier.label === 'testloop' ? `je liep ${when} je testloop` : `je liep ${when} hard`);
  }
  const named = clauses.slice(0, 2);
  if (named.length === 0) return `${indexWords(s)}. Je benen dragen nog veel van de afgelopen dagen.`;
  return `${capitalize(named.join(' en '))}. ${indexWords(s)}.`;
}

/** The same reason in a short sentence for Forge. */
export function easeFactShort(s: LegDaySignals): string {
  const parts: string[] = [];
  if (s.sore === 'flink') parts.push('flinke spierpijn gemeld');
  else if (s.sore === 'spierpijn') parts.push('spierpijn gemeld');
  if (s.earlier.points > 0) {
    const when = s.earlier.morning ? 'vanochtend' : 'eerder vandaag';
    if (s.earlier.planned) parts.push(s.earlier.label === 'testloop' ? 'vandaag ook een testloop' : 'vandaag ook een harde loop');
    else parts.push(s.earlier.label === 'testloop' ? `${when} een testloop` : `${when} een harde loop`);
  }
  const named = parts.slice(0, 2);
  if (named.length === 0) return `${indexWords(s)}. Je benen dragen nog veel van de afgelopen dagen.`;
  return `${capitalize(named.join(' en '))}. ${indexWords(s)}.`;
}

export const EASE_INDEX_EXPLAIN = 'Beenindex: wat je benen nog dragen van eerdere trainingen. Tot 12 kan een zware dag.';

export function easeTitle(templateName: string): string {
  return `${templateName.replace(/\s*\(.*?\)\s*/g, ' ').trim()} op vermoeide benen`;
}

export function easeAdvice(canEase: boolean, canMove: boolean): string {
  if (canEase && canMove) return 'Doortrainen mag. Wil je het rustiger aanpakken, dan kan het lichter of een dag later.';
  if (canEase) return 'Doortrainen mag. Wil je het rustiger aanpakken, dan kan het lichter.';
  if (canMove) return 'Doortrainen mag. Wil je het rustiger aanpakken, dan kan het een dag later.';
  return 'Doortrainen mag.';
}

/** Without a strength model the weight stays as prescribed, and the text says so. */
export function easeExplain(how: LegEaseHow, weightFollows = true): string {
  const rir = how === 'extra' ? EASE_RIR_EXTRA : EASE_RIR;
  const sets = how === 'alleen-gewicht' ? 'Alle sets blijven staan.' : 'en een set minder per oefening.';
  if (!weightFollows) {
    return how === 'alleen-gewicht'
      ? `Lichter is zeker ${rir} herhalingen over. Het gewicht blijft zoals voorgeschreven. Het blijft dezelfde training.`
      : `Lichter is zeker ${rir} herhalingen over en een set minder per oefening. Het gewicht blijft zoals voorgeschreven. Het blijft dezelfde training.`;
  }
  return how === 'alleen-gewicht'
    ? `Lichter is minder gewicht en zeker ${rir} herhalingen over. ${sets} Het blijft dezelfde training.`
    : `Lichter is minder gewicht, zeker ${rir} herhalingen over ${sets} Het blijft dezelfde training.`;
}

export function easeForgeExplain(how: LegEaseHow, weightFollows = true): string {
  const rir = how === 'extra' ? EASE_RIR_EXTRA : EASE_RIR;
  const weight = weightFollows ? 'Minder gewicht, ' : '';
  const sets = how === 'alleen-gewicht' ? 'alle sets blijven staan.' : 'een set minder per oefening. Oefeningen die je als extra had gemarkeerd vervallen.';
  return `${capitalize(`${weight}zeker ${rir} herhalingen over, ${sets}`)}`;
}

export function easeDoneLine(how: LegEaseHow, weightFollows = true): string {
  const rir = how === 'extra' ? EASE_RIR_EXTRA : EASE_RIR;
  if (weightFollows) {
    return how === 'alleen-gewicht'
      ? `Lichter gemaakt. In Forge staat minder gewicht klaar, met zeker ${rir} herhalingen over.`
      : `Lichter gemaakt. In Forge staan minder gewicht en minder sets klaar, met zeker ${rir} herhalingen over.`;
  }
  return how === 'alleen-gewicht'
    ? `Lichter gemaakt. In Forge staat zeker ${rir} herhalingen over klaar. Het gewicht blijft zoals voorgeschreven.`
    : `Lichter gemaakt. In Forge staan minder sets klaar, met zeker ${rir} herhalingen over. Het gewicht blijft zoals voorgeschreven.`;
}
export const EASE_STARTED_LINE = 'Je bent al begonnen. Lichter kan nu per oefening.';
/** Lichter chosen on Vandaag after a set was already ticked off in Forge. */
export const EASE_STARTED_KEPT_LINE = 'Je was al begonnen, dus deze training blijft zoals hij was. Lichter kan nu per oefening.';
export const EASE_SAVE_FAILED = 'Opslaan lukte niet. Probeer het nog eens.';

/** "Lichter gemaakt: 3 sets minder, 2 oefeningen lichter, Side plank vervalt." */
export function easeSummary(r: Pick<EaseResult, 'setsRemoved' | 'lighter' | 'dropped'>): string {
  const parts: string[] = [];
  if (r.setsRemoved > 0) parts.push(r.setsRemoved === 1 ? '1 set minder' : `${r.setsRemoved} sets minder`);
  if (r.lighter > 0) parts.push(r.lighter === 1 ? '1 oefening lichter' : `${r.lighter} oefeningen lichter`);
  if (r.dropped.length === 1) parts.push(`${r.dropped[0]} vervalt`);
  else if (r.dropped.length > 1) parts.push(`${r.dropped.slice(0, -1).join(', ')} en ${r.dropped.at(-1)} vervallen`);
  return parts.length > 0 ? `Lichter gemaakt: ${parts.join(', ')}.` : 'Lichter gemaakt.';
}

export function easeExerciseReason(rir: number, because: string): string {
  return `Lichter door ${because}: zeker ${rir} herhalingen over.`;
}

/** From the reasons stored with the choice, so that the line says the same after a restart. */
export function easeBecause(reasons: readonly LegEaseReason[]): string {
  if (reasons.includes('spierpijn') || reasons.includes('flink')) return 'spierpijn';
  if (reasons.includes('harde-loop')) return 'je loop van vandaag';
  return 'vermoeide benen';
}

export function moveLabel(toDate: string): string {
  return `Naar ${weekdayLongNL(toDate)}`;
}

export function moveReason(signals: Pick<LegDaySignals, 'sore' | 'earlier'>): string {
  if (signals.sore) return signals.sore === 'flink' ? 'Flinke spierpijn' : 'Spierpijn';
  return signals.earlier.points > 0 ? 'Een harde loop eerder vandaag' : 'Vermoeide benen';
}

/**
 * How tired the legs roughly are on the day a heavy leg day or hard training moves to. Only a line: it blocks
 * nothing. Undefined when the index there stays at or below the limit.
 */
export function moveLegNote(args: { sessionId: string; toDate: string; deps: SignalDeps; mode: LegEaseMode }): { line: string; explain: string } | undefined {
  const { sessionId, toDate, deps, mode } = args;
  if (mode === 'uit') return undefined;
  const session = deps.plannedSessions.find((s) => s.id === sessionId);
  const template = session ? deps.templates.find((t) => t.id === session.templateId) : undefined;
  if (!session || !template || isTestOrRace(template)) return undefined;
  const heavyLeg = template.type === 'strength' && isLegHeavyTemplate(template);
  if (!heavyLeg && !isHardRun(template)) return undefined;
  if (toDate < deps.today) return undefined;
  const moved = deps.plannedSessions.map((s) => (s.id === sessionId ? { ...s, scheduledDate: toDate } : s));
  const base = legFatigueOn(toDate, fatigueInputsFor(deps, moved)).index;
  const earlier = earlierTodayPoints(toDate, { logs: deps.logs, templates: deps.templates, plannedSessions: moved, program: deps.program, bodyKg: deps.bodyKg, places: deps.places, excludeId: sessionId });
  const index = r1(base + earlier.points);
  if (index <= LEG_EASE_INDEX) return undefined;
  const day = weekdayLongNL(toDate);
  const line = index <= LEG_EASE_INDEX + FATIGUE_BAND
    ? `Op ${day} is je beenindex ongeveer ${number0(index)}, op de grens. Je kunt hem zo plannen, of een dag later.`
    : `Op ${day} is je beenindex ongeveer ${number0(index)}. Dat is ${fatigueWord(index).word.toLowerCase()}. Je kunt hem zo plannen, of een dag later.`;
  return { line, explain: 'Beenindex: wat je benen dan nog dragen van eerdere trainingen. Tot 12 kan een zware dag.' };
}
