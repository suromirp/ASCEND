import { afterEach, describe, expect, it } from 'vitest';
import forgeWorkoutSource from '../components/forge/ForgeWorkout.tsx?raw';
import todaySource from '../pages/Today.tsx?raw';
import guideSheetSource from '../components/TrainingGuideSheet.tsx?raw';
import type { ExercisePrescription, SessionTemplate } from '../models/training';
import { setCalmStart } from './calmStart';
import { forgeShown, forgeShownCount } from './forgeShown';
import { buildSessionBrief } from './sessionBrief';

// I-291: de Vandaag-kaart telt de oefeningen die Forge toont, niet die van het sjabloon.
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

describe('de oefeningen die Forge toont', () => {
  afterEach(() => setCalmStart(undefined));

  it('zonder grens staan alle zeven er', () => {
    expect(forgeShownCount({ ...base, settings: {} })).toBe(7);
  });

  it('rustige instap: de grens van 35 minuten laat er minder staan dan het sjabloon', () => {
    setCalmStart('2026-11-30');
    const n = forgeShownCount({ ...base, settings: {} });
    expect(n).toBeLessThan(7);
    expect(n).toBeGreaterThanOrEqual(2);
    // De week erna is 45 minuten: meer, en na de rustige instap weer alles.
    const week2 = forgeShownCount({ ...base, date: '2026-12-09', settings: {} });
    expect(week2).toBeGreaterThanOrEqual(n);
    expect(forgeShownCount({ ...base, date: '2026-12-16', settings: {} })).toBe(7);
  });

  it('een eigen grens van 45 minuten telt mee, de kern blijft', () => {
    const shown = forgeShown({ ...base, settings: { forgeCapStrength: 45 } });
    expect(shown.capped.slots.length).toBeLessThan(7);
    expect(shown.capped.slots.map((s) => s.id)).toEqual(expect.arrayContaining(['Bankdrukken', 'Roeien']));
    expect(forgeShownCount({ ...base, settings: { forgeCapStrength: 45 } })).toBe(shown.capped.slots.length);
  });

  it('de kaart zegt het aantal van Forge', () => {
    const n = forgeShownCount({ ...base, settings: { forgeCapStrength: 45 } });
    const fact = buildSessionBrief({ ...template, id: 'tpl_upper_a' }, '2026-12-02', null, { exerciseCount: n }).facts.find((f) => f.label === 'oefeningen');
    expect(fact?.value).toBe(String(n));
    expect(n).not.toBe(7);
  });

  it('Forge en de kaart gebruiken dezelfde functie, geen tweede berekening', () => {
    expect(forgeWorkoutSource).toContain('forgeShown(');
    expect(forgeWorkoutSource).not.toContain('capSlots(');
    // Het slim-budget (K1, weekstand, datum) wordt eenmalig bij de start gelezen, niet per render.
    expect(forgeWorkoutSource).toContain('const [slim] = useState(() => slimBudgetFor(');
    expect(forgeWorkoutSource).toContain('const [today] = useState(() => todayISO())');
    expect(todaySource).toContain('forgeShownCount(');
    expect(todaySource).not.toContain('capSlots(');
  });

  it('Zo train je telt bij Slim met dezelfde week als Vandaag en Forge (Warden ronde 8)', () => {
    expect(guideSheetSource).toContain('forgeShownCount(');
    expect(guideSheetSource).not.toContain('capSlots(');
    expect(guideSheetSource).toMatch(/forgeShownCount\(\{[^}]*mountainGoal, week \}\)/);
    expect(guideSheetSource).toContain('planned: plannedSessions, templates, today: todayISO()');
  });

  it('een begonnen Forge houdt zijn eigen toevoegingen, ook als die leeg zijn (Warden ronde 5)', () => {
    const settings = { strengthModel: { addedExercises: { tpl_eigen_boven: ['plank'] } } };
    expect(forgeShown({ ...base, settings }).all.length).toBe(8);
    expect(forgeShown({ ...base, settings, added: undefined, stepSwaps: undefined }).all.length).toBe(7);
  });
});
