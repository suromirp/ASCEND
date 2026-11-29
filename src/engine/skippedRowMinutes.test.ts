import { afterEach, describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../models/training';
import { skipSession } from './scheduler';
import { restoredRow } from './testMoveRestore';
import { setFixedSessionMinutes } from './substitutions';
import { plannedRowMinutes, weekRowMinutes } from './weekRow';

// I-198: na Langer en rijd en dan overslaan toonde Week bij de overgeslagen rij de lengte van het sjabloon (120) in
// plaats van de vaste lengte van de rij (55). Een overgeslagen rij staat niet in het register van vaste lengtes
// (substitutions.ts#setFixedSessionMinutes), dus de rij moet zijn eigen plannedMinutes lezen.
const template = { id: 'tpl_hike', name: 'Bergwandeling', type: 'hike', durationVariants: { full: 120, short: 60, minimum: 30 } } as unknown as SessionTemplate;
const row: PlannedSession = { id: 'ps_1', templateId: template.id, scheduledDate: '2026-12-05', weekStartDate: '2026-11-30', status: 'planned', plannedMinutes: 55 } as PlannedSession;

afterEach(() => setFixedSessionMinutes([]));

describe('de lengte van een overgeslagen rij (I-198)', () => {
  it('na Langer en rijd: de rij toont zijn vaste lengte, ook als hij overgeslagen is', () => {
    setFixedSessionMinutes([row]);
    expect(weekRowMinutes(row, template, null, undefined)).toBe(55);
    const skipped = skipSession(row);
    setFixedSessionMinutes([skipped]);
    expect(weekRowMinutes(skipped, template, null, undefined)).toBe(55);
  });

  it('Toch doen zet de rij terug met dezelfde lengte; de historie blijft staan', () => {
    const skipped = skipSession(row);
    const back = restoredRow(skipped, skipped.scheduledDate, { by: 'user', at: '2026-11-29T10:00:00Z', level: 1 } as PlannedSession['lock']);
    expect(back.status).toBe('planned');
    expect(back.plannedMinutes).toBe(55);
    setFixedSessionMinutes([back]);
    expect(weekRowMinutes(back, template, null, undefined)).toBe(55);
  });

  it('een gedane rij toont de minuten van het log', () => {
    expect(weekRowMinutes(row, template, null, { durationMinutes: 48 })).toBe(48);
  });

  it('een rij zonder vaste lengte volgt de opbouw', () => {
    const plain = { ...row, plannedMinutes: undefined };
    expect(weekRowMinutes(plain, template, null, undefined)).toBe(120);
  });

  it('de dagrij en het blad lezen de lengte via de rij, niet via het register', () => {
    const src = import.meta.glob<string>(['../components/WeekPlanner.tsx', '../components/SessionActionSheet.tsx'], { query: '?raw', import: 'default', eager: true });
    const planner = src['../components/WeekPlanner.tsx'];
    expect(planner).toContain('weekRowMinutes(');
    expect(planner).not.toContain('resolveEffectiveFullDuration(');
    const sheet = src['../components/SessionActionSheet.tsx'];
    expect(sheet).toContain('resolveEffectiveFullDuration(template, session.scheduledDate, program, session.plannedMinutes)');
  });

  it('de rij in Jouw dag op Vandaag leest de lengte ook via de rij (I-203)', () => {
    const today = import.meta.glob<string>(['../pages/Today.tsx'], { query: '?raw', import: 'default', eager: true })['../pages/Today.tsx'];
    expect(today).toContain('weekRowMinutes(s, t, program, log)');
    expect(today).not.toContain('rowMinutes(log, resolveEffectiveFullDuration(');
  });

  it('op Vandaag lezen missiekaart, Korter en de volle duur dezelfde lengte als de rij (I-204)', () => {
    const fixedRow: PlannedSession = { ...row, fixed: { sport: 'padel', day: 6, intensity: 'moderate' }, plannedMinutes: 150 };
    setFixedSessionMinutes([fixedRow]);
    // Een vaste afspraak houdt de lengte die je koos, ook boven de grens van de opbouw; de rij en de kaart gelijk.
    expect(plannedRowMinutes(fixedRow, template, null)).toBe(150);
    expect(weekRowMinutes(fixedRow, template, null, undefined)).toBe(plannedRowMinutes(fixedRow, template, null));
    expect(plannedRowMinutes(row, template, null)).toBe(55);
    const today = import.meta.glob<string>(['../pages/Today.tsx'], { query: '?raw', import: 'default', eager: true })['../pages/Today.tsx'];
    expect(today).not.toContain('resolveEffectiveFullDuration(');
    expect(today.match(/plannedRowMinutes\(/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
});
