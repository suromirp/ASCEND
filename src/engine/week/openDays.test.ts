import { afterEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import type { PlannedSession } from '../../models/training';
import { madeOnOpenDays } from '../planning/adaptiveReplanner';
import { withoutEmptyMove } from '../planning/emptyMove';
import { dayHasRoomFor, dayHasTime } from '../planning/scheduleProposals';
import { restoreLegSwaps, swapLegsBeforeHardRuns } from '../running/legSwaps';
import { planAroundLeave } from './leaveAround';
import { dayIsOpen, dayTakes, openDaysWith, setOpenDays, withOpenDays, type OpenDays } from './openDays';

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

describe('the calm days after illness', () => {
  // Fever for one day, better on Monday: nothing heavy before Thursday.
  const calm = openDaysWith(undefined, [{ id: 'i', kind: 'below_neck', startDate: '2026-10-18', endDate: MON }], MON);
  const SAT = '2026-10-24';

  it('an old leg swap goes back only when the upper body does not land on a calm day either', () => {
    const after = (open: OpenDays | undefined) => withOpenDays(open, () => {
      const now = [{ ...row('legs', 'tpl_lower_a', TUE), plannedMinutes: byId.get('tpl_lower_a')!.durationVariants.short }, row('upper', 'tpl_upper_a', FRI)];
      const update = new Map<string, PlannedSession>();
      restoreLegSwaps(now, update, byId, new Set(), new Set(), []);
      return now.map((s) => (update.get(s.id) ?? s).scheduledDate);
    });
    expect(after(undefined)).toEqual([FRI, TUE]);
    expect(after(calm)).toEqual([TUE, FRI]);
  });

  it('a holiday puts nothing heavy on them, and an easy run may still come there', () => {
    const around = (templateId: string, open: OpenDays | undefined) => withOpenDays(open, () => planAroundLeave([row('s', templateId, FRI)], {
      reshuffle: true,
      limit: '2026-10-25',
      check: { today: MON, templates, logs: [], slotDays: new Map([[templateId, 5]]), leave: [{ id: 'l', kind: 'no_training', startDate: THU, endDate: '2026-10-25' }] },
    }).sessions.map((s) => s.scheduledDate));
    expect(around('tpl_upper_a', undefined)).toEqual([WED]);
    expect(around('tpl_upper_a', calm)).toEqual([]);
    expect(around('tpl_easy_run', calm)).toEqual([WED]);
  });

  it('heavy may come again on the first day after them', () => {
    withOpenDays(calm, () => expect([TUE, WED, THU, SAT].map((d) => dayTakes(d, byId.get('tpl_lower_a')))).toEqual([false, false, true, true]));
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
  'engine/week/restDayProposal.ts': 'the days follow the new week, and each training asks tooEarlyFor',
  'engine/week/weekValidator.ts': 'says that a training stands on the rest day',
  'engine/week/dayRules.ts': 'the reasons of one day',
  'engine/week/trainingDays.ts': 'your new training days themselves, before they are stored',
  'engine/week/leaveBlock.ts': 'a walk or the long training on a free day you added on purpose',
  'storage/core/databaseHorizon.ts': 'madeOnOpenDays gets the chosen days themselves',
};
// `dayHasRoomFor` asks `dayTakes` itself.
it('every search for a day that leaves out the rest day asks for the days you train on', () => {
  const finders = Object.entries(RAW).filter(([, code]) => /isoWeekday\([^)]*\)\)? *[!=]== *[\w.(]*restDay/.test(code)).map(([path, code]) => ({ file: path.replace('/src/', ''), asks: /\bday(IsOpen|Takes|HasRoomFor)\(/.test(code) }));
  expect(finders.length).toBeGreaterThan(10);
  expect(finders.filter((f) => !f.asks).map((f) => f.file).sort()).toEqual(Object.keys(NO_FINDER).sort());
});

// `dayIsOpen` knows nothing of the calm days after illness. Whoever places a training asks `dayTakes` (or `tooEarlyFor`).
const ONLY_OPEN: Record<string, string> = {
  'engine/week/openDays.ts': 'the rule itself',
  'engine/week/moveSuggestions.ts': 'you choose the day; a closed day only goes last and gets a note',
  'engine/week/weekDrag.ts': 'the word under a day while you drag',
  'engine/week/leaveAround.ts': 'the days in general; each training asks tooEarlyFor in the score',
  'engine/body/reentry.ts': 'the rest day in general; each training asks dayTakes',
  'storage/week/weekReplan.ts': 'the day of a test asks illnessHeld as well',
};
it('no other step asks only whether the day is open, without the training it places', () => {
  const only = Object.entries(RAW).filter(([, code]) => /\bdayIsOpen\(/.test(code)).map(([path]) => path.replace('/src/', '')).sort();
  expect(only).toEqual(Object.keys(ONLY_OPEN).sort());
});
