// "Dit was eigenlijk" (I-235): de laag over een krachtlog. Alles nagemaakt.
import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../data/exercises';
import { FAMILY_ONLY } from '../data/exerciseFamilies';
import type { ExerciseSetLog, SessionLog, SetLog } from '../models/training';
import { migrateLogExerciseCorrections } from '../storage/migrations';
import { correctExercise, correctionChoices, correctionKey, effectiveStrengthData, shownCorrections, staleCorrections, undoExerciseCorrection, withEffectiveStrength, withEffectiveStrengthAll, withoutCorrections } from './exerciseCorrection';
import { isBodyweightLog } from './sportKind';
import { checkDataKey, exerciseHistories } from './strengthHistory';
import { muscleVolumeByWeek } from './muscleVolume';
import { usedKgFromLogs } from './toestelStanden';
import { exerciseById } from '../data/exercises';
import { restoreManual } from './watchAlign';
import { newSkillStepProgress, clearedSkillSteps } from './skillGoal';
import { skillLadderById, SKILL_LADDERS } from '../data/skillLadders';

const AT = '2026-11-30T19:00:00.000Z';
const sets = (kg: number, reps = 8, n = 3): SetLog[] => Array.from({ length: n }, () => ({ reps, weightKg: kg, rir: 2 }));
const entry = (exerciseId: string, exerciseName: string, kg = 40): ExerciseSetLog => ({ exerciseId, exerciseName, sets: sets(kg) });
const log = (over: Partial<SessionLog> = {}): SessionLog => ({
  id: 'k1', templateId: 'tpl_strength_a', type: 'strength', completedDate: '2026-11-28', completedAt: '2026-11-28T18:00:00.000Z',
  variant: 'full', durationMinutes: 55, source: 'manual',
  strengthData: [entry('machine-chest-press', 'Machine Chest Press'), entry('lat-pulldown', 'Lat Pulldown', 50)],
  ...over,
});
const deps = { logs: [] as SessionLog[], templates: [], program: null };

describe('effectiveStrengthData', () => {
  it('zonder correctie: precies dezelfde array en hetzelfde log', () => {
    const l = log();
    expect(effectiveStrengthData(l)).toBe(l.strengthData);
    expect(withEffectiveStrength(l)).toBe(l);
    const list = [l, log({ id: 'k2' })];
    expect(withEffectiveStrengthAll(list)).toBe(list);
    expect(correctionKey(l)).toBe('');
  });

  it('een log zonder kracht blijft zoals het is', () => {
    const run = log({ type: 'cardio', strengthData: undefined, exerciseCorrections: [{ entryIndex: 0, wasExerciseId: 'a', nowExerciseId: 'b', at: AT }] });
    expect(effectiveStrengthData(run)).toBeUndefined();
  });

  it('zet de nieuwe oefening op de plek, met id en naam uit de lijst; de sets en het log zelf blijven', () => {
    const l = correctExercise(log(), 0, 'leg-press-plates', AT)!;
    const now = effectiveStrengthData(l)!;
    expect(now[0]).toEqual({ ...l.strengthData![0], exerciseId: 'leg-press-plates', exerciseName: exerciseById('leg-press-plates')!.name });
    expect(now[1]).toBe(l.strengthData![1]);
    expect(l.strengthData![0].exerciseId).toBe('machine-chest-press');
    expect(shownCorrections(l)).toEqual([{ correction: l.exerciseCorrections![0], wasName: exerciseById('machine-chest-press')!.name, nowName: exerciseById('leg-press-plates')!.name }]);
    expect(correctionKey(l)).toBe('0>leg-press-plates');
  });

  it('vingerafdruk: staat er iets anders op de plek, dan doet de correctie niets en blijft ze staan', () => {
    const l = correctExercise(log(), 0, 'bench-press', AT)!;
    const replaced: SessionLog = { ...l, strengthData: [entry('dumbbell-row', 'Dumbbell Row')] };
    expect(effectiveStrengthData(replaced)).toBe(replaced.strengthData);
    expect(shownCorrections(replaced)).toEqual([]);
    expect(undoExerciseCorrection(replaced, 0, AT)?.exerciseCorrections).toBeUndefined();
  });

  it('een correctie die niet meer geldt staat bij staleCorrections, een geldige niet (I-241)', () => {
    const l = correctExercise(log(), 0, 'bench-press', AT)!;
    expect(staleCorrections(l)).toEqual([]);
    const replaced: SessionLog = { ...l, strengthData: [entry('dumbbell-row', 'Dumbbell Row')] };
    const stale = staleCorrections(replaced);
    expect(stale).toHaveLength(1);
    expect(stale[0]).toMatchObject({ correction: l.exerciseCorrections![0], wasName: exerciseById('machine-chest-press')!.name, nowName: exerciseById('bench-press')!.name });
    expect(staleCorrections({ strengthData: undefined })).toEqual([]);
  });

  it('een plek die niet (meer) bestaat of een onbekende oefening: niets', () => {
    const l = log({ exerciseCorrections: [{ entryIndex: 5, wasExerciseId: 'machine-chest-press', nowExerciseId: 'bench-press', at: AT }, { entryIndex: 1, wasExerciseId: 'lat-pulldown', nowExerciseId: 'bestaat-niet', at: AT }] });
    expect(effectiveStrengthData(l)).toBe(l.strengthData);
  });

  it('na een MacroFactor-overname en Terugzetten (restoreManual) doet de selector niets verkeerds', () => {
    const corrected = correctExercise(log(), 0, 'bench-press', AT)!;
    // MacroFactor nam de sets over: een andere oefening op plek 0, het oude in manualMeasured.
    const taken: SessionLog = { ...corrected, strengthData: [entry('pull-up', 'Pull-Up', 0)], manualMeasured: { at: AT, values: {}, strength: { workoutId: 'mf1', strengthData: corrected.strengthData } } };
    expect(effectiveStrengthData(taken)).toBe(taken.strengthData);
    // Terugzetten zet de oude sets terug: de vingerafdruk klopt weer en de correctie geldt weer.
    const back = restoreManual(taken);
    expect(back.strengthData).toEqual(corrected.strengthData);
    expect(effectiveStrengthData(back)![0].exerciseId).toBe('bench-press');
  });
});

describe('correctExercise en undoExerciseCorrection', () => {
  it('hoogstens één correctie per plek: opnieuw corrigeren vervangt de vorige', () => {
    const a = correctExercise(log(), 0, 'bench-press', AT)!;
    const b = correctExercise(a, 0, 'leg-press-plates', '2026-11-30T20:00:00.000Z')!;
    expect(b.exerciseCorrections).toEqual([{ entryIndex: 0, wasExerciseId: 'machine-chest-press', nowExerciseId: 'leg-press-plates', at: '2026-11-30T20:00:00.000Z' }]);
  });

  it('niet naar dezelfde oefening, niet naar een onbekende, niet op een plek die er niet is', () => {
    expect(correctExercise(log(), 0, 'machine-chest-press', AT)).toBeUndefined();
    expect(correctExercise(log(), 0, 'bestaat-niet', AT)).toBeUndefined();
    expect(correctExercise(log(), 2, 'bench-press', AT)).toBeUndefined();
    expect(correctExercise(log({ strengthData: undefined }), 0, 'bench-press', AT)).toBeUndefined();
  });

  it('terugzetten haalt precies die correctie weg en laat het log achter zoals het was', () => {
    const before = log();
    const two = correctExercise(correctExercise(before, 0, 'bench-press', AT)!, 1, 'pull-up', '2026-11-30T19:05:00.000Z')!;
    const one = undoExerciseCorrection(two, 1, '2026-11-30T19:05:00.000Z')!;
    expect(one.exerciseCorrections).toHaveLength(1);
    expect(undoExerciseCorrection(one, 0, 'ander-moment')).toBeUndefined();
    expect(undoExerciseCorrection(one, 0, AT)).toEqual(before);
  });

  it('withoutCorrections laat de rest van het log staan', () => {
    const l = correctExercise(log(), 0, 'bench-press', AT)!;
    expect(withoutCorrections(l)).toEqual(log());
    const plain = log();
    expect(withoutCorrections(plain)).toBe(plain);
  });
});

describe('lezers volgen de correctie', () => {
  it('exerciseHistories: de sets staan bij de nieuwe oefening, niet meer bij de oude', () => {
    const l = correctExercise(log(), 0, 'leg-press-plates', AT)!;
    const keys = exerciseHistories([l], [], deps).map((h) => h.key).sort();
    expect(keys).toEqual(['lat-pulldown', 'leg-press-plates']);
  });

  it('twee ingangen van dezelfde oefening in één log tellen samen op', () => {
    const l = correctExercise(log({ strengthData: [entry('bench-press', 'Bench Press', 60), entry('machine-chest-press', 'Machine Chest Press', 40)] }), 1, 'bench-press', AT)!;
    const h = exerciseHistories([l], [], deps);
    expect(h).toHaveLength(1);
    expect(h[0].sessions).toHaveLength(1);
    expect(h[0].sessions[0].sets).toHaveLength(6);
  });

  it('checkDataKey verandert met een correctie en is gelijk zonder', () => {
    const plain = log();
    const fixed = correctExercise(plain, 0, 'bench-press', AT)!;
    expect(checkDataKey([plain], [], null, 80)).toBe(checkDataKey([log()], [], null, 80));
    expect(checkDataKey([fixed], [], null, 80)).not.toBe(checkDataKey([plain], [], null, 80));
  });

  it('spiervolume, toestelstanden en het icoon lezen de correctie', () => {
    const l = correctExercise(log(), 0, 'leg-press-plates', AT)!;
    const legs = muscleVolumeByWeek([l])[0].sets;
    const plainLegs = muscleVolumeByWeek([log()])[0].sets;
    expect(JSON.stringify(legs)).not.toBe(JSON.stringify(plainLegs));
    const machine = exerciseById('machine-chest-press')!;
    expect(usedKgFromLogs([log()], machine, 'p')).toEqual([40, 40, 40]);
    expect(usedKgFromLogs([l], machine, 'p')).toEqual([]);
    const bw = log({ strengthData: [entry('pull-up', 'Pull-Up', 0)] });
    expect(isBodyweightLog(bw)).toBe(true);
    expect(isBodyweightLog(correctExercise(bw, 0, 'lat-pulldown', AT)!)).toBe(false);
  });

  it('een gehaalde stap van het doel Vaardigheid leest bewust rauw: een correctie laat niets blijvends achter', () => {
    const ladder = SKILL_LADDERS[0];
    const step = ladder.steps[0];
    const target = skillLadderById(ladder.id)!;
    const onStep = log({ strengthData: [{ exerciseId: 'bench-press', exerciseName: 'Bench Press', sets: Array.from({ length: 5 }, () => ({ reps: 20, rir: 2 })) }] });
    const fixed = correctExercise(onStep, 0, step.exerciseId, AT)!;
    // Lezen volgt de correctie...
    expect(clearedSkillSteps(target, [onStep], '2026-12-01').size).toBe(0);
    expect(clearedSkillSteps(target, [fixed], '2026-12-01').has(1)).toBe(true);
    // ...maar wegschrijven niet: zonder correctie niets, met correctie ook niets.
    const store = { goals: [{ id: 'g1', name: 'Push-up', ladderId: ladder.id, targetStep: ladder.steps.length, createdAt: AT, updatedAt: AT }], progress: [] };
    expect(newSkillStepProgress(store, [fixed], '2026-12-01', () => 'x')).toEqual([]);
    // Ter controle: had het log de stap echt, dan kwam er wel een rij.
    const real: SessionLog = { ...onStep, strengthData: [{ ...onStep.strengthData![0], exerciseId: step.exerciseId }] };
    expect(newSkillStepProgress(store, [real], '2026-12-01', () => 'x').length).toBeGreaterThan(0);
  });
});

describe('correctionChoices', () => {
  it('eerst dezelfde beweging, dan de rest; de oefening zelf niet', () => {
    const c = correctionChoices('machine-chest-press', EXERCISES);
    expect(c.family.map((e) => e.id)).toContain('bench-press');
    expect(c.family.some((e) => e.id === 'machine-chest-press')).toBe(false);
    expect(c.rest.some((e) => e.id === 'bench-press')).toBe(false);
    expect(c.rest.some((e) => FAMILY_ONLY.has(e.id))).toBe(false);
  });

  it('een ladderstap alleen binnen zijn eigen familie', () => {
    const c = correctionChoices('knee-push-up', EXERCISES);
    expect(c.rest).toEqual([]);
    expect(c.family.map((e) => e.id)).toContain('push-up');
  });
});

describe('migrateLogExerciseCorrections', () => {
  const good = { entryIndex: 0, wasExerciseId: 'machine-chest-press', nowExerciseId: 'bench-press', at: AT };
  it('een log zonder het veld, of met hele regels, blijft hetzelfde object', () => {
    const plain = log();
    expect(migrateLogExerciseCorrections(plain)).toBe(plain);
    const fine = log({ exerciseCorrections: [good] });
    expect(migrateLogExerciseCorrections(fine)).toBe(fine);
  });

  it('rommel valt weg per regel; een lege lijst laat het veld vallen; het log blijft', () => {
    const messy = log({ exerciseCorrections: [good, { ...good, at: 'gisteren' }, { ...good, entryIndex: -1 }, { ...good, entryIndex: 1.5 }, { ...good, nowExerciseId: '' }, { ...good, nowExerciseId: 'machine-chest-press' }, { ...good, at: '2026-12-01T00:00:00Z' }, 'x'] as never });
    expect(migrateLogExerciseCorrections(messy).exerciseCorrections).toEqual([good]);
    expect(migrateLogExerciseCorrections(log({ exerciseCorrections: 'kapot' as never }))).toEqual(log());
    expect(migrateLogExerciseCorrections(log({ exerciseCorrections: [] }))).toEqual(log());
    const extra = migrateLogExerciseCorrections(log({ exerciseCorrections: [{ ...good, extra: 1 }] as never }));
    expect(extra.exerciseCorrections).toEqual([good]);
  });
});
