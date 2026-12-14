import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import type { ForgeAdd, PlannedSession } from '../models/training';
import { addDays, mondayOfWeek } from '../utils/dates';
import { forgeSlotsFor } from './forgeSlots';
import { forgeShown } from './forgeShown';
import { plannedThisWeek } from './budgetShadow';
import { sessionValue } from './muscleBudget';
import { forgeAddFor, planMerge, type MergePlan } from './mergeSessions';
import { weekDaysFor } from '../components/forge/useMuscleWeek';

// I-382 stap 3: de rij met een samenvoeging (forgeAdd soort merge) geeft overal dezelfde lijst: Forge, de kaart op
// Vandaag, Zo train je, Week per spier en de rest van de week voor Slim.
const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });
const readFileSync = (file: string, _enc: 'utf8') => SOURCES[`/${file}`] ?? '';
const { templates } = buildDefaultProgramData();
const byId = new Map(templates.map((t) => [t.id, t]));
const MON = '2026-11-09';
const d = (n: number) => addDays(MON, n);
const ps = (id: string, templateId: string, date: string, over: Partial<PlannedSession> = {}): PlannedSession => ({
  id, templateId, scheduledDate: date, weekStartDate: mondayOfWeek(date), status: 'planned', order: 0, ...over,
});
const guest = ps('ua', 'tpl_upper_a', d(1));
const plainHost = ps('la', 'tpl_lower_a', d(3));
const plan = planMerge(guest, plainHost, { sessions: [guest, plainHost], templates, logs: [], model: undefined, timeCap: { strength: 0, legs: 0 }, today: d(2) }) as MergePlan;
const forgeAdd = forgeAddFor(plan, 'p1', '2026-11-11T09:00:00.000Z');
const host: PlannedSession = { ...plainHost, forgeAdd };
// De gast wijst terug: zo geldt de samenvoeging (engine/sessionMerge.ts#mergedGuests).
const mergedGuest: PlannedSession = { ...guest, mergedInto: { hostId: 'la', at: forgeAdd.at, proposalId: 'p1' } };
const merged = new Set(['ua']);
const lower = byId.get('tpl_lower_a')!;
const templateOf = (id: string) => byId.get(id);

describe('forgeSlotsFor met de rij', () => {
  it('de samengevoegde lijst: precies de slots van Akkoord, in volgorde, met hun sets', () => {
    const slots = forgeSlotsFor(lower, undefined, host.scheduledDate, { row: host, templateOf, merged });
    expect(slots.map((s) => s.id)).toEqual(plan.slots.map((s) => s.id));
    expect(slots.map((s) => s.sets)).toEqual(plan.slots.map((s) => s.sets));
    expect(slots.some((s) => s.exerciseName === 'Barbell Bench Press')).toBe(true);
    expect(slots.some((s) => s.exerciseName === 'Seated Hamstring Curl')).toBe(false);
  });

  it('zonder rij of zonder toevoeging: de gewone lijst', () => {
    const own = forgeSlotsFor(lower, undefined, host.scheduledDate);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: plainHost, templateOf })).toEqual(own);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: host })).toEqual(own);
  });

  it('Warden M3: zonder geldende samenvoeging de gewone lijst (gast overgeslagen, gelogd of gastheer elders)', () => {
    const own = forgeSlotsFor(lower, undefined, host.scheduledDate);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: host, templateOf, merged: new Set() })).toEqual(own);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: host, templateOf })).toEqual(own);
    const args = { templates, model: {}, date: d(5), today: d(2), logs: [] };
    expect(plannedThisWeek({ ...args, planned: [{ ...mergedGuest, status: 'skipped' as const }, host] })).toEqual(plannedThisWeek({ ...args, planned: [guest, plainHost] }));
  });

  it('bijvullen (topup, I-387): een set erbij op het slot; met een log op de gemiste training de gewone lijst', () => {
    const topup: ForgeAdd = { kind: 'topup', proposalId: 'p', at: 'x', from: ['ua'], add: [{ slot: 'ex8', plus: 1 }] };
    const own = forgeSlotsFor(lower, undefined, host.scheduledDate);
    const got = forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: topup }, templateOf });
    expect(got.find((s) => s.id === 'ex8')!.sets).toBe(own.find((s) => s.id === 'ex8')!.sets + 1);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: topup }, templateOf, topUpLapsed: (id) => id === 'ua' })).toEqual(own);
  });

  it('een slot dat niet meer bestaat valt weg; blijft er niets van de gast over, dan de gewone lijst', () => {
    const gone: ForgeAdd = { ...forgeAdd, add: [...forgeAdd.add, { slot: 'bestaat-niet', templateId: 'tpl_upper_a', sets: 3 }] };
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: gone }, templateOf, merged })).toHaveLength(plan.slots.length);
    const onlyHost: ForgeAdd = { ...forgeAdd, add: forgeAdd.add.filter((i) => 'templateId' in i && i.templateId === 'tpl_lower_a') };
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: onlyHost }, templateOf, merged })).toEqual(forgeSlotsFor(lower, undefined, host.scheduledDate));
  });

  it('hetzelfde slot-id bij de gast wordt samen:<id>', () => {
    const twin = { ...byId.get('tpl_upper_a')!, id: 'tpl_twin', exercises: [{ ...lower.exercises![0], exerciseName: 'Barbell Bench Press' }] };
    const add: ForgeAdd = { ...forgeAdd, add: [{ slot: 'ex8', templateId: 'tpl_lower_a', sets: 3 }, { slot: 'ex8', templateId: 'tpl_twin', sets: 2 }] };
    const slots = forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: add }, templateOf: (id) => (id === 'tpl_twin' ? twin : byId.get(id)), merged });
    expect(slots.map((s) => s.id)).toEqual(['ex8', 'samen:ex8']);
  });
});

describe('de aanroepers tellen hetzelfde', () => {
  const settings = { forgeCapStrength: 0 as const, forgeCapLegs: 0 as const };
  it('forgeShown (Forge, Vandaag, Zo train je) met de rij', () => {
    const shown = forgeShown({ template: lower, date: host.scheduledDate, program: null, settings, logs: [], row: host, week: { templates, planned: [mergedGuest, host], today: d(2) } });
    expect(shown.all.map((s) => s.id)).toEqual(plan.slots.map((s) => s.id));
    const plain = forgeShown({ template: lower, date: host.scheduledDate, program: null, settings, logs: [], week: { templates } });
    expect(plain.all.map((s) => s.id)).toContain('ex10');
  });

  it('plannedThisWeek: de rest van de week voor Slim telt de samengevoegde lijst', () => {
    const args = { templates, model: {}, date: d(5), today: d(2), logs: [] };
    const withMerge = plannedThisWeek({ ...args, planned: [mergedGuest, host] });
    const plain = plannedThisWeek({ ...args, planned: [guest, plainHost] });
    expect(withMerge).toEqual(sessionValue(plan.slots));
    expect(withMerge.chest).toBeGreaterThan(plain.chest);
  });

  it('Week per spier telt de samengevoegde lijst van de gastheer', () => {
    const week = (planned: PlannedSession[]) => weekDaysFor({ weekStart: MON, today: d(2), planned, logs: [], templateById: byId, strengthModel: undefined });
    const value = (planned: PlannedSession[]) => week(planned).days.flatMap((x) => x.strength).find((s) => s.id === 'la')!.value;
    expect(value([mergedGuest, host])).toEqual(sessionValue(plan.slots));
    expect(value([mergedGuest, host]).chest).toBeGreaterThan(value([guest, plainHost]).chest);
  });

  // Elke aanroeper van forgeSlotsFor geeft de rij mee of staat hier met reden: een nieuwe aanroeper zonder keuze faalt.
  it('scan: elke aanroeper van forgeSlotsFor kiest', () => {
    const ROW = ['src/engine/forgeShown.ts', 'src/engine/budgetShadow.ts#plannedThisWeek', 'src/components/forge/useMuscleWeek.ts', 'src/engine/forgeShortfall.ts#dayValue'];
    const NEUTRAL: Record<string, string> = {
      // Per sjabloon, niet per rij: het voorstel voor een ladderstap, Spieren voor de berg en een oefening erbij kijken
      // naar wat het sjabloon elke week geeft, niet naar één samengevoegde dag.
      'src/components/forge/StepProposalNotice.tsx': 'per sjabloon',
      'src/components/ascend/useLadderAddProposal.ts': 'per sjabloon',
      'src/components/useMountainMuscleProposal.ts': 'per sjabloon',
      'src/engine/skillGoal.ts': 'per sjabloon',
      // Het einde van een blok kijkt naar de sjablonen van het blok.
      'src/components/forge/useBlockEnd.ts': 'per sjabloon',
      // Opbouw starten en Vastzetten (I-430 stap 2) vergelijken met wat het blok per sjabloon vraagt.
      'src/engine/rampProposal.ts': 'per sjabloon',
      // weekSlots is de schaduwregel in de console (ShadowDay heeft geen rij).
      'src/engine/budgetShadow.ts#weekSlots': 'alleen de console',
      // De samenvoeging zelf bouwt uit de gewone lijsten van gastheer en gast (een gastheer heeft nog geen forgeAdd).
      'src/engine/mergeSessions.ts': 'bouwt de samenvoeging',
    };
    for (const file of ['src/engine/forgeShown.ts', 'src/engine/budgetShadow.ts', 'src/components/forge/useMuscleWeek.ts', ...Object.keys(NEUTRAL).map((k) => k.split('#')[0])]) {
      const src = readFileSync(file, 'utf8');
      const calls = src.match(/forgeSlotsFor\([^;]*/g) ?? [];
      expect(calls.length, file).toBeGreaterThan(0);
    }
    expect(readFileSync('src/engine/forgeShown.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*rowOf\(a\)/);
    expect(readFileSync('src/engine/budgetShadow.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*row: s, templateOf/);
    expect(readFileSync('src/components/forge/useMuscleWeek.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*row: s, templateOf/);
    expect(readFileSync('src/engine/forgeShortfall.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*row: s, templateOf/);
    expect(ROW).toHaveLength(4);
    const users = Object.entries(SOURCES).filter(([f, src]) => src.includes('forgeSlotsFor(') && !/\.test\./.test(f) && f !== '/src/engine/forgeSlots.ts').map(([f]) => f.slice(1));
    const known = new Set([...ROW, ...Object.keys(NEUTRAL)].map((k) => k.split('#')[0]));
    expect(users.filter((f) => !known.has(f))).toEqual([]);
  });
});
