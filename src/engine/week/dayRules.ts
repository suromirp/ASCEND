// The one rule for every exception: may this training or step happen on this day, and if not, what then? First the
// facts of a day in order of priority, then a fixed table of cause by step. There are no weights: the first cause that
// says something about the step wins. This only judges. Dropping, replacing or moving a stored row is a proposal with
// Akkoord at the caller. What two trainings say about each other, such as the 48 hours, is not judged here.

import type { IllnessEpisode, IllnessKind } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { addDays, daysBetween, isoWeekday } from '../../utils/dates';
import { activeIllness, isHeavySession, recoveryRamp } from '../body/illness';
import { leaveDays, lightDays, type LeaveDay } from './leave';
import { RACE_GUARD_DAYS, RECOVERY_REST_DAYS } from '../goals/raceWindow';
import { isStrengthTemplate } from '../forge/program/strengthTraining';
import { hasRole, isGymStrengthTemplate } from '../planning/templateRoles';
import { weekText } from '../../text/week';

/**
 * A calm stretch of the program: a calmer return, a light wave week, the beginner start or an easy week. Nothing is
 * added there and no set goes close to failure.
 */
export interface EasedRange {
  from: string;
  until: string;
}

/**
 * The recovery after a closed goal: rest up to and including `restUntil` (days 1 and 2), calm up to and including
 * `noHardUntil`, and then building back up to and including `until`. The last part also goes into `eased`, through
 * `recoveryState`.
 */
export interface RecoveryRange {
  from: string;
  noHardUntil: string;
  until: string;
}

// The last day of rest.

export interface DayState {
  today: string;
  leave?: readonly LeavePeriod[];
  illness?: readonly IllnessEpisode[];
  races?: readonly string[];
  // The day of your goal: nothing on it or after it.
  goalDay?: string;
  // 1 (Monday) to 7 (Sunday).
  restDay?: number;
  eased?: readonly EasedRange[];
  // Set this through `recoveryState`, so that the last part also goes into `eased`.
  recovery?: readonly RecoveryRange[];
  strengthOff?: boolean;
}

/**
 * In order of priority, from strong to weak. Illness goes before a holiday, because the advice is then about your
 * health and not about your calendar. Holiday, trek and no gym keep the order of `leaveDays`.
 */
export const CAUSE_ORDER = [
  // Past or logged: never touched.
  'history',
  // On or after the day of your goal.
  'goal',
  // Fever or stomach flu: everything stops.
  'ill',
  'off',
  'trek',
  'race',
  // The seven days before a race.
  'taper',
  // The recovery after a closed goal.
  'recovery',
  // Nose or throat: only what is heavy.
  'ill_light',
  // Building back up after an illness.
  'ramp',
  // The light days around a trek: only what is heavy.
  'light',
  // Only what needs the gym.
  'nogym',
  'strength_off',
  'eased',
  'rest',
  'fixed',
  // Free days never restrict anything.
  'free',
] as const;
export type DayCause = typeof CAUSE_ORDER[number];

interface DayFact {
  cause: DayCause;
  // The period behind a holiday, a trek, a light day, a stretch without a gym or free days.
  period?: LeavePeriod;
  // `ahead` is tomorrow: a day that a running illness holds, but that does not fall inside the report yet. For the
  // count it is still a normal planned day.
  illness?: { kind: IllnessKind; episode: IllnessEpisode; running: boolean; ahead?: true };
  // The first day on which heavy is allowed again, and the last day of building back up.
  heavyFrom?: string;
  until?: string;
  raceDate?: string;
  // `rest` is days 1 and 2, `calm` has nothing hard, `back` has short versions and nothing hard.
  part?: 'rest' | 'calm' | 'back';
}

/**
 * place: the planning run puts down a row of its own or leaves it.
 * add: ASCEND adds something.
 * move: to this day, by dragging, the sheet, a swap or a proposal.
 * catch_up: catch up on this day.
 * add_set: one more set in Forge, the calibration set.
 * propose: ASCEND may propose something on this day, which is today.
 * count: a training that was not done on this day counts as missed.
 * do: it belongs to the mission of today.
 */
export type DayStep = 'place' | 'add' | 'move' | 'catch_up' | 'add_set' | 'propose' | 'count' | 'do';
type DayActor = 'you' | 'ascend';

export type DayOutcome = 'drop' | 'replace' | 'move' | 'warn' | 'refuse';

export type TemplateFacts = Pick<SessionTemplate, 'id' | 'type'> & Partial<SessionTemplate>;

export interface DayQuestion {
  date: string;
  step: DayStep;
  // ASCEND by default. Dragging, swapping and picking a date are yours.
  actor?: DayActor;
  // Without a template, a cause that touches only one kind of training says nothing.
  template?: TemplateFacts;
  // The planned row when there is one already: its lock, a fixed appointment, whether it is logged.
  session?: Pick<PlannedSession, 'id' | 'scheduledDate' | 'lock' | 'status' | 'fixed'>;
  logged?: boolean;
}

/**
 * `also` holds every other cause on that day. `more` holds the other causes that also say something about this
 * step, in order of priority: dragging onto your rest day without a gym asks about both.
 */
export type DayVerdict =
  | { ok: true; also: DayCause[]; more?: undefined }
  | { ok: false; outcome: DayOutcome; cause: DayCause; reason: string; also: DayCause[]; more: { cause: DayCause; outcome: DayOutcome }[]; yours?: true };

/**
 * One table, so dragging, swapping, the sheet and Let op use the same words. `chip` has at most 28 characters.
 * `line` is a whole sentence with the day in it, `kept` follows the day inside a sentence. `ask` is the question
 * for a step of yours that is allowed after Akkoord. It leaves out the day and is one sentence; only the rest day
 * has two, and together with another reason only the first is shown.
 */
export const DAY_CAUSE_TEXT: Record<DayCause, { chip: string; kept: string; line: (day: string) => string; ask?: string }> = {
  history: { chip: 'Dag is voorbij', kept: 'is al voorbij', line: (day) => `${day} is al voorbij.` },
  goal: { chip: 'Na je doel', kept: 'ligt op of na je doel', line: (day) => `${day} ligt op of na je doel.` },
  ill: { chip: 'Je bent ziek', kept: 'valt nog in je ziekte', line: (day) => `${day} valt nog in je ziekte.` },
  off: { chip: 'Vakantie', kept: 'is een vakantiedag', line: (day) => `${day} is een vakantiedag.`, get ask() { return weekText.keptAsk.off; } },
  trek: { chip: 'Tochtdag', kept: 'is een tochtdag', line: (day) => `${day} is een tochtdag.`, get ask() { return weekText.keptAsk.trek; } },
  race: { chip: 'Je wedstrijd', kept: 'is de dag van je wedstrijd', line: (day) => `${day} is de dag van je wedstrijd.` },
  taper: { chip: 'Afbouw voor je race', kept: 'valt in de afbouw voor je race', line: (day) => `${day} valt in de afbouw voor je race.` },
  recovery: { chip: 'Herstel', kept: 'valt in je herstel', line: (day) => `${day} valt in je herstel.` },
  ill_light: { chip: 'Je bent verkouden', kept: 'valt in je verkoudheid, niets zwaars', line: (day) => `${day} valt in je verkoudheid. Niets zwaars.`, ask: 'Je bent verkouden, dus niets zwaars.' },
  ramp: { chip: 'Opbouw na ziekte', kept: 'valt in je opbouw na ziekte, nog niets zwaars', line: (day) => `${day} valt in je opbouw na ziekte. Nog niets zwaars.`, ask: 'Je bouwt op na ziekte, dus nog niets zwaars.' },
  light: { chip: 'Lichte dag bij je tocht', kept: 'blijft licht door je tocht', line: (day) => `${day} blijft licht door je tocht, daar past geen zware training.`, get ask() { return weekText.keptAsk.light; } },
  nogym: { chip: 'Zonder sportschool', kept: 'valt in je periode zonder sportschool', line: () => 'Sportschool nodig, en je zit zonder sportschool.', ask: 'Sportschool nodig, en je zit zonder sportschool.' },
  strength_off: { chip: 'Kracht staat uit', kept: 'valt buiten je planning, kracht staat uit', line: () => 'Krachttraining staat uit.' },
  eased: { chip: 'Rustige week', kept: 'valt in een rustige week', line: (day) => `${day} valt in een rustige week.` },
  rest: { chip: 'Je rustdag', kept: 'is je rustdag', line: () => 'Dit is je rustdag. Een rustdag is er om te herstellen.', ask: 'Dit is je rustdag. Een rustdag is er om te herstellen.' },
  fixed: { chip: 'Vaste afspraak', kept: 'is een vaste afspraak', line: () => 'Een vaste afspraak van een sport is van jou.' },
  free: { chip: 'Vrije dag', kept: 'is een vrije dag', line: (day) => `${day}. Vrije dag.` },
};

/** For a row you locked yourself: the planning leaves it, and Let op says this. */
export const YOURS_LINE = 'Je zette hem zelf hier.';

const heavyOf = (t: TemplateFacts | undefined) => !!t && isHeavySession(t as SessionTemplate);
const gymOf = (t: TemplateFacts | undefined) => !!t && isGymStrengthTemplate(t);
const strengthOf = (t: TemplateFacts | undefined) => !!t && isStrengthTemplate(t);
/** What the rest days of the recovery allow: a recovery training and easy walking. */
export const recoveryRestAllows = (t: TemplateFacts | undefined) => !!t && (t.type === 'recovery' || (t.type === 'hiking' && !heavyOf(t) && !hasRole(t, 'ruck')));
const hardInRecovery = (t: TemplateFacts | undefined) => !!t && t.type !== 'recovery' && heavyOf(t);

// What a cause says about a step, or nothing. `today` matters for the taper, which counts only once the race has been.
function rule(cause: DayCause, q: DayQuestion, fact: DayFact, today: string): DayOutcome | undefined {
  const { step, template: t } = q;
  const you = q.actor === 'you';
  switch (cause) {
    case 'history':
      return step === 'place' || step === 'add' || step === 'move' || step === 'catch_up' ? 'refuse' : undefined;
    case 'goal':
      if (step === 'place') return 'drop';
      return step === 'add' || step === 'move' || step === 'catch_up' ? 'refuse' : undefined;
    case 'ill':
      if (step === 'count') return fact.illness?.ahead ? undefined : 'drop';
      // A past report only matters for the count and for the calibration set, which would measure something else.
      if (!fact.illness?.running) return step === 'add_set' ? 'refuse' : undefined;
      return step === 'place' ? 'drop' : 'refuse';
    case 'off':
    case 'trek':
      if (step === 'place') return 'move';
      if (step === 'count') return 'drop';
      if (step === 'propose' || step === 'do') return undefined;
      // Your own hand goes anywhere, after one question. The app itself never puts anything here.
      return step === 'move' && you ? 'warn' : 'refuse';
    case 'race':
      return step === 'add' || step === 'add_set' ? 'refuse' : undefined;
    case 'taper':
      // What was not done in the taper lapses once the race has been.
      if (step === 'count') return fact.raceDate && fact.raceDate <= today ? 'drop' : undefined;
      // No set close to failure in the week before a race, in the same window as `raceWeekGuard`.
      return step === 'add_set' ? 'refuse' : undefined;
    case 'recovery':
      // Nothing is added or caught up during the whole recovery. On the rest days everything drops except a recovery
      // training and walking. After that nothing hard is allowed, and the week check makes it light.
      if (step === 'add' || step === 'add_set' || step === 'catch_up') return 'refuse';
      if (step === 'count' || step === 'propose' || step === 'do') return undefined;
      if (fact.part === 'rest' ? recoveryRestAllows(t) : !hardInRecovery(t)) return undefined;
      if (step === 'place') return fact.part === 'rest' ? 'drop' : 'replace';
      return step === 'move' && you ? 'warn' : 'refuse';
    case 'ill_light':
      // Easy movement is fine and nothing heavy. What stood there anyway does not count as missed. Proposals and a
      // calibration set wait until you are better.
      if (step === 'count') return fact.illness?.ahead ? undefined : 'drop';
      if (!fact.illness?.running) return step === 'add_set' ? 'refuse' : undefined;
      if (step === 'propose' || step === 'add' || step === 'add_set') return 'refuse';
      if (!heavyOf(t)) return undefined;
      if (step === 'place') return 'drop';
      return step === 'move' && you ? 'warn' : 'refuse';
    case 'ramp':
      if (step === 'propose' || step === 'add' || step === 'add_set') return 'refuse';
      if (step === 'count' || !heavyOf(t) || !fact.heavyFrom || q.date >= fact.heavyFrom) return undefined;
      if (step === 'place') return 'drop';
      if (step === 'do') return undefined;
      return step === 'move' && you ? 'warn' : 'refuse';
    case 'light':
      if (!heavyOf(t)) return undefined;
      if (step === 'place') return 'move';
      if (step === 'move') return you ? 'warn' : 'refuse';
      return step === 'add' || step === 'catch_up' ? 'refuse' : undefined;
    case 'nogym':
      // You train less on purpose in a period without a gym, so nothing is added. The hill run that the period itself
      // places does not go through this step.
      if (step === 'add') return 'refuse';
      if (step === 'add_set') return 'refuse';
      if (!gymOf(t)) return undefined;
      if (step === 'place') return 'replace';
      if (step === 'count') return 'drop';
      if (step === 'move') return you ? 'warn' : 'refuse';
      return step === 'catch_up' ? 'refuse' : undefined;
    case 'strength_off':
      if (!strengthOf(t)) return step === 'add_set' ? 'refuse' : undefined;
      return step === 'place' ? 'drop' : step === 'add' || step === 'catch_up' || step === 'add_set' ? 'refuse' : undefined;
    case 'eased':
      return step === 'add' || step === 'add_set' ? 'refuse' : undefined;
    case 'rest':
      if (step === 'place') return 'move';
      return step === 'move' ? (you ? 'warn' : 'refuse') : undefined;
    case 'fixed':
      return step === 'catch_up' || (step === 'move' && !you) ? 'refuse' : undefined;
    case 'free':
      return undefined;
  }
}

// A row with your lock is never dropped, replaced or moved: it only gets a warning. History alone is stronger.
const yoursHeld = (q: DayQuestion) => q.step === 'place' && !!q.session && (!!q.session.lock || q.session.status === 'moved');

export interface DayRules {
  state: DayState;
  facts(date: string, q?: Pick<DayQuestion, 'session' | 'logged'>): DayFact[];
  may(q: DayQuestion): DayVerdict;
  // True when it is allowed without any question.
  ok(q: DayQuestion): boolean;
  // For callers that need the period itself.
  leaveDay(date: string): LeaveDay | undefined;
  // For the planning run and for picking a day inside a proposal, which use a measure of their own on top of the table:
  // does one of these causes hold on the day? Tomorrow of a running illness (`ahead`) does not count, as with the
  // count.
  holds(date: string, ...causes: DayCause[]): boolean;
  // Ill on this day according to a report, up to the day you reported being better or up to today. Tomorrow never
  // counts.
  ill(date: string): boolean;
  // In the taper of a race that is today or has been: what was not done there lapses.
  taperDone(date: string): boolean;
  // Only when the day has no stricter period, such as a holiday or a trek.
  noGymPeriod(date: string): LeavePeriod | undefined;
}

export function dayRules(state: DayState): DayRules {
  const today = state.today;
  const leave = state.leave?.length ? [...state.leave] : undefined;
  const days = leaveDays(leave);
  const light = lightDays(leave, days);
  const episodes = state.illness?.length ? [...state.illness] : undefined;
  const running = activeIllness(episodes);
  const ramp = recoveryRamp(episodes, today);
  const lastEnd = ramp ? [...(episodes ?? [])].filter((e) => e.endDate).sort((a, b) => b.endDate!.localeCompare(a.endDate!))[0]?.endDate : undefined;
  const races = [...(state.races ?? [])].sort();

  const illFact = (date: string): DayFact | undefined => {
    // A running illness holds today and tomorrow, which is what reporting ill took off the planning. A past day inside
    // a report is ill up to the day you reported being better, or up to today.
    if (running && date >= running.startDate && date <= addDays(today, 1)) return { cause: running.kind === 'above_neck' ? 'ill_light' : 'ill', illness: { kind: running.kind, episode: running, running: true, ...(date > today ? { ahead: true as const } : {}) } };
    const past = (episodes ?? []).find((e) => date >= e.startDate && date <= (e.endDate ?? today));
    if (past) return { cause: past.kind === 'above_neck' ? 'ill_light' : 'ill', illness: { kind: past.kind, episode: past, running: !past.endDate } };
    return undefined;
  };

  const facts = (date: string, q?: Pick<DayQuestion, 'session' | 'logged'>): DayFact[] => {
    const out: DayFact[] = [];
    if (q?.logged || date < today) out.push({ cause: 'history' });
    if (state.goalDay && date >= state.goalDay) out.push({ cause: 'goal' });
    const ill = illFact(date);
    if (ill) out.push(ill);
    const day = days.get(date);
    if (day?.kind === 'off') out.push({ cause: 'off', period: day.period });
    if (day?.kind === 'trek') out.push({ cause: 'trek', period: day.period });
    if (races.includes(date)) out.push({ cause: 'race', raceDate: date });
    else {
      const race = races.find((r) => date < r && daysBetween(date, r) <= RACE_GUARD_DAYS);
      if (race) out.push({ cause: 'taper', raceDate: race });
    }
    const rec = state.recovery?.find((r) => date >= r.from && date <= r.until);
    if (rec) out.push({ cause: 'recovery', until: rec.until, part: date <= addDays(rec.from, RECOVERY_REST_DAYS - 1) ? 'rest' : date <= rec.noHardUntil ? 'calm' : 'back' });
    if (ramp && lastEnd && date >= lastEnd && date <= ramp.until) out.push({ cause: 'ramp', heavyFrom: ramp.heavyFrom, until: ramp.until });
    const lightDay = light.get(date);
    if (lightDay) out.push({ cause: 'light', period: lightDay.period });
    if (day?.kind === 'nogym') out.push({ cause: 'nogym', period: day.period });
    if (state.strengthOff) out.push({ cause: 'strength_off' });
    if (state.eased?.some((r) => date >= r.from && date <= r.until)) out.push({ cause: 'eased' });
    if (state.restDay && isoWeekday(date) === state.restDay) out.push({ cause: 'rest' });
    if (q?.session?.fixed) out.push({ cause: 'fixed' });
    if (day?.kind === 'free') out.push({ cause: 'free', period: day.period });
    return out.sort((a, b) => CAUSE_ORDER.indexOf(a.cause) - CAUSE_ORDER.indexOf(b.cause));
  };

  const may = (q: DayQuestion): DayVerdict => {
    const all = facts(q.date, q);
    const saying = all.filter((f) => rule(f.cause, q, f, today) !== undefined);
    const also = all.map((f) => f.cause);
    const first = saying[0];
    if (!first) return { ok: true, also };
    let outcome = rule(first.cause, q, first, today)!;
    const rest = also.filter((c) => c !== first.cause);
    const more = saying.slice(1).map((f) => ({ cause: f.cause, outcome: rule(f.cause, q, f, today)! }));
    const reason = DAY_CAUSE_TEXT[first.cause].line(q.date);
    if (first.cause !== 'history' && yoursHeld(q) && (outcome === 'drop' || outcome === 'replace' || outcome === 'move')) {
      outcome = 'warn';
      return { ok: false, outcome, cause: first.cause, reason: `${reason} ${YOURS_LINE}`, also: rest, more, yours: true };
    }
    return { ok: false, outcome, cause: first.cause, reason, also: rest, more };
  };

  const binding = (f: DayFact) => !f.illness?.ahead;
  const taperDone = (date: string) => facts(date).some((f) => f.cause === 'taper' && !!f.raceDate && f.raceDate <= today);

  return {
    state,
    facts,
    may,
    ok: (q) => may(q).ok,
    leaveDay: (date) => days.get(date),
    holds: (date, ...causes) => facts(date).some((f) => causes.includes(f.cause) && binding(f)),
    ill: (date) => { const f = illFact(date); return !!f && binding(f); },
    taperDone,
    noGymPeriod: (date) => { const day = days.get(date); return day?.kind === 'nogym' ? day.period : undefined; },
  };
}

/**
 * Whether the planning may use this template. It follows the table for strength that is turned off, for callers
 * that pick templates before there is a day.
 */
export function planKnows(template: TemplateFacts, strengthOff: boolean): boolean {
  if (!strengthOff) return true;
  return rule('strength_off', { date: '', step: 'place', template }, { cause: 'strength_off' }, '') === undefined;
}

/**
 * The recovery after closed goals as state: the cause `recovery`, plus its last part as a calm stretch next to what
 * `eased` already held.
 */
export function recoveryState(recovery: readonly RecoveryRange[] | undefined, eased?: readonly EasedRange[]): Pick<DayState, 'recovery' | 'eased'> {
  if (!recovery?.length) return eased ? { eased } : {};
  const back = recovery.map((r) => ({ from: addDays(r.noHardUntil, 1), until: r.until })).filter((r) => r.from <= r.until);
  return { recovery, eased: [...(eased ?? []), ...back] };
}

/** For a single question, without keeping the state. */
export function mayOn(q: DayQuestion, state: DayState): DayVerdict {
  return dayRules(state).may(q);
}

/**
 * Whether ASCEND may propose something today: the one gate for every proposal. Not while you are ill or building
 * back up.
 */
export function mayPropose(today: string, illness: readonly IllnessEpisode[] | undefined): boolean {
  return dayRules({ today, illness }).ok({ date: today, step: 'propose' });
}
