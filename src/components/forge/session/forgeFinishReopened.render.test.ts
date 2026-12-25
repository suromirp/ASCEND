// Made-up trainings and times.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SessionTemplate } from '../../../models/training';
import { lastWorkMoment, toStrengthData } from '../../../engine/forge/session/forgeWorkout/workoutLog';
import { tickAllRows, tickRow } from '../../../engine/forge/session/forgeWorkout/tickRow';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { finishCompletedAt, finishDayChoices, finishDayDefault, nextPillLast, pillSlot, sessionIdentity } from '../../../engine/forge/session/forgeSession';
import { mergeDraft } from '../../../engine/forge/session/forgeInput';
import { toISODate } from '../../../utils/dates';
import finishSrc from './FinishSheet.tsx?raw';
import pillSrc from './SessionPill.tsx?raw';

vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ templates: [], settings: {} }) }));

const { FinishSheet } = await import('./FinishSheet');
const { forgeLogInput } = await import('./forgeFinishLog');

const at = (iso: string) => Date.parse(iso);
const dayOf = (ms: number) => toISODate(new Date(ms));

afterEach(() => {
  vi.useRealTimers();
});

const plan = (n: number): WorkoutExercise[] => [
  {
    slot: 'a',
    exerciseId: 'a',
    name: 'Bankdrukken',
    known: true,
    restSec: 120,
    rows: Array.from({ length: n }, (_, i) => ({ id: `r${i}`, kind: 'work', target: { repsLow: 8, repsHigh: 10, weightKg: 60 }, done: false })),
  } as unknown as WorkoutExercise,
];

const template = { id: 'tpl_upper_a', name: 'Bovenlichaam A', type: 'strength', exercises: [] } as unknown as SessionTemplate;
const finish = (workout: WorkoutExercise[], plannedSessionId?: string, scheduledDate?: string) =>
  renderToStaticMarkup(
    createElement(FinishSheet, {
      template,
      readOnly: false,
      workout,
      elapsedSeconds: 45 * 60,
      defaultMinutes: 60,
      ...(plannedSessionId ? { plannedSessionId } : {}),
      ...(scheduledDate ? { scheduledDate } : {}),
      onClose: () => undefined,
      onSave: async () => true,
    }),
  );
const pressed = (html: string) => [...html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([^<]*)</g)].map((m) => m[1]);

// Planned and done on Monday; on Wednesday, before finishing, one set is unticked and ticked again.
const mon = at('2026-11-16T18:00:00Z');
const wed = at('2026-11-18T19:00:00Z');
function mondayThenRetick(): WorkoutExercise[] {
  let w = plan(3);
  w = tickRow(w, 'a', 'r0', mon).workout;
  w = tickRow(w, 'a', 'r1', mon + 180_000).workout;
  w = tickRow(w, 'a', 'r2', mon + 360_000).workout;
  // off
  w = tickRow(w, 'a', 'r1', wed).workout;
  // and on again
  w = tickRow(w, 'a', 'r1', wed + 5_000).workout;
  return w;
}

describe('Ticking a set off again does not move the day of Afronden', () => {
  it('ticked off again counts at the first time: the last real work stays Monday', () => {
    const w = mondayThenRetick();
    expect(lastWorkMoment(w)).toBe(mon + 360_000);
    const lastTickAt = lastWorkMoment(w)!;
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-16', lastTickAt, dayOf })).toBe('2026-11-16');
    expect(finishDayChoices({ today: '2026-11-18', scheduledDate: '2026-11-16', lastTickAt, dayOf })).toEqual(['2026-11-16', '2026-11-18']);
  });

  it('rendered: Monday is on, today can be chosen', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at('2026-11-18T19:10:00Z'));
    const html = finish(mondayThenRetick(), 'ps1', '2026-11-16');
    expect(pressed(html)).toEqual(['ma 16 november']);
  });

  it('a new set on Wednesday is new work: then Wednesday', () => {
    let w = plan(4);
    w = tickRow(w, 'a', 'r0', mon).workout;
    w = tickRow(w, 'a', 'r1', wed).workout;
    expect(dayOf(lastWorkMoment(w)!)).toBe('2026-11-18');
  });

  it('all off and on again with the box above the column: then the first time too', () => {
    let w = plan(2);
    w = tickAllRows(w, 'a', mon).workout;
    // all off
    w = tickAllRows(w, 'a', wed).workout;
    // all on
    w = tickAllRows(w, 'a', wed + 1_000).workout;
    expect(lastWorkMoment(w)).toBe(mon);
  });

  it('only ticked rows count, also with a damaged draft with a moment on an open row', () => {
    const w = plan(2);
    const broken = [{ ...w[0], rows: [{ ...w[0].rows[0], done: true, doneAt: mon }, { ...w[0].rows[1], done: false, doneAt: wed, firstDoneAt: wed }] }] as WorkoutExercise[];
    expect(lastWorkMoment(broken)).toBe(mon);
    expect(lastWorkMoment(plan(2))).toBeUndefined();
  });

  it('the moment of the first time does not go into the log: SetLog.at stays the moment of ticking off', () => {
    const sets = toStrengthData(mondayThenRetick())![0].sets;
    expect(sets.map((s) => s.at)).toEqual([new Date(mon).toISOString(), new Date(wed + 5_000).toISOString(), new Date(mon + 360_000).toISOString()]);
    expect(JSON.stringify(sets)).not.toContain('firstDoneAt');
  });

  it('FinishSheet reads the moment through the engine, not from every row itself', () => {
    expect(finishSrc).toContain('lastWorkMoment(workout)');
    expect(finishSrc).not.toMatch(/r\.doneAt/);
  });
});

describe('The choice sheet of the pill never gets another training', () => {
  const a = { pointer: { key: 'tpl_a' }, startedAt: 1 };
  const a2 = { pointer: { key: 'tpl_a' }, startedAt: 1, doneSets: 3 };
  const b = { pointer: { key: 'tpl_b' }, startedAt: 2 };
  const keyOf = sessionIdentity;

  it('A deleted and B started right away while the sheet of A is open: the sheet keeps A and says gone', () => {
    expect(pillSlot({ live: b, last: a, sheetOpen: true, keyOf })).toEqual({ session: a, gone: true });
  });

  it('a new state of the same training is no other training', () => {
    expect(pillSlot({ live: a2, last: a, sheetOpen: true, keyOf })).toEqual({ session: a2, gone: false });
  });

  it('the same training started again (other moment) is another session', () => {
    expect(sessionIdentity({ pointer: { key: 'tpl_a' }, startedAt: 1 })).not.toBe(sessionIdentity({ pointer: { key: 'tpl_a' }, startedAt: 5 }));
  });

  it('sheet closed: just the live training', () => {
    expect(pillSlot({ live: b, last: a, sheetOpen: false, keyOf })).toEqual({ session: b, gone: false });
  });

  it('the pill and the choice sheet have the key of the session', () => {
    expect(pillSrc).toContain('<SessionPill key={sessionIdentity(slot.session)}');
    expect(pillSrc).toContain('<SessionChoiceSheet key={sessionIdentity(session)}');
  });
});

describe('The day buttons at Gedaan op are the primitive Chip', () => {
  it('rendered as st-chip, quiet (Opslaan is the accent), at least 44 px via the class', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at('2026-11-17T19:00:00Z'));
    let w = plan(1);
    w = tickRow(w, 'a', 'r0', at('2026-11-17T18:40:00Z')).workout;
    const html = finish(w, 'ps1', '2026-11-16');
    const chips = [...html.matchAll(/<button[^>]*class="st-chip quiet"[^>]*>([^<]*)</g)].map((m) => m[1]);
    expect(chips).toEqual(['ma 16 november', 'vandaag']);
    expect(finishSrc).not.toMatch(/rounded-full border px-3/);
  });
});

describe('Reviewer: the place of the pill and the draft', () => {
  const a = { pointer: { key: 'tpl_a' }, startedAt: 1 };
  const a2 = { pointer: { key: 'tpl_a' }, startedAt: 1, doneSets: 3 };
  const b = { pointer: { key: 'tpl_b' }, startedAt: 2 };
  const keyOf = sessionIdentity;

  it('a series: sheet open on A, B arrives, sheet closed, A2 never again', () => {
    // The sheet is open on A, and A gets a new state: it takes that over.
    let last = nextPillLast({ live: a2, last: a, sheetOpen: true, keyOf });
    expect(last).toBe(a2);
    // B starts while the sheet is open: the place keeps A, and the sheet says it is gone.
    last = nextPillLast({ live: b, last, sheetOpen: true, keyOf });
    expect(last).toBe(a2);
    expect(pillSlot({ live: b, last, sheetOpen: true, keyOf })).toEqual({ session: a2, gone: true });
    // The sheet is closed: now B.
    last = nextPillLast({ live: b, last, sheetOpen: false, keyOf });
    expect(last).toBe(b);
    expect(pillSlot({ live: b, last, sheetOpen: false, keyOf })).toEqual({ session: b, gone: false });
    // No live session: the last state stays, for an open sheet.
    expect(nextPillLast({ live: undefined, last: b, sheetOpen: true, keyOf })).toBe(b);
  });

  it('the component uses this step', () => {
    expect(pillSrc).toContain('nextPillLast({ live: session, last, sheetOpen, keyOf: sessionIdentity })');
  });

  it('an exercise with only disabled sets keeps firstDoneAt on a new plan and after saving and reloading', () => {
    let w = plan(2);
    w = tickRow(w, 'a', 'r0', mon).workout;
    // off again
    w = tickRow(w, 'a', 'r0', wed).workout;
    const stored = JSON.parse(JSON.stringify(w)) as WorkoutExercise[];
    const merged = mergeDraft(stored, plan(2));
    expect(merged[0].rows[0].firstDoneAt).toBe(mon);
    const again = tickRow(merged, 'a', 'r0', wed + 60_000).workout;
    expect(lastWorkMoment(again)).toBe(mon);
  });
});

describe('maintenance: completedAt belongs to the chosen day', () => {
  const base = { template, variant: 'full' as const, readOnly: false, plannedSessionId: 'ps1', plannedStill: true, gymProfileId: 'g1', forgeLog: [] };
  const extra = (doneOn: string) => ({ minutes: 50, pain: [], notes: '', doneOn });

  it('leg day Monday evening, finished Wednesday morning on Monday: the timestamp of the last set', () => {
    let w = plan(2);
    w = tickRow(w, 'a', 'r0', mon).workout;
    w = tickRow(w, 'a', 'r1', mon + 600_000).workout;
    const input = forgeLogInput({ ...base, extra: extra('2026-11-16'), workout: w, now: at('2026-11-18T07:00:00Z') });
    expect(input.completedDate).toBe('2026-11-16');
    expect(input.completedAt).toBe(new Date(mon + 600_000).toISOString());
  });

  it('an earlier day without a set on that day: 12:00 on that day, not now', () => {
    let w = plan(1);
    // the set was on Wednesday, Monday is chosen
    w = tickRow(w, 'a', 'r0', wed).workout;
    const now = at('2026-11-18T20:00:00Z');
    const input = forgeLogInput({ ...base, extra: extra('2026-11-16'), workout: w, now });
    expect(input.completedAt).toBe(new Date('2026-11-16T12:00:00').toISOString());
    expect(dayOf(Date.parse(input.completedAt!))).toBe('2026-11-16');
  });

  it('today: the moment of saving, as always', () => {
    const now = at('2026-11-18T20:00:00Z');
    let w = plan(1);
    w = tickRow(w, 'a', 'r0', now - 60_000).workout;
    expect(forgeLogInput({ ...base, extra: extra('2026-11-18'), workout: w, now }).completedAt).toBe(new Date(now).toISOString());
  });

  it('never in the future and never a day next to completedDate, in Amsterdam across a week of days (five time zones: finishCompletedAt.edges.test.ts)', () => {
    const now = at('2026-11-18T09:30:00Z');
    for (let back = 0; back <= 7; back++) {
      for (const tickBack of [undefined, 0, 1, 2, 3]) {
        const today = dayOf(now);
        const d = new Date(now);
        d.setDate(d.getDate() - back);
        const doneOn = toISODate(d);
        const lastWorkAt = tickBack === undefined ? undefined : now - tickBack * 86_400_000 - 3_600_000;
        const iso = finishCompletedAt({ doneOn, today, now, ...(lastWorkAt !== undefined ? { lastWorkAt } : {}), dayOf });
        expect(Date.parse(iso)).toBeLessThanOrEqual(now);
        expect(dayOf(Date.parse(iso))).toBe(doneOn);
      }
    }
  });
});
