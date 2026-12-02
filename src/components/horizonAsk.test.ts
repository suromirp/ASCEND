import { describe, expect, it } from 'vitest';
import { horizonAsk } from './horizonAsk';

// Lookout I-247 punt 2: Tijd per training naar 30 min kortte de trainingen in zonder voorstel.
describe('horizonAsk', () => {
  const never = () => false;
  it('Tijd per training: alleen kortere trainingen is een voorstel', () => {
    expect(horizonAsk({ items: 0, lengths: 8, ask: 'lengths', settingAsks: never })).toBe(true);
  });
  it('Tijd per training: verandert er niets, dan direct bewaard', () => {
    expect(horizonAsk({ items: 0, lengths: 0, ask: 'lengths', settingAsks: () => true })).toBe(false);
  });
  it('een gewone instelling volgt Wijzigingen', () => {
    expect(horizonAsk({ items: 0, lengths: 8, ask: 'setting', settingAsks: never })).toBe(false);
    expect(horizonAsk({ items: 2, lengths: 0, ask: 'setting', settingAsks: () => true })).toBe(true);
  });
  it('een doel vraagt altijd als er iets verandert', () => {
    expect(horizonAsk({ items: 1, lengths: 0, ask: 'always', settingAsks: never })).toBe(true);
    expect(horizonAsk({ items: 0, lengths: 0, ask: 'always', alwaysAsk: true, settingAsks: never })).toBe(true);
  });
});
