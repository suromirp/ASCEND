// After a descent your thighs are protected against muscle damage from the next one for a few
// weeks (Maeo et al. 2017, Byrnes et al. 1985). The clock looks at what you really did. After 21
// days without descent it proposes a short stair session; before a trek one known descent 7 to
// 14 days out; within 7 days only a sentence. Never a silent change.

import type { Advice } from '../today/adviceShared';
import type { TrainingGoal } from '../../models/goals';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import type { PlannedSession, SessionLog, SessionTemplate } from '../../models/training';
import type { Program } from '../../models/program';
import type { DailyTimeBudget, TrainingStrategyProfile, Weekday } from '../../models/goalEngineConfig';
import { addDays, daysBetween, formatWeekdayDateNL, isoWeekday, localDateOf, mondayOfWeek, weekDates, weekdayOf } from '../../utils/dates';
import { makeId } from '../../utils/id';
import { goalKindOf } from '../goals/goalLabels';
import { dayRules, mayPropose } from '../week/dayRules';
import { dayTakes } from '../week/openDays';
import { mainGoal, type Ladder } from '../goals/mainGoal';
import { MOUNTAIN_KINDS, hasMountainGoal } from '../forge/muscles/mountainMuscles';
import { isKeyFor, type KeyFocus } from '../planning/keySession';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { logSport, templateSport } from '../history/sports';
import { descentOf } from '../goals/standing';
import { flatChoice } from '../../data/modalities';
import { hasRole, isTestOrRace } from '../planning/templateRoles';
import { countedBudget } from '../week/timeBudget';

// A descent counts from 100 m down; Maeo et al. 2017 found the protection at about 110 m, and
// the "Afdalen vers" meter uses the same 100 m.
const DESCENT_MIN_M = 100;
// Byrnes et al. 1985 found protection still after 6 weeks and gone after 9; three weeks is our
// own safe translation.
const DESCENT_CLOCK_DAYS = 21;
// One known descent 7 to 14 days before departure, nothing new after that.
const TAPER_FAR_DAYS = 14;
const TAPER_NEAR_DAYS = 7;
// How far ahead the clock looks for a free day.
const LOOK_AHEAD_DAYS = 7;
// A test needs fresh legs, so no stair session in the three days before it.
const TEST_CLEAR_DAYS = 3;
// After "Liever niet" or "Begrepen" the clock stays quiet this long from the day of the answer.
// The proposal sentence and id use the same number.
export const DECLINE_QUIET_DAYS = 21;

export const STAIRS_TEMPLATE_ID = 'tpl_stairs_down';
export const DESCENT_CLOCK_RULE = 'DESCENT-CLOCK';
export const DESCENT_TAPER_RULE = 'DESCENT-TAPER';
export const DESCENT_LATE_RULE = 'DESCENT-LATE';

// The setting "Afdaalklok". 'advies' is on with a mountain goal or trek. Anything that is no
// valid choice (old backup, damaged value) reads as the advice.
export type DescentClockMode = 'advies' | 'altijd' | 'uit';
export function resolveDescentClock(value: unknown): DescentClockMode {
  return value === 'altijd' || value === 'uit' ? value : 'advies';
}

export interface DescentTrip {
  // The first day.
  date: string;
  name: string;
}

export interface DescentClockContext {
  // Upcoming treks, earliest first.
  trips: DescentTrip[];
}

const TRAIL_KIND = 'trail';

// A mountain trek you set up: terrain mountain or snow.
const isMountainTrek = (p: LeavePeriod) => p.kind === 'trek' && (p.trek?.terrain === 'mountain' || p.trek?.terrain === 'snow');

// Whether the clock runs and for which treks. Without a mountain goal or trek the advice does
// nothing; 'altijd' runs it anyway (the 21 day rule; without treks there is no taper).
export function descentClockContext(mode: unknown, goals: readonly TrainingGoal[], milestones: Ladder, leave: readonly LeavePeriod[] | undefined, today: string): DescentClockContext | undefined {
  const resolved = resolveDescentClock(mode);
  if (resolved === 'uit') return undefined;
  const main = mainGoal(goals, milestones, 'active');
  const goalTrips = goals
    .filter((g): g is TrainingGoal & { status: 'active'; targetDate: string } => g.status === 'active' && !!g.targetDate && g.targetDate >= today)
    .filter((g) => { const kind = goalKindOf(g); return kind ? MOUNTAIN_KINDS.has(kind) || kind === TRAIL_KIND : g.id === main?.id; })
    .map((g) => ({ date: g.targetDate, name: g.name }));
  const trekTrips = (leave ?? []).filter((p) => isMountainTrek(p) && p.startDate >= today).map((p) => ({ date: p.startDate, name: p.trek?.name || 'je tocht' }));
  const seen = new Set<string>();
  const trips = [...goalTrips, ...trekTrips].sort((a, b) => a.date.localeCompare(b.date)).filter((t) => (seen.has(t.date) ? false : (seen.add(t.date), true)));
  const mountain = hasMountainGoal(goals, milestones) || goals.some((g) => g.status === 'active' && goalKindOf(g) === TRAIL_KIND) || (leave ?? []).some((p) => isMountainTrek(p) && p.endDate >= today);
  if (resolved === 'advies' && !mountain) return undefined;
  // Without a goal or trek nothing happens, also with "Altijd" (the setting is hidden then).
  if (!mountain && !goals.some((g) => g.status === 'active') && !(leave ?? []).some((q) => q.kind === 'trek' && q.endDate >= today)) return undefined;
  return { trips };
}

// 'yes' means at least 100 m down on foot, or a training with the role `descent`. 'unknown'
// means a walk without or with estimated elevation. Cycling, treadmill and stair machine do not
// count: they do no eccentric work on a slope. A run without elevation counts as flat.
export function countsAsDescent(log: SessionLog, templateById: ReadonlyMap<string, SessionTemplate>): 'yes' | 'unknown' | 'no' {
  const template = templateById.get(log.templateId);
  // On the flat the training itself says nothing; what was measured still counts below.
  const flat = !!flatChoice(log.templateId, (log.outdoorData ?? log.cardioData)?.modality);
  if (!flat && hasRole(template ?? { id: log.templateId }, 'descent')) return 'yes';
  const sport = logSport(log);
  if (sport !== 'hiking' && sport !== 'running') return 'no';
  if (descentOf(log) >= DESCENT_MIN_M) return 'yes';
  const data = log.outdoorData ?? log.cardioData;
  // Estimated elevation is no measurement, so ASCEND knows as little as without a number.
  const measured = !data?.estimatedElevation && (data?.elevationLossM !== undefined || data?.elevationGainM !== undefined);
  if (sport === 'hiking' && !measured && data?.environment !== 'treadmill') return 'unknown';
  return 'no';
}

export interface DescentClockState {
  // The day of your last descent (today counts) and how many days ago.
  last?: string;
  days?: number;
  // Without a descent: the day of your first log, from which the clock counts.
  since?: string;
  // Walks without elevation after your last descent, where ASCEND does not know.
  unknown: string[];
}

// The clock on `today`. Logs after today do not count. A started mountain trek counts as descent
// on its last day or today: a multi-day mountain trek without descent does not exist.
export function descentClock(logs: readonly SessionLog[], templates: readonly SessionTemplate[], today: string, leave?: readonly LeavePeriod[]): DescentClockState {
  const byId = new Map(templates.map((t) => [t.id, t]));
  let last: string | undefined;
  let first: string | undefined;
  const maybe: string[] = [];
  for (const log of logs) {
    const date = log.completedDate;
    if (!date || date > today) continue;
    if (!first || date < first) first = date;
    const counts = countsAsDescent(log, byId);
    if (counts === 'yes' && (!last || date > last)) last = date;
    if (counts === 'unknown') maybe.push(date);
  }
  for (const p of leave ?? []) {
    if (!isMountainTrek(p) || p.startDate > today) continue;
    const date = p.endDate < today ? p.endDate : today;
    if (!last || date > last) last = date;
  }
  const unknown = [...new Set(maybe.filter((d) => !last || d > last))].sort();
  return last ? { last, days: daysBetween(last, today), unknown } : { since: first, unknown };
}

export interface DescentAdviceInput {
  today: string;
  logs: readonly SessionLog[];
  plannedSessions: readonly PlannedSession[];
  // The chosen way of training per planned training: a descent training on the flat gives no descent.
  places?: Readonly<Record<string, string>>;
  templates: readonly SessionTemplate[];
  context: DescentClockContext | undefined;
  respondedIds: ReadonlySet<string>;
  leave?: LeavePeriod[];
  illnessEpisodes?: IllnessEpisode[];
  // Your fixed rest day, 1 (Monday) to 7 (Sunday); nothing lands there.
  restDay?: number;
  // Days another proposal of today fills; the stair session stays off and away from them.
  taken?: ReadonlySet<string>;
  // The day of your answer per advice id; the quiet period counts from it.
  answeredOn?: Readonly<Record<string, string>>;
  // The key focus; the stair session does not go on the same day.
  keyFocus?: KeyFocus;
  // For a stair session after an easy training on the same day: your time per day and whether
  // two trainings a day are allowed.
  program?: Program | null;
  dailyTimeBudget?: Partial<Record<Weekday, DailyTimeBudget>>;
  sameDayPairingPreference?: TrainingStrategyProfile['sameDayPairingPreference'];
}

export interface DescentSlot {
  day: string;
  // The easy training the stair session follows; absent on a free day.
  after?: SessionTemplate;
}

// The first day from `from` to `until` with room for a short stair session: a free day first,
// else an easy run or recovery walk followed by it. Not on the rest day, holiday, trek or
// illness; keeping 48 hours from heavy legs, away from hard runs, tests and races, and leaving a
// training free day in the week.
export function findDescentDay(input: DescentAdviceInput, from: string, until: string, opts: { tripGuard: boolean }): DescentSlot | undefined {
  const { today, plannedSessions, logs } = input;
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const stairs = byId.get(STAIRS_TEMPLATE_ID);
  const logged = new Set(logs.map((l) => l.plannedSessionId).filter(Boolean));
  const standing = plannedSessions.filter((s) => s.status !== 'skipped' && s.scheduledDate >= today && !logged.has(s.id));
  const rowsOn = (day: string) => standing.filter((s) => s.scheduledDate === day);
  const templatesOn = (day: string): SessionTemplate[] => [
    ...rowsOn(day).map((s) => byId.get(s.templateId)),
    ...logs.filter((l) => l.completedDate === day).map((l) => byId.get(l.templateId)),
  ].filter((t): t is SessionTemplate => !!t);
  const busy = (day: string) => rowsOn(day).length > 0 || logs.some((l) => l.completedDate === day);
  // A day without training: nothing planned or done except recovery.
  const trains = (day: string) => rowsOn(day).some((s) => byId.get(s.templateId)?.type !== 'recovery') || logs.some((l) => l.completedDate === day && l.type !== 'recovery');
  // The day choice through dayRules: holiday, trek, light around a trek and illness.
  const rules = dayRules({ today, leave: input.leave, illness: input.illnessEpisodes });
  const trips = input.context?.trips ?? [];
  // A recovery walk or easy run: not hard, not leg heavy, no key session, test or race.
  const easy = (t: SessionTemplate) => t.type === 'recovery'
    || (templateSport(t) === 'running' && !isHardRun(t) && !isLegHeavyTemplate(t) && !isTestOrRace(t) && !isKeyFor(t, input.keyFocus));

  const fits = (day: string, addOn = false): boolean => {
    if (!dayTakes(day, stairs) || (input.restDay && isoWeekday(day) === input.restDay)) return false;
    if (rules.holds(day, 'off', 'trek', 'light') || rules.ill(day)) return false;
    const before = templatesOn(addDays(day, -1));
    const after = templatesOn(addDays(day, 1));
    if ([...before, ...after].some((t) => isHardRun(t)) || after.some((t) => isLegHeavyTemplate(t))) return false;
    // Not next to a planned calibration walk: the descent spoils the measurement after and the
    // walk tires the legs before.
    if ([...before, ...after].some((t) => hasRole(t, 'calibration'))) return false;
    // The day after heavy legs only as an add-on behind an easy training, never on a free day:
    // stairs down is moderate and the program puts a run there itself.
    if (!addOn && before.some((t) => isLegHeavyTemplate(t))) return false;
    const ahead = (n: number) => Array.from({ length: n }, (_, i) => templatesOn(addDays(day, i + 1))).flat();
    if (ahead(TEST_CLEAR_DAYS).some((t) => isTestOrRace(t)) || ahead(TAPER_NEAR_DAYS).some((t) => hasRole(t, 'race'))) return false;
    if (opts.tripGuard && trips.some((t) => day <= t.date && daysBetween(day, t.date) < TAPER_NEAR_DAYS)) return false;
    return ![addDays(day, -1), day, addDays(day, 1)].some((d) => input.taken?.has(d));
  };
  const days: string[] = [];
  for (let day = from; day <= until; day = addDays(day, 1)) days.push(day);

  // A free day goes first.
  for (const day of days) {
    if (busy(day) || !fits(day)) continue;
    if (!weekDates(mondayOfWeek(day)).some((d) => d !== day && d >= today && !trains(d))) continue;
    return { day };
  }
  // Otherwise after a recovery walk or easy run on the same day.
  if (!stairs || input.sameDayPairingPreference === 'never') return undefined;
  for (const day of days) {
    const rows = rowsOn(day);
    if (rows.length !== 1 || logs.some((l) => l.completedDate === day) || !fits(day, true)) continue;
    const template = byId.get(rows[0].templateId);
    if (!template || !easy(template)) continue;
    const week = standing.filter((s) => mondayOfWeek(s.scheduledDate) === mondayOfWeek(day));
    // With a time budget it must fit; without one 20 minutes after an easy training is fine.
    if (countedBudget(input.dailyTimeBudget, weekdayOf(day)) && !dayHasRoomFor(day, stairs, week, byId, input.program, input.dailyTimeBudget, input.sameDayPairingPreference, input.today)) continue;
    return { day, after: template };
  }
  return undefined;
}

const capital = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
const daysText = (n: number) => (n === 1 ? '1 dag' : `${n} dagen`);
// ", na je ..." puts the stair session behind the easy training of that day.
const afterText = (slot: DescentSlot) => (slot.after ? `, na je ${slot.after.name.charAt(0).toLowerCase()}${slot.after.name.slice(1)}` : '');

const WHY = 'Na een afdaling zijn je bovenbenen een paar weken beschermd tegen de spierschade van de volgende. Na drie en zes weken was dat in onderzoek nog zo, na negen niet meer. Al vijf minuten bergaf halveerde het krachtverlies na een lange afdaling een week later. Drie weken is een veilige eigen grens. Een afdaling telt vanaf 100 m dalen in een wandeling of loop, of als de training zelf een afdaaltraining is. Het voorstel kiest een vrije dag met 48 uur tot je zware beendagen en niet naast een harde loop. Anders na een herstelwandeling of rustige loop, nooit de dag voor een zware beendag. Zonder Akkoord verandert er niets.';
const WHY_TAPER = 'Eén korte afdaling 7 tot 14 dagen voor vertrek houdt je bovenbenen beschermd voor de eerste dagen van je tocht. In de laatste week doe je niets nieuws: dat geeft spierpijn op de tocht zelf. De meeste valpartijen van bergwandelaars gebeuren bergaf (Faulhaber e.a. 2020). Zonder Akkoord verandert er niets.';

function addProposal(title: string, day: string, template: SessionTemplate, reason: string, rule: string, why: string): PlanChangeProposal {
  const item: PlanChangeItem = {
    action: 'add', newSessionDraft: { templateId: template.id, scheduledDate: day, weekStartDate: mondayOfWeek(day) },
    reason, generatedBy: ['engine/descentClock.ts', rule],
  };
  return {
    id: makeId('planchange'), trigger: 'new_training_data', issue: title, changes: [item], alternatives: [],
    consequences: `${template.name} staat op ${formatWeekdayDateNL(day)}.`, explanation: why, createdAt: new Date().toISOString(),
  };
}

// The descent clock line and proposal. At most one advice: the taper before a trek goes before
// the 21 days.
export function descentAdvice(input: DescentAdviceInput): Advice[] {
  const { today, context } = input;
  if (!context) return [];
  const template = input.templates.find((t) => t.id === STAIRS_TEMPLATE_ID);
  if (!template) return [];
  // Ill or just recovered: recover first. On holiday without training: quiet until you are back.
  if (!mayPropose(today, input.illnessEpisodes)) return [];
  if (dayRules({ today, leave: input.leave }).holds(today, 'off')) return [];

  const clock = descentClock(input.logs, input.templates, today, input.leave);
  const byId = new Map(input.templates.map((t) => [t.id, t]));
  const logged = new Set(input.logs.map((l) => l.plannedSessionId).filter(Boolean));
  // A descent training already planned needs no proposal.
  const plannedDescent = (from: string, until: string) => input.plannedSessions.some((s) => {
    const t = byId.get(s.templateId);
    return s.status !== 'skipped' && !logged.has(s.id) && s.scheduledDate >= from && s.scheduledDate <= until && !!t && hasRole(t, 'descent') && !flatChoice(t.id, input.places?.[s.id]);
  });
  const minutes = template.durationVariants.full;
  const lastText = clock.last ? `Je laatste afdaling was ${formatWeekdayDateNL(clock.last)}.` : 'Nog geen afdaling in je logs.';
  // Be honest about what ASCEND does not know: a walk without elevation may have had a descent.
  const doubt = clock.unknown.length > 0
    ? ` Je wandeling van ${formatWeekdayDateNL(clock.unknown.at(-1)!)} heeft geen hoogtemeters, dus of je daar afdaalde is niet bekend.`
    : '';

  const trip = context.trips.find((t) => t.date > today && daysBetween(today, t.date) <= TAPER_FAR_DAYS);
  if (trip) {
    const farDay = addDays(trip.date, -TAPER_FAR_DAYS);
    const nearDay = addDays(trip.date, -TAPER_NEAR_DAYS);
    const freshEnough = !!clock.last && clock.last >= farDay;
    if (freshEnough) return [];
    const toGo = daysBetween(today, trip.date);
    // Too late only after day -7: on day -7 itself the known descent is still allowed. If one is
    // planned today the clock stays quiet.
    if (toGo < TAPER_NEAR_DAYS) {
      // No proposal, only a sentence: no new stimulus in the last week.
      const id = `descent-late:${trip.date}`;
      if (input.respondedIds.has(id) || plannedDescent(today, today)) return [];
      const title = 'Te laat voor een afdaalprikkel';
      const lead = `${capital(trip.name)} begint over ${daysText(toGo)}. Een nieuwe afdaalprikkel geeft nu spierpijn op de tocht zelf.`;
      const effect = `${lead} ${lastText}${doubt} Begin je eerste afdaling rustig: kleine passen, knieën licht gebogen, stokken als je ze hebt.`;
      return [{ id, trigger: 'plan_update', ruleId: DESCENT_LATE_RULE, title, effect, lead, brief: `${capital(trip.name)} over ${daysText(toGo)}, geen verse afdaling`, why: WHY_TAPER, priority: 2 }];
    }
    const id = `descent-taper:${trip.date}`;
    if (input.respondedIds.has(id) || plannedDescent(today, nearDay)) return [];
    const from = addDays(today, 1) > farDay ? addDays(today, 1) : farDay;
    const slot = from <= nearDay ? findDescentDay(input, from, nearDay, { tripGuard: false }) : undefined;
    const title = `Nog één bekende afdaling voor ${trip.name}`;
    const fact = `${capital(trip.name)} begint over ${daysText(toGo)}. ${lastText}${doubt}`;
    if (!slot) {
      // Today is day -7: tomorrow is too late, so no proposal, only what you can still do today.
      const lastDay = from > nearDay;
      const lead = lastDay ? `${fact} Vandaag is de laatste dag voor een bekende afdaling.` : `${fact} Tot en met ${formatWeekdayDateNL(nearDay)} is er geen dag die past.`;
      const effect = `${lead} Neem ${lastDay ? 'vandaag' : 'voor die dag'} in een wandeling of loop een trap of helling mee naar beneden die je kent. Daarna niets nieuws meer voor je benen.`;
      return [{ id, trigger: 'plan_update', ruleId: DESCENT_TAPER_RULE, title, effect, lead, brief: `Nog één afdaling voor ${trip.name}`, why: WHY_TAPER, priority: 2 }];
    }
    const when = `${formatWeekdayDateNL(slot.day)}${afterText(slot)}`;
    const lead = `${fact} Doe op ${when}${slot.after ? ',' : ''} nog één afdaling die je kent.`;
    const effect = `Met Akkoord staat ${template.name} (${minutes} minuten) op ${when}. Kies een trap of helling die je kent, en doe daarna niets nieuws meer voor je benen. Met Liever niet blijft je week zoals hij is en krijg je er voor deze tocht geen vraag meer over.`;
    const proposal = addProposal(title, slot.day, template, 'Eén bekende afdaling voor je tocht, zodat je benen beschermd zijn.', DESCENT_TAPER_RULE, WHY_TAPER);
    return [{ id, trigger: 'plan_update', ruleId: DESCENT_TAPER_RULE, title, effect, lead, brief: `Nog één afdaling voor ${trip.name}`, why: WHY_TAPER, priority: 2, proposal }];
  }

  // Without a descent the clock counts from your first log; without logs ASCEND says nothing.
  const start = clock.last ?? clock.since;
  if (!start) return [];
  const days = daysBetween(start, today);
  if (days < DESCENT_CLOCK_DAYS) return [];
  // Your answer keeps the clock quiet for three weeks from that day. After that the advice gets
  // a new id carrying the day it may return.
  const base = `descent:${start}`;
  const mine = (key: string) => key === base || key.startsWith(`${base}:`);
  const answered = Object.entries(input.answeredOn ?? {}).filter(([key]) => mine(key)).map(([, date]) => date).sort().at(-1);
  if (answered && daysBetween(answered, today) < DECLINE_QUIET_DAYS) return [];
  // An answer without a day: quiet, because when the three weeks end is unknown.
  if (!answered && [...input.respondedIds].some(mine)) return [];
  const id = answered ? `${base}:${addDays(answered, DECLINE_QUIET_DAYS)}` : base;
  if (input.respondedIds.has(id)) return [];
  const until = addDays(today, LOOK_AHEAD_DAYS);
  if (plannedDescent(today, until)) return [];
  const title = clock.last ? `Al ${days} dagen geen afdaling` : 'Nog geen afdaling in je logs';
  const brief = clock.last ? `${days} dagen geen afdaling` : 'Nog geen afdaling gelogd';
  const fact = clock.last ? `${lastText}${doubt}` : `Geen afdaling in je logs in ${days} dagen.${doubt}`;
  const again = formatWeekdayDateNL(addDays(today, DECLINE_QUIET_DAYS));
  const slot = findDescentDay(input, addDays(today, 1), until, { tripGuard: true });
  if (!slot) {
    const lead = `${fact} De komende week is er geen dag die past.`;
    const effect = `${lead} Neem in je volgende wandeling of loop een trap of helling mee naar beneden: tien minuten rustig dalen is genoeg. Na Begrepen komt de vraag op zijn vroegst op ${again} terug.`;
    return [{ id, trigger: 'plan_update', ruleId: DESCENT_CLOCK_RULE, title, effect, lead, brief, why: WHY, priority: 2 }];
  }
  const when = `${formatWeekdayDateNL(slot.day)}${afterText(slot)}`;
  const lead = `${fact} Een korte trapsessie op ${when}${slot.after ? ',' : ''} houdt je benen beschermd.`;
  const effect = `Met Akkoord staat ${template.name} (${minutes} minuten) op ${when}${slot.after ? '' : ', een vrije dag'}. Met Liever niet blijft je week zoals hij is en komt de vraag op zijn vroegst op ${again} terug.`;
  const proposal = addProposal(title, slot.day, template, 'Een korte afdaalprikkel: je laatste afdaling is drie weken of langer geleden.', DESCENT_CLOCK_RULE, WHY);
  return [{ id, trigger: 'plan_update', ruleId: DESCENT_CLOCK_RULE, title, effect, lead, brief, why: WHY, priority: 2, proposal }];
}

/**
 * The day of each answer, for `answeredOn`. An answer without a timestamp (old or imported
 * backup) is skipped; that id stays quiet until you log a descent again.
 */
export function answeredDays(responses: Readonly<Record<string, { at?: unknown } | null | undefined>>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [id, r] of Object.entries(responses ?? {})) {
    if (r && typeof r.at === 'string' && r.at) out[id] = localDateOf(r.at);
  }
  return out;
}

// The short note in the Week row when the stair session sits on a day with only an easy run or
// recovery walk. An instruction, not a claim about row order (dayOrder.ts). Display only.
export function descentRowNotes(sessions: readonly PlannedSession[], templates: readonly SessionTemplate[]): Map<string, string> {
  const byId = new Map(templates.map((t) => [t.id, t]));
  const live = sessions.filter((s) => s.status !== 'skipped');
  const out = new Map<string, string>();
  for (const s of live) {
    if (s.templateId !== STAIRS_TEMPLATE_ID) continue;
    const others = live.filter((o) => o.id !== s.id && o.scheduledDate === s.scheduledDate).map((o) => byId.get(o.templateId)).filter((x): x is SessionTemplate => !!x);
    const t = others.length === 1 ? others[0] : undefined;
    const easy = !!t && (t.type === 'recovery' || (templateSport(t) === 'running' && !isHardRun(t) && !isLegHeavyTemplate(t) && !isTestOrRace(t)));
    if (t && easy) out.set(s.id, `doe je na je ${t.name.charAt(0).toLowerCase()}${t.name.slice(1)}`);
  }
  return out;
}
