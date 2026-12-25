import { afterEach, describe, expect, it } from 'vitest';
import forgeScreenSource from '../../../components/forge/session/forgeWorkout/ForgeWorkout.tsx?raw';
import forgeContentSource from '../../../components/forge/session/forgeWorkout/useSessionContent.ts?raw';
import todaySource from '../../../pages/Today.tsx?raw';
import guideSheetSource from '../../../components/today/TrainingGuideSheet.tsx?raw';
import type { ExercisePrescription, SessionTemplate } from '../../../models/training';
import { setCalmStart } from '../../today/calmStart';
import { forgeShown, forgeShownCount } from './forgeShown';
import { buildSessionBrief } from '../../today/sessionBrief';

const TODAY_PARTS = import.meta.glob<string>(['../../../pages/Today*.tsx', '../../../components/today/useToday*.ts'], { query: '?raw', import: 'default', eager: true });
const FORGE_PARTS = import.meta.glob<string>('../../../components/forge/session/forgeWorkout/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

// The card on "Vandaag" counts the exercises Forge shows, not those of the template.
const slot = (id: string, priority: ExercisePrescription['priority'], sets: number): ExercisePrescription => ({ id, exerciseName: id, sets, reps: '8-10', priority });
const exercises: ExercisePrescription[] = [
  slot('Bankdrukken', 'core', 4),
  slot('Roeien', 'core', 4),
  slot('Schouderdrukken', 'accessory', 3),
  slot('Biceps curl', 'accessory', 3),
  slot('Triceps pushdown', 'optional', 3),
  slot('Zijwaarts heffen', 'optional', 3),
  slot('Face pull', 'optional', 3),
];
const template = {
  id: 'tpl_eigen_boven',
  name: 'Bovenlijf',
  type: 'strength',
  durationVariants: { full: 70 },
  exercises,
  baseStressProfile: { lowerBodyLoad: 'light', impact: 'none', eccentricLoad: 'light', intensity: 'moderate' },
} as SessionTemplate;
const base = { template, date: '2026-12-02', program: null, logs: [] };

describe('the exercises Forge shows', () => {
  afterEach(() => setCalmStart(undefined));

  it('without a limit all seven are there', () => {
    expect(forgeShownCount({ ...base, settings: {} })).toBe(7);
  });

  it('gentle step-in: the limit of 35 minutes leaves fewer', () => {
    setCalmStart('2026-11-30');
    const n = forgeShownCount({ ...base, settings: {} });
    expect(n).toBeLessThan(7);
    expect(n).toBeGreaterThanOrEqual(2);
    // The week after is 45 minutes: more exercises, and after the calm start all of them again.
    const week2 = forgeShownCount({ ...base, date: '2026-12-09', settings: {} });
    expect(week2).toBeGreaterThanOrEqual(n);
    expect(forgeShownCount({ ...base, date: '2026-12-16', settings: {} })).toBe(7);
  });

  it('an own limit of 45 minutes counts, the core stays', () => {
    const shown = forgeShown({ ...base, settings: { forgeCapStrength: 45 } });
    expect(shown.capped.slots.length).toBeLessThan(7);
    expect(shown.capped.slots.map((s) => s.id)).toEqual(expect.arrayContaining(['Bankdrukken', 'Roeien']));
    expect(forgeShownCount({ ...base, settings: { forgeCapStrength: 45 } })).toBe(shown.capped.slots.length);
  });

  it('the card says Forge\'s count', () => {
    const n = forgeShownCount({ ...base, settings: { forgeCapStrength: 45 } });
    const fact = buildSessionBrief({ ...template, id: 'tpl_upper_a' }, '2026-12-02', null, { exerciseCount: n }).facts.find((f) => f.label === 'oefeningen');
    expect(fact?.value).toBe(String(n));
    expect(n).not.toBe(7);
  });

  it('Forge and the card use the same function, no second calculation', () => {
    const forgeWorkoutSource = `${forgeScreenSource}\n${forgeContentSource}`;
    expect(forgeWorkoutSource).toContain('forgeShown(');
    // The whole folder, so that a ban also sees code that moves to another file.
    const parts = Object.entries(FORGE_PARTS);
    expect(parts.length).toBeGreaterThan(5);
    for (const [file, text] of parts) expect(text, file).not.toContain('capSlots(');
    // The slim budget (heavy leg days, state of the week, date) is read once at the start, not on every render.
    expect(forgeWorkoutSource).toContain('const [slim] = useState(() => slimBudgetFor(');
    expect(forgeWorkoutSource).toContain('const [today] = useState(() => todayISO())');
    expect(todaySource).toContain('forgeShownCount(');
    const todayParts = Object.entries(TODAY_PARTS);
    expect(todayParts.length).toBeGreaterThanOrEqual(4);
    for (const [file, text] of todayParts) expect(text, file).not.toContain('capSlots(');
  });

  it('Zo train je with Slim counts with the same week as Vandaag and Forge', () => {
    expect(guideSheetSource).toContain('forgeShownCount(');
    expect(guideSheetSource).not.toContain('capSlots(');
    expect(guideSheetSource).toMatch(/forgeShownCount\(\{[^}]*mountainGoal, week \}\)/);
    expect(guideSheetSource).toContain('planned: plannedSessions, templates, today: todayISO()');
  });

  it('a started Forge keeps its own additions, also when they are empty', () => {
    const settings = { strengthModel: { addedExercises: { tpl_eigen_boven: ['plank'] } } };
    expect(forgeShown({ ...base, settings }).all.length).toBe(8);
    expect(forgeShown({ ...base, settings, added: undefined, stepSwaps: undefined }).all.length).toBe(7);
  });
});
