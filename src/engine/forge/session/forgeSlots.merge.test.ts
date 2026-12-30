import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ForgeAdd, PlannedSession } from '../../../models/training';
import { addDays, mondayOfWeek } from '../../../utils/dates';
import { forgeSlotsFor } from './forgeSlots';
import { forgeShown } from './forgeShown';
import { plannedThisWeek } from '../program/budgetShadow';
import { sessionValue } from '../muscles/muscleBudget';
import { forgeAddFor, planMerge, type MergePlan } from '../../history/mergeSessions';
import { weekDaysFor } from '../../../components/forge/muscles/useMuscleWeek';

// A session with a merge (`forgeAdd` of kind merge) gives the same list everywhere: Forge, the card on "Vandaag", "Zo
// train je", "Week per spier" and the rest of the week for Slim.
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
// The guest points back, which makes the merge hold (`mergedGuests`).
const mergedGuest: PlannedSession = { ...guest, mergedInto: { hostId: 'la', at: forgeAdd.at, proposalId: 'p1' } };
const merged = new Set(['ua']);
const lower = byId.get('tpl_lower_a')!;
const templateOf = (id: string) => byId.get(id);

describe('forgeSlotsFor with the row', () => {
  it('the merged list: exactly the slots of Akkoord, in order, with their sets', () => {
    const slots = forgeSlotsFor(lower, undefined, host.scheduledDate, { row: host, templateOf, merged });
    expect(slots.map((s) => s.id)).toEqual(plan.slots.map((s) => s.id));
    expect(slots.map((s) => s.sets)).toEqual(plan.slots.map((s) => s.sets));
    expect(slots.some((s) => s.exerciseName === 'Barbell Bench Press')).toBe(true);
    expect(slots.some((s) => s.exerciseName === 'Seated Hamstring Curl')).toBe(false);
  });

  it('without a row or without an addition: the normal list', () => {
    const own = forgeSlotsFor(lower, undefined, host.scheduledDate);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: plainHost, templateOf })).toEqual(own);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: host })).toEqual(own);
  });

  it('without a valid merge the normal list (guest skipped, logged or host elsewhere)', () => {
    const own = forgeSlotsFor(lower, undefined, host.scheduledDate);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: host, templateOf, merged: new Set() })).toEqual(own);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: host, templateOf })).toEqual(own);
    const args = { templates, model: {}, date: d(5), today: d(2), logs: [] };
    expect(plannedThisWeek({ ...args, planned: [{ ...mergedGuest, status: 'skipped' as const }, host] })).toEqual(plannedThisWeek({ ...args, planned: [guest, plainHost] }));
  });

  it('topping up (topup): one set extra on the slot; with a log on the missed training the normal list', () => {
    const topup: ForgeAdd = { kind: 'topup', proposalId: 'p', at: 'x', from: ['ua'], add: [{ slot: 'ex8', plus: 1 }] };
    const own = forgeSlotsFor(lower, undefined, host.scheduledDate);
    const got = forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: topup }, templateOf });
    expect(got.find((s) => s.id === 'ex8')!.sets).toBe(own.find((s) => s.id === 'ex8')!.sets + 1);
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: topup }, templateOf, topUpLapsed: (id) => id === 'ua' })).toEqual(own);
  });

  it('a slot that no longer exists drops out; if nothing of the guest is left, then the normal list', () => {
    const gone: ForgeAdd = { ...forgeAdd, add: [...forgeAdd.add, { slot: 'bestaat-niet', templateId: 'tpl_upper_a', sets: 3 }] };
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: gone }, templateOf, merged })).toHaveLength(plan.slots.length);
    const onlyHost: ForgeAdd = { ...forgeAdd, add: forgeAdd.add.filter((i) => 'templateId' in i && i.templateId === 'tpl_lower_a') };
    expect(forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: onlyHost }, templateOf, merged })).toEqual(forgeSlotsFor(lower, undefined, host.scheduledDate));
  });

  it('the same slot id at the guest becomes samen:<id>', () => {
    const twin = { ...byId.get('tpl_upper_a')!, id: 'tpl_twin', exercises: [{ ...lower.exercises![0], exerciseName: 'Barbell Bench Press' }] };
    const add: ForgeAdd = { ...forgeAdd, add: [{ slot: 'ex8', templateId: 'tpl_lower_a', sets: 3 }, { slot: 'ex8', templateId: 'tpl_twin', sets: 2 }] };
    const slots = forgeSlotsFor(lower, undefined, host.scheduledDate, { row: { forgeAdd: add }, templateOf: (id) => (id === 'tpl_twin' ? twin : byId.get(id)), merged });
    expect(slots.map((s) => s.id)).toEqual(['ex8', 'samen:ex8']);
  });
});

describe('the callers count the same', () => {
  const settings = { forgeCapStrength: 0 as const, forgeCapLegs: 0 as const };
  it('forgeShown (Forge, Vandaag, Zo train je) with the row', () => {
    const shown = forgeShown({ template: lower, date: host.scheduledDate, program: null, settings, logs: [], row: host, week: { templates, planned: [mergedGuest, host], today: d(2) } });
    expect(shown.all.map((s) => s.id)).toEqual(plan.slots.map((s) => s.id));
    const plain = forgeShown({ template: lower, date: host.scheduledDate, program: null, settings, logs: [], week: { templates } });
    expect(plain.all.map((s) => s.id)).toContain('ex10');
  });

  it('plannedThisWeek: the rest of the week for Slim counts the merged list', () => {
    const args = { templates, model: {}, date: d(5), today: d(2), logs: [] };
    const withMerge = plannedThisWeek({ ...args, planned: [mergedGuest, host] });
    const plain = plannedThisWeek({ ...args, planned: [guest, plainHost] });
    expect(withMerge).toEqual(sessionValue(plan.slots));
    expect(withMerge.chest).toBeGreaterThan(plain.chest);
  });

  it('Week per spier counts the merged list of the host', () => {
    const week = (planned: PlannedSession[]) => weekDaysFor({ program: undefined, weekStart: MON, today: d(2), planned, logs: [], templateById: byId, strengthModel: undefined });
    const value = (planned: PlannedSession[]) => week(planned).days.flatMap((x) => x.strength).find((s) => s.id === 'la')!.value;
    expect(value([mergedGuest, host])).toEqual(sessionValue(plan.slots));
    expect(value([mergedGuest, host]).chest).toBeGreaterThan(value([guest, plainHost]).chest);
  });

  // Every caller of `forgeSlotsFor` passes the row or is listed here with a reason, so a new caller without a choice
  // fails.
  it('scan: every caller of forgeSlotsFor chooses', () => {
    const ROW = ['src/engine/forge/session/forgeShown.ts', 'src/engine/forge/program/budgetShadow.ts#plannedThisWeek', 'src/components/forge/muscles/useMuscleWeek.ts', 'src/engine/forge/session/forgeShortfall.ts#dayValue', 'src/engine/history/done/doneRoad.ts'];
    const NEUTRAL: Record<string, string> = {
      // Per template and not per session: these look at what the template gives every week, not at one merged day.
      'src/components/forge/session/StepProposalNotice.tsx': 'per sjabloon',
      'src/components/goals/ascend/useLadderAddProposal.ts': 'per sjabloon',
      'src/components/forge/muscles/useMountainMuscleProposal.ts': 'per sjabloon',
      'src/engine/goals/skillGoal.ts': 'per sjabloon',
      // The end of a block looks at the templates of the block.
      'src/components/forge/program/useBlockEnd.ts': 'per sjabloon',
      'src/engine/forge/program/blockVariety.ts': 'per sjabloon',
      // Starting the build-up and fixing it compare with what the block asks per template.
      'src/engine/forge/program/rampProposal.ts': 'per sjabloon',
      // `weekSlots` is only the shadow line in the console, which has no row.
      'src/engine/forge/program/budgetShadow.ts#weekSlots': 'alleen de console',
      // The merge itself builds from the ordinary lists of host and guest; a host has no `forgeAdd` yet.
      'src/engine/history/mergeSessions.ts': 'bouwt de samenvoeging',
      // The own list of the training you did, and the minutes per set of the receiver without additions. What the
      // receiver shows goes through forgeShown.
      'src/engine/forge/session/leftOutExercise.ts': 'de eigen lijst',
      // Looks up the name of what comes back in the list of the training it came from.
      'src/engine/forge/session/leftOutFacts.ts': 'de naam uit de eigen lijst',
      'src/engine/forge/session/leftOutReplaced.ts': 'de naam uit de eigen lijst',
    };
    for (const file of ['src/engine/forge/session/forgeShown.ts', 'src/engine/forge/program/budgetShadow.ts', 'src/components/forge/muscles/useMuscleWeek.ts', ...Object.keys(NEUTRAL).map((k) => k.split('#')[0])]) {
      const src = readFileSync(file, 'utf8');
      const calls = src.match(/forgeSlotsFor\([^;]*/g) ?? [];
      expect(calls.length, file).toBeGreaterThan(0);
    }
    expect(readFileSync('src/engine/forge/session/forgeShown.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*rowOf\(a\)/);
    expect(readFileSync('src/engine/forge/program/budgetShadow.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*row: s, templateOf/);
    expect(readFileSync('src/components/forge/muscles/useMuscleWeek.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*row: s, templateOf/);
    expect(readFileSync('src/engine/forge/session/forgeShortfall.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*row: s, templateOf/);
    expect(readFileSync('src/engine/history/done/doneRoad.ts', 'utf8')).toMatch(/forgeSlotsFor\([^;]*row: s, templateOf/);
    expect(ROW).toHaveLength(5);
    const users = Object.entries(SOURCES).filter(([f, src]) => src.includes('forgeSlotsFor(') && !/\.test\./.test(f) && f !== '/src/engine/forge/session/forgeSlots.ts').map(([f]) => f.slice(1));
    const known = new Set([...ROW, ...Object.keys(NEUTRAL)].map((k) => k.split('#')[0]));
    expect(users.filter((f) => !known.has(f))).toEqual([]);
  });
});
