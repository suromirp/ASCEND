import { describe, expect, it } from 'vitest';
import { BLOCK_END_SAVE_CHECK, BLOCK_END_SAVE_FAILED, BLOCK_END_SAVE_HALF } from '../../engine/blockEnd';
import { ACCEPT_FAILED, ACCEPT_FAILED_HALF, ACCEPT_FAILED_PENDING, acceptKrachtblok, type KrachtblokAcceptDeps } from '../../storage/krachtblokAccept';
import type { StrengthProgramStrategy } from '../../models/strengthProgram';
import { acceptNote } from './useBlockEnd';

// Lookout fase 5: hangt de opslag en loopt het terugzetten nog, dan zegt het blad iets wat altijd waar is.
describe('de uitkomst van Akkoord aan het blokeinde', () => {
  it('elke uitkomst van acceptKrachtblok heeft een eigen zin', () => {
    expect(acceptNote(ACCEPT_FAILED)).toBe(BLOCK_END_SAVE_FAILED);
    expect(acceptNote(ACCEPT_FAILED_HALF)).toBe(BLOCK_END_SAVE_HALF);
    expect(acceptNote(ACCEPT_FAILED_PENDING)).toBe(BLOCK_END_SAVE_CHECK);
  });

  it('de instellingen hangen: niet "Er is niets veranderd"', async () => {
    const deps: KrachtblokAcceptDeps = {
      putTemplate: async () => undefined,
      deleteTemplate: async () => undefined,
      readStrengthModel: async () => ({ forgeMode: 'slim' }),
      writeStrengthModel: () => new Promise(() => undefined),
      activate: async () => true,
    };
    const strategy = { id: 'strength_new', sessionTemplateIds: [], sessionsPerWeek: 2 } as unknown as StrengthProgramStrategy;
    const result = await acceptKrachtblok({ templates: [], strategy, change: (m) => ({ ...(m ?? {}), forgeMode: 'vast' }) }, deps, { timeoutMs: 20 });
    expect(result.saved).toBe(false);
    const note = result.saved ? '' : acceptNote(result.note);
    expect(note).toBe(BLOCK_END_SAVE_CHECK);
    expect(note).not.toContain('niets veranderd');
  });
});
