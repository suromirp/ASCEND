import { afterEach, describe, expect, it } from 'vitest';
import type { PlannedSession, SessionTemplate } from '../../models/training';
import { skipSession } from '../planning/scheduleProposals';
import { restoredRow } from '../running/testMoveRestore';
import { setFixedSessionMinutes } from '../planning/substitutions';
import { plannedRowMinutes, weekRowMinutes } from './weekRow';

// A skipped row is not in the register of fixed lengths (`setFixedSessionMinutes`), so it must read its own
// `plannedMinutes` and not the length of the template.
const template = { id: 'tpl_hike', name: 'Bergwandeling', type: 'hike', durationVariants: { full: 120, short: 60, minimum: 30 } } as unknown as SessionTemplate;
const row: PlannedSession = { id: 'ps_1', templateId: template.id, scheduledDate: '2026-12-05', weekStartDate: '2026-11-30', status: 'planned', plannedMinutes: 55 } as PlannedSession;

afterEach(() => setFixedSessionMinutes([]));

describe('the length of a skipped row', () => {
  it('after Langer en rijd: the row shows its fixed length, also when it is skipped', () => {
    setFixedSessionMinutes([row]);
    expect(weekRowMinutes(row, template, null, undefined)).toBe(55);
    const skipped = skipSession(row);
    setFixedSessionMinutes([skipped]);
    expect(weekRowMinutes(skipped, template, null, undefined)).toBe(55);
  });

  it('Toch doen puts the row back with the same length; the history stays', () => {
    const skipped = skipSession(row);
    const back = restoredRow(skipped, skipped.scheduledDate, { by: 'user', at: '2026-11-29T10:00:00Z', level: 1 } as PlannedSession['lock']);
    expect(back.status).toBe('planned');
    expect(back.plannedMinutes).toBe(55);
    setFixedSessionMinutes([back]);
    expect(weekRowMinutes(back, template, null, undefined)).toBe(55);
  });

  it('a done row shows the minutes of the log', () => {
    expect(weekRowMinutes(row, template, null, { durationMinutes: 48 })).toBe(48);
  });

  it('a row without a fixed length follows the build up', () => {
    const plain = { ...row, plannedMinutes: undefined };
    expect(weekRowMinutes(plain, template, null, undefined)).toBe(120);
  });

  it('the day row and the sheet read the length via the row, not via the register', () => {
    const src = import.meta.glob<string>(['../../components/week/WeekPlanner.tsx', '../../components/today/SessionActionSheet.tsx'], { query: '?raw', import: 'default', eager: true });
    const planner = src['../../components/week/WeekPlanner.tsx'];
    expect(planner).toContain('weekRowMinutes(');
    expect(planner).not.toContain('resolveEffectiveFullDuration(');
    const sheet = src['../../components/today/SessionActionSheet.tsx'];
    expect(sheet).toContain('resolveEffectiveFullDuration(template, session.scheduledDate, program, session.plannedMinutes)');
  });

  it('the row in Jouw dag on Vandaag reads the length via the row too', () => {
    const today = import.meta.glob<string>(['../../pages/Today.tsx'], { query: '?raw', import: 'default', eager: true })['../../pages/Today.tsx'];
    expect(today).toContain('weekRowMinutes(s, t, program, log)');
    expect(today).not.toContain('rowMinutes(log, resolveEffectiveFullDuration(');
  });

  it('on Vandaag the mission card, Korter and the full duration read the same length as the row', () => {
    const fixedRow: PlannedSession = { ...row, fixed: { sport: 'padel', day: 6, intensity: 'moderate' }, plannedMinutes: 150 };
    setFixedSessionMinutes([fixedRow]);
    // A fixed appointment keeps the length you chose, also above the limit of the progression, and the row and the card
    // agree.
    expect(plannedRowMinutes(fixedRow, template, null)).toBe(150);
    expect(weekRowMinutes(fixedRow, template, null, undefined)).toBe(plannedRowMinutes(fixedRow, template, null));
    expect(plannedRowMinutes(row, template, null)).toBe(55);
    // Vandaag and the parts it was split into.
    const parts = import.meta.glob<string>(['../../pages/Today*.tsx', '../../components/today/useToday*.ts'], { query: '?raw', import: 'default', eager: true });
    expect(Object.keys(parts).length).toBeGreaterThanOrEqual(4);
    for (const [file, text] of Object.entries(parts)) expect(text, file).not.toContain('resolveEffectiveFullDuration(');
    const today = parts['../../pages/Today.tsx'];
    expect(today.match(/plannedRowMinutes\(/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
  });
});
