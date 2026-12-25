import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../../models/training';
import { withCountingSports } from './sportTemplate';
import { validateWeeks, type CheckInput } from '../week/weekValidator';
import { repairWeeks } from '../week/weekRepair';
import { weekConcerns } from '../week/weekConcerns';
import { planWeekFix } from '../week/weekFixProposal';
import { sportLogDays, restHoursFor, sportDoneLine } from './sportDays';

// Padel on Thursday, heavy leg strength on Friday.
const { templates } = buildDefaultProgramData();
const MON = '2026-11-02';
const THU = '2026-11-05';
const FRI = '2026-11-06';

const counting = (extra: Record<string, unknown> = {}) => withCountingSports(templates, { sportHandling: { padel: { role: 'count' }, swimming: { role: 'count' }, football: { role: 'count' } }, ...extra });
const legs: PlannedSession = { id: 'legs', templateId: 'tpl_lower_b', scheduledDate: FRI, weekStartDate: MON, status: 'planned', order: 0 };
const sportLog = (sport: NonNullable<SessionLog['countedSport']>, date: string, minutes: number, rpe?: number): SessionLog => ({
  id: `log-${sport}-${date}`, templateId: `sport_${sport}`, type: 'cardio', countedSport: sport, completedDate: date, completedAt: `${date}T20:30:00Z`,
  variant: 'custom', durationMinutes: minutes, rpe, source: 'garmin',
});
const input = (logs: SessionLog[], over: Partial<CheckInput> = {}): CheckInput => ({ sessions: [legs], logs, templates: counting(), today: FRI, restDay: 1, ...over });

describe('the rest after a sport', () => {
  it('padel and a football training 48 hours, a match 72, easy nothing; Korter takes a day off', () => {
    expect(restHoursFor('padel', 'moderate', false)).toBe(48);
    expect(restHoursFor('football', 'high', false)).toBe(72);
    expect(restHoursFor('football', 'high', true)).toBe(48);
    expect(restHoursFor('padel', 'low', false)).toBe(0);
    expect(restHoursFor('swimming', 'high', false)).toBe(0);
  });

  it('only a sport that counts and loads your legs becomes a fixed day for the check', () => {
    const byId = new Map(counting().map((t) => [t.id, t]));
    expect(sportLogDays([sportLog('padel', THU, 90, 5)], byId, FRI).sessions.map((s) => s.scheduledDate)).toEqual([THU]);
    expect(sportLogDays([sportLog('swimming', THU, 60, 7)], byId, FRI).sessions).toEqual([]);
    const off = new Map(withCountingSports(templates, { sportHandling: { padel: { role: 'off' } } }).map((t) => [t.id, t]));
    expect(sportLogDays([sportLog('padel', THU, 90, 5)], off, FRI).sessions).toEqual([]);
  });
});

describe('padel on Thursday, heavy leg strength on Friday', () => {
  it('is a finding of LEG-SPACING', () => {
    const found = validateWeeks(input([sportLog('padel', THU, 90, 5)])).filter((f) => f.rule === 'LEG-SPACING');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ subjectId: 'legs', fromSport: true });
  });

  it('the check never moves it by itself, and the logged sport stays', () => {
    const result = repairWeeks(input([sportLog('padel', THU, 90, 5)]));
    expect(result.repairs).toEqual([]);
    expect(result.sessions).toEqual([legs]);
    expect(result.remaining.some((f) => f.rule === 'LEG-SPACING' && f.fromSport)).toBe(true);
  });

  it('becomes a notice in Week with a proposal that moves your leg training', () => {
    const i = input([sportLog('padel', THU, 90, 5)]);
    const concern = weekConcerns(i, MON).find((c) => c.rule === 'LEG-SPACING')!;
    expect(concern.headline).toBe('Je speelde gisteren padel. Benen B staat er vlak na.');
    expect(concern.title).toBe('Benen B verder van je padel');
    const advice = planWeekFix(i, concern, MON);
    expect(advice).not.toBeNull();
    const move = advice!.proposal!.changes[0];
    expect(move).toMatchObject({ plannedSessionId: 'legs', action: 'move', fromDate: FRI });
    expect(move.toDate! > FRI).toBe(true);
  });

  it('an hour of swimming, an easy game or Negeren: no finding', () => {
    expect(validateWeeks(input([sportLog('swimming', THU, 60, 7)])).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
    expect(validateWeeks(input([sportLog('padel', THU, 60, 3)])).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
    const off = withCountingSports(templates, { sportHandling: { padel: { role: 'off' } } });
    expect(validateWeeks(input([sportLog('padel', THU, 90, 7)], { templates: off })).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
  });

  it('without a sport the check is as it was', () => {
    expect(validateWeeks(input([]))).toEqual(validateWeeks({ ...input([]), templates }));
  });
});

describe('a football match on Saturday', () => {
  const SAT = '2026-11-07';
  const MON2 = '2026-11-09';
  const legsMon: PlannedSession = { id: 'legs2', templateId: 'tpl_lower_a', scheduledDate: MON2, weekStartDate: MON2, status: 'planned', order: 0 };
  const match = sportLog('football', SAT, 90, 7);

  it('keeps heavy leg strength away for 72 hours; with Korter 48', () => {
    const roomy = validateWeeks({ sessions: [legsMon], logs: [match], templates: counting(), today: '2026-11-08', restDay: 3 });
    expect(roomy.some((f) => f.rule === 'LEG-SPACING' && f.fromSport)).toBe(true);
    const shorter = validateWeeks({ sessions: [legsMon], logs: [match], templates: counting({ sportCounting: { rest: 'korter' } }), today: '2026-11-08', restDay: 3 });
    expect(shorter.some((f) => f.rule === 'LEG-SPACING')).toBe(false);
  });

  it('says the dry fact', () => {
    expect(sportDoneLine('football', SAT, '2026-11-09')).toBe('Je speelde eergisteren voetbal.');
    expect(sportDoneLine('swimming', '2026-11-04', '2026-11-09')).toBe('Je zwom op woensdag.');
  });
});

// An older loose training names its sport only in the templateId. The week check reads it as that sport, and the log
// itself stays as it is.
describe('an old log without countedSport', () => {
  const oldLog = (templateId: string, date: string, minutes: number, rpe?: number): SessionLog => ({
    id: `old-${templateId}-${date}`, templateId, type: 'cardio', completedDate: date, completedAt: `${date}T20:30:00Z`,
    variant: 'custom', durationMinutes: minutes, rpe, source: 'manual',
  });
  const strip = ({ countedSport: _c, ...rest }: SessionLog): SessionLog => rest;
  const tennis = { customSports: [{ id: 'custom_tennis', label: 'Tennis', type: 'Tennis', feel: 'legs', role: 'count' }] };

  it('padel becomes a sport day for the check and a notice about legs between sports', () => {
    const log = oldLog('sport_padel', THU, 90, 5);
    const byId = new Map(counting().map((t) => [t.id, t]));
    expect(sportLogDays([log], byId, FRI).sessions.map((s) => s.scheduledDate)).toEqual([THU]);
    const found = validateWeeks(input([log])).filter((f) => f.rule === 'LEG-SPACING');
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ subjectId: 'legs', fromSport: true });
    const concern = weekConcerns(input([log]), MON).find((c) => c.rule === 'LEG-SPACING')!;
    expect(concern.headline).toBe('Je speelde gisteren padel. Benen B staat er vlak na.');
    expect(log).not.toHaveProperty('countedSport');
  });

  it('counts exactly like the same log with countedSport, for a test too', () => {
    const test: PlannedSession = { id: 'test', templateId: 'tpl_test_run', scheduledDate: FRI, weekStartDate: MON, status: 'planned', order: 0 };
    for (const log of [sportLog('padel', THU, 90, 7), sportLog('football', '2026-11-04', 90, 7), sportLog('swimming', THU, 60, 7)]) {
      expect(validateWeeks(input([strip(log)]))).toEqual(validateWeeks(input([log])));
      expect(weekConcerns(input([strip(log)]), MON)).toEqual(weekConcerns(input([log]), MON));
      const withTest = input([strip(log)], { sessions: [test] });
      expect(validateWeeks(withTest)).toEqual(validateWeeks({ ...withTest, logs: [log] }));
    }
  });

  it('an hour of swimming stays without a notice and does not count as running', () => {
    const swim = oldLog('sport_swimming', THU, 60, 7);
    expect(sportLogDays([swim], new Map(counting().map((t) => [t.id, t])), FRI).sessions).toEqual([]);
    expect(validateWeeks(input([swim])).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
  });

  it('an own sport counts like a new log of that sport; with Negeren nothing', () => {
    const old = oldLog('sport_custom_tennis', THU, 90, 7);
    const fresh: SessionLog = { ...old, customSport: 'custom_tennis' };
    const withTennis = counting(tennis);
    expect(validateWeeks(input([old], { templates: withTennis }))).toEqual(validateWeeks(input([fresh], { templates: withTennis })));
    expect(weekConcerns(input([old], { templates: withTennis }), MON)).toEqual(weekConcerns(input([fresh], { templates: withTennis }), MON));
    const padelOff = withCountingSports(templates, { sportHandling: { padel: { role: 'off' } } });
    expect(validateWeeks(input([oldLog('sport_padel', THU, 90, 7)], { templates: padelOff })).filter((f) => f.rule === 'LEG-SPACING')).toEqual([]);
  });

  it('an ordinary log with another templateId stays as it was', () => {
    const run = oldLog('tpl_easy_run', THU, 40, 4);
    const byId = new Map(counting().map((t) => [t.id, t]));
    expect(sportLogDays([run], byId, FRI).sessions).toEqual([]);
  });
});
