import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GoalMilestonesRepo, MetaRepo, PlannedSessionsRepo, SessionLogsRepo, SettingsRepo, wipeAllData } from '../storage/core/database';
import { runLogSession, settleLogOutcome, LogNotSaved, type LogSessionDeps } from './logSession';
import type { LogSessionInput } from './appDataTypes';
import type { SavedMoment } from '../engine/history/savedMoments';
import { todayISO } from '../utils/dates';

const forgeSrc = Object.values(import.meta.glob('../components/forge/session/ForgeSheets.tsx', { query: '?raw', import: 'default', eager: true }))[0] as string;

// All made up.
const loose = (over: Partial<LogSessionInput> = {}): LogSessionInput => ({ templateId: 'tpl_easy_run', type: 'cardio', variant: 'full', durationMinutes: 40, ...over });

function makeDeps(over: Partial<LogSessionDeps> = {}) {
  const errors: unknown[] = [];
  const announced: SavedMoment[][] = [];
  const deps: LogSessionDeps = {
    settings: {} as LogSessionDeps['settings'],
    loggingInFlight: { current: new Set<string>() },
    reportStorageError: (err) => errors.push(err),
    refresh: async () => undefined,
    announceSaved: (batch) => announced.push([...batch]),
    ...over,
  };
  return { deps, errors, announced };
}

describe('logSession: the log is there, also when a step after it fails', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('all goes well: one log, one moment, no notice', async () => {
    const { deps, errors, announced } = makeDeps();
    expect(await runLogSession(loose(), undefined, deps)).toBe(true);
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(errors).toEqual([]);
    expect(announced).toHaveLength(1);
    expect(announced[0][0].logId).toBe(logs[0].id);
  });

  it('refresh fails after writing: still yes, error reported apart', async () => {
    const { deps, errors } = makeDeps({ refresh: () => Promise.reject(new Error('kapot')) });
    expect(await runLogSession(loose(), undefined, deps)).toBe(true);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    // The error is reported separately and does not say nothing was saved.
    expect(errors).toHaveLength(1);
    expect((errors[0] as Error).name).toBe('LogStoredFollowUpFailed');
  });

  it('the milestones fail after writing: still yes, the app rereads, the moment comes', async () => {
    vi.spyOn(GoalMilestonesRepo, 'getAll').mockRejectedValue(new Error('kapot'));
    let refreshed = 0;
    const { deps, errors, announced } = makeDeps({ refresh: async () => void refreshed++ });
    expect(await runLogSession(loose(), undefined, deps)).toBe(true);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(refreshed).toBe(1);
    expect(errors).toHaveLength(1);
    expect((errors[0] as Error).name).toBe('LogStoredFollowUpFailed');
    expect(announced).toHaveLength(1);
  });

  it('the strength milestones hang: Gedaan returns on time, without milestone lines and without a notice', async () => {
    const real = MetaRepo.get.bind(MetaRepo);
    let release!: (v: unknown) => void;
    const hang = new Promise((r) => { release = r; });
    vi.spyOn(MetaRepo, 'get').mockImplementation(((key: string) => (key === 'strengthMilestones' ? hang : real(key))) as typeof MetaRepo.get);
    const { deps, errors, announced } = makeDeps({ milestonesWithinMs: 50 });
    const strength = loose({ templateId: 'kracht-a', type: 'strength', strengthData: [{ exerciseId: 'back-squat', exerciseName: 'Back squat', sets: [{ reps: 5, weightKg: 60 }] }] });
    const t0 = performance.now();
    expect(await runLogSession(strength, undefined, deps)).toBe(true);
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(announced).toHaveLength(1);
    expect(announced[0][0].milestoneLines ?? []).toEqual([]);
    expect(errors).toEqual([]);
    // The write then finishes in the background, without an error.
    release(undefined);
    await new Promise((r) => setTimeout(r, 20));
    expect(errors).toEqual([]);
  });

  it('the strength milestones fail only after the limit: the error comes apart, the log and the moment are there', async () => {
    let fail!: (e: unknown) => void;
    const late = new Promise((_, rej) => { fail = rej; });
    const real = MetaRepo.get.bind(MetaRepo);
    vi.spyOn(MetaRepo, 'get').mockImplementation(((key: string) => (key === 'strengthMilestones' ? late : real(key))) as typeof MetaRepo.get);
    const { deps, errors, announced } = makeDeps({ milestonesWithinMs: 50 });
    const strength = loose({ templateId: 'kracht-a', type: 'strength', strengthData: [{ exerciseId: 'back-squat', exerciseName: 'Back squat', sets: [{ reps: 5, weightKg: 60 }] }] });
    expect(await runLogSession(strength, undefined, deps)).toBe(true);
    expect(announced).toHaveLength(1);
    fail(new Error('kapot'));
    await new Promise((r) => setTimeout(r, 20));
    expect(errors).toHaveLength(1);
    expect((errors[0] as Error).name).toBe('LogStoredFollowUpFailed');
  });

  it('refresh fails and the strength milestones fail only after the limit: one notice', async () => {
    let fail!: (e: unknown) => void;
    const late = new Promise((_, rej) => { fail = rej; });
    const real = MetaRepo.get.bind(MetaRepo);
    vi.spyOn(MetaRepo, 'get').mockImplementation(((key: string) => (key === 'strengthMilestones' ? late : real(key))) as typeof MetaRepo.get);
    const { deps, errors } = makeDeps({ milestonesWithinMs: 50, refresh: () => Promise.reject(new Error('lezen kapot')) });
    const strength = loose({ templateId: 'kracht-a', type: 'strength', strengthData: [{ exerciseId: 'back-squat', exerciseName: 'Back squat', sets: [{ reps: 5, weightKg: 60 }] }] });
    expect(await runLogSession(strength, undefined, deps)).toBe(true);
    expect(errors).toHaveLength(1);
    fail(new Error('kapot'));
    await new Promise((r) => setTimeout(r, 20));
    expect(errors).toHaveLength(1);
    expect((errors[0] as Error).name).toBe('LogStoredFollowUpFailed');
  });

  it('writing itself fails: no, nothing saved, the normal notice', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    const { deps, errors } = makeDeps();
    expect(await runLogSession(loose(), undefined, deps)).toBe(false);
    vi.restoreAllMocks();
    expect(await SessionLogsRepo.getAll()).toHaveLength(0);
    expect((errors[0] as Error).message).toBe('vol');
  });

  it('a double tap on a loose training while the first still runs: one log, both yes, one moment', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const { deps, announced } = makeDeps({ refresh: () => gate });
    const first = runLogSession(loose(), undefined, deps);
    const second = runLogSession(loose(), undefined, deps);
    release();
    expect(await Promise.all([first, second])).toEqual([true, true]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(announced).toHaveLength(1);
  });

  it('two different loose trainings at the same time (another training, or another day): two logs', async () => {
    const { deps } = makeDeps();
    expect(await Promise.all([runLogSession(loose(), undefined, deps), runLogSession(loose({ templateId: 'tpl_long_run' }), undefined, deps)])).toEqual([true, true]);
    expect(await Promise.all([runLogSession(loose({ completedDate: '2026-11-10' }), undefined, deps), runLogSession(loose({ completedDate: '2026-11-11', durationMinutes: 55 }), undefined, deps)])).toEqual([true, true]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(4);
  });

  // Decision 2026-11-14-saving-remainder.md: the same loose training is the same training on the same day while the
  // first runs.
  it('screen closed and reopened with different details while the first save hangs: one log, the second and third no', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const { deps, errors } = makeDeps({ refresh: () => gate });
    const first = runLogSession(loose(), undefined, deps);
    const second = runLogSession(loose({ durationMinutes: 55 }), undefined, deps);
    const third = runLogSession(loose({ durationMinutes: 70, rpe: 6 }), undefined, deps);
    let secondDone = false;
    void second.then(() => { secondDone = true; });
    await new Promise((r) => setTimeout(r, 20));
    // The second waits: it writes nothing while the first runs.
    expect(secondDone).toBe(false);
    release();
    expect(await Promise.all([first, second, third])).toEqual([true, false, false]);
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(logs[0].durationMinutes).toBe(40);
    expect(errors).toEqual([]);
    // The day is free again: a second walk is a new log.
    expect(await runLogSession(loose({ durationMinutes: 55 }), undefined, deps)).toBe(true);
    expect(await SessionLogsRepo.getAll()).toHaveLength(2);
  });

  it('the first loose save fails while other details wait: those then write themselves, one log and nothing lost', async () => {
    const { deps } = makeDeps();
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValueOnce(new Error('kapot'));
    const first = runLogSession(loose(), undefined, deps);
    const second = runLogSession(loose({ durationMinutes: 55 }), undefined, deps);
    expect(await Promise.all([first, second])).toEqual([false, true]);
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(logs[0].durationMinutes).toBe(55);
  });

  it('the first fails, the second hangs after writing, then third details: these wait for the second, one log', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    let refreshing = 0;
    const { deps } = makeDeps({ refresh: () => { refreshing += 1; return gate; } });
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValueOnce(new Error('kapot'));
    const day = { completedDate: '2026-11-08' };
    const first = runLogSession(loose(day), undefined, deps);
    const second = runLogSession(loose({ ...day, durationMinutes: 55 }), undefined, deps);
    expect(await first).toBe(false);
    await vi.waitFor(() => expect(refreshing).toBe(1));
    // The first row is done but the day now belongs to the second: releasing must not remove it.
    const third = runLogSession(loose({ ...day, durationMinutes: 70 }), undefined, deps);
    await new Promise((r) => setTimeout(r, 20));
    release();
    expect(await Promise.all([second, third])).toEqual([true, false]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('the same loose training once more later, after a successful attempt: a new log (run twice)', async () => {
    const { deps } = makeDeps();
    await runLogSession(loose(), undefined, deps);
    expect(await runLogSession(loose(), undefined, deps)).toBe(true);
    expect(await SessionLogsRepo.getAll()).toHaveLength(2);
  });

  it('a planned training: the existing catch stays (at once and afterwards no, one log)', async () => {
    await PlannedSessionsRepo.put({ id: 'p1', templateId: 'tpl_easy_run', scheduledDate: '2026-11-10', weekStartDate: '2026-11-09', status: 'planned', order: 0 });
    const { deps } = makeDeps();
    const input = loose({ plannedSessionId: 'p1' });
    expect(await Promise.all([runLogSession(input, undefined, deps), runLogSession(input, undefined, deps)])).toEqual([true, false]);
    expect(await runLogSession(input, undefined, deps)).toBe(false);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(deps.loggingInFlight.current.size).toBe(0);
  });

  it('a planned training where refresh fails: yes, and the second tap gives no without a second log', async () => {
    const { deps } = makeDeps({ refresh: () => Promise.reject(new Error('kapot')) });
    const input = loose({ plannedSessionId: 'p1' });
    expect(await runLogSession(input, undefined, deps)).toBe(true);
    expect(await runLogSession(input, undefined, deps)).toBe(false);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('a watch log with externalId: never twice, not at once either or after an error afterwards', async () => {
    const { deps } = makeDeps({ refresh: () => Promise.reject(new Error('kapot')) });
    const input = loose({ externalId: 'intervals.icu:i-1', source: 'garmin', quiet: true });
    const both = await Promise.all([runLogSession(input, undefined, deps), runLogSession(input, undefined, deps)]);
    expect(both).toEqual([true, false]);
    expect(await runLogSession(input, undefined, deps)).toBe(false);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('a watch activity on a planned training hangs, then the same activity loose or on another training: one log', async () => {
    await PlannedSessionsRepo.put({ id: 'p1', templateId: 'tpl_easy_run', scheduledDate: '2026-11-10', weekStartDate: '2026-11-09', status: 'planned', order: 0 });
    await PlannedSessionsRepo.put({ id: 'p2', templateId: 'tpl_easy_run', scheduledDate: '2026-11-11', weekStartDate: '2026-11-09', status: 'planned', order: 0 });
    let release!: () => void;
    const hold = new Promise<void>((resolve) => (release = resolve));
    const realPut = SessionLogsRepo.add.bind(SessionLogsRepo);
    vi.spyOn(SessionLogsRepo, 'add').mockImplementation(async (log) => {
      await hold;
      return realPut(log);
    });
    const { deps } = makeDeps();
    const base = loose({ externalId: 'intervals.icu:i-9', source: 'garmin' });
    const first = runLogSession({ ...base, plannedSessionId: 'p1' }, undefined, deps);
    // Tapping again after the limit with another choice, while the first is still running.
    expect(await runLogSession(base, undefined, deps)).toBe(false);
    expect(await runLogSession({ ...base, plannedSessionId: 'p2' }, undefined, deps)).toBe(false);
    release();
    expect(await first).toBe(true);
    expect(await runLogSession(base, undefined, deps)).toBe(false);
    const logs = await SessionLogsRepo.getAll();
    expect(logs).toHaveLength(1);
    expect(logs[0].plannedSessionId).toBe('p1');
  });

  it('a watch activity whose write failed is free again afterwards', async () => {
    const put = vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    const { deps } = makeDeps();
    const input = loose({ externalId: 'intervals.icu:i-10', source: 'garmin' });
    expect(await runLogSession(input, undefined, deps)).toBe(false);
    put.mockRestore();
    expect(await runLogSession(input, undefined, deps)).toBe(true);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('the day itself: without a date today, with a date that day', async () => {
    const { deps } = makeDeps();
    await runLogSession(loose(), undefined, deps);
    await runLogSession(loose({ completedDate: '2026-11-03', durationMinutes: 30 }), undefined, deps);
    const days = (await SessionLogsRepo.getAll()).map((l) => l.completedDate).sort();
    expect(days).toEqual(['2026-11-03', todayISO()].sort());
  });

  it('in a batch: the moment goes into the caller\'s list, also only once on a double tap', async () => {
    const { deps, announced } = makeDeps();
    const batch: SavedMoment[] = [];
    await Promise.all([runLogSession(loose(), { batch }, deps), runLogSession(loose(), { batch }, deps)]);
    expect(batch).toHaveLength(1);
    expect(announced).toHaveLength(0);
  });
});

// Forge (draft) and the sport question (choice) record or discard only once the log is really there.
describe('logSession: the sentence after a loose sport', () => {
  beforeEach(async () => {
    await wipeAllData();
  });

  it('a padel log looks for its derived template: no light and easy, no short training', async () => {
    await SettingsRepo.set({ sportHandling: { padel: { role: 'count' } } });
    const { deps, announced } = makeDeps();
    expect(await runLogSession(loose({ templateId: 'sport_padel', countedSport: 'padel', durationMinutes: 25 }), undefined, deps)).toBe(true);
    expect(announced[0][0].coachNote).toBe('Opgeslagen. Padel telt mee voor je benen en je week.');
  });

  it('without a role: the sport does not count yet', async () => {
    const { deps, announced } = makeDeps();
    expect(await runLogSession(loose({ templateId: 'sport_football', countedSport: 'football' }), undefined, deps)).toBe(true);
    expect(announced[0][0].coachNote).toBe('Opgeslagen. Voetbal telt nog niet mee.');
  });
});

describe('settleLogOutcome: no is not always "staat er al"', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  const planned = { id: 'p1', templateId: 'tpl_easy_run', scheduledDate: '2026-11-10', weekStartDate: '2026-11-09', status: 'planned' as const, order: 0 };

  it('write error halfway: LogNotSaved, no half log, the choice is not set', async () => {
    await PlannedSessionsRepo.put(planned);
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    const { deps, errors } = makeDeps();
    const input = loose({ plannedSessionId: 'p1' });
    const saved = await runLogSession(input, undefined, deps);
    expect(saved).toBe(false);
    await expect(settleLogOutcome(saved, input)).rejects.toBeInstanceOf(LogNotSaved);
    vi.restoreAllMocks();
    expect(await SessionLogsRepo.getAll()).toHaveLength(0);
    expect(errors).toHaveLength(1);
    // Trying again is possible and works.
    expect(await settleLogOutcome(await runLogSession(input, undefined, deps), input)).toBe(true);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('a loose training (also a planned one that no longer exists) with a write error: LogNotSaved', async () => {
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    const { deps } = makeDeps();
    const input = loose({ plannedSessionId: undefined });
    await expect(settleLogOutcome(await runLogSession(input, undefined, deps), input)).rejects.toBeInstanceOf(LogNotSaved);
  });

  it('double log (already in your log): no without an error, one log stays', async () => {
    await PlannedSessionsRepo.put(planned);
    const { deps } = makeDeps();
    const input = loose({ plannedSessionId: 'p1' });
    expect(await settleLogOutcome(await runLogSession(input, undefined, deps), input)).toBe(true);
    expect(await settleLogOutcome(await runLogSession(input, undefined, deps), input)).toBe(false);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
  });

  it('a watch log that is already there counts as succeeded, a failed write does not', async () => {
    const { deps } = makeDeps();
    const input = loose({ externalId: 'intervals.icu:i-9', source: 'garmin', quiet: true });
    expect(await settleLogOutcome(await runLogSession(input, undefined, deps), input)).toBe(true);
    expect(await settleLogOutcome(await runLogSession(input, undefined, deps), input)).toBe(false);
    await wipeAllData();
    vi.spyOn(SessionLogsRepo, 'add').mockRejectedValue(new Error('vol'));
    await expect(settleLogOutcome(await runLogSession(input, undefined, deps), input)).rejects.toBeInstanceOf(LogNotSaved);
  });

  it('reading the log fails on no: safely LogNotSaved, the draft stays', async () => {
    vi.spyOn(SessionLogsRepo, 'getAll').mockRejectedValue(new Error('kapot'));
    await expect(settleLogOutcome(false, { plannedSessionId: 'p1' })).rejects.toBeInstanceOf(LogNotSaved);
  });

  // The sport question and its time limit: state/logSave.ts#saveLogThenChoice, tested in logSave.test.ts.
  it('Forge uses settleLogOutcome and no longer treats no as "al opgeslagen"', () => {
    const forge = forgeSrc;
    expect(forge).toMatch(/await settleWithOwnNotice\(logSession, input, \(err\) => reportIfGone\(seen\(\), err, reportStorageError\)\)/);
    expect(forge).not.toMatch(/await logSession\(/);
    expect(forge.indexOf('settleWithOwnNotice(logSession')).toBeLessThan(forge.indexOf('p.dropDraft();\n            if (saved)'));
  });
});

// Two tabs share storage, not memory. A second tab here is a second copy of the modules (vi.resetModules) with its
// own in-flight sets and its own IndexedDB connection.
describe('logSession: two tabs at once', () => {
  beforeEach(async () => {
    await wipeAllData();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function secondTab() {
    vi.resetModules();
    const mod = await import('./logSession');
    const db = await import('../storage/core/database');
    // Both tabs already have their connection open, as in real use, else the second waits for opening.
    await Promise.all([db.SessionLogsRepo.getAll(), SessionLogsRepo.getAll()]);
    return { runLogSession: mod.runLogSession, settleLogOutcome: mod.settleLogOutcome, SessionLogsRepo: db.SessionLogsRepo };
  }

  it('the same planned training in two tabs at once: one log, the second hears it was already there', async () => {
    const tab2 = await secondTab();
    const input = loose({ plannedSessionId: 'ps_tab_1' });
    const one = makeDeps();
    const two = makeDeps();
    const [a, b] = await Promise.all([runLogSession(input, undefined, one.deps), tab2.runLogSession(input, undefined, two.deps)]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect(await tab2.SessionLogsRepo.getAll()).toHaveLength(1);
    // Exactly one tab wrote; the other gets no, which means "already there".
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(await settleLogOutcome(a, input)).toBe(a);
    expect(await tab2.settleLogOutcome(b, input)).toBe(b);
    expect(one.errors).toEqual([]);
    expect(two.errors).toEqual([]);
  });

  it('the same watch activity in two tabs at once: one log', async () => {
    const tab2 = await secondTab();
    const one = makeDeps();
    const two = makeDeps();
    const [a, b] = await Promise.all([
      runLogSession(loose({ externalId: 'ext_tab_1', source: 'garmin' }), undefined, one.deps),
      tab2.runLogSession(loose({ externalId: 'ext_tab_1', source: 'garmin', plannedSessionId: 'ps_tab_2' }), undefined, two.deps),
    ]);
    expect(await SessionLogsRepo.getAll()).toHaveLength(1);
    expect([a, b].filter(Boolean)).toHaveLength(1);
  });

  it('second attempt later in the same tab: no, nothing double, the first log stays', async () => {
    const { deps } = makeDeps();
    const input = loose({ plannedSessionId: 'ps_tab_3' });
    expect(await runLogSession(input, undefined, deps)).toBe(true);
    const first = (await SessionLogsRepo.getAll())[0];
    expect(await runLogSession({ ...input, durationMinutes: 55 }, undefined, deps)).toBe(false);
    expect(await SessionLogsRepo.getAll()).toEqual([first]);
  });

  it('writing fails halfway: nothing half, no other log gone, and a new attempt does write', async () => {
    const { deps } = makeDeps();
    await runLogSession(loose({ plannedSessionId: 'ps_other' }), undefined, deps);
    const before = await SessionLogsRepo.getAll();
    const writeErrors: unknown[] = [];
    // A value IndexedDB cannot store (a function) makes the put fail.
    const bad = loose({ plannedSessionId: 'ps_tab_4', notes: (() => 'x') as unknown as string });
    expect(await runLogSession(bad, { onWriteError: (err) => writeErrors.push(err) }, deps)).toBe(false);
    expect(writeErrors).toHaveLength(1);
    expect(await SessionLogsRepo.getAll()).toEqual(before);
    expect(deps.loggingInFlight.current.size).toBe(0);
    await expect(settleLogOutcome(false, { plannedSessionId: 'ps_tab_4' })).rejects.toBeInstanceOf(LogNotSaved);
    expect(await runLogSession(loose({ plannedSessionId: 'ps_tab_4' }), undefined, deps)).toBe(true);
    expect(await SessionLogsRepo.getAll()).toHaveLength(2);
  });
});
