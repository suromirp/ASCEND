// Made-up trainings and times. The part about the time zone of the phone runs in five time zones.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { logsNotInBackup } from '../../../storage/integrations/backupPreview';
import type { SessionTemplate } from '../../../models/training';
import { lastWorkMoment } from '../../../engine/forge/session/forgeWorkout/workoutLog';
import { tickAllRows, tickRow } from '../../../engine/forge/session/forgeWorkout/tickRow';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { finishCompletedAt, nextPillLast, pillSlot, sessionIdentity } from '../../../engine/forge/session/forgeSession';
import { mergeDraft } from '../../../engine/forge/session/forgeInput';
import { addDays, toISODate } from '../../../utils/dates';
import { forgeLogInput } from './forgeFinishLog';

const dayOf = (ms: number) => toISODate(new Date(ms));
// without a Z: the time of the phone
const local = (s: string) => new Date(s).getTime();

const plan = (n: number): WorkoutExercise[] => [
  { slot: 'a', exerciseId: 'a', name: 'Bankdrukken', known: true, restSec: 120, rows: Array.from({ length: n }, (_, i) => ({ id: `r${i}`, kind: 'work', target: { repsLow: 8, repsHigh: 10, weightKg: 60 }, reps: 8, weightKg: 60, done: false })) } as unknown as WorkoutExercise,
];
const template = { id: 'tpl_upper_a', name: 'Bovenlichaam A', type: 'strength', exercises: [] } as unknown as SessionTemplate;
const base = { template, variant: 'full' as const, readOnly: false, plannedSessionId: 'ps1', plannedStill: true, gymProfileId: 'g1', forgeLog: [] };
const extra = (doneOn: string) => ({ minutes: 50, pain: [], notes: '', doneOn });

const ZONES = ['Europe/Amsterdam', 'Europe/Lisbon', 'Pacific/Auckland', 'America/Los_Angeles', 'Asia/Kolkata'];
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;
const ORIGINAL_TZ = env.TZ;

for (const zone of ZONES) describe(`finishCompletedAt: edges in the time zone of the phone (${zone})`, () => {
  beforeAll(() => { env.TZ = zone; });
  afterAll(() => { if (ORIGINAL_TZ === undefined) delete env.TZ; else env.TZ = ORIGINAL_TZ; });
  // Moments around midnight and around every clock change of the year (Europe, the US, New Zealand), plus ordinary
  // days.
  const days = ['2026-03-08', '2026-03-29', '2026-04-05', '2026-09-27', '2026-10-25', '2026-11-01', '2026-11-15', '2026-12-31', '2027-01-01'];
  const clocks = ['00:00:00', '00:00:30', '00:59:59', '01:30:00', '02:30:00', '03:00:01', '11:59:59', '12:00:00', '12:00:01', '23:59:30'];
  const nowsHere = () => days.flatMap((d) => clocks.map((c) => local(`${d}T${c}`))).filter(Number.isFinite);

  it('the time zone is really in this block', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone);
  });

  it('never later than now, never a day other than completedDate, and the moment of the set if it fell on that day', () => {
    let n = 0;
    for (const now of nowsHere()) {
      const today = dayOf(now);
      for (let back = 0; back <= 3; back++) {
        const doneOn = addDays(today, -back);
        const works = [undefined, now - 1, now - 30_000, now - 3_600_000, now - 86_400_000, now - 2 * 86_400_000 - 1_800_000, now + 60_000, Number.NaN, local(`${doneOn}T00:00:00`), local(`${doneOn}T23:59:59`)];
        for (const lastWorkAt of works) {
          const iso = finishCompletedAt({ doneOn, today, now, ...(lastWorkAt !== undefined ? { lastWorkAt } : {}), dayOf });
          const ms = Date.parse(iso);
          expect(Number.isFinite(ms)).toBe(true);
          expect(ms, `${iso} nu ${new Date(now).toISOString()}`).toBeLessThanOrEqual(now);
          expect(dayOf(ms), `${doneOn} ${iso}`).toBe(doneOn);
          if (back > 0 && lastWorkAt !== undefined && Number.isFinite(lastWorkAt) && lastWorkAt <= now && dayOf(lastWorkAt) === doneOn) expect(ms).toBe(lastWorkAt);
          if (back === 0) expect(ms).toBe(now);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(3000);
  });

  it('the sheet opened at 23:59 and saved at 00:00:30: the log of yesterday gets the last set, not now', () => {
    const tick = local('2026-11-14T23:40:00');
    const w = tickRow(plan(1), 'a', 'r0', tick).workout;
    const input = forgeLogInput({ ...base, extra: extra('2026-11-14'), workout: w, now: local('2026-11-15T00:00:30') });
    expect(input.completedAt).toBe(new Date(tick).toISOString());
    expect(dayOf(Date.parse(input.completedAt!))).toBe(input.completedDate);
  });

  it('ticking off without sets across midnight: 12:00 on the chosen day', () => {
    const input = forgeLogInput({ ...base, readOnly: true, extra: extra('2026-11-14'), workout: plan(1), now: local('2026-11-15T00:00:30') });
    expect(input.completedAt).toBe(new Date(local('2026-11-14T12:00:00')).toISOString());
  });

  it('an invalid day falls back to now, never to an invalid time', () => {
    const now = local('2026-11-15T10:00:00');
    expect(finishCompletedAt({ doneOn: '', today: '2026-11-15', now, dayOf })).toBe(new Date(now).toISOString());
    expect(finishCompletedAt({ doneOn: '2026-02-31', today: '2026-11-15', now, dayOf })).toBe(new Date(Math.min(now, local('2026-02-31T12:00:00') || now)).toISOString());
  });

  it('moet 1: sets on Monday evening and one after midnight, Monday chosen: the last set of Monday, not 12:00', () => {
    let w = plan(3);
    const mon1 = local('2026-11-16T22:50:00');
    const mon2 = local('2026-11-16T23:40:00');
    w = tickRow(w, 'a', 'r0', mon1).workout;
    w = tickRow(w, 'a', 'r1', mon2).workout;
    w = tickRow(w, 'a', 'r2', local('2026-11-17T00:10:00')).workout;
    const input = forgeLogInput({ ...base, extra: extra('2026-11-16'), workout: w, now: local('2026-11-17T00:20:00') });
    expect(input.completedAt).toBe(new Date(mon2).toISOString());
  });

  it('moet 2: a log of yesterday that was finished after a backup from this morning counts as not in the backup', () => {
    const w = tickRow(plan(1), 'a', 'r0', local('2026-11-14T19:00:00')).workout;
    const input = forgeLogInput({ ...base, extra: extra('2026-11-14'), workout: w, now: local('2026-11-15T09:00:00') });
    // The time is before the backup, but the log is not in it, so it counts by id.
    expect(input.completedAt! < new Date(local('2026-11-15T08:00:00')).toISOString()).toBe(true);
    expect(logsNotInBackup([{ id: 'oud' }, { id: 'nieuw' }], [{ id: 'oud' }])).toBe(1);
    expect(logsNotInBackup([{ id: 'oud' }], [{ id: 'oud' }, { id: 'weg' }])).toBe(0);
  });
});

describe('firstDoneAt stays in the draft', () => {
  it('is nowhere in what Afronden sends to logSession, not after off and on, all off and on and a reloaded draft either', () => {
    let w = plan(3);
    w = tickAllRows(w, 'a', local('2026-11-14T19:00:00')).workout;
    w = tickAllRows(w, 'a', local('2026-11-15T09:00:00')).workout;
    w = tickAllRows(w, 'a', local('2026-11-15T09:00:05')).workout;
    w = tickRow(w, 'a', 'r1', local('2026-11-15T09:01:00')).workout;
    w = mergeDraft(JSON.parse(JSON.stringify(w)) as WorkoutExercise[], plan(3));
    expect(JSON.stringify(w)).toContain('firstDoneAt');
    const input = forgeLogInput({ ...base, extra: extra('2026-11-14'), workout: w, now: local('2026-11-15T09:05:00') });
    expect(JSON.stringify(input)).not.toContain('firstDoneAt');
    expect(input.strengthData![0].sets).toHaveLength(2);
  });
});

describe('two tabs at once', () => {
  interface S { pointer: { key: string }; startedAt: number; doneSets?: number }
  // The place of the pill as `SessionPillSlot` draws it: the step, then the place, until the state no longer changes.
  function slotOf(state: { last: S | undefined; sheetOpen: boolean }, live: S | undefined) {
    for (let i = 0; i < 5; i++) {
      const keep = nextPillLast({ live, last: state.last, sheetOpen: state.sheetOpen, keyOf: sessionIdentity });
      if (keep === state.last) break;
      state.last = keep;
      if (i === 4) throw new Error('de plek van de pil komt niet tot rust');
    }
    return pillSlot({ live, last: state.last ?? live, sheetOpen: state.sheetOpen, keyOf: sessionIdentity });
  }
  const a: S = { pointer: { key: 'ps_a' }, startedAt: 100 };
  const b: S = { pointer: { key: 'ps_b' }, startedAt: 200 };

  it('tab 1 has the choice sheet of A open; tab 2 deletes A, starts B, ticks off, finishes B and starts A again', () => {
    const st = { last: a as S | undefined, sheetOpen: true };
    const seen: string[] = [];
    const steps: (S | undefined)[] = [a, { ...a, doneSets: 2 }, undefined, b, { ...b, doneSets: 1 }, undefined, { pointer: { key: 'ps_a' }, startedAt: 300 }];
    for (const live of steps) {
      const slot = slotOf(st, live)!;
      seen.push(`${sessionIdentity(slot.session)}:${slot.gone ? 'weg' : 'live'}`);
      // The open sheet never shows another session than the one it opened for.
      expect(sessionIdentity(slot.session)).toBe(sessionIdentity(a));
    }
    expect(seen.slice(2).every((s) => s.endsWith('weg'))).toBe(true);
    // The sheet is closed: the pill is the live session. A started again is another session with a key of its own.
    st.sheetOpen = false;
    const after = slotOf(st, steps.at(-1))!;
    expect(after).toEqual({ session: steps.at(-1), gone: false });
    expect(sessionIdentity(after.session)).not.toBe(sessionIdentity(a));
  });

  it('sheet closed in tab 1 and nothing live anymore: no pill, and a later B is just B', () => {
    const st = { last: a as S | undefined, sheetOpen: false };
    expect(slotOf(st, undefined)).toBeUndefined();
    expect(slotOf(st, b)).toEqual({ session: b, gone: false });
  });

  it('tab 2 turns a set off and on on Wednesday, tab 1 still has the state of Monday: both suggest Monday', () => {
    const mon = local('2026-11-16T19:00:00');
    const wed = local('2026-11-18T08:00:00');
    const tab1 = tickRow(plan(2), 'a', 'r0', mon).workout;
    let tab2 = JSON.parse(JSON.stringify(tab1)) as WorkoutExercise[];
    tab2 = tickRow(tab2, 'a', 'r0', wed).workout;
    tab2 = tickRow(tab2, 'a', 'r0', wed + 5_000).workout;
    expect(dayOf(lastWorkMoment(tab1)!)).toBe('2026-11-16');
    expect(dayOf(lastWorkMoment(tab2)!)).toBe('2026-11-16');
    // Tab 1 reloads the draft that tab 2 wrote.
    const reloaded = mergeDraft(JSON.parse(JSON.stringify(tab2)) as WorkoutExercise[], plan(2));
    expect(dayOf(lastWorkMoment(reloaded)!)).toBe('2026-11-16');
    const one = forgeLogInput({ ...base, extra: extra('2026-11-16'), workout: tab1, now: wed + 60_000 });
    const two = forgeLogInput({ ...base, extra: extra('2026-11-16'), workout: reloaded, now: wed + 90_000 });
    // Whichever of the two saves: the same time. `logSession` lets at most one through per planned session.
    expect(one.completedAt).toBe(two.completedAt);
    expect(one.completedAt).toBe(new Date(mon).toISOString());
  });
});
