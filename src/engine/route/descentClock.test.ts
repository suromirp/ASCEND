import { describe, it, expect, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { TrainingGoal } from '../../models/goals';
import type { IllnessEpisode } from '../../models/illness';
import type { LeavePeriod } from '../../models/leave';
import type { PlannedSession, SessionLog } from '../../models/training';
import { addDays, mondayOfWeek } from '../../utils/dates';
import { computeAdvice, type AdviceInputs } from '../today/adviceEngine';
import {
  DECLINE_QUIET_DAYS, DESCENT_CLOCK_RULE, DESCENT_LATE_RULE, DESCENT_TAPER_RULE, STAIRS_TEMPLATE_ID,
  countsAsDescent, descentAdvice, descentClock, descentClockContext, descentRowNotes, findDescentDay, resolveDescentClock,
  type DescentAdviceInput,
} from './descentClock';
import { applyPlanChangeItems } from '../planning/proposalEngine';
import { planPass } from '../planning/planPass';
import { isHardRun, isLegHeavyTemplate } from '../planning/scheduler';
import { hasRole } from '../planning/templateRoles';
import { freshnessCurve } from '../goals/standing';
import { buildSessionBrief } from '../today/sessionBrief';
import { missionFacts } from '../today/missionFacts';
import { isWeatherSensitive } from '../weather/weather';
import { previewProposal } from '../planning/proposalPreview';
import { SESSION_STYLE } from '../../data/sessionStyle';
import { zoneOfTemplate } from '../../components/today/yourDay/zone';
import { watchKindOf } from '../integrations/watchFields';

// Everything here is made up.
const TODAY = '2026-11-11';
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));

const planned = (id: string, templateId: string, date: string): PlannedSession => ({ id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0 });
const log = (templateId: string, date: string, over: Partial<SessionLog> = {}): SessionLog => ({
  id: `log-${templateId}-${date}`, templateId, type: byId.get(templateId)?.type ?? 'cardio', completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: 60, ...over,
} as SessionLog);
// A walk with ascent from the watch.
const hike = (date: string, lossM: number) => log('tpl_ruck_walk', date, { outdoorData: { durationMinutes: 90, elevationGainM: lossM, elevationLossM: lossM, source: 'garmin' } });
// A hand-logged walk has no ascent.
const handHike = (date: string) => log('tpl_ruck_walk', date, { outdoorData: { durationMinutes: 90, source: 'manual' } });
const easyRun = (date: string) => log('tpl_easy_run', date, { cardioData: { durationMinutes: 40, distanceKm: 6, source: 'manual' } });

const mountainGoal = (over: Partial<TrainingGoal> = {}): TrainingGoal => ({ id: 'g', name: 'Huttentocht', status: 'active', kind: 'trek_hut', targetDate: '2027-07-01', requirements: [], createdAt: '', updatedAt: '', ...over }) as TrainingGoal;
const raceGoal = (): TrainingGoal => ({ id: 'r', name: '10 km', status: 'active', kind: 'run_race', targetDate: '2027-04-01', requirements: [], createdAt: '', updatedAt: '' }) as TrainingGoal;
const trek = (startDate: string, endDate: string, terrain: 'mountain' | 'flat_trail' = 'mountain'): LeavePeriod => ({ id: `trek-${startDate}`, kind: 'trek', startDate, endDate, trek: { name: 'Vogezen', terrain, tent: false, importance: 'goal' } });

// The test week: upper strength, heavy legs, two free days, easy run, long run; one fixed rest
// day.
const week = (saturday = 'tpl_easy_run'): PlannedSession[] => [
  planned('upA', 'tpl_upper_a', '2026-11-10'),
  planned('legs', 'tpl_lower_a', '2026-11-11'),
  planned('sat', saturday, '2026-11-14'),
  planned('long', 'tpl_long_run', '2026-11-15'),
  planned('upA2', 'tpl_upper_a', '2026-11-17'),
  planned('legs2', 'tpl_lower_a', '2026-11-18'),
];

const input = (over: Partial<DescentAdviceInput> = {}): DescentAdviceInput => ({
  today: TODAY, logs: [hike('2026-10-21', 150)], plannedSessions: week(), templates, context: { trips: [] }, respondedIds: new Set(), restDay: 1, ...over,
});
const one = (over: Partial<DescentAdviceInput> = {}) => descentAdvice(input(over))[0];

describe('when a descent counts', () => {
  it('the Trap af template exists, is no heavy leg day and no hard run', () => {
    const stairs = byId.get(STAIRS_TEMPLATE_ID)!;
    expect(stairs.name).toBe('Trap af');
    expect(hasRole(stairs, 'descent')).toBe(true);
    expect(hasRole(byId.get('tpl_hills_descent')!, 'descent')).toBe(true);
    expect(isLegHeavyTemplate(stairs)).toBe(false);
    expect(isHardRun(stairs)).toBe(false);
    expect(stairs.defaultDayOfWeek).toBeUndefined();
  });

  it('counts a walk or run from 100 m of descent, not below that', () => {
    expect(countsAsDescent(hike(TODAY, 100), byId)).toBe('yes');
    expect(countsAsDescent(hike(TODAY, 99), byId)).toBe('no');
    // A run with only ascent from the watch is a loop, so it descended as much.
    expect(countsAsDescent(log('tpl_long_run', TODAY, { cardioData: { durationMinutes: 70, elevationGainM: 130, source: 'garmin' } }), byId)).toBe('yes');
  });

  it('counts a descent training even without elevation data: the stair session and Heuvelsprints en afdalen', () => {
    expect(countsAsDescent(log(STAIRS_TEMPLATE_ID, TODAY), byId)).toBe('yes');
    expect(countsAsDescent(log('tpl_hills_descent', TODAY), byId)).toBe('yes');
    // An old backup without the template in the list: the role of the id counts.
    expect(countsAsDescent(log(STAIRS_TEMPLATE_ID, TODAY), new Map())).toBe('yes');
  });

  it('cycling, the treadmill and a flat run do not count', () => {
    expect(countsAsDescent(log('tpl_bike', TODAY, { sport: 'cycling', cardioData: { durationMinutes: 90, elevationLossM: 600, source: 'garmin' } }), byId)).toBe('no');
    expect(countsAsDescent(log('tpl_ruck_walk', TODAY, { outdoorData: { durationMinutes: 60, environment: 'treadmill', source: 'manual' } }), byId)).toBe('no');
    expect(countsAsDescent(easyRun(TODAY), byId)).toBe('no');
  });

  it('a walk without elevation data is unknown, no yes and no no', () => {
    expect(countsAsDescent(handHike(TODAY), byId)).toBe('unknown');
  });
});

describe('the state of the clock', () => {
  it('today still counts: a descent of today is 0 days ago', () => {
    expect(descentClock([hike(TODAY, 200)], templates, TODAY)).toMatchObject({ last: TODAY, days: 0 });
    expect(one({ logs: [hike(TODAY, 200)] })).toBeUndefined();
  });

  it('a log from after today does not count', () => {
    expect(descentClock([hike('2026-10-21', 150), hike('2026-11-12', 300)], templates, TODAY).last).toBe('2026-10-21');
  });

  it('20 days says nothing, 21 days does', () => {
    expect(one({ logs: [hike('2026-10-22', 150)] })).toBeUndefined();
    expect(one()?.ruleId).toBe(DESCENT_CLOCK_RULE);
    expect(one()?.title).toBe('Al 21 dagen geen afdaling');
  });

  it('counts correctly across the change to winter time (25 October), a month boundary and a year boundary', () => {
    // The range crosses the night the clocks go back, which lasts 25 hours.
    expect(descentClock([hike('2026-10-21', 150)], templates, TODAY).days).toBe(21);
    expect(descentClock([hike('2026-12-20', 150)], templates, '2027-01-10').days).toBe(21);
    // Summer time starts: a night of 23 hours.
    expect(descentClock([hike('2026-03-20', 150)], templates, '2026-04-10').days).toBe(21);
  });

  it('midnight in Amsterdam: the day of the log counts, not the moment in UTC', () => {
    // 00:30 in Amsterdam is 22:30 UTC the day before. The clock reads the day you did it.
    const late = hike('2026-10-21', 150);
    late.completedAt = '2026-10-20T22:30:00Z';
    expect(descentClock([late], templates, TODAY).days).toBe(21);
    expect(descentClock([late], templates, '2026-11-10').days).toBe(20);
    // 23:50 in Amsterdam stays that day.
    const evening = hike('2026-10-21', 150);
    evening.completedAt = '2026-10-21T21:50:00Z';
    expect(descentClock([evening], templates, TODAY).days).toBe(21);
  });

  it('an own mountain trek that has happened counts as a descent on its last day; a flat trek does not', () => {
    expect(descentClock([], templates, TODAY, [trek('2026-10-28', '2026-11-01')])).toMatchObject({ last: '2026-11-01', days: 10 });
    expect(descentClock([], templates, TODAY, [trek('2026-10-28', '2026-11-01', 'flat_trail')]).last).toBeUndefined();
    // A trek still to start does not count.
    expect(descentClock([], templates, TODAY, [trek('2026-11-20', '2026-11-24')]).last).toBeUndefined();
  });
});

describe('DESCENT-CLOCK: after 21 days a line and a proposal', () => {
  it('proposes Trap af on the first free day that fits, as an addition and never silently', () => {
    const a = one()!;
    // Thursday drops (the day after heavy legs), Friday fits.
    expect(a.proposal?.changes).toHaveLength(1);
    expect(a.proposal?.changes[0]).toMatchObject({ action: 'add', newSessionDraft: { templateId: STAIRS_TEMPLATE_ID, scheduledDate: '2026-11-13', weekStartDate: '2026-11-09' } });
    expect(a.lead).toContain('Je laatste afdaling was wo 21 oktober.');
    expect(a.effect).toContain('Met Akkoord');
    expect(a.effect).toContain('Met Liever niet');
  });

  it('48 hours from a heavy leg day: not the day before and not the day after', () => {
    // Only Thursday is free, between two heavy leg days.
    const sessions = [...week(), planned('legsB', 'tpl_lower_b', '2026-11-13')];
    expect(findDescentDay(input({ plannedSessions: sessions }), '2026-11-12', '2026-11-12', { tripGuard: true })).toBeUndefined();
    // Done counts too: heavy legs logged today keep tomorrow closed.
    const done = input({ plannedSessions: [], logs: [hike('2026-10-21', 150), log('tpl_lower_a', TODAY)] });
    expect(findDescentDay(done, '2026-11-12', '2026-11-12', { tripGuard: true })).toBeUndefined();
    expect(findDescentDay(done, '2026-11-12', '2026-11-13', { tripGuard: true })?.day).toBe('2026-11-13');
  });

  it('never next to a hard run: then only the line, without a proposal', () => {
    const a = one({ plannedSessions: week('tpl_tempo_run') })!;
    expect(a.ruleId).toBe(DESCENT_CLOCK_RULE);
    expect(a.proposal).toBeUndefined();
    expect(a.lead).toContain('De komende week is er geen dag die past.');
  });

  it('not in the three days before a test', () => {
    const sessions = [planned('test', 'tpl_test_run', '2026-11-16')];
    const found = findDescentDay(input({ plannedSessions: sessions, restDay: 7 }), '2026-11-12', '2026-11-18', { tripGuard: true })?.day;
    // Three of these days are within three days before the test.
    expect(found).toBe('2026-11-12');
    expect(findDescentDay(input({ plannedSessions: sessions, restDay: 7 }), '2026-11-13', '2026-11-15', { tripGuard: true })).toBeUndefined();
  });

  it('your fixed rest day stays free and the week keeps a day without training', () => {
    // The only empty day in the window is the rest day.
    expect(findDescentDay(input({ plannedSessions: [] }), '2026-11-16', '2026-11-16', { tripGuard: true })).toBeUndefined();
    // A full week with one empty day: it stays empty.
    const full = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-21', '2026-11-22'].map((d, i) => planned(`s${i}`, 'tpl_upper_a', d));
    expect(findDescentDay(input({ plannedSessions: full, restDay: undefined }), '2026-11-20', '2026-11-20', { tripGuard: true })).toBeUndefined();
    // With a second empty day in that week it fits.
    expect(findDescentDay(input({ plannedSessions: full.slice(1), restDay: undefined }), '2026-11-20', '2026-11-20', { tripGuard: true })?.day).toBe('2026-11-20');
  });

  it('never two proposals that clash: not on or next to a day of another proposal', () => {
    expect(one({ taken: new Set(['2026-11-14']) })?.proposal).toBeUndefined();
    expect(one({ taken: new Set(['2026-11-13']) })?.proposal).toBeUndefined();
    expect(one({ taken: new Set(['2026-11-18']) })?.proposal?.changes[0].newSessionDraft?.scheduledDate).toBe('2026-11-13');
  });

  it('if a descent training is already planned, no proposal is added', () => {
    expect(one({ plannedSessions: [...week(), planned('hd', 'tpl_hills_descent', '2026-11-13')] })).toBeUndefined();
  });

  it('Liever niet: three weeks quiet from the day of your answer, and the sentence names the same day', () => {
    const a = one()!;
    expect(a.id).toBe('descent:2026-10-21');
    // The sentence and the id use the same number: today plus DECLINE_QUIET_DAYS.
    expect(addDays(TODAY, DECLINE_QUIET_DAYS)).toBe('2026-12-02');
    expect(a.effect).toContain('komt de vraag op zijn vroegst op wo 2 december terug');
    const declined = { respondedIds: new Set([a.id]), answeredOn: { [a.id]: TODAY }, plannedSessions: [] as PlannedSession[] };
    expect(one(declined)).toBeUndefined();
    expect(one({ ...declined, today: '2026-12-01' })).toBeUndefined();
    const again = one({ ...declined, today: '2026-12-02' })!;
    expect(again.id).toBe('descent:2026-10-21:2026-12-02');
    expect(again.title).toBe('Al 42 dagen geen afdaling');
  });

  it('Liever niet on day 40 does not come back on day 42, but on day 61', () => {
    // On day 40 the proposal is still there under the first id.
    const day40 = one({ today: '2026-11-30', plannedSessions: [] })!;
    expect(day40.id).toBe('descent:2026-10-21');
    expect(day40.effect).toContain('op zijn vroegst op ma 21 december terug');
    const declined = { respondedIds: new Set([day40.id]), answeredOn: { [day40.id]: '2026-11-30' }, plannedSessions: [] as PlannedSession[] };
    for (const today of ['2026-12-02', '2026-12-10', '2026-12-20']) expect(one({ ...declined, today })).toBeUndefined();
    expect(one({ ...declined, today: '2026-12-21' })?.id).toBe('descent:2026-10-21:2026-12-21');
    // The second proposal declined too: three weeks again from that day.
    const twice = { respondedIds: new Set([day40.id, 'descent:2026-10-21:2026-12-21']), answeredOn: { [day40.id]: '2026-11-30', 'descent:2026-10-21:2026-12-21': '2026-12-23' }, plannedSessions: [] as PlannedSession[] };
    expect(one({ ...twice, today: '2027-01-12' })).toBeUndefined();
    expect(one({ ...twice, today: '2027-01-13' })?.id).toBe('descent:2026-10-21:2027-01-13');
  });

  it('an answer without a day (only the id): quiet, because when the three weeks are over cannot be said', () => {
    expect(one({ respondedIds: new Set(['descent:2026-10-21']), today: '2026-12-30', plannedSessions: [] })).toBeUndefined();
  });

  it('Begrepen on the line without a proposal promises the same term', () => {
    const a = one({ plannedSessions: week('tpl_tempo_run') })!;
    expect(a.proposal).toBeUndefined();
    expect(a.effect).toContain('Na Begrepen komt de vraag op zijn vroegst op wo 2 december terug.');
  });

  it('the planning run leaves the stair session in place after Akkoord, twice in a row too', () => {
    const applied = applyPlanChangeItems(one()!.proposal!.changes, week(), () => 'trap', { by: 'proposal', at: 'x' }).sessions;
    let n = 0;
    const ctx = { today: TODAY, logs: [hike('2026-10-21', 150)], templates, program: null, blocks: [], restDay: 1, newId: () => `pass-${n++}` };
    const once = planPass(applied, ctx);
    const twice = planPass(once.sessions, ctx);
    for (const pass of [once, twice]) {
      expect(pass.sessions.find((x) => x.id === 'trap')).toMatchObject({ status: 'planned', scheduledDate: '2026-11-13', templateId: STAIRS_TEMPLATE_ID });
      expect(pass.repairs.filter((r) => JSON.stringify(r).includes('"trap"'))).toEqual([]);
    }
    // The rest of the week stays where it was.
    expect(twice.sessions.filter((x) => x.id !== 'trap').map((x) => [x.id, x.scheduledDate, x.status])).toEqual(week().map((x) => [x.id, x.scheduledDate, x.status]));
  });

  it('after Akkoord the stair session is in the week and the clock goes quiet', () => {
    const a = one()!;
    const after = applyPlanChangeItems(a.proposal!.changes, week()).sessions;
    expect(after.find((s) => s.templateId === STAIRS_TEMPLATE_ID)?.scheduledDate).toBe('2026-11-13');
    expect(one({ plannedSessions: after })).toBeUndefined();
    // Done and logged: the clock is at zero again.
    expect(descentClock([hike('2026-10-21', 150), log(STAIRS_TEMPLATE_ID, '2026-11-13')], templates, '2026-11-14').days).toBe(1);
  });
});

describe('vacation, trek and ill in the window', () => {
  it('on vacation without training the clock is quiet; after returning the proposal comes', () => {
    const holiday: LeavePeriod = { id: 'v', kind: 'no_training', startDate: '2026-11-07', endDate: '2026-11-12' };
    expect(one({ leave: [holiday] })).toBeUndefined();
    // Back on Friday; the clock kept counting.
    const back = one({ today: '2026-11-13', leave: [holiday], plannedSessions: [] })!;
    expect(back.title).toBe('Al 23 dagen geen afdaling');
    expect(back.proposal?.changes[0].newSessionDraft?.scheduledDate).toBe('2026-11-14');
  });

  it('a vacation day is no free day for the stair session', () => {
    const holiday: LeavePeriod = { id: 'v', kind: 'no_training', startDate: '2026-11-13', endDate: '2026-11-14' };
    expect(findDescentDay(input({ plannedSessions: [], leave: [holiday] }), '2026-11-13', '2026-11-14', { tripGuard: true })).toBeUndefined();
  });

  it('the days of a trek and the light day before and after stay closed', () => {
    const flat = trek('2026-11-14', '2026-11-15', 'flat_trail');
    const found = findDescentDay(input({ plannedSessions: [], leave: [flat], restDay: undefined }), '2026-11-13', '2026-11-17', { tripGuard: true })?.day;
    expect(found).toBe('2026-11-17');
  });

  it('ill or just better: no line and no proposal', () => {
    const ill: IllnessEpisode[] = [{ id: 'i', kind: 'below_neck', startDate: '2026-11-09' }];
    expect(one({ illnessEpisodes: ill })).toBeUndefined();
    const justBetter: IllnessEpisode[] = [{ id: 'i', kind: 'below_neck', startDate: '2026-11-05', endDate: '2026-11-10' }];
    expect(one({ illnessEpisodes: justBetter })).toBeUndefined();
  });
});

describe('hand logs without elevation data: say honestly what is unknown', () => {
  it('names the walk that ASCEND does not know about', () => {
    const a = one({ logs: [hike('2026-10-21', 150), handHike('2026-11-07')] })!;
    expect(a.lead).toContain('Je wandeling van za 7 november heeft geen hoogtemeters, dus of je daar afdaalde is niet bekend.');
    expect(a.proposal).toBeDefined();
  });

  it('only hand logs: no claim about a last descent, but the clock from your first log', () => {
    const logs = [easyRun('2026-10-15'), handHike('2026-10-25')];
    const a = one({ logs })!;
    expect(a.title).toBe('Nog geen afdaling in je logs');
    expect(a.lead).toContain('Geen afdaling in je logs in 27 dagen.');
    expect(a.lead).toContain('geen hoogtemeters');
    expect(a.lead).not.toContain('Je laatste afdaling');
    expect(a.id).toBe('descent:2026-10-15');
  });

  it('without logs, or with less than 21 days of logs, the clock says nothing', () => {
    expect(one({ logs: [] })).toBeUndefined();
    expect(one({ logs: [easyRun('2026-11-01')] })).toBeUndefined();
  });
});

describe('DESCENT-TAPER: one known descent before a trek', () => {
  // The trek starts on a Wednesday, so day -14 and day -7 are Wednesdays.
  const trips = { trips: [{ date: '2026-11-25', name: 'Vogezen' }] };

  it('trek in 14 days without a descent since day -14: proposal between day -14 and day -7', () => {
    const a = one({ context: trips, logs: [hike('2026-11-04', 300)] })!;
    expect(a.ruleId).toBe(DESCENT_TAPER_RULE);
    expect(a.id).toBe('descent-taper:2026-11-25');
    const day = a.proposal!.changes[0].newSessionDraft!.scheduledDate;
    expect(day >= '2026-11-12' && day <= '2026-11-18').toBe(true);
    expect(day).toBe('2026-11-13');
    expect(a.title).toBe('Nog één bekende afdaling voor Vogezen');
    expect(a.effect).toContain('niets nieuws meer');
  });

  it('a descent on or after day -14 is fresh enough: nothing', () => {
    expect(one({ context: trips, logs: [hike('2026-11-11', 300)] })).toBeUndefined();
    expect(one({ today: '2026-11-15', context: trips, logs: [hike('2026-11-11', 300)], plannedSessions: [] })).toBeUndefined();
  });

  it('no day that fits up to day -7: only a sentence, no proposal', () => {
    const a = one({ context: trips, logs: [hike('2026-10-21', 300)], plannedSessions: week('tpl_tempo_run') })!;
    expect(a.ruleId).toBe(DESCENT_TAPER_RULE);
    expect(a.proposal).toBeUndefined();
    expect(a.lead).toContain('Tot en met wo 18 november is er geen dag die past.');
  });

  it('Liever niet: not again for this trek, the 21 days are also quiet until after the trek', () => {
    expect(one({ context: trips, respondedIds: new Set(['descent-taper:2026-11-25']) })).toBeUndefined();
  });

  it('trek within 7 days: too late, no proposal but one sentence', () => {
    const a = one({ today: '2026-11-20', context: trips, logs: [hike('2026-10-21', 300)], plannedSessions: [] })!;
    expect(a.ruleId).toBe(DESCENT_LATE_RULE);
    expect(a.proposal).toBeUndefined();
    expect(a.lead).toBe('Vogezen begint over 5 dagen. Een nieuwe afdaalprikkel geeft nu spierpijn op de tocht zelf.');
    expect(one({ today: '2026-11-20', context: trips, logs: [hike('2026-10-21', 300)], plannedSessions: [], respondedIds: new Set(['descent-late:2026-11-25']) })).toBeUndefined();
    // A fresh descent leaves nothing to say.
    expect(one({ today: '2026-11-20', context: trips, logs: [hike('2026-11-14', 300)], plannedSessions: [] })).toBeUndefined();
  });

  it('Akkoord on day -7: no "te laat" on that day itself, because Trap af is your training then', () => {
    // Only day -7 is free.
    const sessions = ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-17'].map((d, i) => planned(`s${i}`, 'tpl_upper_a', d));
    const logs = [hike('2026-10-21', 300)];
    const a = one({ context: trips, logs, plannedSessions: sessions })!;
    expect(a.ruleId).toBe(DESCENT_TAPER_RULE);
    expect(a.proposal!.changes[0].newSessionDraft!.scheduledDate).toBe('2026-11-18');
    const after = applyPlanChangeItems(a.proposal!.changes, sessions, () => 'trap').sessions;
    // The days in between and day -7 itself are silent.
    for (const today of ['2026-11-12', '2026-11-17', '2026-11-18']) expect(descentAdvice(input({ today, context: trips, logs, plannedSessions: after }))).toEqual([]);
    // Done on day -7: the day after is silent too, the descent is fresh.
    expect(descentAdvice(input({ today: '2026-11-19', context: trips, logs: [...logs, log(STAIRS_TEMPLATE_ID, '2026-11-18', { plannedSessionId: 'trap' })], plannedSessions: after }))).toEqual([]);
    // Not done: only on day -6 the sentence that it is too late.
    expect(one({ today: '2026-11-19', context: trips, logs, plannedSessions: after })?.ruleId).toBe(DESCENT_LATE_RULE);
  });

  it('day -7 without a planned descent: no "te laat" and no proposal for tomorrow, but what can still be done today', () => {
    const a = one({ today: '2026-11-18', context: trips, logs: [hike('2026-10-21', 300)], plannedSessions: [] })!;
    expect(a.ruleId).toBe(DESCENT_TAPER_RULE);
    expect(a.proposal).toBeUndefined();
    expect(a.lead).toContain('Vandaag is de laatste dag voor een bekende afdaling.');
    // Day -6: too late.
    expect(one({ today: '2026-11-19', context: trips, logs: [hike('2026-10-21', 300)], plannedSessions: [] })?.ruleId).toBe(DESCENT_LATE_RULE);
  });

  it('the clock of 21 days puts nothing in the week for a trek', () => {
    // A trek 20 days out has no taper yet, so the stair session may not land inside it.
    const far = { trips: [{ date: '2026-12-01', name: 'Vogezen' }] };
    expect(findDescentDay(input({ context: far, plannedSessions: [], restDay: undefined }), '2026-11-25', '2026-11-30', { tripGuard: true })).toBeUndefined();
    expect(findDescentDay(input({ context: far, plannedSessions: [], restDay: undefined }), '2026-11-24', '2026-11-30', { tripGuard: true })?.day).toBe('2026-11-24');
  });
});

describe('no free day: after a recovery walk or an easy run on the same day', () => {
  // A full week of strength, heavy legs and runs, with one rest day.
  const full = (thursday = 'tpl_easy_run'): PlannedSession[] => [
    planned('legs', 'tpl_lower_a', '2026-11-11'),
    planned('thu', 'tpl_upper_b', '2026-11-12'),
    planned('fri', thursday, '2026-11-13'),
    planned('sat', 'tpl_upper_a', '2026-11-14'),
    planned('sun', 'tpl_upper_b', '2026-11-15'),
    planned('tue', 'tpl_upper_a', '2026-11-17'),
    planned('wed', 'tpl_upper_b', '2026-11-18'),
  ];

  it('a day with only an easy run: Trap af comes after it, with an honest sentence', () => {
    const a = one({ plannedSessions: full() })!;
    expect(a.proposal?.changes).toHaveLength(1);
    expect(a.proposal?.changes[0]).toMatchObject({ action: 'add', newSessionDraft: { templateId: STAIRS_TEMPLATE_ID, scheduledDate: '2026-11-13' } });
    expect(a.lead).toContain('Een korte trapsessie op vr 13 november, na je rustige duurloop, houdt je benen beschermd.');
    expect(a.effect).toContain('Met Akkoord staat Trap af (20 minuten) op vr 13 november, na je rustige duurloop.');
    expect(a.effect).not.toContain('een vrije dag');
  });

  it('a recovery walk counts too, a free day goes first', () => {
    expect(findDescentDay(input({ plannedSessions: full('tpl_herstel') }), '2026-11-12', '2026-11-18', { tripGuard: true })).toMatchObject({ day: '2026-11-13', after: { id: 'tpl_herstel' } });
    // With a free Saturday and Sunday, the free Saturday wins over an earlier easy run.
    const withFree = full().filter((x) => x.id !== 'sat' && x.id !== 'sun');
    expect(findDescentDay(input({ plannedSessions: withFree }), '2026-11-12', '2026-11-18', { tripGuard: true })).toEqual({ day: '2026-11-14' });
  });

  it('not after strength, a hard run, the long endurance run or a test', () => {
    for (const id of ['tpl_upper_a', 'tpl_tempo_run', 'tpl_long_run', 'tpl_test_run', 'tpl_ruck_walk']) {
      expect(findDescentDay(input({ plannedSessions: full(id) }), '2026-11-13', '2026-11-13', { tripGuard: true }), id).toBeUndefined();
    }
  });

  it('not when two trainings on one day are not allowed, or when there are already two that day', () => {
    expect(findDescentDay(input({ plannedSessions: full(), sameDayPairingPreference: 'never' }), '2026-11-12', '2026-11-18', { tripGuard: true })).toBeUndefined();
    expect(findDescentDay(input({ plannedSessions: [...full(), planned('extra', 'tpl_easy_run', '2026-11-13')] }), '2026-11-12', '2026-11-18', { tripGuard: true })).toBeUndefined();
  });

  it('with a time budget for that day the stair session has to fit in', () => {
    const budget = (preferredMinutes: number) => ({ fri: { preferredMinutes, softFlexMinutes: 0 } });
    // A 40 minute easy run plus 20 minutes of stairs.
    expect(findDescentDay(input({ plannedSessions: full(), dailyTimeBudget: budget(60) }), '2026-11-13', '2026-11-13', { tripGuard: true })?.day).toBe('2026-11-13');
    expect(findDescentDay(input({ plannedSessions: full(), dailyTimeBudget: budget(45) }), '2026-11-13', '2026-11-13', { tripGuard: true })).toBeUndefined();
  });

  it('the day after a heavy leg day is allowed, but only after an easy training', () => {
    const rest = ['2026-11-13', '2026-11-14', '2026-11-15', '2026-11-17', '2026-11-18'].map((d, i) => planned(`u${i}`, 'tpl_upper_a', d));
    // Stairs goes behind the easy run.
    const sessions = [planned('legs', 'tpl_lower_a', '2026-11-11'), planned('easy', 'tpl_easy_run', '2026-11-12'), ...rest];
    expect(findDescentDay(input({ plannedSessions: sessions }), '2026-11-12', '2026-11-18', { tripGuard: true })).toMatchObject({ day: '2026-11-12', after: { id: 'tpl_easy_run' } });
    // The same day as a free day: never right after leg day.
    expect(findDescentDay(input({ plannedSessions: [planned('legs', 'tpl_lower_a', '2026-11-11'), ...rest] }), '2026-11-12', '2026-11-12', { tripGuard: true })).toBeUndefined();
  });

  it('a second heavy leg day within 48 hours after it blocks the proposal: the day before stays closed', () => {
    const rest = ['2026-11-14', '2026-11-15', '2026-11-17', '2026-11-18'].map((d, i) => planned(`u${i}`, 'tpl_upper_a', d));
    // Heavy legs, easy run, heavy legs.
    const sessions = [planned('legs', 'tpl_lower_a', '2026-11-11'), planned('easy', 'tpl_easy_run', '2026-11-12'), planned('legsB', 'tpl_lower_b', '2026-11-13'), ...rest];
    expect(findDescentDay(input({ plannedSessions: sessions }), '2026-11-12', '2026-11-18', { tripGuard: true })).toBeUndefined();
    expect(one({ plannedSessions: sessions })?.proposal).toBeUndefined();
    // The long run is a heavy leg day too, so the easy run before it drops.
    const beforeLong = [planned('easy', 'tpl_easy_run', '2026-11-12'), planned('long', 'tpl_long_run', '2026-11-13'), ...rest];
    expect(findDescentDay(input({ plannedSessions: beforeLong }), '2026-11-12', '2026-11-12', { tripGuard: true })).toBeUndefined();
    // The day after a hard run stays closed, also behind an easy run.
    const afterHard = [planned('tempo', 'tpl_tempo_run', '2026-11-11'), planned('easy', 'tpl_easy_run', '2026-11-12'), planned('u9', 'tpl_upper_a', '2026-11-13'), ...rest];
    expect(findDescentDay(input({ plannedSessions: afterHard }), '2026-11-12', '2026-11-12', { tripGuard: true })).toBeUndefined();
  });

  it('the standard week of the demo programme: Thursday, after the easy endurance run', () => {
    // A fixed clock on a Monday gives whole weeks in the demo programme.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-09T08:00:00'));
    const demo = buildDefaultProgramData();
    // The clock stays: the sentence below names its dates without a year only in the year of the clock.
    expect(demo.plannedSessions.filter((x) => x.scheduledDate >= '2026-11-10' && x.scheduledDate <= '2026-11-16').sort((x, y) => x.scheduledDate.localeCompare(y.scheduledDate)).map((x) => x.templateId))
      .toEqual(['tpl_upper_a', 'tpl_lower_a', 'tpl_easy_run', 'tpl_upper_b', 'tpl_hill_intervals', 'tpl_long_run', 'tpl_herstel']);
    const standard = { today: '2026-11-09', plannedSessions: demo.plannedSessions, templates: demo.templates, logs: [hike('2026-10-19', 150)] };
    // Thursday follows legs A; Monday stays closed as the rest day.
    expect(findDescentDay(input(standard), '2026-11-10', '2026-11-16', { tripGuard: true })).toMatchObject({ day: '2026-11-12', after: { id: 'tpl_easy_run' } });
    const a = one(standard)!;
    expect(a.ruleId).toBe(DESCENT_CLOCK_RULE);
    expect(a.proposal?.changes).toHaveLength(1);
    expect(a.proposal?.changes[0]).toMatchObject({ action: 'add', newSessionDraft: { templateId: STAIRS_TEMPLATE_ID, scheduledDate: '2026-11-12' } });
    expect(a.lead).toContain('Een korte trapsessie op do 12 november, na je rustige duurloop, houdt je benen beschermd.');
    // With a second heavy leg day there is no proposal.
    const twoLegDays = demo.plannedSessions.map((x) => (x.templateId === 'tpl_upper_b' && x.scheduledDate === '2026-11-13' ? { ...x, templateId: 'tpl_lower_b' } : x));
    expect(one({ ...standard, plannedSessions: twoLegDays })?.proposal).toBeUndefined();
    vi.useRealTimers();
  });
});

describe('the week keeps a day without training', () => {
  it('counts only days from today: an empty day that is already past does not help', () => {
    // Only one empty day remains.
    const sessions = ['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-15'].map((d, i) => planned(`s${i}`, 'tpl_upper_a', d));
    expect(findDescentDay(input({ plannedSessions: sessions, restDay: undefined }), '2026-11-14', '2026-11-14', { tripGuard: true })).toBeUndefined();
    // With Friday empty too, one day remains.
    expect(findDescentDay(input({ plannedSessions: sessions.filter((x) => x.id !== 's2'), restDay: undefined }), '2026-11-14', '2026-11-14', { tripGuard: true })?.day).toBe('2026-11-14');
  });

  it('a Herstel row is no training: such a day counts as the free day of the week', () => {
    const sessions = [...['2026-11-11', '2026-11-12', '2026-11-13'].map((d, i) => planned(`s${i}`, 'tpl_upper_a', d)), planned('rest', 'tpl_herstel', '2026-11-15')];
    expect(findDescentDay(input({ plannedSessions: sessions, restDay: undefined }), '2026-11-14', '2026-11-14', { tripGuard: true })?.day).toBe('2026-11-14');
  });
});

describe('what Trap af is elsewhere in the app', () => {
  it('an estimated elevation is unknown, not a no', () => {
    const estimated = log('tpl_ruck_walk', TODAY, { outdoorData: { durationMinutes: 90, elevationGainM: 300, estimatedElevation: true, source: 'manual' } });
    expect(countsAsDescent(estimated, byId)).toBe('unknown');
    // A treadmill is no descent, not even unknown.
    expect(countsAsDescent(log('tpl_ruck_walk', TODAY, { outdoorData: { durationMinutes: 60, elevationGainM: 300, estimatedElevation: true, environment: 'treadmill', source: 'manual' } }), byId)).toBe('no');
  });

  it('no data fields of a trek with a backpack; Heuvelsprints en afdalen keeps Heuvels', () => {
    expect(watchKindOf(byId.get(STAIRS_TEMPLATE_ID))).toBeUndefined();
    expect(watchKindOf(byId.get('tpl_hills_descent'))).toBe('hills');
    expect(watchKindOf(byId.get('tpl_ruck_walk'))).toBe('packHike');
  });

  it('in the freshness chart the day has the legs mark', () => {
    const curve = freshnessCurve({ today: TODAY, logs: [], plannedSessions: [planned('trap', STAIRS_TEMPLATE_ID, '2026-11-13')], templates } as never);
    expect(curve.find((p) => p.date === '2026-11-13')?.sessions).toEqual([expect.objectContaining({ name: 'Trap af', mark: 'legs' })]);
  });
});

describe('Trap af on the screens: what you do, without zone and without weather', () => {
  const stairs = byId.get(STAIRS_TEMPLATE_ID)!;
  const brief = buildSessionBrief(stairs, '2026-11-13', null, { templates });

  it('has its own head and fact row: duration, ten minutes of descending, small steps', () => {
    expect(SESSION_STYLE[STAIRS_TEMPLATE_ID]).toBeDefined();
    expect(brief.headline).toBe('WANDELEN · AFDALEN');
    expect(brief.purpose).toContain('tien minuten beheerst dalen');
    expect(brief.facts).toEqual([
      { value: '20 min', label: 'totaal' },
      { value: '10 min', label: 'dalen, na 5 min inlopen' },
      { value: 'Afdalen', label: 'kleine passen, niet rennen' },
    ]);
    expect(brief.stopSignals.length).toBeGreaterThan(0);
  });

  it('no zone and no heart rate: no zone bar on the mission card and no zones in the explanation', () => {
    expect(brief.facts.some((f) => /zone|hartslag|praten kan/i.test(`${f.value} ${f.label}`))).toBe(false);
    expect(zoneOfTemplate(stairs, '2026-11-13', null, templates)).toBeUndefined();
    expect(missionFacts(STAIRS_TEMPLATE_ID, brief, undefined).chips.map((c) => c.text)).toEqual(['20 min', '10 min dalen, na 5 min inlopen', 'Afdalen']);
    expect(missionFacts(STAIRS_TEMPLATE_ID, brief, undefined).chips.some((c) => c.kind === 'zone')).toBe(false);
  });

  it('the explanation of the template is in Zo doe je het sentence by sentence', () => {
    expect(brief.howTo).toEqual([
      'Vijf minuten rustig inlopen.',
      'Dan tien minuten dalen: een trappenhuis af (met de lift of rustig omhoog), een duin af of een helling af, telkens opnieuw.',
      'Kleine passen, knieën licht gebogen, niet rennen.',
      'Ongeveer 30 verdiepingen of 100 meter dalen is genoeg.',
      'De eerste keer geeft dit spierpijn in je bovenbenen; dat is de prikkel, en het wordt snel minder.',
    ]);
    expect(brief.howTo!.join(' ')).toBe(stairs.notes);
    // Other trainings keep their own build-up and do not get this list.
    expect(buildSessionBrief(byId.get('tpl_easy_run')!, '2026-11-13', null, { templates }).howTo).toBeUndefined();
    expect(buildSessionBrief(byId.get('tpl_hills_descent')!, '2026-11-13', null, { templates }).howTo).toBeUndefined();
  });

  it('no weather line, no clothing and no weather swap: it can also be done indoors', () => {
    expect(isWeatherSensitive(stairs)).toBe(false);
    expect(isWeatherSensitive(byId.get('tpl_ruck_walk')!)).toBe(true);
    expect(isWeatherSensitive(byId.get('tpl_hills_descent')!)).toBe(true);
  });

  it('the proposal names the duration of the new training', () => {
    const data = previewProposal(one()!.proposal!.changes, week(), templates);
    expect(data.moves).toEqual([expect.objectContaining({ name: 'Trap af', action: 'add', to: '2026-11-13', isNew: true, minutes: 20 })]);
    // A training with a weekly build-up gets no duration: it depends on the week.
    const ruck = previewProposal([{ action: 'add', newSessionDraft: { templateId: 'tpl_ruck_walk', scheduledDate: '2026-11-13', weekStartDate: '2026-11-09' }, reason: 'x', generatedBy: [] }], week(), templates);
    expect(ruck.moves[0].minutes).toBeUndefined();
  });

  it('the row in Week says where it is when there is also an easy run that day', () => {
    const sessions = [planned('easy', 'tpl_easy_run', '2026-11-12'), planned('trap', STAIRS_TEMPLATE_ID, '2026-11-12'), planned('alone', STAIRS_TEMPLATE_ID, '2026-11-14'), planned('up', 'tpl_upper_a', '2026-11-16'), planned('trap2', STAIRS_TEMPLATE_ID, '2026-11-16')];
    expect([...descentRowNotes(sessions, templates)]).toEqual([['trap', 'doe je na je rustige duurloop']]);
    // Not with a hard run, a test or the long run on the same day.
    for (const id of ['tpl_tempo_run', 'tpl_test_run', 'tpl_long_run']) {
      expect(descentRowNotes([planned('other', id, '2026-11-12'), planned('trap', STAIRS_TEMPLATE_ID, '2026-11-12')], templates).size, id).toBe(0);
    }
    expect([...descentRowNotes([planned('walk', 'tpl_herstel', '2026-11-12'), planned('trap', STAIRS_TEMPLATE_ID, '2026-11-12')], templates)]).toEqual([['trap', 'doe je na je herstelwandeling']]);
    // A skipped run does not count.
    expect(descentRowNotes([{ ...sessions[0], status: 'skipped' }, sessions[1]], templates).size).toBe(0);
  });

  it('every template of the programme has its own head, except two that belong to without a gym', () => {
    // Without its own heading a training falls back to "Zone 2, praten kan", even when that does
    // not fit. A new template without SESSION_STYLE fails this test; the two exceptions belong
    // to engine/forge/exercises/noGym.ts.
    const without = templates.filter((t) => !SESSION_STYLE[t.id]).map((t) => t.id).sort();
    expect(without).toEqual(['tpl_bodyweight', 'tpl_hill_easy']);
  });
});

describe('only with a mountain goal, or when the setting says so', () => {
  it('reads every unknown value as the advice (an old back-up without the field)', () => {
    expect(resolveDescentClock(undefined)).toBe('advies');
    expect(resolveDescentClock('aan')).toBe('advies');
    expect(resolveDescentClock(true)).toBe('advies');
    expect(resolveDescentClock('altijd')).toBe('altijd');
    expect(resolveDescentClock('uit')).toBe('uit');
  });

  it('without a goal nothing happens, with Altijd too', () => {
    expect(descentClockContext(undefined, [], [], [], TODAY)).toBeUndefined();
    expect(descentClockContext('altijd', [], [], [], TODAY)).toBeUndefined();
  });

  it('advice: on with a mountain goal, a trail or an own mountain trek; off with a 10 km', () => {
    expect(descentClockContext(undefined, [mountainGoal()], [], [], TODAY)).toEqual({ trips: [{ date: '2027-07-01', name: 'Huttentocht' }] });
    expect(descentClockContext(undefined, [mountainGoal({ kind: 'trail', name: 'Trail' })], [], [], TODAY)?.trips).toHaveLength(1);
    expect(descentClockContext(undefined, [], [], [trek('2026-11-25', '2026-11-28')], TODAY)).toEqual({ trips: [{ date: '2026-11-25', name: 'Vogezen' }] });
    expect(descentClockContext(undefined, [raceGoal()], [], [], TODAY)).toBeUndefined();
    expect(descentClockContext(undefined, [], [], [trek('2026-11-25', '2026-11-28', 'flat_trail')], TODAY)).toBeUndefined();
  });

  it('a paused mountain goal does not count', () => {
    expect(descentClockContext(undefined, [mountainGoal({ status: 'paused' })], [], [], TODAY)).toBeUndefined();
  });

  it('Altijd: with a 10 km too, without treks; Uit: never', () => {
    expect(descentClockContext('altijd', [raceGoal()], [], [], TODAY)).toEqual({ trips: [] });
    expect(descentClockContext('uit', [mountainGoal()], [], [], TODAY)).toBeUndefined();
  });

  it('computeAdvice without the clock gives no descent advice (the golden scenarios do not move)', () => {
    const base: AdviceInputs = { logs: [hike('2026-10-21', 150)], plannedSessions: week(), templates, injuries: [], program: null, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: TODAY, restDay: 1 };
    expect(computeAdvice(base).filter((a) => a.ruleId.startsWith('DESCENT'))).toEqual([]);
    const withClock = computeAdvice({ ...base, descentClock: { trips: [] } }).filter((a) => a.ruleId.startsWith('DESCENT'));
    expect(withClock.map((a) => a.ruleId)).toEqual([DESCENT_CLOCK_RULE]);
    expect(computeAdvice({ ...base, descentClock: { trips: [] }, respondedIds: new Set([withClock[0].id]) }).filter((a) => a.ruleId.startsWith('DESCENT'))).toEqual([]);
  });
});

// A made-up six week period with a mountain goal.
describe('example period of six weeks', () => {
  const start = '2026-11-02';
  const trip = trek('2026-12-12', '2026-12-13');
  const context = (today: string) => descentClockContext(undefined, [], [], [trip], today);
  const weeks = (n: number): PlannedSession[] => Array.from({ length: n }, (_, w) => addDays(start, w * 7)).flatMap((mon, w) => [
    planned(`up${w}`, 'tpl_upper_a', addDays(mon, 1)),
    planned(`legs${w}`, 'tpl_lower_a', addDays(mon, 2)),
    planned(`easy${w}`, 'tpl_easy_run', addDays(mon, 5)),
    planned(`long${w}`, 'tpl_long_run', addDays(mon, 6)),
  ]);
  const at = (today: string, logs: SessionLog[], plannedSessions: PlannedSession[], respondedIds: string[] = []) =>
    descentAdvice({ today, logs, plannedSessions, templates, context: context(today), respondedIds: new Set(respondedIds), leave: [trip], restDay: 1 })[0];
  const first = hike('2026-10-18', 220);

  it('week 1 (2 November): 15 to 21 days. Quiet up to and including Saturday, on Sunday 8 November the proposal', () => {
    expect(at('2026-11-02', [first], weeks(7))).toBeUndefined();
    expect(at('2026-11-07', [first], weeks(7))).toBeUndefined();
    const a = at('2026-11-08', [first], weeks(7))!;
    expect(a.title).toBe('Al 21 dagen geen afdaling');
    // Rest, strength, legs, then the day after legs.
    expect(a.proposal?.changes[0].newSessionDraft?.scheduledDate).toBe('2026-11-13');
  });

  it('week 2 (9 November): Akkoord, Trap af done on Friday 13 November. The clock is at zero', () => {
    const a = at('2026-11-08', [first], weeks(7))!;
    const plan = applyPlanChangeItems(a.proposal!.changes, weeks(7)).sessions;
    expect(at('2026-11-10', [first], plan)).toBeUndefined();
    const done = log(STAIRS_TEMPLATE_ID, '2026-11-13');
    expect(descentClock([first, done], templates, '2026-11-13').days).toBe(0);
    expect(at('2026-11-15', [first, done], plan)).toBeUndefined();
  });

  it('week 3 and 4 (16 and 23 November): quiet, the descent is 3 to 16 days old and the trek is still far off', () => {
    const logs = [first, log(STAIRS_TEMPLATE_ID, '2026-11-13')];
    for (const day of ['2026-11-16', '2026-11-22', '2026-11-23', '2026-11-27']) expect(at(day, logs, weeks(7))).toBeUndefined();
  });

  it('week 4, Saturday 28 November: the trek is in 14 days and the last descent is from before day -14', () => {
    const logs = [first, log(STAIRS_TEMPLATE_ID, '2026-11-13')];
    const a = at('2026-11-28', logs, weeks(7))!;
    expect(a.ruleId).toBe(DESCENT_TAPER_RULE);
    expect(a.title).toBe('Nog één bekende afdaling voor Vogezen');
    // The proposal falls between day -14 and day -7.
    expect(a.proposal?.changes[0].newSessionDraft?.scheduledDate).toBe('2026-12-04');
  });

  it('week 5 (30 November): Akkoord and done on Friday 4 December, quiet after that', () => {
    const logs = [first, log(STAIRS_TEMPLATE_ID, '2026-11-13'), log(STAIRS_TEMPLATE_ID, '2026-12-04')];
    expect(at('2026-12-05', logs, weeks(7))).toBeUndefined();
  });

  it('week 6 (7 December): the week of the trek, nothing new any more. Whoever skipped week 5 gets only a sentence', () => {
    const fresh = [first, log(STAIRS_TEMPLATE_ID, '2026-11-13'), log(STAIRS_TEMPLATE_ID, '2026-12-04')];
    expect(at('2026-12-08', fresh, weeks(7))).toBeUndefined();
    const skipped = at('2026-12-08', [first, log(STAIRS_TEMPLATE_ID, '2026-11-13')], weeks(7), ['descent-taper:2026-12-12'])!;
    expect(skipped.ruleId).toBe(DESCENT_LATE_RULE);
    expect(skipped.proposal).toBeUndefined();
    expect(skipped.lead).toBe('Vogezen begint over 4 dagen. Een nieuwe afdaalprikkel geeft nu spierpijn op de tocht zelf.');
  });
});

describe('answeredDays (re-review)', () => {
  it('skips an answer without a timestamp or null instead of crashing', async () => {
    const { answeredDays } = await import('./descentClock');
    const out = answeredDays({ a1: { response: 'accepted' } as never, a2: null, a3: { at: '2026-11-11T10:00:00.000Z' } });
    expect(Object.keys(out)).toEqual(['a3']);
    expect(out.a3).toMatch(/^2026-11-1[01]$/);
  });
});

describe('a descent training on the flat', () => {
  const FLAT = 'hill_blocks_flat';

  it('planned: the clock does not wait for it, and does for the real one', () => {
    const plannedSessions = [...week(), planned('down', 'tpl_hills_descent', '2026-11-13')];
    expect(one({ plannedSessions })).toBeUndefined();
    expect(one({ plannedSessions, places: { down: FLAT } })?.ruleId).toBe(DESCENT_CLOCK_RULE);
    expect(one({ plannedSessions, places: { down: 'hill_repeats_outdoor' } })).toBeUndefined();
  });

  it('planned: Vandaag passes your choice on', () => {
    const asked = (places?: Record<string, string>) => computeAdvice({
      logs: [hike('2026-10-21', 150)], plannedSessions: [...week(), planned('down', 'tpl_hills_descent', '2026-11-13')], templates, injuries: [], program: null, dailyTimeBudget: {},
      sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: TODAY, restDay: 1, descentClock: { trips: [] }, places,
    }).some((a) => a.ruleId === DESCENT_CLOCK_RULE);
    expect(asked()).toBe(false);
    expect(asked({ down: FLAT })).toBe(true);
  });

  it('done: no descent, unless metres down were measured', () => {
    const done = (elevationLossM?: number) => log('tpl_hills_descent', '2026-11-10', { cardioData: { durationMinutes: 40, modality: FLAT, source: 'manual', ...(elevationLossM ? { elevationGainM: elevationLossM, elevationLossM } : {}) } });
    expect(countsAsDescent(done(), byId)).toBe('no');
    expect(countsAsDescent(done(150), byId)).toBe('yes');
    expect(countsAsDescent(log('tpl_hills_descent', '2026-11-10'), byId)).toBe('yes');
  });
});
