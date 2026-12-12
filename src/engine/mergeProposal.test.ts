import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { PlannedSession, SessionLog } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { planMerge, type MergeContext, type MergePlan } from './mergeSessions';
import { mergeAdvice, mergeHostLine, mergeInputsOf, mergeNoteFor, mergeProposal, mergeText, withMergeIds, MERGE_RULE } from './mergeProposal';
import { forgeShown } from './forgeShown';

const SOURCES = import.meta.glob<string>('/src/components/MergeProposal.tsx', { query: '?raw', import: 'default', eager: true });
import { applyPlanChangeItems } from './proposalEngine';
import { mergedGuestIds, validForgeAdd } from './sessionMerge';
import { describeChanges } from './changeImpact';
import { undoBlockReason } from './undoGuard';
import { missedAdvice } from './adviceWeek';
import type { AdviceInputs } from './adviceEngine';
import { proposal } from './adviceShared';

// I-382 stap 4: het voorstel met Akkoord, het schrijven via 'keep' en Ongedaan maken.
const { templates, program: base } = buildDefaultProgramData();
const program = { ...base, startDate: '2026-10-05' };
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const log = (s: PlannedSession): SessionLog => ({
  id: `l-${s.id}`, templateId: s.templateId, plannedSessionId: s.id, type: byId.get(s.templateId)!.type,
  completedDate: s.scheduledDate, completedAt: `${s.scheduledDate}T08:00:00.000Z`, variant: 'full', durationMinutes: 60, source: 'manual',
} as SessionLog);
const guest = ps('ua', 'tpl_upper_a', d(1));
const host = ps('la', 'tpl_lower_a', d(3));
const ctx: MergeContext = { sessions: [guest, host], templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today: d(2) };
const plan = planMerge(guest, host, ctx) as MergePlan;
const lock = { by: 'proposal' as const, proposalId: 'x', at: '2026-11-11T09:00:00.000Z' };

describe('het voorstel', () => {
  it('twee rijen met keep: forgeAdd op de gastheer, mergedInto op de gast, met het id van het voorstel', () => {
    const p = mergeProposal(plan, new Date('2026-11-11T09:00:00.000Z'));
    expect(p.trigger).toBe('sessions_merged');
    const [h, g] = p.changes;
    expect(h).toMatchObject({ plannedSessionId: 'la', action: 'keep' });
    expect(g).toMatchObject({ plannedSessionId: 'ua', action: 'keep', mergedInto: { hostId: 'la', proposalId: p.id } });
    expect(validForgeAdd(h.forgeAdd)).toBe(true);
    expect(h.forgeAdd!.proposalId).toBe(p.id);
  });

  it('Akkoord schrijft de velden en de gast leest daarna als samengevoegd; dag en status blijven', () => {
    const p = mergeProposal(plan);
    const { sessions } = applyPlanChangeItems(p.changes, [guest, host], undefined, lock);
    const h = sessions.find((s) => s.id === 'la')!;
    const g = sessions.find((s) => s.id === 'ua')!;
    expect(h.scheduledDate).toBe(host.scheduledDate);
    expect(h.status).toBe('planned');
    expect(h.forgeAdd?.kind).toBe('merge');
    expect(g.mergedInto?.hostId).toBe('la');
    expect(mergedGuestIds(sessions, new Set(), d(2)).has('ua')).toBe(true);
    // Zonder Akkoord: niets.
    expect(mergedGuestIds([guest, host], new Set(), d(2)).size).toBe(0);
  });

  it('de melding na Akkoord noemt de gastheer met de lifts van de gast', () => {
    const lines = describeChanges(mergeProposal(plan).changes, [guest, host], templates);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^Benen A \(zwaar\) do 12 november: samen met Bovenlichaam A$/);
  });

  it('Ongedaan maken: kan zolang de gastheer niet gelogd is', () => {
    const p = mergeProposal(plan);
    const { sessions } = applyPlanChangeItems(p.changes, [guest, host], undefined, lock);
    const current = new Map(sessions.map((s) => [s.id, s]));
    const input = { before: [guest, host], addedIds: [], written: sessions, current };
    expect(undoBlockReason({ ...input, loggedIds: new Set() })).toBeNull();
    expect(undoBlockReason({ ...input, loggedIds: new Set(['la']) })).toBe('logged');
  });

  it('de tekst: droog feit eerst, je/jij, de prijs erbij, geen gedachtestreepje', () => {
    const t = mergeText(plan);
    expect(t.title).toBe('Bovenlichaam A samengevoegd');
    expect(t.short).toBe('Samen met benen A (zwaar), do 12');
    expect(t.line).toMatch(/^Je bovenlichaam A is gemist\. Op .* kun je de zware lifts van bovenlichaam A en benen A \(zwaar\) samen doen: \d+ minuten in plaats van 150\. Je wint \d+ minuten\.$/);
    expect(t.cost).toMatch(/^De losse oefeningen van beide trainingen vallen weg\. Je mist deze week ongeveer \d+ sets? \w+/);
    const all = Object.values(t).join(' ') + mergeAdvice(plan).why;
    expect(all).not.toMatch(/[–—]/);
  });

  it('withMergeIds zet het id van het voorstel in beide velden; zonder samenvoeging verandert er niets', () => {
    const p = proposal('t', mergeProposal(plan).changes.map((c) => ({ ...c })), 'c', 'e');
    const fixed = withMergeIds(p);
    expect(fixed.changes.every((c) => (c.forgeAdd?.proposalId ?? c.mergedInto?.proposalId) === p.id)).toBe(true);
    const plain = proposal('t', [{ plannedSessionId: 'ua', action: 'remove' }], 'c', 'e');
    expect(withMergeIds(plain)).toBe(plain);
  });

  it('de regel op de rij in Week: alleen als de samenvoeging geldt', () => {
    const { sessions } = applyPlanChangeItems(mergeProposal(plan).changes, [guest, host], undefined, lock);
    const merged = mergedGuestIds(sessions, new Set(), d(2));
    const name = (id: string) => byId.get(id)?.name;
    expect(mergeNoteFor(sessions.find((s) => s.id === 'ua')!, sessions, merged, name)).toBe('samen op do 12');
    expect(mergeNoteFor(sessions.find((s) => s.id === 'la')!, sessions, merged, name)).toBe('met bovenlichaam A');
    expect(mergeNoteFor(sessions.find((s) => s.id === 'ua')!, sessions, new Set(), name)).toBeUndefined();
    expect(mergeNoteFor(sessions.find((s) => s.id === 'la')!, sessions, new Set(), name)).toBeUndefined();
  });

  it('Lookout: de gastheer krijgt de samengevoegde lengte, en Forge rekent met hetzelfde getal zonder tweede snede', () => {
    const { sessions } = applyPlanChangeItems(mergeProposal(plan).changes, [guest, host], undefined, lock);
    const h = sessions.find((s) => s.id === 'la')!;
    expect(h.plannedMinutes).toBe(plan.minutes.after);
    const shown = forgeShown({ template: byId.get('tpl_lower_a')!, date: h.scheduledDate, program: null, settings: { forgeCapStrength: 45, forgeCapLegs: 45 }, logs: [], row: h, week: { templates, planned: sessions, today: d(2) } });
    expect(Math.round(shown.capped.minutes)).toBe(plan.minutes.after);
    expect(shown.capped.slots.map((s) => s.id)).toEqual(plan.slots.map((s) => s.id));
  });

  it('Lookout: de regel in Forge en op Vandaag, alleen als de samenvoeging geldt', () => {
    const { sessions } = applyPlanChangeItems(mergeProposal(plan).changes, [guest, host], undefined, lock);
    const name = (id: string) => byId.get(id)?.name;
    const h = sessions.find((s) => s.id === 'la')!;
    expect(mergeHostLine(h, sessions, mergedGuestIds(sessions, new Set(), d(2)), name)).toBe('Samengevoegd met Bovenlichaam A van di 10 november');
    expect(mergeHostLine(h, sessions, new Set(), name)).toBeUndefined();
    expect(mergeHostLine(host, [guest, host], new Set(), name)).toBeUndefined();
  });

  it('Lookout: het blad in Week krijgt de tekst en de reden mee', () => {
    const src = SOURCES['/src/components/MergeProposal.tsx'];
    expect(src).toContain('summary={advice.effect}');
    expect(src).toContain('notes={[advice.why]}');
    expect(mergeAdvice(plan).effect).toMatch(/Je wint \d+ minuten\. De losse oefeningen/);
  });

  it('mergeAdvice is een advies met de regel MISSED-MERGE en hetzelfde voorstel', () => {
    const a = mergeAdvice(plan);
    expect(a.ruleId).toBe(MERGE_RULE);
    expect(a.proposal?.changes).toHaveLength(2);
  });
});

describe('M4: instelbaar', () => {
  it('mergeInputsOf: standaard aan met je tijdsgrens; uit met de instelling of zonder kracht bijhouden', () => {
    expect(mergeInputsOf({})).toMatchObject({ on: true, cap: 'grens' });
    expect(mergeInputsOf({ strengthModel: { mergeMissed: false } }).on).toBe(false);
    expect(mergeInputsOf({ strengthModel: { mergeCap: 75 } }).cap).toBe(75);
    expect(mergeInputsOf({ strengthTraining: false }).on).toBe(false);
  });

  const inputs = (over: Partial<AdviceInputs>): AdviceInputs => ({
    logs: [], plannedSessions: [guest, host], templates, injuries: [], program, dailyTimeBudget: {}, sameDayPairingPreference: 'automatic', respondedIds: new Set(), asOf: d(2), restDay: 1, ...over,
  });

  it('het gemist-advies op Vandaag voegt samen met de instelling aan, en laat vervallen met de instelling uit', () => {
    const on = missedAdvice(inputs({ merge: mergeInputsOf({}) }), byId)[0];
    expect(on.ruleId).toBe('MISSED-CATCH-UP');
    expect(on.proposal?.trigger).toBe('sessions_merged');
    expect(on.proposal?.changes.map((c) => [c.plannedSessionId, c.action, !!c.forgeAdd, !!c.mergedInto])).toEqual([['la', 'keep', true, false], ['ua', 'keep', false, true]]);
    expect(on.effect).toMatch(/Bovenlichaam A doe je samen met benen A \(zwaar\) op .*: alleen de zware lifts/);
    const ids = new Set(on.proposal!.changes.map((c) => c.forgeAdd?.proposalId ?? c.mergedInto?.proposalId));
    expect([...ids]).toEqual([on.proposal!.id]);

    const off = missedAdvice(inputs({ merge: mergeInputsOf({ strengthModel: { mergeMissed: false } }) }), byId)[0];
    expect(off.proposal?.changes.map((c) => c.action)).toEqual(['remove']);
    const none = missedAdvice(inputs({}), byId)[0];
    expect(none.proposal?.changes.map((c) => c.action)).toEqual(['remove']);
  });

  it('geen gastheer die past (gelogd): het advies laat vervallen zoals altijd', () => {
    const a = missedAdvice(inputs({ merge: mergeInputsOf({}), logs: [log(host)] }), byId)[0];
    expect(a.proposal?.changes.map((c) => c.action)).toEqual(['remove']);
  });
});
