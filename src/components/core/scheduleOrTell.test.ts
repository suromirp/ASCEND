import { describe, expect, it, vi } from 'vitest';
import type { ScheduleProposal } from '../../engine/planning/scheduleProposals';
import { SWAP_STALE } from '../../storage/week/weekSwap';
import { applyOrTeller, proposeOrTell } from './scheduleOrTell';

vi.spyOn(console, 'error').mockImplementation(() => undefined);
const proposal = { changes: [] } as unknown as ScheduleProposal;

describe('a move or Akkoord that fails is said', () => {
  it('says nothing when it works', async () => {
    const tell = vi.fn();
    expect(await applyOrTeller(async () => undefined, tell, async () => undefined)(proposal)).toBe(true);
    expect(tell).not.toHaveBeenCalled();
  });

  it('tells and rereads when writing fails', async () => {
    const tell = vi.fn();
    const reread = vi.fn(async () => undefined);
    const apply = async () => Promise.reject(new Error('quota'));
    expect(await applyOrTeller(apply, tell, reread)(proposal)).toBe(false);
    expect(tell).toHaveBeenCalledWith('Dat lukte niet.', 'Kijk in je week wat er nu staat.');
    expect(reread).toHaveBeenCalled();
  });

  it('gives the reason of a swap that went stale', async () => {
    const tell = vi.fn();
    const swap = { changes: [], swap: true } as unknown as ScheduleProposal;
    await applyOrTeller(async () => Promise.reject(new Error(SWAP_STALE)), tell, async () => undefined)(swap);
    expect(tell).toHaveBeenCalledWith('Dat lukte niet, er is niets geruild.', SWAP_STALE);
  });

  it('tells when the proposal cannot be worked out', () => {
    const tell = vi.fn();
    expect(proposeOrTell(() => { throw new Error('gone'); }, tell)).toBeUndefined();
    expect(tell).toHaveBeenCalled();
  });

  it('gives the reason of a proposal that is refused without a change', () => {
    const tell = vi.fn();
    expect(proposeOrTell(() => ({ changes: [], reason: 'Sessie niet gevonden.', resolved: false }), tell)).toBeUndefined();
    expect(tell).toHaveBeenCalledWith('Dat lukte niet.', 'Sessie niet gevonden.');
  });
});
