// The rest day is stored with its layout: a layout that could not be saved must not leave a rest day without a layout.
// That the two are one write is in src/state/planChangeAtomic.test.ts.
import { describe, it, expect } from 'vitest';
import { applyRestDayInOrder, type RestDayPlan } from './restDayProposal';
import type { PlanChangeProposal } from '../../models/planChange';

function plan(changes: PlanChangeProposal['changes']): RestDayPlan {
  return {
    restDay: 3,
    near: 0,
    remaining: [],
    proposal: { id: 'p1', trigger: 'rest_day', issue: 'Rustdag', changes, alternatives: [], consequences: '', explanation: '', createdAt: '2026-10-22T08:00:00Z' } as unknown as PlanChangeProposal,
  };
}
const move = [{ action: 'move', plannedSessionId: 's1', toDate: '2026-10-23' }] as unknown as PlanChangeProposal['changes'];

describe('saving the rest day after Akkoord', () => {
  it('with a layout, the rest day is stored by that same write and never a second time', async () => {
    const order: string[] = [];
    const ok = await applyRestDayInOrder(plan(move), {
      commit: async () => {
        order.push('indeling en rustdag');
        return true;
      },
      storeRestDay: async (day) => void order.push(`rustdag ${day}`),
      showUnchanged: async () => void order.push('melding'),
    });
    expect(ok).toBe(true);
    expect(order).toEqual(['indeling en rustdag']);
  });

  it('a layout that could not be saved leaves the rest day', async () => {
    const stored: number[] = [];
    await expect(
      applyRestDayInOrder(plan(move), {
        commit: async () => Promise.reject(new DOMException('vol', 'QuotaExceededError')),
        storeRestDay: async (day) => void stored.push(day),
        showUnchanged: async () => undefined,
      }),
    ).rejects.toThrow();
    expect(stored).toEqual([]);
  });

  it('a layout that was refused leaves the rest day too, without a notice that nothing changed', async () => {
    const stored: number[] = [];
    let shown = false;
    const ok = await applyRestDayInOrder(plan(move), {
      commit: async () => false,
      storeRestDay: async (day) => void stored.push(day),
      showUnchanged: async () => void (shown = true),
    });
    expect(ok).toBe(false);
    expect(stored).toEqual([]);
    expect(shown).toBe(false);
  });

  it('nothing to move: the rest day goes up at once, with the notice', async () => {
    const order: string[] = [];
    const ok = await applyRestDayInOrder(plan([]), {
      commit: async () => {
        order.push('indeling');
        return false;
      },
      storeRestDay: async (day) => void order.push(`rustdag ${day}`),
      showUnchanged: async () => void order.push('melding'),
    });
    expect(ok).toBe(true);
    expect(order).toEqual(['rustdag 3', 'melding']);
  });
});
