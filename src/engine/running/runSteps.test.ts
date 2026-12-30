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
  });

  it('a training in one piece is one step in its zone', () => {
    for (const id of ['tpl_long_run', 'tpl_easy_run']) expect(of(id), id).toEqual([expect.objectContaining({ part: 'easy', zone: 2 })]);
  });

  // One source: a second list would tell you something else than your watch.
  it.each(templates.map((t) => t.id))('lasts as long as on the watch: %s', (id) => {
    const watch = buildWatchWorkout(session(id), tpl(id), program, paces, { shortTest });
    const steps = of(id, { shortTest });
    if (!watch || !steps || steps.some((s) => s.seconds === undefined)) return;
    expect(steps.reduce((sum, s) => sum + s.seconds!, 0)).toBe(watch.movingTimeSec);
  });
});
