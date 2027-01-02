import { describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { buildWatchWorkout } from '../integrations/watchWorkout';
import { racePaces } from './racePaces';
import { runSteps } from './runSteps';
import { shortTestSessionIds } from './shortTest';

vi.hoisted(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-10-21T08:00:00'));
});

const { templates, program, plannedSessions } = buildDefaultProgramData();
const paces = racePaces([{ date: '2026-10-29', km: 5, minutes: 29 + 5 / 60 }]);
const tpl = (id: string) => templates.find((t) => t.id === id)!;
const session = (id: string) => plannedSessions.find((s) => s.templateId === id) ?? { ...plannedSessions[0], id: 'one', templateId: id };
const ids = shortTestSessionIds(plannedSessions, { answer: 'accepted', date: program.startDate, paceSecKm: 380 }, true);
const shortTest = { ids, paceSecKm: 380 };
const of = (id: string, options = {}) => runSteps({ session: session(id), template: tpl(id), program, paces, options });

describe('the steps of a guided run', () => {
  it('the easy run with the short test: warming up, the test at its pace, standing, the rest', () => {
    const run = plannedSessions.find((s) => ids.has(s.id))!;
    const steps = runSteps({ session: run, template: tpl('tpl_easy_run'), program, paces, options: { shortTest } })!;
    expect(steps.map((s) => [s.part, s.seconds])).toEqual([['warmup', 600], ['test', 240], ['stand', 60], ['easy', expect.any(Number)]]);
    expect((steps[1].pace!.fast + steps[1].pace!.slow) / 2).toBeCloseTo(380);
    expect(steps[3]).toMatchObject({ zone: 2 });
    expect(steps[3].free).toBeUndefined();
  });

  it('hard blocks have the pace of the watch, and recovery steers on nothing', () => {
    const steps = of('tpl_intervals')!;
    expect(steps.filter((s) => s.part === 'work').length).toBeGreaterThan(1);
    for (const s of steps) {
      if (s.part === 'work') expect(s.pace).toEqual(paces!.interval);
      if (s.part === 'recover') expect(s).toMatchObject({ free: true });
    }
  });

  it('a test over a distance waits for you', () => {
    const race = of('tpl_test_run')!.find((s) => s.part === 'race')!;
    expect(race.seconds).toBeUndefined();
    expect(race.meters).toBe(5000);
  });

  it('a training in one piece is one step in its zone', () => {
    for (const id of ['tpl_long_run', 'tpl_easy_run']) expect(of(id), id).toEqual([expect.objectContaining({ part: 'easy', zone: 2 })]);
  });

  it('a hill goes up and back down, with which time it is, and the phone follows you there', () => {
    const steps = of('tpl_hill_intervals')!;
    const times = steps.filter((s) => s.part === 'up').length;
    expect(times).toBeGreaterThan(3);
    expect(steps.slice(0, 4)).toMatchObject([{ part: 'warmup' }, { part: 'up', zone: 4, hill: true, turn: { n: 1, of: times } }, { part: 'down', free: true, hill: true, turn: { n: 1, of: times } }, { part: 'up', turn: { n: 2, of: times } }]);
    expect(steps.at(-1)).toMatchObject({ part: 'cooldown' });
    expect(steps.filter((s) => s.part === 'warmup' || s.part === 'cooldown').some((s) => s.hill)).toBe(false);
    expect(of('tpl_hills_descent')!.at(-1)).toMatchObject({ part: 'upDown', hill: true });
  });

  it('the flat version has no hill', () => {
    const steps = of('tpl_hill_intervals', { places: { [session('tpl_hill_intervals').id]: 'hill_blocks_flat' } })!;
    expect(steps.some((s) => s.hill || s.part === 'up')).toBe(false);
    expect(steps[1]).toMatchObject({ part: 'work', turn: { n: 1 } });
  });

  it('only a training on a hill is followed up and down', () => {
    for (const t of templates) if ((of(t.id) ?? []).some((s) => s.hill)) expect(['tpl_hill_intervals', 'tpl_hills_descent'], t.id).toContain(t.id);
  });

  it('a stride of 20 seconds goes by feel, and not on a heart rate that comes too late', () => {
    const strides = of('tpl_strides_run')!.filter((s) => s.part === 'stride');
    expect(strides.length).toBeGreaterThan(3);
    for (const s of strides) expect(s).toMatchObject({ seconds: 20, free: true });
  });

  it('two equal pieces after each other are one, without a number', () => {
    const steps = of('tpl_progression_run')!;
    expect(steps.map((s) => s.part)).toEqual(['easy', 'steady', 'cooldown']);
    expect(steps[1].turn).toBeUndefined();
  });

  it('zone 3 is steady and not fast', () => {
    const parts = of('tpl_progression_run')!.map((s) => s.part);
    expect(parts).toContain('steady');
    for (const t of templates) for (const s of of(t.id) ?? []) if (s.part === 'work') expect(s.zone, t.id).toBeGreaterThan(3);
  });

  // One source: a second list would tell you something else than your watch.
  it.each(templates.map((t) => t.id))('lasts as long as on the watch: %s', (id) => {
    const watch = buildWatchWorkout(session(id), tpl(id), program, paces, { shortTest });
    const steps = of(id, { shortTest });
    // Strength, a walk and a race do not go to the watch.
    if (!watch || !steps) return expect(['tpl_long_run', 'tpl_easy_run', 'tpl_intervals', 'tpl_tempo_run', 'tpl_progression_run', 'tpl_fartlek', 'tpl_strides_run', 'tpl_test_run']).not.toContain(id);
    if (steps.some((s) => s.seconds === undefined)) return expect(id).toBe('tpl_test_run');
    expect(steps.reduce((sum, s) => sum + s.seconds!, 0)).toBe(watch.movingTimeSec);
  });
});
