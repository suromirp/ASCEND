import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProgramsRepo, SettingsRepo, seedIfEmpty, wipeAllData } from '../core/database';
import { fitFile, fitMessage } from '../../test/fitTestKit';
import { saveConnection } from './externalActivities';
import { checkSentBeats, getWatchWorkoutState, pauseWatchWorkouts, resetAllDataAndAgenda, sendNextWatchWorkout, setThresholdKept, setWatchWorkoutsEnabled, syncWatchWorkouts } from './watchWorkouts';

// A fixed Wednesday, so that the first week of the plan has trainings.
vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T08:00:00'));
});

type Setting = Record<string, unknown> & { id: number; types: string[]; lthr: number | null };

// A made-up intervals.icu that keeps the running settings and turns percentages into beats with a threshold.
function fakeSource(options: { setting?: Partial<Setting>; refuse?: boolean; lost?: boolean; stuck?: boolean; stuckEvents?: boolean; empty?: boolean; converts?: number; files?: 'down' | 'rubbish' } = {}) {
  const setting: Setting = { id: 7, types: ['Run', 'TrailRun'], lthr: 160, max_hr: 190, hr_zones: [130, 142, 160], threshold_pace: 4.1, ...options.setting };
  const held = { setting, refuse: options.refuse, lost: options.lost, stuck: options.stuck, stuckEvents: options.stuckEvents, empty: options.empty, converts: options.converts, files: options.files };
  const events = new Map<number, string>();
  let hidden = false;
  const calls: { method: string; url: string; body: unknown }[] = [];
  let nextId = 100;
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    const method = init.method ?? 'GET';
    const body = init.body ? (JSON.parse(init.body as string) as unknown) : undefined;
    calls.push({ method, url, body });
    // The write arrives, but neither its answer nor the look afterwards comes back.
    if (hidden && url.endsWith('/sport-settings')) {
      hidden = false;
      throw new Error('offline');
    }
    if (held.empty && url.endsWith('/sport-settings')) return json([]);
    if (url.endsWith('/sport-settings')) return json([{ id: 1, types: ['Ride'], lthr: 150 }, held.setting]);
    if (url.includes('/sport-settings/')) {
      if (held.refuse) return new Response('', { status: 403 });
      held.setting = body as Setting;
      if (held.lost) {
        hidden = true;
        throw new Error('offline');
      }
      return json(held.setting);
    }
    if (method === 'POST') {
      return json((body as { external_id: string; description: string }[]).map((e) => {
        events.set(++nextId, e.description);
        return { id: nextId, external_id: e.external_id };
      }));
    }
    const file = url.match(/\/events\/(\d+)\/download\.fit$/);
    if (file) {
      if (held.files === 'down') return new Response('', { status: 500 });
      if (held.files === 'rubbish') return new Response('<html>', { status: 200 });
      const base = held.converts ?? held.setting.lthr ?? 0;
      const steps = [...events.get(Number(file[1]))!.matchAll(/(\d+)-(\d+)% LTHR/g)].map((m) =>
        fitMessage(27, [[3, 'u8', 1], [4, 'u32', 0], [5, 'u32', Math.round((Number(m[1]) * base) / 100) + 100], [6, 'u32', Math.round((Number(m[2]) * base) / 100) + 100]]));
      return new Response(fitFile([fitMessage(27, [[3, 'u8', 2]]), ...steps]).slice().buffer, { status: 200 });
    }
    const one = url.match(/\/events\/(\d+)$/);
    if (method === 'PUT' && one) {
      if (held.stuckEvents) return new Response('', { status: 500 });
      events.set(Number(one[1]), (body as { description: string }).description);
      return json({ id: Number(one[1]) });
    }
    if (url.endsWith('/events/bulk-delete')) {
      if (held.stuck) return new Response('', { status: 500 });
      for (const e of body as { id: number }[]) events.delete(e.id);
      return json({ eventsDeleted: 1 });
    }
    return new Response('', { status: 400 });
  });
  const writes = () => calls.filter((c) => c.method === 'PUT' && c.url.includes('/sport-settings/'));
  return { fetchImpl: fn as unknown as typeof fetch, held, events, calls, writes };
}

let today = '';
beforeEach(async () => {
  await wipeAllData();
  await seedIfEmpty();
  await saveConnection({ athleteId: 'i12345', apiKey: 'geheime-sleutel-0123' });
  await SettingsRepo.set({ heartRate: { lthr: 168 } });
  await setWatchWorkoutsEnabled(true);
  today = (await ProgramsRepo.getAll())[0].startDate;
});

const round = async (source: ReturnType<typeof fakeSource>) => {
  const result = await syncWatchWorkouts({ fetchImpl: source.fetchImpl, today, force: true });
  await checkSentBeats({ fetchImpl: source.fetchImpl, today });
  return result;
};
const sent = (source: ReturnType<typeof fakeSource>) => [...source.events.values()].join('\n');

describe('keeping the threshold in intervals.icu the same', () => {
  it('writes nothing without your yes', async () => {
    const source = fakeSource();
    await round(source);
    expect(source.writes()).toHaveLength(0);
    expect(source.held.setting.lthr).toBe(160);
  });

  it('writes only the threshold after the yes, once, and sends percentages of it', async () => {
    const source = fakeSource();
    await round(source);
    await setThresholdKept(true);
    expect((await round(source)).status).toBe('ok');
    expect(source.writes()).toHaveLength(1);
    expect(source.writes()[0].url).toContain('/sport-settings/7?recalcHrZones=true');
    expect(source.held.setting).toEqual({ id: 7, types: ['Run', 'TrailRun'], lthr: 168, max_hr: 190, hr_zones: [130, 142, 160], threshold_pace: 4.1 });
    expect(sent(source)).toMatch(/81-89% LTHR/);
    expect((await getWatchWorkoutState()).hrBasis?.lthr).toBe(168);
    await round(source);
    expect(source.writes()).toHaveLength(1);
  });

  it('follows when the threshold changes here, and off brings back the first value with its own zones', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    await SettingsRepo.set({ heartRate: { lthr: 171 } });
    await round(source);
    expect(source.held.setting.lthr).toBe(171);
    expect(await setThresholdKept(false, { fetchImpl: source.fetchImpl, today })).toEqual({ status: 'ok' });
    expect(source.held.setting).toMatchObject({ lthr: 160, hr_zones: [130, 142, 160] });
    expect(source.writes().at(-1)?.url).toContain('recalcHrZones=false');
    const n = source.writes().length;
    await round(source);
    expect(source.writes()).toHaveLength(n);
  });

  it('off leaves a value that somebody else put there since', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    source.held.setting = { ...source.held.setting, lthr: 175 };
    await setThresholdKept(false, { fetchImpl: source.fetchImpl, today });
    expect(source.held.setting.lthr).toBe(175);
  });

  it('never touches a setting that another sport uses', async () => {
    const source = fakeSource({ setting: { types: ['Run', 'Ride'] } });
    await setThresholdKept(true);
    expect((await round(source)).status).toBe('ok');
    expect(source.writes()).toHaveLength(0);
    expect((await getWatchWorkoutState()).threshold?.problem).toBe('shared');
  });

  it('writes nothing without a threshold of its own, or while intervals.icu keeps its own zones', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await SettingsRepo.set({ heartRate: { maxHr: 190 } });
    await round(source);
    await SettingsRepo.set({ heartRate: { lthr: 168 }, watchHeartRate: 'intervals' });
    await round(source);
    expect(source.writes()).toHaveLength(0);
  });

  it('a refused write still sends the right beats on the threshold that is there, and tries again', async () => {
    const source = fakeSource({ refuse: true });
    await setThresholdKept(true);
    expect((await round(source)).status).toBe('ok');
    expect((await getWatchWorkoutState()).threshold?.problem).toBe('failed');
    expect((await getWatchWorkoutState()).hrBasis?.lthr).toBe(160);
    expect(sent(source)).toMatch(/85-94% LTHR/);
    source.held.refuse = false;
    await round(source);
    expect(source.held.setting.lthr).toBe(168);
    expect((await getWatchWorkoutState()).threshold?.problem).toBeUndefined();
    await setThresholdKept(false, { fetchImpl: source.fetchImpl, today });
    expect(source.held.setting.lthr).toBe(160);
  });

  it('keeps the first value when a later write fails, before the retry and when it goes off in between', async () => {
    for (const retry of [true, false]) {
      const source = fakeSource();
      await SettingsRepo.set({ heartRate: { lthr: 168 } });
      await setThresholdKept(true);
      await round(source);
      source.held.refuse = true;
      await SettingsRepo.set({ heartRate: { lthr: 171 } });
      await round(source);
      source.held.refuse = false;
      if (retry) {
        await round(source);
        expect(source.held.setting.lthr).toBe(171);
      }
      expect(await setThresholdKept(false, { fetchImpl: source.fetchImpl, today })).toEqual({ status: 'ok' });
      expect(source.held.setting).toMatchObject({ lthr: 160, hr_zones: [130, 142, 160] });
      expect(sent(source)).toMatch(/87-95% LTHR/);
    }
  });

  it('sends no percentages when nobody knows whether the write arrived', async () => {
    const source = fakeSource();
    await round(source);
    expect(sent(source)).toMatch(/85-94% LTHR/);
    source.held.lost = true;
    await setThresholdKept(true);
    await round(source);
    expect(source.held.setting.lthr).toBe(168);
    expect(sent(source)).not.toMatch(/% LTHR/);
    source.held.lost = false;
    await round(source);
    expect(sent(source)).toMatch(/81-89% LTHR/);
    await setThresholdKept(false, { fetchImpl: source.fetchImpl, today });
    expect(source.held.setting.lthr).toBe(160);
  });

  it('goes back when sending goes off or the zones of intervals.icu are chosen, and comes again with ASCEND', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    await SettingsRepo.set({ watchHeartRate: 'intervals' });
    await round(source);
    expect(source.held.setting.lthr).toBe(160);
    await SettingsRepo.set({ watchHeartRate: 'ascend' });
    await round(source);
    expect(source.held.setting.lthr).toBe(168);
    expect((await setWatchWorkoutsEnabled(false, { fetchImpl: source.fetchImpl, today })).status).toBe('ok');
    expect(source.held.setting.lthr).toBe(160);
  });

  it('never leaves percentages of the one threshold beside the other', async () => {
    // Changed by hand, then off or unlinked: the value stays and the workouts follow it.
    for (const stop of [(o: object) => setThresholdKept(false, o), (o: object) => pauseWatchWorkouts(o)]) {
      const source = fakeSource();
      await setWatchWorkoutsEnabled(true);
      await setThresholdKept(true);
      await round(source);
      source.held.setting = { ...source.held.setting, lthr: 180 };
      expect(await stop({ fetchImpl: source.fetchImpl, today })).toEqual({ status: 'ok' });
      expect(source.held.setting.lthr).toBe(180);
      expect(sent(source)).toMatch(/76-83% LTHR/);
      expect(sent(source)).not.toMatch(/81-89% LTHR/);
    }
  });

  it('keeps the threshold as long as the workouts on it cannot be removed', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    source.held.stuck = true;
    const off = await setWatchWorkoutsEnabled(false, { fetchImpl: source.fetchImpl, today });
    expect(off.status === 'error' && off.message).toMatch(/Je drempel uit ASCEND staat daar ook nog/);
    expect(await pauseWatchWorkouts({ fetchImpl: source.fetchImpl, today })).toEqual({ status: 'not-restored' });
    expect(source.held.setting.lthr).toBe(168);
    source.held.stuck = false;
    expect(await pauseWatchWorkouts({ fetchImpl: source.fetchImpl, today })).toEqual({ status: 'ok' });
    expect(source.held.setting.lthr).toBe(160);
    expect(source.events.size).toBe(0);
  });

  it('a lost answer while putting back also leads to the threshold that really stands there', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    source.held.lost = true;
    expect(await setThresholdKept(false, { fetchImpl: source.fetchImpl, today })).toEqual({ status: 'not-restored' });
    expect(source.held.setting.lthr).toBe(160);
    expect(sent(source)).not.toMatch(/81-89% LTHR/);
    source.held.lost = false;
    await round(source);
    expect(sent(source)).toMatch(/85-94% LTHR/);
    expect((await getWatchWorkoutState()).threshold?.before).toBeUndefined();
  });

  it('a refused way back is tried again at the next round', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    source.held.refuse = true;
    expect(await setThresholdKept(false, { fetchImpl: source.fetchImpl, today })).toEqual({ status: 'not-restored' });
    expect(sent(source)).toMatch(/81-89% LTHR/);
    source.held.refuse = false;
    await round(source);
    expect(source.held.setting.lthr).toBe(160);
    expect(sent(source)).toMatch(/85-94% LTHR/);
  });

  it('unlinking after workouts that could not follow sends them after all', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    source.held.stuckEvents = true;
    expect((await setThresholdKept(false, { fetchImpl: source.fetchImpl, today })).status).toBe('not-sent');
    expect(source.held.setting.lthr).toBe(160);
    source.held.stuckEvents = false;
    expect(await pauseWatchWorkouts({ fetchImpl: source.fetchImpl, today })).toEqual({ status: 'ok' });
    expect(sent(source)).toMatch(/85-94% LTHR/);
    expect(sent(source)).not.toMatch(/81-89% LTHR/);
  });

  it('an answer without running settings does not lose the old value', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    source.held.empty = true;
    expect(await setThresholdKept(false, { fetchImpl: source.fetchImpl, today })).toEqual({ status: 'not-restored' });
    source.held.empty = false;
    await round(source);
    expect(source.held.setting.lthr).toBe(160);
  });

  it('testing one workout with sending off writes no threshold', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await setWatchWorkoutsEnabled(false, { fetchImpl: source.fetchImpl, today });
    expect((await sendNextWatchWorkout({ fetchImpl: source.fetchImpl, today })).status).toBe('ok');
    expect(source.writes()).toHaveLength(0);
  });

  it('says so when the old value could not be put back, and is off anyway', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    source.held.refuse = true;
    expect(await setThresholdKept(false, { fetchImpl: source.fetchImpl, today })).toEqual({ status: 'not-restored' });
    expect((await getWatchWorkoutState()).threshold).toMatchObject({ keep: false, before: { lthr: 160 } });
    source.held.refuse = false;
    await setThresholdKept(false, { fetchImpl: source.fetchImpl, today });
    expect(source.held.setting.lthr).toBe(160);
  });

  it('puts the old value back before unlinking and before deleting everything, and the yes does not outlive the link', async () => {
    const source = fakeSource();
    await setThresholdKept(true);
    await round(source);
    expect(await pauseWatchWorkouts({ fetchImpl: source.fetchImpl, today })).toEqual({ status: 'ok' });
    expect(source.held.setting.lthr).toBe(160);
    expect((await getWatchWorkoutState()).threshold).toEqual({ keep: false });
    // The workouts that stay in the agenda are right with the old threshold.
    expect(sent(source)).toMatch(/85-94% LTHR/);
    expect(sent(source)).not.toMatch(/81-89% LTHR/);

    await setWatchWorkoutsEnabled(true);
    await setThresholdKept(true);
    await round(source);
    expect(source.held.setting.lthr).toBe(168);
    await resetAllDataAndAgenda({ fetchImpl: source.fetchImpl, today });
    expect(source.held.setting.lthr).toBe(160);
  });
});

describe('checking the beats of what was sent', () => {
  const checks = async () => Object.values((await getWatchWorkoutState()).items).filter((t) => t.beats).map((t) => t.check?.status);
  const downloads = (source: ReturnType<typeof fakeSource>) => source.calls.filter((c) => c.url.endsWith('/download.fit')).length;

  it('finds them right, and looks once per version of a workout', async () => {
    const source = fakeSource();
    await round(source);
    const found = await checks();
    expect(found.length).toBeGreaterThan(0);
    expect(new Set(found)).toEqual(new Set(['ok']));
    const n = downloads(source);
    await round(source);
    expect(downloads(source)).toBe(n);
    await SettingsRepo.set({ heartRate: { lthr: 172 } });
    await round(source);
    expect(downloads(source)).toBeGreaterThan(n);
  });

  it('sees that another threshold was used', async () => {
    const source = fakeSource({ converts: 150 });
    await round(source);
    expect(new Set(await checks())).toEqual(new Set(['off']));
  });

  it('tries again after a failure, and calls an unreadable file unknown', async () => {
    const source = fakeSource({ files: 'down' });
    expect((await round(source)).status).toBe('ok');
    expect(new Set(await checks())).toEqual(new Set([undefined]));
    source.held.files = 'rubbish';
    await round(source);
    expect(new Set(await checks())).toEqual(new Set(['unknown']));
  });
});
