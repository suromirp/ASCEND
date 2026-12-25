import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { madeOnOpenDays } from '../planning/adaptiveReplanner';
import { withoutEmptyMove } from '../planning/emptyMove';
import { dayHasRoomFor, dayHasTime } from '../planning/scheduleProposals';
import { restoreLegSwaps, swapLegsBeforeHardRuns } from '../running/legSwaps';
import { dayIsOpen, setOpenDays, withOpenDays, type OpenDays } from './openDays';

const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-10-19';
const [TUE, WED, THU, FRI] = ['2026-10-20', '2026-10-21', '2026-10-22', '2026-10-23'];
const row = (id: string, templateId: string, scheduledDate: string): PlannedSession => ({ id, templateId, scheduledDate, weekStartDate: MON, status: 'planned', order: 0 });
const days = (...allowedDays: OpenDays['allowedDays']): OpenDays => ({ allowedDays, temporaryExceptions: [] });
const availability = { ...days('tue', 'thu'), dailyTimeBudget: {}, longSessionDays: [] };

afterEach(() => setOpenDays(undefined));

describe('the days you train on', () => {
  it('without a choice every day is open, and one date can differ from its weekday', () => {
    expect(dayIsOpen(WED)).toBe(true);
    setOpenDays(days());
    expect(dayIsOpen(WED)).toBe(true);
    setOpenDays({ ...days('tue', 'thu'), temporaryExceptions: [{ date: WED, reason: 'Vrij', available: true }, { date: THU, reason: 'Weg', available: false }] });
    expect([TUE, WED, THU, FRI].map(dayIsOpen)).toEqual([true, true, false, false]);
  });

  it('a preview with other days leaves the stored ones as they were', () => {
    setOpenDays(days('tue'));
    expect(withOpenDays(days('wed'), () => dayIsOpen(WED))).toBe(true);
    expect(() => withOpenDays(days('wed'), () => { throw new Error('stop'); })).toThrow();
    expect([dayIsOpen(TUE), dayIsOpen(WED)]).toEqual([true, false]);
  });

  it('the planning finds no room on a day that is off, and you still can', () => {
    setOpenDays(days('tue', 'thu'));
    const run = byId.get('tpl_easy_run')!;
    expect(dayHasRoomFor(WED, run, [], byId, null, undefined)).toBe(false);
    expect(dayHasTime(WED, run, [], byId, null, undefined)).toBe(true);
  });
});

describe('rows a planning run just made', () => {
  const input = { templates, availability, asOf: MON, blocked: (d: string) => d === THU };
  it('go to a free day you train on, never one that is blocked, and what stood there stays', () => {
    const [made] = madeOnOpenDays([row('new', 'tpl_easy_run', WED)], [], { ...input, blocked: undefined });
    expect(made.scheduledDate).toBe(THU);
    expect(madeOnOpenDays([row('new', 'tpl_easy_run', WED)], [], input).map((s) => s.scheduledDate)).toEqual([TUE]);
    const standing = [row('old', 'tpl_upper_a', FRI)];
    expect(madeOnOpenDays([row('new', 'tpl_easy_run', WED)], standing, input).map((s) => s.id)).toEqual(['new']);
  });
  it('without room on those days the row is not made', () => {
    expect(madeOnOpenDays([row('new', 'tpl_easy_run', WED)], [row('old', 'tpl_upper_a', TUE)], input)).toEqual([]);
  });
});

describe('a leg day before a test', () => {
  const rows = [row('upper', 'tpl_upper_a', TUE), row('legs', 'tpl_lower_a', FRI), row('test', 'tpl_test_run', '2026-10-25')];
  const swapped = (...open: OpenDays['allowedDays']) => withOpenDays(days(...open), () => {
    const update = new Map<string, PlannedSession>();
    swapLegsBeforeHardRuns(rows, update, byId, new Set(), []);
    return rows.map((s) => update.get(s.id) ?? s);
  });
  it('swaps with the upper body only when both days are yours', () => {
    expect(swapped('tue', 'fri', 'sun').slice(0, 2).map((s) => s.scheduledDate)).toEqual([FRI, TUE]);
    expect(swapped('tue', 'thu', 'sun').slice(0, 2).map((s) => s.scheduledDate)).toEqual([TUE, FRI]);
    expect(swapped('thu', 'fri', 'sun').slice(0, 2).map((s) => s.scheduledDate)).toEqual([TUE, FRI]);
  });
  it('trades places with the upper body after the test only when its own day is yours', () => {
    const after = (...open: OpenDays['allowedDays']) => withOpenDays(days(...open), () => {
      const now = [row('legs', 'tpl_lower_a', WED), row('test', 'tpl_test_run', THU), row('upper', 'tpl_upper_a', '2026-10-24')];
      const update = new Map<string, PlannedSession>();
      swapLegsBeforeHardRuns(now, update, byId, new Set(), []);
      return now.map((s) => (update.get(s.id) ?? s).scheduledDate);
    });
    expect(after('wed', 'thu', 'sat')).toEqual(['2026-10-24', THU, WED]);
    expect(after('thu', 'sat')).toEqual([WED, THU, '2026-10-24']);
  });
  it('an old swap goes back only to a day that is yours', () => {
    const old = (...open: OpenDays['allowedDays']) => withOpenDays(days(...open), () => {
      const now = [{ ...row('legs', 'tpl_lower_a', TUE), plannedMinutes: byId.get('tpl_lower_a')!.durationVariants.short }, row('upper', 'tpl_upper_a', FRI)];
      const update = new Map<string, PlannedSession>();
      restoreLegSwaps(now, update, byId, new Set(), new Set(), []);
      return now.map((s) => (update.get(s.id) ?? s).scheduledDate);
    });
    expect(old('tue', 'fri')).toEqual([FRI, TUE]);
    expect(old('tue', 'thu')).toEqual([TUE, FRI]);
  });
  it('does not go back to a day that is off once the test is gone, and keeps no mark', () => {
    const back = (...open: OpenDays['allowedDays']) => withOpenDays(days(...open), () => {
      const update = new Map<string, PlannedSession>();
      const now = swapped('tue', 'fri', 'sun').slice(0, 2);
      restoreLegSwaps(now, update, byId, new Set(), new Set(), []);
      return now.map((s) => update.get(s.id) ?? s);
    });
    expect(back('tue', 'fri').map((s) => s.scheduledDate)).toEqual([TUE, FRI]);
    expect(back('tue', 'thu').map((s) => [s.scheduledDate, s.raceBlock])).toEqual([[FRI, undefined], [TUE, undefined]]);
  });
});

it('a mark that a training moved from its own day goes, and a move of yours stays', () => {
  const ghost = { ...row('a', 'tpl_easy_run', WED), movedFromDate: WED };
  expect(withoutEmptyMove(ghost)).toEqual(row('a', 'tpl_easy_run', WED));
  const yours: PlannedSession = { ...ghost, status: 'moved', lock: { by: 'user', at: '2026-10-01T10:00:00.000Z' } };
  expect(withoutEmptyMove(yours)).toBe(yours);
  const moved = { ...ghost, movedFromDate: TUE };
  expect(withoutEmptyMove(moved)).toBe(moved);
});

// Whoever looks for a day and leaves out the rest day leaves out the days that are off too. These read no day to place on.
const RAW = import.meta.glob<string>(['/src/engine/**/*.ts', '/src/storage/**/*.ts', '!/src/**/*.test.ts'], { query: '?raw', import: 'default', eager: true });
const NO_FINDER: Record<string, string> = {
  'engine/week/restDayBack.ts': 'what already stands on the rest day',
  'engine/week/restDayAdvice.ts': 'which weekday the rest day becomes',
  'engine/week/restDayProposal.ts': 'the sentence with a move that is already chosen',
  'engine/week/weekValidator.ts': 'says that a training stands on the rest day',
  'engine/week/dayRules.ts': 'the reasons of one day',
  'engine/week/leaveBlock.ts': 'a walk or the long training on a free day you added on purpose',
  'storage/core/databaseHorizon.ts': 'madeOnOpenDays gets the chosen days themselves',
};
it('every search for a day that leaves out the rest day asks for the days you train on', () => {
  const finders = Object.entries(RAW).filter(([, code]) => /isoWeekday\([^)]*\)\)? *[!=]== *[\w.(]*restDay/.test(code)).map(([path, code]) => ({ file: path.replace('/src/', ''), asks: /\bday(IsOpen|Takes)\(/.test(code) }));
  expect(finders.length).toBeGreaterThan(10);
  expect(finders.filter((f) => !f.asks).map((f) => f.file).sort()).toEqual(Object.keys(NO_FINDER).sort());
});
