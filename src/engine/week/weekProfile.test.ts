import { describe, it, expect } from 'vitest';
import { dayLoads, ridgeSentence, weekProgress } from './weekProfile';
import { plannedEffort, weeklyLoad } from '../goals/standing';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { setLongRunThenLegs, setWeekendBlock } from '../planning/scheduler';
import type { PlannedSession, SessionLog } from '../../models/training';
import { leftOutOfCount } from './weekLogs';
import { withStrengthStart } from '../planning/strengthStart';

const { templates } = buildDefaultProgramData();
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const byId = new Map(templates.map((t) => [t.id, t]));
let n = 0;
const log = (templateId: string, date: string, minutes: number, extra: Partial<SessionLog> = {}): SessionLog => ({
  id: `l${n++}`, templateId, type: tpl(templateId).type, completedDate: date, completedAt: `${date}T10:00:00Z`, variant: 'full', durationMinutes: minutes, source: 'manual', ...extra,
});
const planned = (templateId: string, date: string, extra: Partial<PlannedSession> = {}): PlannedSession => ({
  id: `p${n++}`, templateId, scheduledDate: date, weekStartDate: '2026-10-19', status: 'planned', order: 0, ...extra,
} as PlannedSession);

// A Thursday.
const TODAY = '2026-10-22';
const WEEK = '2026-10-19';
const base = { templates, today: TODAY };

describe('dayLoads', () => {
  it('a loose watch log standing in for an open heavy leg day leaves the leg day in place', () => {
    // Hill sprints with descending are open today, and a loose watch run was stored as the easy run.
    const hills = planned('tpl_hills_descent', TODAY);
    const loose = log('tpl_easy_run', TODAY, 40, { rpe: 4, source: 'garmin', externalId: 'g-been', sport: 'running' });
    const days = dayLoads({ ...base, weekStart: WEEK, logs: [loose], plannedSessions: [hills] });
    expect(days[3].legTemplate?.id).toBe('tpl_hills_descent');
  });

  it('a hill training on the flat is no heavy leg day, planned or done, and no room for the legs beside one', () => {
    const hills = planned('tpl_hill_intervals', '2026-10-23');
    const places = { [hills.id]: 'hill_blocks_flat' };
    const input = { ...base, weekStart: WEEK, logs: [] as SessionLog[], plannedSessions: [hills] };
    expect(ridgeSentence(dayLoads(input), TODAY)).toContain('Eén zware beendag: Heuvelintervallen');
    expect(ridgeSentence(dayLoads({ ...input, places }), TODAY)).toBe('Vrijdag is je zwaarste dag. Geen zware beendag.');
    const done = log('tpl_hill_intervals', '2026-10-23', 40, { plannedSessionId: hills.id, cardioData: { durationMinutes: 40, modality: 'hill_blocks_flat', source: 'manual' } });
    // What you did goes before what you chose.
    expect(dayLoads({ ...input, logs: [done] })[4].legTemplate).toBeUndefined();
    expect(dayLoads({ ...input, places, logs: [{ ...done, cardioData: { ...done.cardioData!, modality: 'hill_repeats_outdoor' } }] })[4].legTemplate?.id).toBe('tpl_hill_intervals');
    const withLegs = (date: string) => ridgeSentence(dayLoads({ ...input, places, plannedSessions: [hills, planned('tpl_lower_a', date)] }), TODAY);
    expect(withLegs('2026-10-24')).toMatch(/Eén zware beendag: [^.]+\.$/);
    expect(withLegs('2026-10-25')).toContain('Je benen hebben ruimte.');
    // Between two leg days as well: it names the days and does not call that enough.
    const between = (flatDay: string) => {
      const row = planned('tpl_hill_intervals', flatDay);
      return ridgeSentence(dayLoads({ ...input, today: WEEK, places: { [row.id]: 'hill_blocks_flat' }, plannedSessions: [row, planned('tpl_lower_a', '2026-10-19'), planned('tpl_lower_b', '2026-10-23')] }), WEEK);
    };
    expect(between('2026-10-20')).toMatch(/Tussen .* zitten drie dagen\.$/);
    expect(between('2026-10-21')).toContain('ruim genoeg');
  });

  it('the light start with strength is no heavy leg day, and the sentence calls no day heavy', () => {
    const light = withStrengthStart(templates, { from: WEEK }, []);
    const days = dayLoads({ ...base, templates: light, weekStart: WEEK, logs: [], plannedSessions: [planned('tpl_lower_a', '2026-10-23', { plannedMinutes: 35 })] });
    expect(days[4].legTemplate).toBeUndefined();
    expect(ridgeSentence(days, TODAY)).toBe('Vrijdag is je drukste dag.');
  });

  it('gives seven days from Monday to Sunday', () => {
    const days = dayLoads({ ...base, weekStart: WEEK, logs: [], plannedSessions: [] });
    expect(days.map((d) => d.date)).toEqual(['2026-10-19', '2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23', '2026-10-24', '2026-10-25']);
    expect(days.every((d) => d.load === 0 && !d.hasTraining)).toBe(true);
  });

  it('a linked test with fastest 5 km counts in two parts, and the day says so', () => {
    const bestEffort = { km: 5, minutes: 25, wholeKm: 8.2, wholeMinutes: 45, accepted: true, v: 2 };
    const cardioData = { durationMinutes: 45, distanceKm: 8.2, source: 'garmin' as const };
    const days = dayLoads({ ...base, weekStart: WEEK, logs: [log('tpl_test_run', '2026-10-20', 45, { rpe: 10, cardioData, bestEffort })], plannedSessions: [] });
    const tue = days.find((d) => d.date === '2026-10-20')!;
    expect(tue.load).toBe(310);
    expect(tue.split).toBe(true);
    expect(days.filter((d) => d.split)).toHaveLength(1);
  });

  it('is minutes times effort: your own RPE for what is done, the planned effort for what is coming', () => {
    const days = dayLoads({
      ...base, weekStart: WEEK,
      logs: [log('tpl_lower_a', '2026-10-19', 70, { rpe: 7 })],
      plannedSessions: [planned('tpl_easy_run', '2026-10-23', { plannedMinutes: 40 })],
    });
    expect(days[0].load).toBe(70 * 7);
    expect(days[4].load).toBe(40 * plannedEffort(tpl('tpl_easy_run')));
    expect(days[1].load).toBe(0);
  });

  it('puts a log that is earlier in the file on the day of its planned session', () => {
    const ps = planned('tpl_upper_a', '2026-10-22');
    const l = log('tpl_upper_a', '2026-10-21', 50, { rpe: 7, plannedSessionId: ps.id, source: 'macrofactor' });
    const days = dayLoads({ ...base, weekStart: WEEK, logs: [l], plannedSessions: [ps] });
    expect(days[2].load).toBe(0);
    expect(days[3].load).toBe(50 * 7);
    expect(days[3].hasTraining).toBe(true);
    // The log itself is unchanged.
    expect(l.completedDate).toBe('2026-10-21');
    expect(ridgeSentence(days, TODAY)).toContain('Donderdag');
  });

  it('is the same load as the weekly totals on Stand', () => {
    const logs = [log('tpl_lower_a', '2026-10-19', 70, { rpe: 7 }), log('tpl_easy_run', '2026-10-20', 35)];
    const plannedSessions = [planned('tpl_long_run', '2026-10-25', { plannedMinutes: 60 }), planned('tpl_hill_intervals', '2026-10-24', { plannedMinutes: 35 })];
    const days = dayLoads({ ...base, weekStart: WEEK, logs, plannedSessions });
    const week = weeklyLoad({ logs, plannedSessions, templates, today: TODAY }, 0, 0)[0];
    expect(days.reduce((s, d) => s + d.load, 0)).toBe(week.doneTotal + week.plannedTotal);
  });

  it('does not count what was missed or skipped, and a rest day is zero', () => {
    const days = dayLoads({
      ...base, weekStart: WEEK, logs: [],
      plannedSessions: [planned('tpl_easy_run', '2026-10-20'), planned('tpl_easy_run', '2026-10-23', { status: 'skipped' }), planned('tpl_herstel', '2026-10-24')],
    });
    expect(days.reduce((s, d) => s + d.load, 0)).toBe(0);
  });

  it('works for past and coming weeks, also far away', () => {
    const last = dayLoads({ ...base, weekStart: '2026-10-12', logs: [log('tpl_easy_run', '2026-10-13', 30, { rpe: 4 })], plannedSessions: [] });
    expect(last[1].load).toBe(120);
    const ahead = dayLoads({ ...base, weekStart: '2026-12-07', logs: [], plannedSessions: [planned('tpl_long_run', '2026-12-13', { plannedMinutes: 90 })] });
    expect(ahead[6].load).toBe(90 * plannedEffort(tpl('tpl_long_run')));
  });

  it('marks leg days, also what is already done, and no upper body or easy endurance run', () => {
    const days = dayLoads({
      ...base, weekStart: WEEK,
      logs: [log('tpl_lower_a', '2026-10-19', 70, { rpe: 7 }), log('tpl_easy_run', '2026-10-20', 35)],
      plannedSessions: [planned('tpl_upper_b', '2026-10-23'), planned('tpl_hill_intervals', '2026-10-24')],
    });
    expect(days.map((d) => d.legTemplate?.id)).toEqual(['tpl_lower_a', undefined, undefined, undefined, undefined, 'tpl_hill_intervals', undefined]);
  });
});

describe('weekProgress', () => {
  it('counts done by the presence of a log, without rest days, with skipped sessions as planned', () => {
    const a = planned('tpl_lower_a', '2026-10-19');
    const b = planned('tpl_easy_run', '2026-10-20');
    const c = planned('tpl_upper_b', '2026-10-23');
    const skipped = planned('tpl_easy_run', '2026-10-24', { status: 'skipped' });
    const rest = planned('tpl_herstel', '2026-10-21');
    const logs = [log('tpl_lower_a', '2026-10-19', 70, { plannedSessionId: a.id })];
    expect(weekProgress([a, b, c, skipped, rest], logs, byId)).toEqual({ done: 1, total: 4 });
  });
});

describe('ridgeSentence', () => {
  const days = (logs: SessionLog[], sessions: PlannedSession[], today = TODAY) => dayLoads({ templates, today, weekStart: WEEK, logs, plannedSessions: sessions });

  it('says there is nothing in an empty week', () => {
    expect(ridgeSentence(days([], []), TODAY)).toBe('Deze week staat er geen training.');
  });

  it('does not say of a past week with only missed sessions that it holds no session', () => {
    const missed = planned('tpl_easy_run', '2026-10-13', { status: 'skipped' });
    const lastWeek = dayLoads({ templates, today: TODAY, weekStart: '2026-10-12', logs: [], plannedSessions: [missed] });
    expect(ridgeSentence(lastWeek, TODAY)).toBe('Die week telde geen training mee in de belasting.');
    expect(ridgeSentence(days([], []), TODAY)).toBe('Deze week staat er geen training.');
  });

  it('names the heaviest day and enough room between two leg days', () => {
    const d = days([log('tpl_lower_a', '2026-10-19', 70, { rpe: 7 })], [planned('tpl_mountain_hike', '2026-10-24', { plannedMinutes: 150 })]);
    expect(ridgeSentence(d, TODAY)).toBe('Zaterdag is je zwaarste dag. Tussen Benen A en Bergtocht zitten vier dagen, ruim genoeg.');
  });

  it('says "was" for a heaviest day that has already passed', () => {
    const d = days([log('tpl_lower_a', '2026-10-19', 90, { rpe: 8 })], [planned('tpl_easy_run', '2026-10-23')]);
    expect(ridgeSentence(d, TODAY)).toMatch(/^Maandag was je zwaarste dag\./);
  });

  it('warns when two leg days are too close together, with the number of hours the planner wants', () => {
    const d = days([], [planned('tpl_lower_a', '2026-10-23', { plannedMinutes: 60 }), planned('tpl_mountain_hike', '2026-10-24', { plannedMinutes: 100 })]);
    const s = ridgeSentence(d, TODAY);
    expect(s).toContain('Let op: tussen');
    expect(s).toMatch(/liefst (48|72) uur\.$/);
  });

  it('says "net genoeg" at exactly 48 hours', () => {
    const d = days([], [planned('tpl_lower_a', '2026-10-23', { plannedMinutes: 60 }), planned('tpl_hill_intervals', '2026-10-25', { plannedMinutes: 35 })]);
    expect(ridgeSentence(d, TODAY)).toMatch(/zit één dag, net genoeg\.$/);
  });

  // 48 hours between the long run and leg strength.
  it('warns for Benen A the day after the long endurance run, also with the setting on after the weekend block', () => {
    const longThenLegs = () => days([], [planned('tpl_long_run', '2026-10-24', { plannedMinutes: 50 }), planned('tpl_lower_a', '2026-10-25', { plannedMinutes: 60 })]);
    expect(ridgeSentence(longThenLegs(), TODAY)).toContain('Let op: tussen Lange duurloop en Benen A');
    // Three leg days in a row: hills, the long run and Benen A.
    const three = () => days([], [planned('tpl_hill_intervals', '2026-10-22', { plannedMinutes: 35 }), planned('tpl_long_run', '2026-10-23', { plannedMinutes: 50 }), planned('tpl_lower_a', '2026-10-24', { plannedMinutes: 60 })]);
    setLongRunThenLegs(true);
    try {
      expect(ridgeSentence(longThenLegs(), TODAY)).not.toContain('Let op');
      expect(ridgeSentence(three(), TODAY)).toContain('Let op: tussen Lange duurloop en Benen A');
    } finally {
      setLongRunThenLegs(false);
    }
  });

  // The boundary from Sunday to Monday counts too.
  it('sees a leg day on Sunday of the week before and on Monday of the week after', () => {
    const T0 = '2026-10-05';
    const wk = (weekStart: string, sessions: PlannedSession[]) => dayLoads({ templates, today: T0, weekStart, logs: [], plannedSessions: sessions });
    const sunday = planned('tpl_long_run', '2026-10-18', { plannedMinutes: 50 });
    const monday = planned('tpl_lower_a', '2026-10-19', { plannedMinutes: 60 });
    const thisWeek = wk(WEEK, [monday]);
    const before = wk('2026-10-12', [sunday]).at(-1);
    // Without the edge the sentence says that your legs have room, and with the edge the warning is there.
    expect(ridgeSentence(thisWeek, T0)).toContain('Eén zware beendag: Benen A. Je benen hebben ruimte');
    expect(ridgeSentence(thisWeek, T0, { before })).toContain('Let op: tussen Lange duurloop en Benen A');
    // Sunday of this week, followed by Benen A on Monday of the next week.
    const sundayThis = wk(WEEK, [planned('tpl_long_run', '2026-10-25', { plannedMinutes: 50 }), planned('tpl_lower_a', '2026-10-21', { plannedMinutes: 60 })]);
    const after = wk('2026-10-26', [planned('tpl_lower_a', '2026-10-26', { plannedMinutes: 60 })])[0];
    expect(ridgeSentence(sundayThis, T0)).toContain('ruim genoeg');
    expect(ridgeSentence(sundayThis, T0, { after })).toContain('Let op: tussen Lange duurloop en Benen A');
    // An edge that does not directly border on the week does not count.
    const far = wk('2026-10-05', [planned('tpl_long_run', '2026-10-11', { plannedMinutes: 50 })]).at(-1);
    expect(ridgeSentence(thisWeek, T0, { before: far })).toContain('Eén zware beendag');
  });

  // The weekend block is back to back on purpose, but it is two heavy leg days without 48 hours, and the sentence says
  // so.
  it('calls the weekend block honestly too short, with where you set it', () => {
    const d = days([], [planned('tpl_hill_intervals', '2026-10-24', { plannedMinutes: 35 }), planned('tpl_long_run', '2026-10-25', { plannedMinutes: 50 })]);
    expect(ridgeSentence(d, TODAY)).toBe('Zaterdag is je zwaarste dag. Let op: tussen Heuvelintervallen en Lange duurloop zit geen hele dag, liefst 48 uur. Dat is het weekendblok, instelbaar bij Mijn week.');
  });

  it('names the worst pair, not the pair that is just fine (a full week)', () => {
    const d = days([], [
      planned('tpl_lower_a', '2026-10-22', { plannedMinutes: 60 }),
      planned('tpl_hill_intervals', '2026-10-24', { plannedMinutes: 35 }),
      planned('tpl_long_run', '2026-10-25', { plannedMinutes: 90 }),
    ]);
    const s = ridgeSentence(d, TODAY);
    expect(s).toContain('Let op: tussen Heuvelintervallen en Lange duurloop zit geen hele dag');
    expect(s).not.toContain('net genoeg');
    expect(s).not.toContain('Benen A');
  });

  it('with the weekend block off it is an ordinary violation, without the reference', () => {
    setWeekendBlock(false);
    try {
      const d = days([], [planned('tpl_hill_intervals', '2026-10-24', { plannedMinutes: 35 }), planned('tpl_long_run', '2026-10-25', { plannedMinutes: 50 })]);
      const s = ridgeSentence(d, TODAY);
      expect(s).toContain('Let op: tussen Heuvelintervallen en Lange duurloop zit geen hele dag, liefst 48 uur.');
      expect(s).not.toContain('weekendblok');
    } finally {
      setWeekendBlock(true);
    }
  });

  it('a real violation takes priority over the weekend block', () => {
    const d = days([], [
      planned('tpl_lower_a', '2026-10-23', { plannedMinutes: 60 }),
      planned('tpl_hill_intervals', '2026-10-24', { plannedMinutes: 35 }),
      planned('tpl_long_run', '2026-10-25', { plannedMinutes: 50 }),
    ]);
    expect(ridgeSentence(d, TODAY)).toContain('Let op: tussen Benen A en Heuvelintervallen');
  });

  it('does not call a deliberate combination with a day in between back to back or on tired legs', () => {
    const d = days([], [planned('tpl_hill_intervals', '2026-10-23', { plannedMinutes: 35 }), planned('tpl_long_run', '2026-10-25', { plannedMinutes: 50 })]);
    const s = ridgeSentence(d, TODAY);
    expect(s).not.toContain('bewust achter elkaar');
    expect(s).not.toContain('vermoeide benen');
    expect(s).toMatch(/Tussen Heuvelintervallen en Lange duurloop zit één dag, (ruim|net) genoeg\.$/);
  });

  it('a skipped first session does not count as a leg day, so no tired legs either', () => {
    const d = days([], [planned('tpl_hill_intervals', '2026-10-24', { plannedMinutes: 35, status: 'skipped' }), planned('tpl_long_run', '2026-10-25', { plannedMinutes: 50 })]);
    expect(ridgeSentence(d, TODAY)).not.toContain('vermoeide benen');
  });

  it('does not warn between two trek days: a trek is deliberately consecutive', () => {
    const trek = { periodId: 't', role: 'placed' as const };
    const d = days([], [
      planned('tpl_mountain_hike', '2026-10-24', { plannedMinutes: 180, leave: { ...trek, from: '2026-10-24' } }),
      planned('tpl_mountain_hike', '2026-10-25', { plannedMinutes: 180, leave: { ...trek, from: '2026-10-25' } }),
    ]);
    const s = ridgeSentence(d, TODAY);
    expect(s).not.toContain('Let op');
    expect(s).toContain('tochtdagen');
  });

  // In Expeditie, day 1 and the mountain hike are back to back on purpose every weekend: a preferred pair without
  // running and outside a trek.
  it('an Expeditie weekend is no weekend block and no warning, but does mean tired legs', () => {
    const d = days([], [planned('tpl_hike_day_one', '2026-10-24', { plannedMinutes: 180 }), planned('tpl_mountain_hike', '2026-10-25', { plannedMinutes: 180 })]);
    const s = ridgeSentence(d, TODAY);
    expect(s).not.toContain('Let op');
    expect(s).not.toContain('weekendblok');
    expect(s).toMatch(/liggen bewust achter elkaar, op vermoeide benen\.$/);
  });

  it('a single leg day and a week without a leg day', () => {
    expect(ridgeSentence(days([], [planned('tpl_long_run', '2026-10-25', { plannedMinutes: 60 })]), TODAY)).toContain('Eén zware beendag');
    expect(ridgeSentence(days([], [planned('tpl_easy_run', '2026-10-24')]), TODAY)).toMatch(/Geen zware beendag\.$/);
  });
});

describe('weekProgress with a session moved to later', () => {
  // The old row of a missed training that you put on another day must not count, or everything ticked off still reads
  // as one short.
  const old = planned('tpl_upper_a', '2026-10-21', { status: 'skipped' });
  const moved = planned('tpl_upper_a', '2026-10-22', { catchUp: { fromId: old.id, fromDate: '2026-10-21' } });
  const run = planned('tpl_easy_run', '2026-10-20');
  const all = [run, old, moved];

  it('does not count the old row when the new row is there', () => {
    const logs = [log('tpl_easy_run', '2026-10-20', 40, { plannedSessionId: run.id }), log('tpl_upper_a', '2026-10-22', 50, { plannedSessionId: moved.id })];
    expect(weekProgress(all, logs, byId, leftOutOfCount(all, [], undefined, TODAY, undefined, { periods: undefined, loggedIds: new Set() }))).toEqual({ done: 2, total: 2 });
  });

  it('counts the new row as open while it has no log', () => {
    const logs = [log('tpl_easy_run', '2026-10-20', 40, { plannedSessionId: run.id })];
    expect(weekProgress(all, logs, byId, leftOutOfCount(all, [], undefined, TODAY, undefined, { periods: undefined, loggedIds: new Set() }))).toEqual({ done: 1, total: 2 });
  });

  it('counts the old row again when the new row itself is skipped', () => {
    const skippedAgain = [run, old, { ...moved, status: 'skipped' as const }];
    expect(weekProgress(skippedAgain, [], byId, leftOutOfCount(skippedAgain, [], undefined, TODAY, undefined, { periods: undefined, loggedIds: new Set() })).total).toBe(3);
  });

  it('an ordinary skipped session without a new row still counts as planned and not done', () => {
    const plain = [run, old];
    expect(weekProgress(plain, [], byId, leftOutOfCount(plain, [], undefined, TODAY, undefined, { periods: undefined, loggedIds: new Set() }))).toEqual({ done: 0, total: 2 });
  });
});
