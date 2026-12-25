// The card has no motion of its own, so it is at its end state at once, whatever the motion setting is.
import { describe, expect, it } from 'vitest';
import card from './EveningBeforeCard.tsx?raw';
import engine from '../../engine/today/eveningBefore.ts?raw';

describe('De avond ervoor, the card', () => {
  it('does not move: so tidy at the end state in Rustig and Uit', () => {
    expect(card).not.toMatch(/animate-|transition|@keyframes|requestAnimationFrame/);
  });
  it('tokens only, no hex or rgba, no mint or uppercase', () => {
    expect(card).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    expect(card).not.toMatch(/--color-action|--color-mint|uppercase/);
  });
  it('no dashes in the texts', () => {
    expect(card + engine).not.toMatch(/[–—]/);
  });
});
