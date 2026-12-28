// TEST-RETRY lives here because it runs computeAdvice again on the end state of its own proposal; in a file of its
// own that would be an import cycle.

import { withoutGymOnNoGym } from '../forge/exercises/noGymGuard';
import { FATIGUE_THRESHOLDS } from '../body/legFatigue';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import type { PlanChangeItem, PlanChangeProposal } from '../../models/planChange';
import { dayRules, mayPropose } from '../week/dayRules';
import { findHeavyConflicts, freshnessAt, respectsHeavySpacing, isLegHeavyTemplate, testRestHours } from '../planning/scheduler';
import { dayHasRoomFor } from '../planning/scheduleProposals';
import { LEG_EASE_INDEX, legEaseCardSession } from '../body/legDayEase';
import { addDays, daysBetween, formatShortDayNL, mondayOfWeek, weekdayLongNL, formatWeekdayDateNL } from '../../utils/dates';
import { countedTests, type TestResult } from '../running/racePrediction';
import { manyStops } from '../running/bestEffort';
import { hasRole, idIsTestOrRace } from '../planning/templateRoles';
import { isRestTemplate, templateSport } from '../history/sports';
import { freeDaysOfWeek, lockLevel, validateWeeks, type CheckInput, type Finding } from '../week/weekValidator';
import { CONCERN_RULES, weekConcerns } from '../week/weekConcerns';
import { planWeekFix } from '../week/weekFixProposal';
import { ownTurnBeside } from '../week/twiceInWeek';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { weatherAdvice } from '../weather/weatherSwap';
import { restBackAdvice } from '../week/restDayBack';
import { type AdviceInputs, type Advice, MAX_OPTIONS, proposal, leavesNextHardFresh, catchUpMinutes, recoveryWeekGuard } from './adviceShared';
import { raceDatesOf } from '../goals/raceWindow';
import { testDueAdvice } from './adviceTestDue';
import { TEST_RUN_ID, testRunAdvice } from './adviceTestRun';
import { missedAdvice, skippedKeyAdvice, restSwapAdvice, restPullAdvice, extraSessionAdvice } from './adviceWeek';
import { tooHardAdvice, injuryAdvice, strengthAdvice, spacingAdvice } from './adviceLoad';
import { painNoteIdOf, painProposalId, painSpotAdvice } from '../body/painProposal';
import { restWeekSkipAdvice, repeatWeekAdvice, reentryAdvice, tentPackAdvice, targetTimeAdvice } from './adviceBlock';
import { morningAdvice } from '../body/adviceMorning';
import { descentAdvice } from '../route/descentClock';
import { calibrationAdvice } from '../route/calibrationTrek';
import { fullWeekAdvice, fullWeekOpen, resolveFullWeekAsk, type FullWeekAdviceInput } from '../week/fullWeek';
import { isFloorWeek } from '../week/floorWeeks';
import { sleepAdvice } from './adviceSleep';
import { oneVoicePerLog } from './oneVoice';
import { inDutch } from '../../text/language';
import { PROPOSAL_LINE } from '../../data/proposalLine';

// Rule TEST-RETRY. Trigger: the last test run had too much standing still or waits as doubtful, and no other test is
// near. Effect: the first hard run that falls far enough after that test becomes a 5 km test on the same day. What
// stands in the way moves in the same proposal, the smallest change first; what the user locked never moves without
// being named. The id carries the date of the test, so a no is not asked again for the same test.
const RETRY_WINDOW_DAYS = 21;
const RETRY_AHEAD_DAYS = 10;
const RETRY_MIN_GAP_DAYS = 3;

const stoppedTime = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec) % 60).padStart(2, '0')}`;

function testRetryAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, usedIds: Set<string>, testRoom: Advice[]): Advice[] {
  if (inputs.newTestOnStops === false) return [];
  // TEST-MAKE-ROOM already speaks about a test: one voice for the same test.
  if (testRoom.length > 0) return [];
  if (!mayPropose(inputs.asOf, inputs.illnessEpisodes)) return [];
  // No new attempt in the recovery week after a race.
  if (recoveryWeekGuard(inputs)) return [];
  const test = templateById.get(TEST_RUN_ID);
  if (!test) return [];
  const today = inputs.asOf;
  const counted = countedTests(inputs.logs, { judgments: inputs.testJudgments, ask: inputs.askDoubtTest, templates: inputs.templates });
  const last = [...counted.tests, ...counted.waiting, ...counted.ignored].sort((a, b) => a.date.localeCompare(b.date)).at(-1);
  if (!last || counted.ignored.includes(last) || daysBetween(last.date, today) > RETRY_WINDOW_DAYS || daysBetween(last.date, today) < 0) return [];
  const stops = last.basis === 'effort' && manyStops(last);
  const doubt = counted.waiting.includes(last);
  if (!stops && !doubt) return [];

  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const open = (s: PlannedSession) => s.status !== 'skipped' && !loggedIds.has(s.id);
  // The two weeks before a race are the taper.
  if (inputs.plannedSessions.some((s) => open(s) && s.scheduledDate >= today && daysBetween(today, s.scheduledDate) <= 14 && idIsTestOrRace(s.templateId, templateById))) return [];

  const afterTest = addDays(last.date, RETRY_MIN_GAP_DAYS);
  const earliest = afterTest > addDays(today, 1) ? afterTest : addDays(today, 1);
  const latest = addDays(today, RETRY_AHEAD_DAYS);
  const levelOf = (s: PlannedSession) => lockLevel(s, loggedIds, today);
  const rules = dayRules({ today, leave: inputs.leave, illness: inputs.illnessEpisodes });
  // The first question was answered. It comes once more only when its retry did not happen.
  if (inputs.respondedIds.has(`retest:${last.date}`)) return retryAgainAdvice(inputs, templateById, usedIds, last, stops, (d) => rules.holds(d, 'off', 'trek', 'light'));
  const ctx: RetryContext = {
    usedIds,
    easeId: legEaseCardSession({ mode: inputs.legEase, today, plannedSessions: inputs.plannedSessions, templates: inputs.templates, logs: inputs.logs, injuries: inputs.injuries, checkIns: inputs.checkIns })?.id,
    blocked: (d, heavy) => rules.holds(d, 'off', 'trek') || (heavy && rules.holds(d, 'light')),
    ill: (d) => rules.ill(d),
  };
  const hardRuns = inputs.plannedSessions
    .filter((s) => {
      const t = templateById.get(s.templateId);
      return !!t && hasRole(t, 'hard_run') && open(s) && levelOf(s) === 3 && s.scheduledDate >= earliest && s.scheduledDate <= latest && !ctx.ill(s.scheduledDate) && !ctx.blocked(s.scheduledDate, true);
    })
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate) || a.id.localeCompare(b.id));

  const plans = hardRuns.flatMap((s) => retryPlansFor(s, inputs, templateById, test, levelOf, ctx));
  // The smallest change wins; with equal cost the earlier day.
  const ranked = plans.sort((a, b) => a.cost - b.cost || a.found.scheduledDate.localeCompare(b.found.scheduledDate)).slice(0, MAX_OPTIONS);
  if (ranked.length === 0) return [];

  const was = stops
    ? `Je testloop van ${formatWeekdayDateNL(last.date)} had ${(last.stoppedSec ?? 0) > 60 ? `${stoppedTime(last.stoppedSec ?? 0)} stilstand` : `${last.stops} keer stilstand`}, dus hij is iets te gunstig.`
    : last.doubt === 'fast'
    ? `Je testloop van ${formatWeekdayDateNL(last.date)} was onwaarschijnlijk snel voor je gewone lopen en wacht nog op je antwoord, dus hij telt nog niet mee.`
    : last.doubt === 'runs'
    ? `Je testloop van ${formatWeekdayDateNL(last.date)} was niet sneller dan je gewone lopen en wacht nog op je antwoord, dus hij telt nog niet mee.`
    : `Je testloop van ${formatWeekdayDateNL(last.date)} was duidelijk trager dan je vorige en wacht nog op je antwoord, dus hij telt nog niet mee.`;
  const longDay = weekdayLongNL(last.date);
  const dayName = `${longDay.charAt(0).toUpperCase()}${longDay.slice(1)}`;
  const shortDay = formatShortDayNL(last.date);
  const dayLabel = `${shortDay.charAt(0).toUpperCase()}${shortDay.slice(1)}`;
  const brief = stops
    ? `${dayLabel}: ${(last.stoppedSec ?? 0) > 60 ? stoppedTime(last.stoppedSec ?? 0) : `${last.stops} keer`} stilgestaan`
    : `${dayName} ${last.doubt === 'fast' ? 'onwaarschijnlijk snel' : last.doubt === 'runs' ? 'niet sneller dan je gewone lopen' : 'trager dan je vorige'}, wacht op je antwoord`;
  const tip = stops ? 'Kies een route zonder stoplichten en zet auto-pauze uit.' : last.doubt === 'fast' ? 'Controleer de afstand en de tijd in je log.' : 'Zorg dat je die dag uitgerust aan de start staat.';
  const why = `De testloop is het meetpunt voor je tempo's en voorspelde tijd. Veel stilstaan of een dag die niet klopte geeft een tempo dat niet helemaal van jou is. Eén nieuwe poging op de plek van je eerstvolgende harde loop kost geen extra belasting. Een zware beendag of lange duurloop die in de weg staat, schuift in hetzelfde voorstel mee of vervalt. Wat jij vastzette verandert alleen met jouw Akkoord. ${PROPOSAL_LINE}`;
  const nameOf = (x: PlannedSession) => templateById.get(x.templateId)?.name ?? 'Training';
  const isStrength = (x: PlannedSession) => templateById.get(x.templateId)?.type === 'strength';
  // A session the user locked is named as theirs, one that an earlier proposal moved is described as such.
  const whose = (x: PlannedSession) => (levelOf(x) !== 1 ? '' : x.lock?.by === 'proposal' ? ', die al eerder verschoof,' : ', die je zelf vastzette,');
  const build = (plan: RetryPlan) => {
    const when = formatWeekdayDateNL(plan.found.scheduledDate);
    const title = `Nieuwe testpoging op ${when}`;
    const lower = (x: string) => `${x.charAt(0).toLowerCase()}${x.slice(1)}`;
    const short = (m: { minutes?: number }) => (m.minutes ? `, korter (${m.minutes} minuten)` : '');
    const lines = [
      ...plan.moves.map((m) => m.rest
        ? `${nameOf(m.session)} van ${formatWeekdayDateNL(m.session.scheduledDate)} doe je op ${formatWeekdayDateNL(m.to)} in plaats van je rustdag${short(m)}. De ${lower(nameOf(m.rest))} van die dag vervalt.`
        : `${nameOf(m.session)} van ${formatWeekdayDateNL(m.session.scheduledDate)}${whose(m.session)} gaat naar ${formatWeekdayDateNL(m.to)}${isStrength(m.session) ? ', na de test' : ''}${short(m)}.`),
      ...plan.moves.filter((m) => m.lightDrop).map((m) => `${nameOf(m.lightDrop!)} van ${formatWeekdayDateNL(m.lightDrop!.scheduledDate)} vervalt: dat wordt je rustdag.`),
      ...plan.dropped.map((l) => plan.longKept.has(l.id)
        ? `${nameOf(l)} van ${formatWeekdayDateNL(l.scheduledDate)} vervalt. Je houdt de ${lower(nameOf(plan.longKept.get(l.id)!))} van ${formatWeekdayDateNL(plan.longKept.get(l.id)!.scheduledDate)} in die week.`
        : plan.restLoss.includes(l.id)
        ? `${nameOf(l)} van ${formatWeekdayDateNL(l.scheduledDate)} vervalt deze keer: zo houd je die week een rustdag.`
        : `${nameOf(l)} van ${formatWeekdayDateNL(l.scheduledDate)}${whose(l)} laat je ${mondayOfWeek(l.scheduledDate) === mondayOfWeek(today) ? 'deze' : 'die'} week gaan, zodat je benen ${weekdayLongNL(plan.found.scheduledDate).toLowerCase()} fris zijn.`),
    ];
    const extra = lines.length > 0 ? ` ${lines.join(' ')}` : '';
    const effect = `${was} Met Akkoord wordt ${nameOf(plan.found)} op ${when} een testloop van 5 km.${extra} ${tip} Met Liever niet blijft alles staan en krijg je er voor deze test geen vraag meer over.`;
    const by = ['engine/adviceEngine.ts', 'TEST-RETRY'];
    const items: PlanChangeItem[] = [
      ...plan.moves.flatMap((m): PlanChangeItem[] => [
        { plannedSessionId: m.session.id, action: 'move', fromDate: m.session.scheduledDate, toDate: m.to, plannedMinutes: m.minutes, reason: isStrength(m.session) ? 'Na de testpoging, zodat je benen fris zijn voor de testloop.' : 'De dag na een testloop blijft rustig.', generatedBy: by },
        ...(m.rest ? [{ plannedSessionId: m.rest.id, action: 'remove' as const, reason: 'Rustdag niet nodig: de dag ervoor staat dan geen training meer.', generatedBy: by }] : []),
        ...(m.lightDrop ? [{ plannedSessionId: m.lightDrop.id, action: 'remove' as const, reason: 'Zodat die week een rustdag houdt.', generatedBy: by }] : []),
      ]),
      ...plan.dropped.map((d): PlanChangeItem => ({ plannedSessionId: d.id, action: 'remove', reason: plan.longKept.has(d.id) ? 'Die week heeft al een eigen lange duurloop.' : plan.restLoss.includes(d.id) ? 'Zodat die week een rustdag houdt.' : 'Zodat je benen fris zijn voor de testloop.', generatedBy: by })),
      {
        plannedSessionId: plan.found.id, action: 'move', fromDate: plan.found.scheduledDate, toDate: plan.found.scheduledDate, templateId: TEST_RUN_ID, plannedMinutes: test.durationVariants.full,
        reason: stops ? 'Nieuwe testpoging: de vorige had veel stilstand.' : 'Nieuwe testpoging: de vorige telde nog niet.', generatedBy: by,
      },
    ];
    const label = `Testloop ${when}${plan.moves.length + plan.dropped.length > 0 ? `, ${[...plan.moves.map((m) => `${nameOf(m.session)} naar ${formatWeekdayDateNL(m.to)}`), ...plan.moves.filter((m) => m.lightDrop).map((m) => `${nameOf(m.lightDrop!)} vervalt`), ...plan.dropped.map((d) => `${nameOf(d)} vervalt`)].join(', ')}` : ''}`;
    return { title, effect, label, proposal: proposal(title, items, `${nameOf(plan.found)} op ${when} wordt een testloop van 5 km.${extra}`, why) };
  };
  const built = ranked.map(build);
  const [first] = built;
  return [{
    id: `retest:${last.date}`, trigger: 'plan_update', ruleId: 'TEST-RETRY', title: first.title, effect: first.effect, lead: was, brief, tip, why, priority: 2, relatedLogId: last.logId,
    proposal: first.proposal,
    options: built.length > 1 ? built.map((b) => ({ label: b.label, effect: b.effect, proposal: b.proposal })) : undefined,
  }];
}

// A skipped or missed retry is not a retry that was done, so it gets one new day through the search of a missed test,
// away from vacations, treks, light days and illness. Nothing the user locked moves or goes for it. After a no it
// stays silent until a new test is logged, because the id carries the date of the test.
function retryAgainAdvice(inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, usedIds: Set<string>, last: TestResult, stops: boolean, blocked: (date: string) => boolean): Advice[] {
  const today = inputs.asOf;
  const id = `retest:${last.date}:opnieuw`;
  if (inputs.respondedIds.has(id) || !inputs.retryRows || inputs.retryRows.size === 0) return [];
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const raceRules = dayRules({ today, races: raceDatesOf(inputs.plannedSessions, templateById) });
  const row = inputs.plannedSessions
    .filter((s) => inputs.retryRows!.has(s.id) && s.templateId === TEST_RUN_ID && s.scheduledDate > last.date && !loggedIds.has(s.id) && (s.status === 'skipped' || s.scheduledDate < today)
      // A retry in the taper of a race lapses.
      && !raceRules.taperDone(s.scheduledDate))
    .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate))[0];
  if (!row) return [];
  const when = formatWeekdayDateNL(row.scheduledDate);
  const shortDay = formatShortDayNL(row.scheduledDate);
  const was = stops
    ? `Je testloop van ${formatWeekdayDateNL(last.date)} had ${(last.stoppedSec ?? 0) > 60 ? `${stoppedTime(last.stoppedSec ?? 0)} stilstand` : `${last.stops} keer stilstand`}, dus hij is iets te gunstig.`
    : last.doubt === 'fast'
    ? `Je testloop van ${formatWeekdayDateNL(last.date)} was onwaarschijnlijk snel voor je gewone lopen en wacht nog op je antwoord, dus hij telt nog niet mee.`
    : last.doubt === 'runs'
    ? `Je testloop van ${formatWeekdayDateNL(last.date)} was niet sneller dan je gewone lopen en wacht nog op je antwoord, dus hij telt nog niet mee.`
    : `Je testloop van ${formatWeekdayDateNL(last.date)} was duidelijk trager dan je vorige en wacht nog op je antwoord, dus hij telt nog niet mee.`;
  const lead = `${was} De herkansing van ${when} ging niet door.`;
  const tip = stops ? 'Kies een route zonder stoplichten en zet auto-pauze uit.' : last.doubt === 'fast' ? 'Controleer de afstand en de tijd in je log.' : 'Zorg dat je die dag uitgerust aan de start staat.';
  const why = `De testloop is het meetpunt voor je tempo's en je voorspelde tijd. Een herkansing die niet doorging is geen herkansing die gedaan is, daarom nog één keer de vraag. De nieuwe dag heeft frisse benen: minstens ${testRestHours()} uur na een zware loop- of beendag, buiten je vakanties en tochten. Wat jij zelf vastzette, blijft staan. ${PROPOSAL_LINE}`;
  const yours = (s: PlannedSession) => lockLevel(s, loggedIds, today) === 1;
  const easeId = legEaseCardSession({ mode: inputs.legEase, today, plannedSessions: inputs.plannedSessions, templates: inputs.templates, logs: inputs.logs, injuries: inputs.injuries, checkIns: inputs.checkIns })?.id;
  const taken = (s: PlannedSession) => usedIds.has(s.id) || s.id === easeId;
  // Only options whose end state gives no new concern about the sessions they touch.
  const found = testRunAdvice(inputs, templateById, usedIds, undefined, { row, id, title: `Je herkansing van ${when} ging niet door`, why, blocked, yours, taken })
    .filter((a) => a.proposal)
    .flatMap((a): Advice[] => {
      const ways = (a.options ?? [{ label: '', effect: a.effect, proposal: a.proposal! }]).filter((o) => !newConcernsOfItems(o.proposal.changes, inputs));
      if (ways.length === 0) return [];
      return [{ ...a, effect: ways[0].effect, proposal: ways[0].proposal, options: ways.length > 1 ? ways : undefined }];
    });
  const wrap = (effect: string) => `${lead} ${effect.replace(/^Doe hem /, 'Doe de nieuwe test ')} ${tip} Met Liever niet blijft alles staan en krijg je er geen vraag meer over, tot je een nieuwe test logt.`;
  return found.map((a) => ({
    ...a, lead, tip, priority: 2, relatedLogId: last.logId,
    brief: `${shortDay.charAt(0).toUpperCase()}${shortDay.slice(1)}: herkansing ging niet door`,
    effect: wrap(a.effect),
    options: a.options?.map((o) => ({ ...o, effect: wrap(o.effect) })),
  }));
}

// Read from the stored proposals; one that was undone does not count.
export function retryTestRows(log: readonly PlanChangeProposal[]): Set<string> {
  const reverted = new Set(log.map((p) => p.revertsProposalId).filter((x): x is string => !!x));
  const out = new Set<string>();
  for (const p of log) {
    if (p.resolution !== 'accepted' || reverted.has(p.id)) continue;
    for (const c of p.changes) if (c.plannedSessionId && c.templateId === TEST_RUN_ID && c.generatedBy?.includes('TEST-RETRY')) out.add(c.plannedSessionId);
  }
  return out;
}

// What has to give way to make a hard run the new test, and what that costs.
interface RetryPlan {
  found: PlannedSession;
  cost: number;
  // `lightDrop`: the lightest training of that week, let go so that the week keeps a rest day.
  moves: { session: PlannedSession; to: string; minutes?: number; rest?: PlannedSession; lightDrop?: PlannedSession }[];
  // Heavy leg strength that goes when it cannot move to after the test, and long runs the other fields explain.
  dropped: PlannedSession[];
  // Ids in `dropped` that go because moving them would cost the week its last rest day.
  restLoss: string[];
  // A long run in `dropped` goes when the week it would move to has a long run of its own. Dropped id to the long run
  // that stays.
  longKept: Map<string, PlannedSession>;
}

interface RetryContext {
  usedIds: Set<string>;
  easeId?: string;
  // A vacation or trek day, or a light day around a trek. `heavy`: the session is hard, heavy for the legs or long.
  blocked: (date: string, heavy: boolean) => boolean;
  ill: (date: string) => boolean;
}

// The test replaces `found` on its own day, and what the spacing rules find in the way moves in the same proposal. A
// logged session or a race never moves. A leg day the user locked may move by name, with letting it go as the second
// option; anything else the user locked rules this day out. The end state is judged against
// FATIGUE_THRESHOLDS.test.fresh, the same line as the week check and TEST-MAKE-ROOM, so that the proposal and the
// rules never contradict. Letting go weighs more than moving, and what the user locked weighs more than what the
// system planned.
function retryPlansFor(found: PlannedSession, inputs: AdviceInputs, templateById: Map<string, SessionTemplate>, test: SessionTemplate, levelOf: (s: PlannedSession) => number, ctx: RetryContext): RetryPlan[] {
  const today = inputs.asOf;
  const date = found.scheduledDate;
  const loggedIds = new Set(inputs.logs.map((l) => l.plannedSessionId));
  const base = inputs.plannedSessions.filter((o) => o.id !== found.id && o.status !== 'skipped' && (o.scheduledDate >= today || loggedIds.has(o.id)));
  const testAt: PlannedSession = { ...found, templateId: TEST_RUN_ID, status: 'planned' };
  const isHeavyFor = (t: SessionTemplate) => t.type !== 'recovery' && !(t.type === 'strength' && !isLegHeavyTemplate(t));
  const legStrength = (t: SessionTemplate) => t.type === 'strength' && isLegHeavyTemplate(t);
  const stuck: PlannedSession[] = [];
  const toMove: PlannedSession[] = [];
  for (const b of findHeavyConflicts(found.id, test, date, base, templateById, inputs.logs)) {
    const t = templateById.get(b.templateId);
    if (!t) return [];
    const level = levelOf(b);
    if (level === 3) toMove.push(b);
    else if (level === 1 && legStrength(t) && b.scheduledDate < date) stuck.push(b);
    else return [];
  }
  // Leg strength last, so that a day the runs free up counts.
  toMove.sort((a, b) => Number(legStrength(templateById.get(a.templateId)!)) - Number(legStrength(templateById.get(b.templateId)!)));
  const restDates = new Set(base.filter((o) => isRestTemplate(templateById.get(o.templateId)) && !loggedIds.has(o.id)).map((o) => o.scheduledDate));
  const limit = FATIGUE_THRESHOLDS.test.fresh;

  // `ban`: session@day pairs for which the end-state check found a new concern; the search then takes another day.
  const attempt = (lockedMode: 'move' | 'remove', ban: Set<string>): RetryPlan | undefined => {
    let state: PlannedSession[] = [...base, testAt];
    const moves: RetryPlan['moves'] = [];
    const dropped: PlannedSession[] = [];
    const restLoss = new Set<string>();
    const longKept = new Map<string, PlannedSession>();
    let restBlocked = false;
    // The long run (same sport) of the week that a long run would move to.
    let longTwin: PlannedSession | undefined;
    const ownLongOf = (s: PlannedSession, t: SessionTemplate, d: string, others: PlannedSession[]) => {
      if (!hasRole(t, 'long')) return undefined;
      const sport = templateSport(t);
      return others.find((o) => {
        const ot = templateById.get(o.templateId);
        return o.id !== s.id && o.id !== found.id && o.status !== 'skipped' && mondayOfWeek(o.scheduledDate) === mondayOfWeek(d) && !!ot && hasRole(ot, 'long') && templateSport(ot) === sport;
      });
    };
    const weekOf = (d: string, without: string) => state.filter((o) => o.id !== without && mondayOfWeek(o.scheduledDate) === mondayOfWeek(d));
    const drop = (s: PlannedSession) => { dropped.push(s); state = state.filter((o) => o.id !== s.id); };
    // A rest day is a day without training; a recovery walk counts as rest, the same as in the REST-DAY rule and the
    // rest day swap. A move may take the last rest day of a week only when the same proposal lets the lightest
    // training of that week go.
    const hasRest = (list: PlannedSession[], anyDay: string) => freeDaysOfWeek(anyDay, list, inputs.logs, templateById).length > 0;
    const lightestToDrop = (list: PlannedSession[], anyDay: string, except: string[]): PlannedSession | undefined => {
      const rank = (o: PlannedSession) => {
        const t = templateById.get(o.templateId);
        if (!t || t.type === 'recovery' || levelOf(o) !== 3 || o.scheduledDate <= today || loggedIds.has(o.id)) return undefined;
        if (except.includes(o.id) || ctx.usedIds.has(o.id) || o.id === ctx.easeId) return undefined;
        if (hasRole(t, 'long') || hasRole(t, 'key') || hasRole(t, 'hard_run') || hasRole(t, 'hard_load') || hasRole(t, 'ask_legs') || hasRole(t, 'test') || hasRole(t, 'race') || isLegHeavyTemplate(t)) return undefined;
        // Only a training that stands alone on its day gives that day back as a rest day.
        if (list.some((x) => x.id !== o.id && x.scheduledDate === o.scheduledDate && templateById.get(x.templateId)?.type !== 'recovery')) return undefined;
        return hasRole(t, 'easy_pace') ? 0 : 1;
      };
      return list
        .filter((o) => mondayOfWeek(o.scheduledDate) === mondayOfWeek(anyDay) && rank(o) !== undefined)
        .sort((a, b) => rank(a)! - rank(b)! || (templateById.get(a.templateId)?.durationVariants.full ?? 0) - (templateById.get(b.templateId)?.durationVariants.full ?? 0) || a.scheduledDate.localeCompare(b.scheduledDate))[0];
    };
    const tryMove = (s: PlannedSession): boolean => {
      restBlocked = false;
      longTwin = undefined;
      const t = templateById.get(s.templateId)!;
      const strength = t.type === 'strength';
      const others = state.filter((o) => o.id !== s.id);
      // A heavy leg day first goes to a day on which the legs can carry it. Only when no such day fits it goes to a
      // tired one, and the note in the sheet says so.
      const calm = (off: number) => freshnessAt(addDays(date, off), others, templateById, inputs.logs).index <= LEG_EASE_INDEX;
      const targets = strength ? (isLegHeavyTemplate(t) ? [0, 1, 2, 3].sort((x, y) => Number(!calm(x)) - Number(!calm(y))) : [1, -1, 2, -2, 3]) : [2, 3, 4, 5, 6, 7];
      // First a day that keeps the rest day of its week, only then one that costs it.
      for (const letGo of [false, true]) for (const off of targets) {
        const d = addDays(date, off);
        if (d <= today || d === s.scheduledDate || ban.has(`${s.id}@${d}`) || (strength && restDates.has(d)) || ctx.ill(d) || ctx.blocked(d, isHeavyFor(t))) continue;
        // A long run never moves into a week that has one of its own; then it goes instead.
        const twin = ownLongOf(s, t, d, others);
        if (twin) { longTwin ??= twin; continue; }
        if (!respectsHeavySpacing(d, t, others, templateById, inputs.logs, s.id) || !leavesNextHardFresh(inputs, templateById, d, s, others)) continue;
        const week = weekOf(d, s.id);
        // The day budget counts the length the session will have there, which can be the short version.
        const minutes = strength ? undefined : catchUpMinutes(s, t, d, inputs, templateById);
        const candidate = minutes ? { ...t, durationVariants: { ...t.durationVariants, full: minutes } } : t;
        let rest: PlannedSession | undefined;
        if (!dayHasRoomFor(d, candidate, week, templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf)) {
          if (strength) continue;
          // A recovery walk on that day gives way when the day before is empty.
          const there = others.filter((o) => o.scheduledDate === d);
          rest = there.length === 1 && isRestTemplate(templateById.get(there[0].templateId)) && levelOf(there[0]) === 3 ? there[0] : undefined;
          const dayBefore = addDays(d, -1);
          const dayBeforeEmpty = !others.some((o) => o.scheduledDate === dayBefore && templateById.get(o.templateId)?.type !== 'recovery') && !inputs.logs.some((l) => l.completedDate === dayBefore);
          if (!rest || !dayBeforeEmpty || !dayHasRoomFor(d, candidate, week.filter((o) => o.id !== rest?.id), templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf)) continue;
        }
        const movedTo: PlannedSession = { ...s, scheduledDate: d, weekStartDate: mondayOfWeek(d), ...(minutes ? { plannedMinutes: minutes } : {}) };
        let next = [...others.filter((o) => o.id !== rest?.id), movedTo];
        let lightDrop: PlannedSession | undefined;
        if (hasRest(others, d) && !hasRest(next, d)) {
          restBlocked = true;
          if (!letGo) continue;
          lightDrop = lightestToDrop(next, d, [found.id, s.id]);
          if (!lightDrop) continue;
          next = next.filter((o) => o.id !== lightDrop?.id);
        } else if (letGo) continue;
        moves.push({ session: s, to: d, minutes, rest, lightDrop });
        state = next;
        return true;
      }
      return false;
    };

    for (const s of toMove) {
      if (tryMove(s)) continue;
      // No day left outside a week with a long run of its own, so this one goes.
      const twin = longTwin;
      if (twin && levelOf(s) === 3) { drop(s); longKept.set(s.id, twin); continue; }
      // Leg strength before the test without a place after it can only go.
      if (legStrength(templateById.get(s.templateId)!) && s.scheduledDate < date) { drop(s); continue; }
      // Every day left would cost the week its rest day, so the training goes rather than the rest day.
      if (restBlocked && levelOf(s) === 3) { drop(s); restLoss.add(s.id); continue; }
      return undefined;
    }
    // What the user locked and stands in the way: moved, or let go in the second option.
    for (const s of stuck) {
      if (lockedMode === 'move' && tryMove(s)) continue;
      drop(s);
    }

    const judge = () => {
      const sessions = state.filter((o) => o.id !== found.id);
      return {
        conflicts: findHeavyConflicts(found.id, test, date, sessions, templateById, inputs.logs),
        index: freshnessAt(date, sessions, templateById, inputs.logs),
        room: dayHasRoomFor(date, test, sessions.filter((o) => mondayOfWeek(o.scheduledDate) === mondayOfWeek(date)), templateById, inputs.program, inputs.dailyTimeBudget, inputs.sameDayPairingPreference, inputs.asOf),
      };
    };
    // The leg strength that adds most to the index moves first; it only goes when it cannot move.
    let now = judge();
    for (const c of now.index.contributions) {
      if (now.index.index <= limit) break;
      if (c.logged) continue;
      const s = state.find((o) => o.id === c.id);
      const t = s && templateById.get(s.templateId);
      if (!s || !t || !legStrength(t) || s.scheduledDate < today || loggedIds.has(s.id) || s.scheduledDate >= date) continue;
      const level = levelOf(s);
      if (level !== 3 && level !== 1) continue;
      if (!(level === 3 || lockedMode === 'move') || !tryMove(s)) drop(s);
      now = judge();
    }
    if (!now.room || now.index.index > limit || now.conflicts.length > 0) return undefined;
    const touched = [found.id, ...moves.flatMap((m) => [m.session.id, ...(m.rest ? [m.rest.id] : []), ...(m.lightDrop ? [m.lightDrop.id] : [])]), ...dropped.map((d) => d.id)];
    if (!touched.every((id) => !ctx.usedIds.has(id) && id !== ctx.easeId)) return undefined;
    const own = (s: PlannedSession) => levelOf(s) === 1;
    const cost = moves.reduce((n, m) => n + (own(m.session) ? 3 : 2) + (m.rest ? 1 : 0) + (m.lightDrop ? 2 : 0), 0) + dropped.reduce((n, d) => n + (own(d) ? 8 : 5), 0);
    return { found, moves, dropped, cost, restLoss: [...restLoss], longKept };
  };

  // The proposal tests its own end state with the rules of the rest of the app. When a moved session gives a new
  // concern, the search tries another day for it; with nothing left there is no plan.
  const checked = (mode: 'move' | 'remove'): RetryPlan | undefined => {
    const ban = new Set<string>();
    for (let round = 0; round < 6; round++) {
      const plan = attempt(mode, ban);
      if (!plan) return undefined;
      const hit = newConcernIds(plan, inputs, test);
      if (!hit) return plan;
      const culprits = plan.moves.filter((m) => hit.has(m.session.id));
      const bans = culprits.length > 0 ? culprits : plan.moves;
      if (bans.length === 0) return undefined;
      for (const m of bans) ban.add(`${m.session.id}@${m.to}`);
    }
    return undefined;
  };
  const first = checked('move');
  const plans = first ? [first] : [];
  // A moved leg day that the user locked also gets the plan in which it goes, as the second option.
  if (!first || first.moves.some((m) => levelOf(m.session) === 1)) {
    const second = checked('remove');
    if (second) plans.push(second);
  }
  return plans;
}

// The same items as the proposal, applied the way commitPlanChange applies them.
function endStateOf(plan: RetryPlan, inputs: AdviceInputs, test: SessionTemplate): PlannedSession[] {
  const items: PlanChangeItem[] = [
    ...plan.moves.flatMap((m): PlanChangeItem[] => [
      { plannedSessionId: m.session.id, action: 'move', fromDate: m.session.scheduledDate, toDate: m.to, plannedMinutes: m.minutes, reason: '', generatedBy: [] },
      ...(m.rest ? [{ plannedSessionId: m.rest.id, action: 'remove' as const, reason: '', generatedBy: [] }] : []),
      ...(m.lightDrop ? [{ plannedSessionId: m.lightDrop.id, action: 'remove' as const, reason: '', generatedBy: [] }] : []),
    ]),
    ...plan.dropped.map((d): PlanChangeItem => ({ plannedSessionId: d.id, action: 'remove', reason: '', generatedBy: [] })),
    { plannedSessionId: plan.found.id, action: 'move', fromDate: plan.found.scheduledDate, toDate: plan.found.scheduledDate, templateId: TEST_RUN_ID, plannedMinutes: test.durationVariants.full, reason: '', generatedBy: [] },
  ];
  let n = 0;
  return applyPlanChangeItems(items, inputs.plannedSessions, () => `end-state-${n++}`, { by: 'proposal', at: `${inputs.asOf}T00:00:00.000Z` }).sessions;
}

// Accepting must not be followed by a second proposal about the same sessions. Only a new concern counts, so one that
// was there before the proposal does not block it.
const adviceBeforeCache = new WeakMap<AdviceInputs, Set<string>>();
function newConcernIds(plan: RetryPlan, inputs: AdviceInputs, test: SessionTemplate): Set<string> | undefined {
  const touched = new Set([plan.found.id, ...plan.moves.flatMap((m) => [m.session.id, m.rest?.id, m.lightDrop?.id]), ...plan.dropped.map((d) => d.id)].filter((id): id is string => !!id));
  return newConcernsOfEnd(endStateOf(plan, inputs, test), touched, inputs);
}

function newConcernsOfItems(items: PlanChangeItem[], inputs: AdviceInputs): Set<string> | undefined {
  const touched = new Set(items.map((c) => c.plannedSessionId).filter((id): id is string => !!id));
  let n = 0;
  const end = applyPlanChangeItems(items, inputs.plannedSessions, () => `end-state-${n++}`, { by: 'proposal', at: `${inputs.asOf}T00:00:00.000Z` }).sessions;
  return newConcernsOfEnd(end, touched, inputs);
}

function newConcernsOfEnd(end: PlannedSession[], touched: Set<string>, inputs: AdviceInputs): Set<string> | undefined {
  const hit = new Set<string>();
  const idsOf = (a: Advice) => [a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])].flatMap((p) => p?.changes.map((c) => c.plannedSessionId).filter((id): id is string => !!id) ?? []);
  // The advice on the plan as it is now is the same for every candidate of this run, so it is calculated once.
  let before = adviceBeforeCache.get(inputs);
  if (!before) {
    before = new Set(computeAdvice({ ...inputs, noRetry: true }).map((a) => a.id));
    adviceBeforeCache.set(inputs, before);
  }
  for (const a of computeAdvice({ ...inputs, plannedSessions: end, noRetry: true })) {
    const ids = idsOf(a);
    if (!before.has(a.id) && ids.some((id) => touched.has(id))) for (const id of ids) hit.add(id);
  }
  const check = (sessions: PlannedSession[]): CheckInput => ({
    sessions, logs: inputs.logs, templates: inputs.templates, today: inputs.asOf, restDay: inputs.extraSession?.restDay, program: inputs.program,
    dailyTimeBudget: inputs.dailyTimeBudget, sameDayPairingPreference: inputs.sameDayPairingPreference, leave: inputs.leave, reportYours: true,
  });
  const weeks = new Set(end.filter((s) => touched.has(s.id)).map((s) => mondayOfWeek(s.scheduledDate)));
  const keyOf = (f: Finding) => `${f.rule}:${[...f.sessionIds].sort().join(',')}`;
  const known = new Set(validateWeeks(check(inputs.plannedSessions), weeks).map(keyOf));
  for (const f of validateWeeks(check(end), weeks)) {
    if (CONCERN_RULES.includes(f.rule) && f.sessionIds.some((id) => touched.has(id)) && !known.has(keyOf(f))) for (const id of f.sessionIds) hit.add(id);
  }
  return hit.size > 0 ? hit : undefined;
}

// A missed training you put in this week while its own turn stands there too: the proposal of Week, also on Vandaag.
// `pair` holds both rows.
function twiceAdvice(inputs: AdviceInputs): { advice: Advice; pair: readonly string[] }[] {
  if (inputs.weekFixProposal === false) return [];
  const { plannedSessions: sessions, logs, templates, asOf: today, leave, illnessEpisodes: illness } = inputs;
  const facts = { sessions, logs, templateById: new Map(templates.map((t) => [t.id, t])), today, leave, illness };
  if (!sessions.some((s) => ownTurnBeside(s, facts))) return [];
  const check: CheckInput = { sessions, logs, templates, today, leave, illness, restDay: inputs.restDay ?? inputs.extraSession?.restDay, program: inputs.program, dailyTimeBudget: inputs.dailyTimeBudget, sameDayPairingPreference: inputs.sameDayPairingPreference };
  return weekConcerns(check, today).filter((c) => c.rule === 'TWICE').flatMap((c) => {
    const advice = planWeekFix(check, c, today);
    return advice ? [{ advice, pair: c.finding.sessionIds }] : [];
  });
}

/** Dutch, whatever the language of the app: an advice becomes a stored proposal, and its sentences are Dutch. */
export function computeAdvice(inputs: AdviceInputs): Advice[] {
  return inDutch(() => computeAdviceInDutch(inputs));
}

function computeAdviceInDutch(inputs: AdviceInputs): Advice[] {
  const templateById = new Map(inputs.templates.map((t) => [t.id, t]));
  // The return after a break goes before catching up: while its question is open there is no catch-up advice and no
  // TEST-RETRY. They are not even calculated, so they do not count in usedIds, catchUpDays and the full week.
  const reentryOpen = reentryAdvice(inputs).filter((a) => !inputs.respondedIds.has(a.id));
  const holdCatchUp = reentryOpen.length > 0;
  // The user kept only what matters most this week: nothing asks for more in it.
  const floorWeek = isFloorWeek(inputs.asOf, inputs.extraSession?.planChangeLog ?? [], inputs.plannedSessions);
  const shortSleep = inputs.sleep?.pattern.state === 'short';
  const heldBack = holdCatchUp && !floorWeek ? missedAdvice(inputs, templateById).filter((a) => !inputs.respondedIds.has(a.id)) : [];
  // A catch-up the user declined leaves the rest day free for the swap.
  const missed = holdCatchUp || floorWeek ? [] : missedAdvice(inputs, templateById).filter((a) => !inputs.respondedIds.has(a.id));
  const usedIds = new Set(missed.flatMap((a) => a.proposal?.changes.map((c) => c.plannedSessionId).filter((id): id is string => !!id) ?? []));
  // The swap on the first day of the re-entry also uses its rest day, so REST-SWAP and REST-PULL leave it alone.
  for (const f of reentryOpen.map((a) => a.reentryFirstDay)) if (f) { usedIds.add(f.restId); usedIds.add(f.trainingId); }
  for (const e of reentryOpen.flatMap((a) => a.reentryEasy ?? [])) usedIds.add(e.sessionId);
  for (const c of reentryOpen.map((a) => a.reentryCatchUp)) if (c) usedIds.add(c.sessionId);
  // One catch-up at a time over both rules. Two proposals that are each right can together put hard next to hard.
  const missedMoves = missed.some((a) => a.proposal?.changes.some((c) => c.action === 'move'));
  const skippedKey = missedMoves || holdCatchUp || floorWeek ? [] : skippedKeyAdvice(inputs, templateById, usedIds).filter((a) => !inputs.respondedIds.has(a.id));
  for (const id of skippedKey.flatMap((a) => a.proposal?.changes.map((c) => c.plannedSessionId) ?? [])) if (id) usedIds.add(id);
  const testRoom = holdCatchUp ? [] : testRunAdvice(inputs, templateById, usedIds).filter((a) => !inputs.respondedIds.has(a.id));
  const fresh = (list: Advice[]) => list.filter((a) => !inputs.respondedIds.has(a.id));
  const restSwap = restSwapAdvice(inputs, templateById, usedIds);
  const restPull = restPullAdvice(inputs, templateById, usedIds);
  const tooHard = tooHardAdvice(inputs, templateById);
  // One proposal per open complaint; the hint of INJURY-LEGS for the same complaint gives way.
  const painSpot = fresh(painSpotAdvice(inputs)).filter((a) => !a.proposal?.changes.some((c) => c.plannedSessionId && usedIds.has(c.plannedSessionId)));
  // An answered proposal counts too, so that INJURY-LEGS does not ask again about the same complaint.
  const painNotes = new Set<string>();
  for (const a of painSpot) { const id = painNoteIdOf(a.id); if (id) painNotes.add(id); }
  // Only the answer to the severity of now counts: a complaint that gets worse is a new question.
  for (const n of inputs.injuries) if (inputs.respondedIds.has(painProposalId(n))) painNotes.add(n.id);
  const injury = injuryAdvice(inputs, templateById, painNotes);
  const strength = strengthAdvice(inputs, templateById);
  // An extra training goes before the space around it: taking it out often solves both.
  const extra = inputs.noRetry || floorWeek ? [] : twiceAdvice(inputs).filter(({ advice: a, pair }) => !inputs.respondedIds.has(a.id) && !pair.some((id) => usedIds.has(id)));
  const extraIds = new Set(extra.flatMap((e) => e.pair));
  const spacing = spacingAdvice(inputs, templateById).filter((a) => !a.proposal?.changes.some((c) => c.plannedSessionId && extraIds.has(c.plannedSessionId)));
  // Nor an extra session on top of two weeks of short sleep.
  const extraSession = floorWeek || shortSleep ? [] : extraSessionAdvice(inputs, templateById);
  const restWeekSkip = floorWeek || shortSleep ? [] : restWeekSkipAdvice(inputs);
  const repeatWeek = floorWeek ? [] : repeatWeekAdvice(inputs);
  // The trainings of a catch-up advice behind the re-entry stay busy, so that nothing skips them in silence and there
  // is still something to catch up after a no to the re-entry.
  const heldIds = [...new Set(heldBack.flatMap((a) => [a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])]).flatMap((p) => p?.changes.map((c) => c.plannedSessionId) ?? []).filter((id): id is string => !!id))];
  const reentry = reentryOpen.map((a) => (heldIds.length > 0 ? { ...a, heldCatchUpIds: heldIds } : a));
  const tentPack = tentPackAdvice(inputs);
  const targetTime = targetTimeAdvice(inputs);
  const weather = weatherAdvice(inputs, templateById);
  const morning = morningAdvice(inputs, templateById);
  const restBack = restBackAdvice({
    plannedSessions: inputs.plannedSessions, logs: inputs.logs, templates: inputs.templates, today: inputs.asOf,
    restDay: inputs.restDay ?? inputs.extraSession?.restDay, anchor: inputs.extraSession?.anchor, leave: inputs.leave,
    illnessEpisodes: inputs.illnessEpisodes, on: inputs.restDayBack, keyFocus: inputs.keyFocus,
  });
  // TEST-RETRY touches no session that already stands in another proposal.
  const retryUsed = new Set(usedIds);
  for (const a of fresh([...restSwap, ...restPull, ...tooHard, ...painSpot, ...injury, ...strength, ...spacing, ...extraSession, ...restWeekSkip, ...repeatWeek, ...tentPack, ...targetTime, ...weather, ...morning, ...restBack])) {
    for (const p of [a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])]) for (const c of p?.changes ?? []) if (c.plannedSessionId) retryUsed.add(c.plannedSessionId);
  }
  // Another proposal about the extra training itself goes first.
  const twice = extra.map((e) => e.advice).filter((a) => !a.proposal?.changes.some((c) => c.plannedSessionId && retryUsed.has(c.plannedSessionId)));
  for (const id of twice.length > 0 ? extraIds : []) retryUsed.add(id);
  // Repeating a test does not fit a calm build-up.
  const retry = inputs.noRetry || holdCatchUp ? [] : testRetryAdvice(inputs, templateById, retryUsed, testRoom);
  // Two weeks of short sleep spoil a test as much as a hard day before it.
  const due = inputs.noRetry || holdCatchUp || shortSleep || testRoom.length > 0 || retry.length > 0 ? [] : testDueAdvice(inputs, templateById, retryUsed, (items) => !newConcernsOfItems(items, inputs));
  // A catch-up wins from REST-BACK when both want the same day.
  const catchUpDays = new Set(fresh([...missed, ...skippedKey, ...testRoom, ...retry, ...due]).flatMap((a) => [a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])])
    .flatMap((p) => p?.changes.filter((c) => c.action !== 'remove').map((c) => c.toDate ?? c.newSessionDraft?.scheduledDate) ?? []));
  const restBackLeft = restBack.filter((a) => !a.proposal?.changes.some((c) => c.toDate && catchUpDays.has(c.toDate)));
  // Everything but the descent clock in one list, so that the descent clock sees the same proposals as the user.
  const rest = oneVoicePerLog([
    ...missed,
    ...skippedKey,
    ...testRoom,
    ...restSwap,
    ...restPull,
    ...tooHard,
    ...painSpot,
    ...injury,
    ...strength,
    ...spacing,
    ...extraSession,
    ...restWeekSkip,
    ...repeatWeek,
    ...reentry,
    ...tentPack,
    ...targetTime,
    ...retry,
    ...due,
    ...weather,
    ...morning,
    ...restBackLeft,
    ...twice,
  ].filter((a) => !inputs.respondedIds.has(a.id)));
  // The descent clock comes last and gives way to everything: no stair session on or next to a day that another
  // proposal fills. Two proposals that are each right can clash together.
  const takenDays = new Set(rest.flatMap((a) => [a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])])
    .flatMap((p) => p?.changes.filter((c) => c.action !== 'remove').map((c) => c.toDate ?? c.newSessionDraft?.scheduledDate) ?? []).filter((d): d is string => !!d));
  // A full week gives way to every other proposal that changes something in this week: first that answer, then the
  // question about what is left.
  const thisWeek = mondayOfWeek(inputs.asOf);
  const restChanges = rest.flatMap((a) => [a.proposal, ...(a.options?.map((o) => o.proposal) ?? [])]).flatMap((p) => p?.changes ?? []);
  const weekSessionIds = new Set(inputs.plannedSessions.filter((s) => mondayOfWeek(s.scheduledDate) === thisWeek).map((s) => s.id));
  const weekBusy = restChanges.some((c) => [c.fromDate, c.toDate, c.newSessionDraft?.scheduledDate].some((d) => !!d && mondayOfWeek(d) === thisWeek) || (!!c.plannedSessionId && weekSessionIds.has(c.plannedSessionId)));
  const fullWeekInput: FullWeekAdviceInput = {
    today: inputs.asOf, sessions: inputs.plannedSessions, logs: inputs.logs, templates: inputs.templates, leave: inputs.leave, keyFocus: inputs.keyFocus,
    illnessEpisodes: inputs.illnessEpisodes, removedByPlanIds: inputs.removedByPlanIds, programStart: inputs.program?.startDate,
    check: { restDay: inputs.restDay ?? inputs.extraSession?.restDay, program: inputs.program, dailyTimeBudget: inputs.dailyTimeBudget, sameDayPairingPreference: inputs.sameDayPairingPreference },
    respondedIds: inputs.respondedIds, ask: resolveFullWeekAsk(inputs.fullWeekAsk),
  };
  const mayAskWeek = !inputs.noRetry && !weekBusy && !floorWeek;
  const fullWeekNow = mayAskWeek ? fullWeekAdvice({ ...fullWeekInput, openDraft: inputs.openDraft }) : [];
  // No extra stair session in a full week.
  if (mayAskWeek && fullWeekOpen({ ...fullWeekInput, openDraft: inputs.openDraft })) for (let d = inputs.asOf; mondayOfWeek(d) === thisWeek; d = addDays(d, 1)) takenDays.add(d);
  // Silent in a week with only what matters most. Not after short sleep: the legs need that descent before the trip.
  const descent = floorWeek ? [] : descentAdvice({
    today: inputs.asOf, logs: inputs.logs, plannedSessions: inputs.plannedSessions, places: inputs.places, templates: inputs.templates, context: inputs.descentClock,
    respondedIds: inputs.respondedIds, answeredOn: inputs.answeredOn, leave: inputs.leave, illnessEpisodes: inputs.illnessEpisodes,
    restDay: inputs.restDay ?? inputs.extraSession?.restDay, taken: takenDays, keyFocus: inputs.keyFocus,
    program: inputs.program, dailyTimeBudget: inputs.dailyTimeBudget, sameDayPairingPreference: inputs.sameDayPairingPreference,
  }).filter((a) => !inputs.respondedIds.has(a.id));
  // The calibration trek comes after the descent clock and gives way to its day too.
  const calibrationTaken = new Set(takenDays);
  for (const d of descent.flatMap((a) => a.proposal?.changes.map((c) => c.newSessionDraft?.scheduledDate) ?? [])) if (d) calibrationTaken.add(d);
  const calibration = floorWeek || shortSleep ? [] : calibrationAdvice({
    today: inputs.asOf, logs: inputs.logs, plannedSessions: inputs.plannedSessions, templates: inputs.templates, context: inputs.calibration,
    respondedIds: inputs.respondedIds, answeredOn: inputs.answeredOn, leave: inputs.leave, illnessEpisodes: inputs.illnessEpisodes,
    restDay: inputs.restDay ?? inputs.extraSession?.restDay, taken: calibrationTaken,
    program: inputs.program, dailyTimeBudget: inputs.dailyTimeBudget, sameDayPairingPreference: inputs.sameDayPairingPreference,
  }).filter((a) => !inputs.respondedIds.has(a.id));
  const beforeSleep = [...rest, ...fullWeekNow, ...descent, ...calibration];
  const sleep = inputs.noRetry ? [] : sleepAdvice(inputs, templateById, beforeSleep);
  // The safety net: no proposal puts a gym training on a day without a gym.
  return withoutGymOnNoGym([...beforeSleep, ...sleep], inputs.plannedSessions, templateById, inputs.leave)
    // With equal priority the calmer re-entry goes first, because the card on Vandaag only shows the first advice.
    .sort((a, b) => b.priority - a.priority || Number(b.ruleId === 'REENTRY') - Number(a.ruleId === 'REENTRY') || a.id.localeCompare(b.id));
}
