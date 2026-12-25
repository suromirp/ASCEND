import { describe, expect, it } from 'vitest';
import { BLOCK_END_SAVE_CHECK, BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_HALF } from '../../../engine/planning/blockEnd';
import { ACCEPT_FAILED, ACCEPT_FAILED_HALF, ACCEPT_FAILED_PENDING, acceptStrengthBlock, type StrengthBlockAcceptDeps } from '../../../storage/forge/strengthBlockAccept';
import type { StrengthProgramStrategy } from '../../../models/strengthProgram';
import { acceptNote } from './useBlockEnd';

// When the storage hangs and putting back still runs, the sheet says something that is always true.
describe('the outcome of Akkoord at the end of the block', () => {
  it('every outcome of acceptStrengthBlock has its own sentence', () => {
    expect(acceptNote(ACCEPT_FAILED)).toBe(BLOCK_END_SAVE_FAILED);
    expect(acceptNote(ACCEPT_FAILED_HALF)).toBe(BLOCK_END_SAVE_HALF);
    expect(acceptNote(ACCEPT_FAILED_PENDING)).toBe(BLOCK_END_SAVE_CHECK);
  });

  it('the settings hang: not "Er is niets veranderd"', async () => {
    const deps: StrengthBlockAcceptDeps = {
      putTemplate: async () => undefined,
      deleteTemplate: async () => undefined,
      readStrengthModel: async () => ({ forgeMode: 'slim' }),
      writeStrengthModel: () => new Promise(() => undefined),
      activate: async () => true,
    };
    const strategy = { id: 'strength_new', sessionTemplateIds: [], sessionsPerWeek: 2 } as unknown as StrengthProgramStrategy;
    const result = await acceptStrengthBlock({ templates: [], strategy, change: (m) => ({ ...(m ?? {}), forgeMode: 'vast' }) }, deps, { timeoutMs: 20 });
    expect(result.saved).toBe(false);
    const note = result.saved ? '' : acceptNote(result.note);
    expect(note).toBe(BLOCK_END_SAVE_CHECK);
    expect(note).not.toContain('niets veranderd');
  });
});
