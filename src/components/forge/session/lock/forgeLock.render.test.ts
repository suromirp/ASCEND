// @vitest-environment happy-dom
// Forge on a locked phone, on the real training screen with a pretended phone: a set, the question, the rest, another
// exercise, and what asks for the code. A made-up training.

import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { createElement } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildDefaultProgramData } from '../../../../data/defaultProgram';
import type { SessionTemplate } from '../../../../models/training';

const { templates, program } = buildDefaultProgramData();
const template: SessionTemplate = {
  ...templates.find((t) => t.type === 'strength')!,
  id: 'tpl_lock', name: 'Boven',
  exercises: [
    { id: 'ex1', exerciseName: 'Dumbbell Bench Press', sets: 2, reps: '8-10', priority: 'core' },
    { id: 'ex2', exerciseName: 'Seated Cable Row', sets: 2, reps: '8-10', priority: 'core' },
  ],
};

const phone = { above: vi.fn(), unlock: vi.fn(), aside: vi.fn(), show: vi.fn(), hide: vi.fn() };
let lock: (on: boolean) => void = () => undefined;
let stopped = 0;
vi.mock('../../../../integrations/forgeLock', () => ({ forgeLock: () => phone }));

let settings: Record<string, unknown>;
vi.mock('../../../../state/AppDataContext', () => ({
  useAppData: () => ({
    settings, updateSettings: async () => undefined, strengthExternal: false, program, templates: [template], plannedSessions: [], sessionLogs: [], injuryNotes: [], trainingGoals: [], goalMilestones: [],
    strengthProgramStrategies: [], templateById: new Map([[template.id, template]]), refresh: async () => undefined,
    leftOut: { putBack: async () => undefined, takeOff: async () => undefined },
  }),
}));
let mayClose: (() => boolean) | undefined;
vi.mock('../../../../utils/useBackToClose', () => ({ useBackToClose: (_on: boolean, _close: () => void, canClose?: () => boolean) => { if (canClose) mayClose = canClose; } }));
const awake = vi.fn();
vi.mock('../useWakeLock', () => ({ useWakeLock: (on: boolean) => awake(on) }));

const { ForgeWorkout } = await import('../forgeWorkout/ForgeWorkout');
const wait = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = (preview = false) => render(createElement(MemoryRouter, null, createElement(ForgeWorkout, { template, program, preview, onClose: () => undefined })));
const above = () => within(screen.getByTestId('forge-lock'));
const press = async (name: string | RegExp, ms = 700) => { fireEvent.click(above().getByRole('button', { name })); await wait(ms); };
// Past the warm-up sets, to the first work set.
const toWork = async () => { for (let i = 0; i < 6 && !above().queryByText(/^Set 1 van/); i++) await press(above().queryByText('Overslaan') ? 'Overslaan' : 'Set gedaan'); };

const doneRows = () => Object.values(localStorage).flatMap((v) => { try { return JSON.parse(v).exercises ?? JSON.parse(v).workout ?? []; } catch { return []; } }).flatMap((e: { rows?: { kind: string; done: boolean; reps?: number; weightKg?: number }[] }) => e.rows ?? []).filter((r) => r.kind === 'work' && r.done);

beforeEach(() => {
  vi.useFakeTimers({ now: Date.parse('2026-10-13T18:00:00Z') });
  vi.stubGlobal('fetch', () => Promise.reject(new Error('no network')));
  vi.spyOn(Element.prototype, 'animate').mockReturnValue({ cancel: () => undefined } as Animation);
  localStorage.clear();
  settings = { strengthModel: { learnStands: false }, forgeLayout: 'lijst' };
  stopped = 0;
  phone.aside.mockReset();
  phone.above.mockReset().mockImplementation((tell: (on: boolean) => void) => { lock = (on) => act(() => tell(on)); return () => { stopped += 1; }; });
  phone.unlock.mockReset().mockResolvedValue(false);
  phone.show.mockReset();
  phone.hide.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Forge above the lock screen', () => {
  it('covers Forge only while the phone is locked', async () => {
    open();
    await wait();
    expect(screen.queryByTestId('forge-lock')).toBeNull();
    lock(true);
    expect(above().getByRole('heading', { name: 'Dumbbell Bench Press' })).toBeTruthy();
    lock(false);
    expect(screen.queryByTestId('forge-lock')).toBeNull();
  });
  it('stays behind the lock with the setting off, and when you only look at a training', async () => {
    settings = { ...settings, forgeOnLock: false };
    open();
    await wait();
    cleanup();
    settings = { ...settings, forgeOnLock: undefined };
    open(true);
    await wait();
    expect(phone.above).not.toHaveBeenCalled();
    expect(phone.show).not.toHaveBeenCalled();
  });
  it('fills in what was left by itself, says so, and takes over what you choose', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    await press('Set gedaan');
    expect(above().getByRole('timer')).toBeTruthy();
    const ask = within(above().getByRole('group', { name: 'Hoeveel had je over?' }));
    const plan = ask.getAllByRole('button').find((b) => b.dataset.how === 'plan')!;
    expect(plan.getAttribute('aria-label')).toMatch(/volgens het plan$/);
    fireEvent.click(ask.getByRole('button', { name: '4 over' }));
    await wait(20);
    expect(ask.getByRole('button', { name: '4 over, zelf ingevuld' }).getAttribute('aria-pressed')).toBe('true');
    expect(ask.getAllByRole('button').filter((b) => b.dataset.how)).toHaveLength(1);
    // The approved picture has the question and the numbers, and no line that explains them.
    expect(above().getByRole('group', { name: 'Hoeveel had je over?' }).querySelectorAll('p')).toHaveLength(1);
    await press('30 seconden langer');
    await press('Overslaan');
    expect(above().getByText('Set 2 van 2')).toBeTruthy();
    expect(above().queryByRole('group', { name: 'Hoeveel had je over?' })).toBeNull();
  });
  it('draws the next set during the rest, and says it in one sentence', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    await press('Set gedaan');
    const next = above().getByTestId('forge-next-set');
    expect([...next.querySelectorAll('[data-is]')].map((e) => e.getAttribute('data-is'))).toEqual(['done', 'next']);
    expect(within(next).getByRole('heading').textContent).toBe('Straks set 2 van 2');
    expect(next.querySelector('.sr-only + .sr-only')!.textContent).not.toContain('Dumbbell Bench Press');
    await press('Overslaan');
    await press('Set gedaan');
    expect(above().getByTestId('forge-next-set').textContent).toContain('Seated Cable Row');
  });
  it('goes on to the set by itself when the rest is over', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    await press('Set gedaan');
    await wait(10 * 60 * 1000);
    expect(above().getByText('Set 2 van 2')).toBeTruthy();
  });
  it('changes the reps of that set, and the same set in Forge', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    const reps = () => above().getByRole('spinbutton', { name: 'herhalingen' }).getAttribute('aria-valuenow');
    const before = Number(reps());
    await press('Meer herhalingen');
    await press('Meer herhalingen');
    await press('Minder herhalingen');
    expect(Number(reps())).toBe(before + 1);
  });
  it('ticks a set with the number on the wheel, also when it was not settled yet', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    const reps = () => Number(above().getByRole('spinbutton', { name: 'herhalingen' }).getAttribute('aria-valuenow'));
    const before = reps();
    await press('Meer herhalingen', 20);
    expect(reps()).toBe(before);
    await press('Set gedaan', 2000);
    expect(doneRows().map((r) => r.reps)).toEqual([before + 1]);
  });
  it('starts a rest at its own length and never above it', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    await wait(430);
    await press('Set gedaan', 0);
    const [left, total] = above().getByRole('timer').textContent!.split('rust van ');
    expect(left).toBe(total);
  });
  it('steps once for a tap, goes on while held, and not at all for a swipe that begins on plus', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    const wheel = () => above().getByRole('spinbutton', { name: 'herhalingen' });
    const reps = () => Number(wheel().getAttribute('aria-valuenow'));
    const more = () => above().getByRole('button', { name: 'Meer herhalingen' });
    const before = reps();
    fireEvent.pointerDown(more(), { clientX: 10, clientY: 100 });
    fireEvent.pointerMove(more(), { clientX: 10, clientY: 70 });
    fireEvent.pointerUp(more());
    await wait(900);
    expect(reps()).toBe(before);
    fireEvent.pointerDown(more(), { clientX: 10, clientY: 100 });
    fireEvent.pointerUp(more());
    fireEvent.click(more());
    await wait(900);
    expect(reps()).toBe(before + 1);
    fireEvent.pointerDown(more(), { clientX: 10, clientY: 100 });
    await wait(120 + 400 + 2 * 110 + 20);
    fireEvent.pointerUp(more());
    await wait(900);
    expect(reps()).toBe(before + 5);
  });
  it('takes any weight you type, stores that one, and stays with the set you see', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    fireEvent.click(above().getByRole('button', { name: 'Zelf invullen: kg' }));
    await wait(300);
    const pad = () => within(screen.getByRole('group', { name: /^Invoer: / }));
    const key = async (name: string) => { fireEvent.click(pad().getByRole('button', { name })); await wait(60); };
    for (const k of ['1', '6', 'Komma', '3']) await key(k);
    const kg = () => above().getByRole('spinbutton', { name: 'kg' }).getAttribute('aria-valuetext');
    expect(kg()).toBe('16,3');
    // Again from the wheel: the first digit replaces the number.
    fireEvent.click(above().getByRole('spinbutton', { name: 'kg' }));
    await wait(300);
    await key('8');
    expect(kg()).toBe('8');
    await key('Volgende');
    expect(screen.getByRole('group', { name: /^Invoer: Herhalingen, set 1/ })).toBeTruthy();
    await key('Klaar');
    await wait(400);
    expect([screen.queryByRole('group', { name: /^Invoer: / }), above().queryByText('Set 1 van 2') !== null]).toEqual([null, true]);
    await press('Set gedaan', 2000);
    expect(doneRows().map((r) => r.weightKg)).toEqual([8]);
  });
  it('ticks with the number a swiped wheel stops on, not with the one that passes by', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    const wheel = above().getByRole('spinbutton', { name: 'herhalingen' });
    const from = Number(wheel.getAttribute('aria-valuenow'));
    // One row is one pixel here, because nothing has a height without a real screen.
    const roll = (n: number) => { wheel.scrollTop += n; fireEvent.scroll(wheel); };
    roll(1);
    fireEvent.pointerDown(above().getByRole('button', { name: 'Set gedaan' }));
    fireEvent.click(above().getByRole('button', { name: 'Set gedaan' }));
    await wait(60);
    roll(2);
    await wait(60);
    expect(above().getByText('Set 1 van 2')).toBeTruthy();
    roll(1);
    await wait(900);
    await wait(400);
    expect(doneRows().map((r) => r.reps)).toEqual([from + 4]);
  });
  it('does the waiting set first when you go on tapping, and closes a pad of that set', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    const wheel = above().getByRole('spinbutton', { name: 'herhalingen' });
    const tap = (name: string | RegExp) => fireEvent.click(above().getAllByRole('button', { name })[0]);
    wheel.scrollTop += 1;
    fireEvent.scroll(wheel);
    tap('Set gedaan');
    tap('Set gedaan');
    tap('Zelf invullen: kg');
    tap(/Seated Cable Row/);
    await wait(900);
    await wait(400);
    expect([doneRows().length, screen.queryByRole('group', { name: /^Invoer: / })]).toEqual([1, null]);
    expect(above().getByText(/Seated Cable Row · /)).toBeTruthy();
  });
  it('closes the pad when you choose another exercise', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    fireEvent.click(above().getByRole('button', { name: 'Zelf invullen: kg' }));
    await wait(300);
    fireEvent.click(above().getAllByRole('button', { name: /Seated Cable Row/ })[0]);
    await wait(700);
    expect([above().getByRole('heading', { name: 'Seated Cable Row' }) !== null, screen.queryByRole('group', { name: /^Invoer: / })]).toEqual([true, null]);
  });
  it('closes the pad when the phone locks or unlocks', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    fireEvent.click(above().getByRole('spinbutton', { name: 'herhalingen' }));
    await wait(300);
    expect(screen.queryByRole('group', { name: /^Invoer: / })).toBeTruthy();
    lock(false);
    await wait(300);
    expect(screen.queryByRole('group', { name: /^Invoer: / })).toBeNull();
  });
  it('counts on after a rest until your next set', async () => {
    open();
    await wait();
    lock(true);
    await toWork();
    await wait(430);
    await press('Set gedaan', 0);
    const total = above().getByRole('timer').textContent!.split('rust van ')[1].split(':').map(Number);
    await wait((total[0] * 60 + total[1] + 12) * 1000);
    expect(above().getByRole('timer', { name: 'Rust voorbij' }).textContent).toBe('+0:12over tijd');
    expect(phone.show.mock.lastCall![0].rest).toMatchObject({ over: 'Rust voorbij' });
    await press('Set gedaan', 700);
    expect(above().queryByRole('timer', { name: 'Rust voorbij' })).toBeNull();
    await press('Overslaan');
    expect(above().queryByRole('timer')).toBeNull();
  });
  it('gives way to the lock screen of the phone on back, after closing the sheet', async () => {
    open();
    await wait();
    lock(true);
    await press('Je hele training tonen');
    act(() => { expect(mayClose!()).toBe(false); });
    await wait(700);
    expect([phone.aside.mock.calls.length, above().queryByRole('button', { name: 'Je training inklappen' })]).toEqual([0, null]);
    act(() => { expect(mayClose!()).toBe(false); });
    await wait(700);
    expect(phone.aside).toHaveBeenCalledTimes(1);
  });
  it('shows only the notification when you choose that', async () => {
    settings = { ...settings, forgeOnLock: 'notice' };
    open();
    await wait();
    fireEvent.click(screen.getAllByLabelText('Set 1 gedaan')[0]);
    await wait(700);
    expect(phone.show).toHaveBeenCalled();
    expect(phone.above).not.toHaveBeenCalled();
  });
  it('makes another exercise the large one from the list', async () => {
    open();
    await wait();
    lock(true);
    await press('Je hele training tonen');
    fireEvent.click(above().getAllByRole('button', { name: /Seated Cable Row/ }).pop()!);
    await wait(20);
    expect(above().getByRole('heading', { name: 'Seated Cable Row' })).toBeTruthy();
  });
  it('asks for the code before you finish, and does not finish without it', async () => {
    open();
    await wait();
    lock(true);
    for (let i = 0; i < 40 && !above().queryByText('Al je sets zijn gedaan'); i++) await press(above().queryByText('Overslaan') ? 'Overslaan' : 'Set gedaan');
    // Nothing comes next, so only the edge of the sheet stays, and it still opens.
    expect(document.querySelector('[data-lock-next]')).toBeNull();
    expect(above().getByRole('button', { name: 'Je hele training tonen' })).toBeTruthy();
    expect(above().getByText('4 van 4', { exact: false })).toBeTruthy();
    await press('Afronden');
    expect(phone.unlock).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('forge-lock')).toBeTruthy();
    phone.unlock.mockResolvedValue(true);
    await press('Afronden');
    expect(screen.queryByTestId('forge-lock')).toBeNull();
    expect(stopped).toBe(1);
  });
  it('takes a double tap as one set, and never as an answer', async () => {
    settings = { ...settings, strengthModel: { learnStands: false, restAuto: false } };
    open();
    await wait();
    lock(true);
    await toWork();
    const count = () => above().getByText(/van 4/).textContent;
    await press('Set gedaan', 100);
    expect(count()).toMatch(/1 van 4/);
    fireEvent.click(above().getByRole('button', { name: 'Set gedaan' }));
    fireEvent.click(above().getByRole('button', { name: /^5\+ over/ }));
    await wait(700);
    expect(count()).toMatch(/1 van 4/);
    expect(above().queryByRole('button', { name: /zelf ingevuld/ })).toBeNull();
    await press('Set gedaan');
    expect(count()).toMatch(/2 van 4/);
  });
  it('reckons another answer from before the first one', async () => {
    const next = async (...answers: string[]) => {
      localStorage.clear();
      open();
      await wait();
      lock(true);
      await toWork();
      for (let i = 0; i < 12; i++) await press('Meer kg', 20);
      await press('Set gedaan');
      for (const a of answers) await press(new RegExp(`^${a}\\+? over`));
      const line = above().getByText(/^Straks set 2/).parentElement!.textContent;
      cleanup();
      return line;
    };
    const straight = await next('2');
    expect(await next('5', '0')).not.toBe(straight);
    expect(await next('5', '0', '2')).toBe(straight);
  });
  it('asks about a long break only after the code, and takes off all of it', async () => {
    const pauses = () => Object.keys(localStorage).flatMap((k) => { try { return JSON.parse(localStorage.getItem(k)!).pauses ?? []; } catch { return []; } }) as { from: number; to: number }[];
    open();
    await wait();
    lock(true);
    await toWork();
    await press('Set gedaan');
    await wait(50 * 60 * 1000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(screen.queryByText(/minuten weg/)).toBeNull();
    await press('Set gedaan');
    await wait(3 * 60 * 1000);
    lock(false);
    await wait(20);
    expect(screen.getByText(/50 minuten weg/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /als pauze/ }));
    await wait(2000);
    const [pause] = pauses();
    expect(Math.round((pause.to - pause.from) / 60_000)).toBe(50);
  });
  it('takes the break off the duration too when you finish from the lock screen', async () => {
    phone.unlock.mockImplementation(async () => { lock(false); return true; });
    open();
    await wait();
    lock(true);
    await toWork();
    await press('Set gedaan');
    await wait(50 * 60 * 1000);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    for (let i = 0; i < 40 && !above().queryByText('Al je sets zijn gedaan'); i++) await press(above().queryByText('Overslaan') ? 'Overslaan' : 'Set gedaan');
    await press('Afronden');
    const minutes = () => Number((screen.getByText('Duur').parentElement!.querySelector('input') as HTMLInputElement).value);
    expect(minutes()).toBeGreaterThanOrEqual(50);
    fireEvent.click(screen.getByRole('button', { name: /als pauze/ }));
    await wait(1000);
    expect(minutes()).toBeLessThan(5);
  });
  it('keeps the rest of Forge out of reach and lets the screen go dark while locked', async () => {
    const view = open();
    await wait();
    lock(true);
    expect(view.container.hasAttribute('inert')).toBe(true);
    expect(awake).toHaveBeenLastCalledWith(false);
    lock(false);
    expect(view.container.hasAttribute('inert')).toBe(false);
    expect(awake).toHaveBeenLastCalledWith(true);
  });
  it('shows the notification once you train, with the end of the rest, and takes it away with Forge', async () => {
    const view = open();
    await wait();
    expect(phone.show).not.toHaveBeenCalled();
    lock(true);
    await toWork();
    await press('Set gedaan');
    expect(phone.show.mock.lastCall![0]).toMatchObject({ title: 'Dumbbell Bench Press', channel: 'Forge, je training', rest: { title: 'Rust', endsAt: expect.any(Number) } });
    view.unmount();
    expect(phone.hide).toHaveBeenCalled();
  });
});
