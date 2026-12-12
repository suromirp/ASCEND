import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { ForgeAdd, PlannedSession, SessionLog } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { mergedGuests } from './sessionMerge';
import { computeReadiness } from './readiness';
import { reentryCatchUp } from './reentry';
import { linkCandidates } from './missedTraining';

// I-382, Warden M1 en M3: readiness, de terugkeer en het koppelvoorstel kijken naar de samenvoeging, en een gast telt
// alleen als samengevoegd als hij voorbij is. Elke toets met en zonder samenvoeging, zodat hij echt iets meet.
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const log = (templateId: string, date: string, over: Partial<SessionLog> = {}): SessionLog => ({
  id: `l-${templateId}-${date}`, templateId, type: byId.get(templateId)!.type,
  completedDate: date, completedAt: `${date}T08:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual', ...over,
} as SessionLog);
const add: ForgeAdd = { kind: 'merge', proposalId: 'p1', at: 'x', from: ['ua'], keepOnly: 'compound', add: [{ slot: 'ex1', templateId: 'tpl_upper_a', sets: 3 }] };
const into = { hostId: 'la', at: 'x', proposalId: 'p1' };

// Di Upper A gemist en samengevoegd in do Lower A.
function rows(merged: boolean) {
  const guest = ps('ua', 'tpl_upper_a', d(1), merged ? { mergedInto: into } : {});
  const host = ps('la', 'tpl_lower_a', d(3), merged ? { forgeAdd: add } : {});
  return { guest, host, plan: [guest, host] };
}

describe('M3: alleen een voorbije gast is samengevoegd', () => {
  it('een gast op vandaag of later leest niet als samengevoegd', () => {
    const { plan } = rows(true);
    expect(mergedGuests(plan, new Set(), d(2)).ids.has('ua')).toBe(true);
    const moved = plan.map((s) => (s.id === 'ua' ? { ...s, scheduledDate: d(2) } : s));
    expect(mergedGuests(moved, new Set(), d(2)).ids.has('ua')).toBe(false);
    const later = plan.map((s) => (s.id === 'ua' ? { ...s, scheduledDate: d(3) } : s));
    expect(mergedGuests(later, new Set(), d(2)).ids.has('ua')).toBe(false);
  });
});

describe('M1: readiness (computeReadiness)', () => {
  it('een samengevoegde gast telt niet als gemist; zonder samenvoeging wel', () => {
    const today = d(4);
    const hostLog = log('tpl_lower_a', d(3), { plannedSessionId: 'la' });
    const merged = computeReadiness([hostLog], rows(true).plan, 28, today, '2026-11-01');
    const plain = computeReadiness([hostLog], rows(false).plan, 28, today, '2026-11-01');
    expect(merged.consistencyBasis).toBe(1);
    expect(merged.consistency).toBe(100);
    expect(plain.consistencyBasis).toBe(2);
    expect(plain.consistency).toBe(50);
  });
});

describe('M1: de terugkeer (reentryCatchUp)', () => {
  it('een samengevoegde gast haal je niet in op de rustdag; zonder samenvoeging wel', () => {
    // Pauze sinds maandag, vandaag vrijdag; de gastheer staat nog open op zondag (48 uur na de rustdag van vrijdag).
    const guest = ps('ub', 'tpl_upper_b', d(1));
    const host = ps('ua2', 'tpl_upper_a', d(6));
    const input = (merged: boolean) => ({
      week: { from: d(4), until: d(10), factor: 0.7 },
      pauseFrom: d(0),
      today: d(4),
      plannedSessions: merged
        ? [{ ...guest, mergedInto: { hostId: 'ua2', at: 'x', proposalId: 'p1' } }, { ...host, forgeAdd: { ...add, from: ['ub'] } }]
        : [guest, host],
      logs: [],
      templates,
    });
    expect(reentryCatchUp(input(false))?.sessionId).toBe('ub');
    expect(reentryCatchUp(input(true))?.sessionId).not.toBe('ub');
  });
});

describe('M1: koppelen (linkCandidates)', () => {
  it('een losse log wordt niet aan een samengevoegde gast gekoppeld; zonder samenvoeging wel', () => {
    const loose = log('tpl_upper_a', d(1), { source: 'macrofactor' } as Partial<SessionLog>);
    const at = (merged: boolean) => [...linkCandidates({ plannedSessions: rows(merged).plan, logs: [loose], templates, today: d(2) }).keys()];
    expect(at(false)).toContain('ua');
    expect(at(true)).not.toContain('ua');
  });
});
