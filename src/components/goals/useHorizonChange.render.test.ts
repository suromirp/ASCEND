// @vitest-environment happy-dom
import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const planHorizonChange = vi.fn();
const applyHorizonPlan = vi.fn();
vi.mock('../../state/AppDataContext', () => ({ useAppData: () => ({ planHorizonChange, applyHorizonPlan, plannedSessions: [], settings: {}, leavePeriods: [], recentChange: null }) }));
vi.mock('../planning/ProposalSheet', () => ({ ProposalSheet: ({ notes }: { notes: string[] }) => createElement('p', null, `VOORSTEL ${notes.join(' ')}`) }));

import { useHorizonChange } from './useHorizonChange';
import { formatWeekdayDayMonthNL } from '../../utils/dates';
import { goalsText } from '../../text/goals';
import type { HorizonPlan } from '../../storage/planning/horizonPlan';

const plan = (extra: Partial<HorizonPlan>): HorizonPlan => ({
  input: { title: 'Test', why: '', explanation: '', trigger: 'goal_removed' },
  proposal: { id: 'p', trigger: 'goal_removed', issue: 'Test', changes: [], alternatives: [], consequences: '', explanation: '', createdAt: '' },
  notes: [], lengths: [], trainings: [], counts: { moved: 0, changed: 0, added: 0, removed: 0 }, ...extra,
});
const ASKS = plan({ asksRaces: [{ id: 'race', date: '2027-04-18' }] });

let root: Root;
let current: ReturnType<typeof useHorizonChange>;
function Probe() {
  const hook = useHorizonChange();
  useEffect(() => { current = hook; });
  return createElement('div', null, hook.note, hook.sheet);
}
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;
const text = () => document.body.textContent ?? '';
const ask = (first = ASKS) => act(async () => { void current.propose(async () => first, { eyebrow: 'Doel archiveren', ask: 'always', alwaysAsk: true, declined: 'Je doel blijft.' }); });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  planHorizonChange.mockReset().mockImplementation(async (input: HorizonPlan['input']) => plan({ input, notes: [input.dropRaces?.length ? 'weg' : 'blijft'] }));
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById('root')!);
  act(() => root.render(createElement(Probe)));
});
afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
});

describe('the question about a race day you fixed', () => {
  it('comes before the proposal and names the day', async () => {
    await ask();
    expect(text()).toContain(goalsText.fixedRace.title(formatWeekdayDayMonthNL('2027-04-18')));
    expect(text()).not.toContain('VOORSTEL');
    expect(planHorizonChange).not.toHaveBeenCalled();
  });

  it.each([['keep', [], 'blijft'], ['drop', ['race'], 'weg']] as const)('%s goes into the proposal', async (choice, dropRaces, shown) => {
    await ask();
    await act(async () => button(goalsText.fixedRace[choice]).click());
    expect(planHorizonChange.mock.calls[0][0].dropRaces).toEqual(dropRaces);
    expect(planHorizonChange.mock.calls[0][0].keepRaces).toEqual(choice === 'keep' ? ['race'] : undefined);
    expect(text()).toContain(`VOORSTEL ${shown}`);
    expect(text()).not.toContain(goalsText.fixedRace.keep);
    expect(applyHorizonPlan).not.toHaveBeenCalled();
  });

  it('closing it changes nothing and says so', async () => {
    vi.useFakeTimers();
    await ask();
    await act(async () => { document.querySelector<HTMLElement>('.fixed.inset-0')!.click(); await vi.advanceTimersByTimeAsync(400); });
    vi.useRealTimers();
    expect(planHorizonChange).not.toHaveBeenCalled();
    expect(text()).toContain('Je doel blijft.');
    expect(current.busy).toBe(false);
  });

  it('a change without such a day goes straight to the proposal', async () => {
    await ask(plan({ notes: ['meteen'] }));
    expect(text()).toContain('VOORSTEL meteen');
  });
});
