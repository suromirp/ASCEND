import { describe, expect, it } from 'vitest';
import { MUSCLE_GROUPS, type MuscleGroup } from '../models/exercise';
import { PHASE_TAPER } from '../models/program';
import { FOCUS_GROUPS, focusAllowed, focusBlock, focusWeekNotes, focusWeeks, groupOfFocus, nextFocusProposal } from './focusAdvice';
import { referenceTargets, type Budget } from './muscleBudget';
import { PHASE_BASIS, PHASE_BERG, PHASE_EXPEDITIE, PHASE_OPBOUW } from './programLayout';

// F5 en F6 (Forge slim ontwerp, paragraaf 4). Nagemaakte data.

const budget = (f: (m: MuscleGroup) => number): Budget => Object.fromEntries(MUSCLE_GROUPS.map((m) => [m, f(m)])) as Budget;
const targets = referenceTargets();
const FROM = '2026-10-05';

describe('focusBlock', () => {
  it('6 tot 8 weken, advies 8; daarbuiten begrensd', () => {
    expect(focusWeeks(undefined)).toBe(8);
    expect(focusWeeks(4)).toBe(6);
    expect(focusWeeks(12)).toBe(8);
    expect(focusWeeks(7)).toBe(7);
  });
  it('geen, loopt, bijna klaar in de laatste week, klaar daarna', () => {
    const focus = { muscles: ['side_delts', 'rear_delts'] as MuscleGroup[], from: FROM };
    expect(focusBlock({ focus: undefined, date: FROM }).state).toBe('geen');
    expect(focusBlock({ focus, date: '2026-10-04' }).state).toBe('geen');
    expect(focusBlock({ focus, date: FROM })).toEqual({ state: 'loopt', week: 1, weeks: 8, endsOn: '2026-11-30', group: 'schouders' });
    expect(focusBlock({ focus, date: '2026-11-23' })).toMatchObject({ state: 'bijna_klaar', week: 8 });
    expect(focusBlock({ focus, date: '2026-11-30' }).state).toBe('klaar');
    expect(focusBlock({ focus, date: '2026-11-09', weeks: 6 }).state).toBe('bijna_klaar');
  });
  it('de groep alleen bij precies dezelfde spieren', () => {
    expect(groupOfFocus(['glutes'])).toBe('bil');
    expect(groupOfFocus(['glutes', 'quadriceps', 'hamstrings'])).toBe('benen');
    expect(groupOfFocus(['glutes', 'calves'])).toBeUndefined();
  });
});

describe('nextFocusProposal', () => {
  const current = { muscles: [...FOCUS_GROUPS.schouders], from: FROM };
  const value = budget((m) => (m === 'calves' ? 3 : m === 'chest' ? 5 : 9));
  const at = '2026-11-25';

  it('pas aan het eind van een blok, en nooit zonder focus', () => {
    expect(nextFocusProposal({ current, value, targets, date: '2026-10-20' })).toBeUndefined();
    expect(nextFocusProposal({ current: undefined, value, targets, date: at })).toBeUndefined();
    expect(nextFocusProposal({ current, value, targets, date: at })).toBeDefined();
  });

  it('eerst wie het langst geen focus had, dan het verst onder doel, dan de volgorde van F1; de huidige doet niet mee', () => {
    // Niemand had eerder focus: kuit staat het verst onder (3 van 10), dan borst (5 van 10).
    const p = nextFocusProposal({ current, value, targets, date: at })!;
    expect(p.group).toBe('kuit');
    expect(p.ranking.slice(0, 2)).toEqual(['kuit', 'borst']);
    expect(p.ranking).not.toContain('schouders');
    // Kuit had al focus, borst nooit: borst gaat voor.
    const q = nextFocusProposal({ current, past: [{ muscles: ['calves'], from: '2026-06-01' }], value, targets, date: at })!;
    expect(q.group).toBe('borst');
  });

  it('een voorstel, geen opdracht: begint na het blok, 8 weken, met een zin en de regels van F6', () => {
    const p = nextFocusProposal({ current, value, targets, date: at })!;
    expect(p).toMatchObject({ kind: 'voorstel', from: '2026-11-30', weeks: 8, muscles: ['calves'] });
    expect(p.line).toBe('Voorstel: focus kuit, 8 weken: kuit op 3 van 10 sets per week.');
    expect(p.notes).toEqual(['Je lopen blijft zoals het is.']);
  });

  it('benen en bil niet voorgesteld in Bergcapaciteit, Expeditieklaar of de afbouw', () => {
    const legsLow = budget((m) => (m === 'quadriceps' || m === 'hamstrings' || m === 'glutes' ? 1 : 9));
    expect(nextFocusProposal({ current, value: legsLow, targets, date: at, phaseId: PHASE_OPBOUW })!.group).toBe('benen');
    for (const phaseId of [PHASE_BERG, PHASE_EXPEDITIE, PHASE_TAPER]) {
      const p = nextFocusProposal({ current, value: legsLow, targets, date: at, phaseId })!;
      expect(p.ranking).not.toContain('benen');
      expect(p.ranking).not.toContain('bil');
    }
  });

  it('deterministisch: dezelfde invoer, hetzelfde voorstel', () => {
    const a = nextFocusProposal({ current, value, targets, date: at });
    expect(nextFocusProposal({ current, value, targets, date: at })).toEqual(a);
  });
});

describe('F6 per fase', () => {
  it('focus benen in basis en opbouw krijgt de looptijden, in Bergcapaciteit de melding', () => {
    expect(focusAllowed('benen', PHASE_BASIS)).toBe(true);
    expect(focusAllowed('rug', PHASE_BERG)).toBe(true);
    expect(focusWeekNotes({ group: 'benen', phaseId: PHASE_OPBOUW })).toHaveLength(3);
    expect(focusWeekNotes({ group: 'benen', phaseId: PHASE_BERG })).toEqual(['Focus op benen past niet in deze fase: kies hem in basis of opbouw.']);
  });
});
