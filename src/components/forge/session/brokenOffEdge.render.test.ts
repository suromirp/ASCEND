// Edge cases of a training that is broken off, rendered without a DOM where possible. What needs a mounted component
// (an effect, a tap) is a pure step in `forgeSession.ts` with its own tests; here only that the component uses that
// step. Made-up trainings and times.
(globalThis as unknown as { process: { env: Record<string, string> } }).process.env.TZ = 'Europe/Amsterdam';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { SessionTemplate } from '../../../models/training';
import type { WorkoutExercise } from '../../../engine/forge/session/forgeWorkout/workoutRow';
import { afterChoiceClose, askBreakNow, choiceSheetSeesGone, finishDayChoices, finishDayDefault, GONE_NEXT_TEXT, pillSlot, rememberDismiss, SESSION_GONE_TEXT } from '../../../engine/forge/session/forgeSession';
import { toISODate } from '../../../utils/dates';
import clockSrc from './useForgeClock.ts?raw';
import choiceSrc from './SessionChoiceSheet.tsx?raw';
import pillSrc from './SessionPill.tsx?raw';
import appSrc from '../../../App.tsx?raw';
import uiSrc from '../../core/TextButton.tsx?raw';

vi.mock('../../core/Portal', () => ({ Portal: ({ children }: { children: ReactNode }) => children }));
vi.mock('../../core/motion', () => ({ useMotionMode: () => 'full' }));
vi.mock('../../../state/AppDataContext', () => ({ useAppData: () => ({ templates: [], settings: {} }) }));

const { FinishSheet } = await import('./FinishSheet');
const { GoneNote } = await import('./SessionChoiceSheet');

const dayOf = (ms: number) => toISODate(new Date(ms));
const at = (iso: string) => Date.parse(iso);

afterEach(() => {
  vi.useRealTimers();
});

describe('1. Long interruption: the closed sheet is remembered', () => {
  it('closing without an answer remembers the silence; the minute tick then does not ask again, a return does', () => {
    const last = at('2026-11-17T21:30:00Z');
    const dismissedFor = rememberDismiss({ asking: true, lastActionAt: last });
    expect(dismissedFor).toBe(last);
    expect(askBreakNow({ gapMs: 3 * 3_600_000, source: 'tik', lastActionAt: last, dismissedFor })).toBe(false);
    expect(askBreakNow({ gapMs: 3 * 3_600_000, source: 'terug', lastActionAt: last, dismissedFor })).toBe(true);
    // A new action and then a long silence again is a new silence, so that one asks.
    expect(askBreakNow({ gapMs: 3 * 3_600_000, source: 'tik', lastActionAt: last + 60_000, dismissedFor })).toBe(true);
  });

  it('closing while the question was not open: what was remembered stays (second attempt changes nothing)', () => {
    const last = at('2026-11-17T21:30:00Z');
    expect(rememberDismiss({ asking: false, lastActionAt: last + 5_000, dismissedFor: last })).toBe(last);
    expect(rememberDismiss({ asking: false, lastActionAt: last })).toBeUndefined();
  });

  it('the hook uses this step and passes the remembered value on to askBreakNow', () => {
    expect(clockSrc).toMatch(/dismissedFor\.current = rememberDismiss\(\{ asking: asking\.current, lastActionAt: lastAction\.current/);
    expect(clockSrc).toMatch(/askBreakNow\(\{[^}]*dismissedFor: dismissedFor\.current/);
  });
});

const template = { id: 'tpl_upper_a', name: 'Bovenlichaam A', type: 'strength', exercises: [] } as unknown as SessionTemplate;
const workoutTicked = (doneAt: number[]): WorkoutExercise[] => [
  {
    slot: 'a',
    exerciseId: 'a',
    name: 'Bankdrukken',
    known: true,
    restSec: 120,
    rows: doneAt.map((t, i) => ({ id: `r${i}`, kind: 'work', target: { repsLow: 8, repsHigh: 10 }, done: true, doneAt: t })),
  } as unknown as WorkoutExercise,
];
const finish = (o: { workout: WorkoutExercise[]; plannedSessionId?: string; scheduledDate?: string }) =>
  renderToStaticMarkup(
    createElement(FinishSheet, {
      template,
      readOnly: false,
      workout: o.workout,
      elapsedSeconds: 45 * 60,
      defaultMinutes: 60,
      ...(o.plannedSessionId ? { plannedSessionId: o.plannedSessionId } : {}),
      ...(o.scheduledDate ? { scheduledDate: o.scheduledDate } : {}),
      onClose: () => undefined,
      onSave: async () => true,
    }),
  );
const pressed = (html: string) => [...html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([^<]*)</g)].map((m) => m[1]);
const dayButtons = (html: string) => [...html.matchAll(/<button[^>]*aria-pressed="(?:true|false)"[^>]*class="st-chip[^"]*"[^>]*>([^<]*)</g)].map((m) => m[1]);

describe('2. FinishSheet: the choice of the last tap, rendered', () => {
  it('a separate training from yesterday: the field Gedaan op is on the day of your last set', () => {
    vi.useFakeTimers();
    // a Wednesday, 08:00 in Amsterdam
    vi.setSystemTime(at('2026-11-18T07:00:00Z'));
    const html = finish({ workout: workoutTicked([at('2026-11-17T21:40:00Z'), at('2026-11-17T22:10:00Z')]) });
    expect(html).toContain('Gedaan op');
    expect(html).toMatch(/<input type="date"[^>]*value="2026-11-17"/);
  });

  it('a separate training from today: today', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at('2026-11-18T19:00:00Z'));
    const html = finish({ workout: workoutTicked([at('2026-11-18T18:30:00Z')]) });
    expect(html).toMatch(/<input type="date"[^>]*value="2026-11-18"/);
  });
});

describe('3. A planned training a day earlier or later: the new log gets the day of the last set', () => {
  it('a day later: planned Mon 16, done Tue 17, finished Tue 17. Was Mon 16, now Tue 17', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at('2026-11-17T19:00:00Z'));
    const lastTickAt = at('2026-11-17T18:40:00Z');
    expect(finishDayDefault({ today: '2026-11-17', plannedSessionId: 'ps1', scheduledDate: '2026-11-16', lastTickAt, dayOf })).toBe('2026-11-17');
    const html = finish({ workout: workoutTicked([lastTickAt]), plannedSessionId: 'ps1', scheduledDate: '2026-11-16' });
    expect(pressed(html)).toEqual(['vandaag']);
    expect(dayButtons(html)).toEqual(['ma 16 november', 'vandaag']);
  });

  it('a day earlier: planned Wed 18, done Tue 17, finished Wed 18 (draft overnight). Was Wed 18, now Tue 17', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at('2026-11-18T07:00:00Z'));
    const lastTickAt = at('2026-11-17T19:30:00Z');
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-18', lastTickAt, dayOf })).toBe('2026-11-17');
    const html = finish({ workout: workoutTicked([lastTickAt]), plannedSessionId: 'ps1', scheduledDate: '2026-11-18' });
    // Planned today, the set was yesterday: there is a choice.
    expect(dayButtons(html)).toEqual(['di 17 november', 'vandaag']);
    expect(pressed(html)).toEqual(['di 17 november']);
  });

  it('done a day earlier and finished the same day: planned Thu 19, all Wed 18. Today, no choice needed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(at('2026-11-18T20:00:00Z'));
    const lastTickAt = at('2026-11-18T19:30:00Z');
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-19', lastTickAt, dayOf })).toBe('2026-11-18');
    const html = finish({ workout: workoutTicked([lastTickAt]), plannedSessionId: 'ps1', scheduledDate: '2026-11-19' });
    expect(html).not.toContain('Gedaan op');
  });

  it('across midnight in Amsterdam: 23:59 is still the day before, 00:00 is the day after, unless it was planned the evening before', () => {
    // Winter time: 22:59 UTC is 23:59 in Amsterdam, and 23:00 UTC is 00:00 on the next day.
    const before = at('2026-11-17T22:59:00Z');
    const after = at('2026-11-17T23:00:00Z');
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-18', lastTickAt: before, dayOf })).toBe('2026-11-17');
    expect(finishDayDefault({ today: '2026-11-18', lastTickAt: after, dayOf })).toBe('2026-11-18');
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-16', lastTickAt: after, dayOf })).toBe('2026-11-18');
    expect(finishDayDefault({ today: '2026-11-18', plannedSessionId: 'ps1', scheduledDate: '2026-11-17', lastTickAt: after, dayOf })).toBe('2026-11-17');
    // Summer time: 21:59 UTC is 23:59 in Amsterdam.
    expect(finishDayDefault({ today: '2027-07-01', plannedSessionId: 'ps1', scheduledDate: '2027-07-01', lastTickAt: at('2027-06-30T21:59:00Z'), dayOf })).toBe('2027-06-30');
    expect(finishDayDefault({ today: '2027-07-01', plannedSessionId: 'ps1', scheduledDate: '2027-06-30', lastTickAt: at('2027-06-30T22:00:00Z'), dayOf })).toBe('2027-06-30');
  });

  it('the buttons: planned day, day of the set and today, old to new; never a planned day after today', () => {
    const lastTickAt = at('2026-11-17T18:00:00Z');
    expect(finishDayChoices({ today: '2026-11-18', scheduledDate: '2026-11-16', lastTickAt, dayOf })).toEqual(['2026-11-16', '2026-11-17', '2026-11-18']);
    expect(finishDayChoices({ today: '2026-11-18', scheduledDate: '2026-11-20', lastTickAt, dayOf })).toEqual(['2026-11-17', '2026-11-18']);
    expect(finishDayChoices({ today: '2026-11-18', scheduledDate: '2026-11-18', dayOf })).toEqual([]);
  });

  it('the training stays linked: Afronden passes the planned session along, only the day follows the work', async () => {
    const { forgeLogInput } = await import('./forgeFinishLog');
    const input = forgeLogInput({
      template,
      variant: 'standard' as never,
      extra: { minutes: 45, pain: [], notes: '', doneOn: '2026-11-17' },
      workout: workoutTicked([at('2026-11-17T18:40:00Z')]),
      readOnly: false,
      plannedSessionId: 'ps1',
      plannedStill: true,
      gymProfileId: 'gym1',
      forgeLog: [],
    });
    expect(input.plannedSessionId).toBe('ps1');
    expect(input.completedDate).toBe('2026-11-17');
  });
});

describe('4. Begrepen on Er loopt nog een training: the chosen training starts', () => {
  it('away and a follow-up: the follow-up (the new training), not close', () => {
    expect(afterChoiceClose({ discarded: false, gone: true, hasNext: true, choice: null })).toBe('next');
    expect(afterChoiceClose({ discarded: true, gone: false, hasNext: true, choice: null })).toBe('next');
    // Without a next training (the pill): close.
    expect(afterChoiceClose({ discarded: false, gone: true, hasNext: false, choice: null })).toBe('close');
    // Cancelling or swiping away without a choice: close. A choice: open Forge.
    expect(afterChoiceClose({ discarded: false, gone: false, hasNext: true, choice: null })).toBe('close');
    expect(afterChoiceClose({ discarded: false, gone: false, hasNext: true, choice: 'finish' })).toBe('open');
  });

  it('the sheet says honestly what Begrepen does when there is a follow-up, and nothing extra without one', () => {
    const withNext = renderToStaticMarkup(createElement(GoneNote, { next: true }));
    expect(withNext).toContain(SESSION_GONE_TEXT);
    expect(withNext).toContain(GONE_NEXT_TEXT);
    expect(renderToStaticMarkup(createElement(GoneNote, { next: false }))).not.toContain(GONE_NEXT_TEXT);
  });

  it('the sheet uses that step; a missed tap on Begrepen (late, second time) goes the same way', () => {
    expect(choiceSrc).toMatch(/afterChoiceClose\(\{ discarded: discarded\.current, gone: goneRef\.current, hasNext: !!onDiscarded/);
    expect(choiceSrc).toContain('<GoneNote next={!!onDiscarded} />');
    // Gone is in a ref (for closing) and in the state (for the screen), always together.
    expect(choiceSrc.match(/setGone\(true\)/g)).toHaveLength(1);
  });
});

describe('5. The pill: if the training disappears while the sheet is open, the sheet says so', () => {
  it('pillSlot keeps the sheet with the last state, the pill itself goes away', () => {
    const keyOf = (s: string) => s;
    expect(pillSlot({ live: 'a', last: 'a', sheetOpen: false, keyOf })).toEqual({ session: 'a', gone: false });
    expect(pillSlot({ live: undefined, last: 'a', sheetOpen: true, keyOf })).toEqual({ session: 'a', gone: true });
    expect(pillSlot({ live: undefined, last: 'a', sheetOpen: false, keyOf })).toBeUndefined();
  });

  it('the sheet says gone, except if it removed it itself or already made a choice', () => {
    expect(choiceSheetSeesGone({ stillThere: false, discarded: false, picked: false })).toBe(true);
    expect(choiceSheetSeesGone({ stillThere: false, discarded: true, picked: false })).toBe(false);
    expect(choiceSheetSeesGone({ stillThere: false, discarded: false, picked: true })).toBe(false);
    expect(choiceSheetSeesGone({ stillThere: true, discarded: false, picked: false })).toBe(false);
  });

  it('App, pill and sheet are connected like this: the place, listening to the storage and the sentence', () => {
    expect(appSrc).toContain('<SessionPillSlot session={pill} />');
    expect(appSrc).not.toContain('{pill && <SessionPill ');
    expect(pillSrc).toContain('pillSlot({ live: session, last: last ?? session, sheetOpen, keyOf: sessionIdentity })');
    expect(pillSrc).toContain('vanished={gone}');
    expect(choiceSrc).toContain('subscribeSession(() => checkGone.current())');
    expect(choiceSrc).toMatch(/if \(vanished\) checkGone\.current\(\)/);
  });
});

describe('6. The red Verwijderen in the confirmation is the primitive TextButton with the danger style', () => {
  it('no loose button anymore in SessionChoiceSheet, and the colour comes from TextButton', () => {
    expect(choiceSrc).not.toMatch(/<button\b/);
    expect(choiceSrc).toMatch(/<TextButton tone="danger" onClick=\{\(\) => tapDiscard\(close\)\} className="flex-1 justify-center rounded-xl border"/);
    expect(uiSrc).toContain("danger: 'var(--color-danger-text)'");
  });
});
