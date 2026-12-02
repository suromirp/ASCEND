import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../data/defaultProgram';
import { EXERCISES, exerciseById } from '../data/exercises';
import { FAMILY_ONLY } from '../data/exerciseFamilies';
import { LADDER_PLACE, SKILL_LADDERS } from '../data/skillLadders';
import type { ExercisePrescription } from '../models/training';
import { MUSCLE_GROUPS } from '../models/exercise';
import { servesMuscle } from './muscleVolume';
import { demoStrengthLogs, demoWeights } from './fixtures/strengthLogs';
import {
  addRow,
  estimatedRest,
  formatClock,
  hardestLegRir,
  legDayLine,
  nextLoad,
  parseReps,
  planWorkout,
  plateList,
  plateLoad,
  plateSteps,
  previousFor,
  previousText,
  progress,
  removeLastRow,
  restFor,
  swapGroups,
  swapOptions,
  swapScore,
  targetText,
  tickAllRows,
  tickRow,
  toStrengthData,
  updateRow,
  type PlanContext,
  type WorkoutExercise,
  warmupWeightFor,
} from './forgeWorkout';
import { resolveStrengthSettings } from './strengthSettings';
import { isWorkSet } from './workSets';

const { templates, program } = buildDefaultProgramData();
const settings = resolveStrengthSettings(undefined);
const profile = settings.profile;
const logs = demoStrengthLogs();
const BODY = demoWeights[0].kg;

const ctx = (over: Partial<PlanContext> = {}): PlanContext => ({ logs, templates, program, bodyKg: BODY, settings, date: '2026-10-22', modelOn: true, ...over });
const slot = (id: string, exerciseName: string, sets: number, reps: string, extra: Partial<ExercisePrescription> = {}): ExercisePrescription => ({ id, exerciseName, sets, reps, priority: 'core', ...extra });

describe('parseReps', () => {
  it('leest bereiken, één getal, per been en tijd', () => {
    expect(parseReps('6-8')).toEqual({ repsLow: 6, repsHigh: 8 });
    expect(parseReps('10 per been')).toEqual({ repsLow: 10, repsHigh: 10 });
    expect(parseReps('8-10 per been')).toEqual({ repsLow: 8, repsHigh: 10 });
    expect(parseReps('11 tot 13')).toEqual({ repsLow: 11, repsHigh: 13 });
    expect(parseReps('45s')).toEqual({ repsLow: 45, repsHigh: 45, timedSec: 45 });
    expect(parseReps('geen')).toBeUndefined();
  });
});

describe('rusttijd', () => {
  it('zwaarder en samengesteld langer, klein korter', () => {
    expect(estimatedRest(exerciseById('back-squat'))).toBe(180);
    expect(estimatedRest(exerciseById('back-squat'), 5)).toBe(180);
    expect(estimatedRest(exerciseById('overhead-press'), 10)).toBe(120);
    expect(estimatedRest(exerciseById('leg-press'), 10)).toBe(120);
    expect(estimatedRest(exerciseById('leg-press'), 6)).toBe(150);
    expect(estimatedRest(exerciseById('lateral-raise'))).toBe(90);
    expect(estimatedRest(undefined, 12)).toBe(90);
    expect(estimatedRest(undefined, 6)).toBe(120);
  });
  it('je eigen rusttijd per oefening wint', () => {
    expect(restFor('back-squat', exerciseById('back-squat'), 5, { 'back-squat': 240 })).toBe(240);
  });
  it('schrijft een klok', () => {
    expect(formatClock(150)).toBe('2:30');
    expect(formatClock(59)).toBe('0:59');
    expect(formatClock(-3)).toBe('0:00');
  });
});

describe('planWorkout', () => {
  it('met geschiedenis: opwarmsets uit Forge, daarna de werksets met het voorschrift en een reden', () => {
    const [squat] = planWorkout([slot('ex8', 'Barbell Back Squat', 4, '5-8')], ctx());
    expect(squat.exerciseId).toBe('back-squat');
    expect(squat.name).toBe('Barbell Back Squat');
    expect(squat.reason).toBeTruthy();
    const warm = squat.rows.filter((r) => r.kind === 'warmup');
    const work = squat.rows.filter((r) => r.kind === 'work');
    expect(warm.length).toBeGreaterThan(0);
    expect(work).toHaveLength(4);
    // Alles staat al ingevuld: aftikken is genoeg.
    for (const r of squat.rows) {
      expect(r.weightKg).toBeDefined();
      expect(r.reps).toBeGreaterThan(0);
      expect(r.done).toBe(false);
    }
    // De RIR begint leeg; het doel staat er alleen als hint.
    expect(work[0].rir).toBeUndefined();
    expect(work[0].target.rir).toBeDefined();
    // De opwarmsets liggen onder het eerste werkgewicht.
    expect(Math.max(...warm.map((r) => r.weightKg!))).toBeLessThan(work[0].weightKg!);
    expect(squat.previous?.length).toBeGreaterThan(0);
    expect(squat.restSec).toBe(180);
  });

  it('zonder geschiedenis: het sjabloon, met 2 over, geen opwarmsets', () => {
    const [ex] = planWorkout([slot('ex5', 'Lateral raises', 3, '12-15')], ctx());
    expect(ex.rows).toHaveLength(3);
    expect(ex.rows.every((r) => r.kind === 'work' && r.target.repsLow === 12 && r.target.repsHigh === 15 && r.rir === undefined && r.target.rir === 2 && r.reps === 14)).toBe(true);
    expect(ex.reason).toBeUndefined();
  });

  it('met Forge uit: ook bij geschiedenis alleen het sjabloon, wel de vorige keer', () => {
    const [squat] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx({ modelOn: false }));
    expect(squat.reason).toBeUndefined();
    expect(squat.rows.every((r) => r.kind === 'work')).toBe(true);
    expect(squat.rows[0].weightKg).toBeGreaterThan(0);
    expect(squat.previous?.length).toBeGreaterThan(0);
  });

  it('een tijdsoefening krijgt rijen zonder kg en herhalingen', () => {
    const [core] = planWorkout([slot('ex13', 'Core', 3, '45s')], ctx());
    expect(core.timed).toBe(true);
    expect(targetText(core.rows[0])).toBe('45 sec');
  });

  it('een RPE in het sjabloon wordt herhalingen over', () => {
    const [ex] = planWorkout([slot('x', 'Onbekende oefening', 2, '8', { rpe: 8 })], ctx());
    expect(ex.known).toBe(false);
    expect(ex.rows[0].target.rir).toBe(2);
    expect(ex.exerciseId).toBe('x');
  });
});

describe('afvinken en de rusttimer', () => {
  const plan = (): WorkoutExercise[] => planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8'), slot('ex5', 'Lateral raises', 1, '12-15')], ctx());

  it('na een opwarmset die niet de laatste is geen rust, na de laatste opwarmset wel', () => {
    const w = plan();
    const warm = w[0].rows.filter((r) => r.kind === 'warmup');
    expect(warm.length).toBeGreaterThanOrEqual(2);
    const first = tickRow(w, 'ex8', warm[0].id);
    expect(first.restSec).toBeUndefined();
    const last = tickRow(first.workout, 'ex8', warm[warm.length - 1].id);
    expect(last.restSec).toBe(90);
  });

  it('na een werkset rust, uitvinken start niets', () => {
    const w = plan();
    const row = w[0].rows.find((r) => r.kind === 'work')!;
    const on = tickRow(w, 'ex8', row.id);
    expect(on.restSec).toBe(180);
    expect(on.workout[0].rows.find((r) => r.id === row.id)!.done).toBe(true);
    const off = tickRow(on.workout, 'ex8', row.id);
    expect(off.restSec).toBeUndefined();
  });

  it('het vakje boven de kolom vinkt alle sets in één keer af, en weer uit', () => {
    const w = plan();
    const all = tickAllRows(w, 'ex8');
    expect(all.workout[0].rows.every((r) => r.done && r.reps !== undefined)).toBe(true);
    expect(all.restSec).toBe(180);
    const off = tickAllRows(all.workout, 'ex8');
    expect(off.workout[0].rows.every((r) => !r.done)).toBe(true);
    expect(off.restSec).toBeUndefined();
  });

  it('na de allerlaatste set van de training geen rust', () => {
    let w = plan();
    for (const ex of w) for (const r of ex.rows.slice(0, -1)) w = tickRow(w, ex.slot, r.id).workout;
    w = tickRow(w, 'ex8', w[0].rows.at(-1)!.id).workout;
    const last = tickRow(w, 'ex5', w[1].rows.at(-1)!.id);
    expect(last.restSec).toBeUndefined();
  });

  it('afvinken vult lege velden met het voorschrift', () => {
    const w = plan();
    const row = w[1].rows[0];
    const cleared = w.map((e) => (e.slot === 'ex5' ? updateRow(e, row.id, { reps: undefined, rir: undefined }) : e));
    const r = tickRow(cleared, 'ex5', row.id).workout[1].rows[0];
    expect(r.reps).toBe(14);
    // Niet zelf ingevuld: het doel, met het merkje.
    expect(r.rir).toBe(2);
    expect(r.rirAssumed).toBe(true);
  });

  it('een zelf ingevulde RIR is gemeten, ook als hij gelijk is aan het doel', () => {
    const w = plan();
    const row = w[1].rows[0];
    const mine = w.map((e) => (e.slot === 'ex5' ? updateRow(e, row.id, { rir: 2 }) : e));
    const r = tickRow(mine, 'ex5', row.id).workout[1].rows[0];
    expect(r.rir).toBe(2);
    expect(r.rirAssumed).toBeFalsy();
  });

  it('met "Met het doel" staat het doel erin en een onaangeraakte set houdt het merkje', () => {
    const [ex] = planWorkout([slot('ex5', 'Lateral raises', 2, '12-15')], ctx({ settings: resolveStrengthSettings({ rirPrefill: 'target' }) }));
    expect(ex.rows.every((r) => r.rir === 2 && r.rirAssumed === true)).toBe(true);
    const touched = updateRow(ex, ex.rows[0].id, { rir: 1 });
    expect(touched.rows[0]).toMatchObject({ rir: 1, rirAssumed: false });
    const done = tickRow([touched], 'ex5', ex.rows[0].id).workout[0];
    const done2 = tickRow([done], 'ex5', ex.rows[1].id).workout[0];
    expect(toStrengthData([done2])![0].sets).toMatchObject([{ rir: 1 }, { rir: 2, rirAssumed: true }]);
    expect(toStrengthData([done2])![0].sets[0].rirAssumed).toBeUndefined();
  });

  it('voortgang telt de werksets', () => {
    let w = plan();
    expect(progress(w)).toEqual({ done: 0, total: 4 });
    w = tickRow(w, 'ex5', w[1].rows[0].id).workout;
    w = tickRow(w, 'ex8', w[0].rows[0].id).workout; // een opwarmset telt niet
    expect(progress(w)).toEqual({ done: 1, total: 4 });
  });
});

describe('sets toevoegen en weghalen', () => {
  const [ex] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx());
  it('een werkset komt achteraan als kopie van de laatste', () => {
    const more = addRow(ex, 'work');
    expect(more.rows).toHaveLength(ex.rows.length + 1);
    const added = more.rows.at(-1)!;
    expect(added.kind).toBe('work');
    expect(added.rir).toBeUndefined();
    expect(added.weightKg).toBe(ex.rows.at(-1)!.weightKg);
    expect(added.done).toBe(false);
  });
  it('een opwarmset komt voor de werksets', () => {
    const more = addRow(ex, 'warmup');
    const firstWork = more.rows.findIndex((r) => r.kind === 'work');
    expect(more.rows[firstWork - 1].kind).toBe('warmup');
    expect(more.rows.filter((r) => r.kind === 'warmup')).toHaveLength(ex.rows.filter((r) => r.kind === 'warmup').length + 1);
  });
  it('een opwarmset die je toevoegt is lichter dan de werkset, ook bij 2,5 of 5 kg (I-254)', () => {
    for (const kg of [1, 2.5, 4, 5, 7.5, 10, 60]) {
      const w = warmupWeightFor(kg);
      expect(w, `${kg} kg`).toBeDefined();
      expect(w!).toBeLessThan(kg);
    }
    expect(warmupWeightFor(2.5)).toBe(1.25);
    expect(warmupWeightFor(60)).toBe(30);
    const light = { ...ex, rows: ex.rows.filter((r) => r.kind === 'work').map((r) => ({ ...r, weightKg: 2.5 })) };
    const more = addRow(light, 'warmup');
    expect(more.rows[0].weightKg).toBeLessThan(2.5);
  });
  it('weghalen neemt de laatste set die nog niet gedaan is', () => {
    const lastId = ex.rows.at(-1)!.id;
    const ticked = { ...ex, rows: ex.rows.map((r) => (r.id === lastId ? { ...r, done: true } : r)) };
    const less = removeLastRow(ticked);
    expect(less.rows.some((r) => r.id === lastId)).toBe(true);
    expect(less.rows).toHaveLength(ex.rows.length - 1);
  });
});

describe('opslaan', () => {
  it('alleen afgevinkte rijen, met soort, kg, herhalingen en RIR', () => {
    let w = planWorkout([slot('ex8', 'Barbell Back Squat', 2, '5-8'), slot('ex13', 'Core', 2, '45s')], ctx());
    expect(toStrengthData(w)).toBeUndefined();
    const warm = w[0].rows.find((r) => r.kind === 'warmup')!;
    let work = w[0].rows.find((r) => r.kind === 'work')!;
    w = tickRow(w, 'ex8', warm.id).workout;
    w = tickRow(w, 'ex8', work.id).workout;
    work = w[0].rows.find((r) => r.id === work.id)!;
    w = tickRow(w, 'ex13', w[1].rows[0].id).workout;
    const data = toStrengthData(w)!;
    expect(data).toHaveLength(1);
    expect(data[0]).toMatchObject({ exerciseId: 'back-squat', exerciseName: 'Barbell Back Squat' });
    expect(data[0].sets).toHaveLength(2);
    expect(data[0].sets[0]).toMatchObject({ kind: 'warmup', weightKg: warm.weightKg, reps: warm.reps });
    expect(data[0].sets[0].rir).toBeUndefined();
    expect(data[0].sets[1]).toMatchObject({ kind: 'work', weightKg: work.weightKg, reps: work.reps, rir: work.rir, rirAssumed: true });
    // De opwarmset telt niet als werk (isWorkSet), de werkset wel.
    expect(data[0].sets.filter(isWorkSet)).toHaveLength(1);
    expect(hardestLegRir(w)).toBe(work.rir);
  });
});

describe('vorige keer', () => {
  it('zet de set van vorige keer op dezelfde plek', () => {
    const [ex] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx({ modelOn: false }));
    const prev = previousFor(ex, ex.rows[0]);
    expect(prev).toBeDefined();
    expect(previousText(prev)).toMatch(/kg × \d+$/);
  });
});

describe('schijven', () => {
  it('na opwarmsets laad je de stang gewoon op: zwaarste schijven, geen stapel kleintjes', () => {
    const row = exerciseById('bench-press');
    const ex = { slot: 'b', exerciseId: 'bench-press', name: 'Barbell Bench Press', known: true, restSec: 180, timed: false,
      rows: [22.5, 32.5, 45, 62.5].map((kg, i) => ({ id: `r${i}`, kind: (i < 3 ? 'warmup' : 'work') as 'warmup' | 'work', target: { weightKg: kg, repsLow: 8, repsHigh: 8 }, weightKg: kg, reps: 8, done: false })) };
    const steps = plateSteps(ex, profile);
    expect(steps[3]!.perSide).toEqual(plateLoad(62.5, row, profile)!.perSide);
  });

  it('stang 20 en 13,75 per kant is 10, 2,5 en 1,25', () => {
    const load = plateLoad(47.5, exerciseById('barbell-row'), profile)!;
    expect(load.barKg).toBe(20);
    expect(load.perSide).toEqual([10, 2.5, 1.25]);
    expect(load.shortKg).toBe(0);
    expect(plateList(load.perSide)).toBe('1 × 10, 1 × 2,5, 1 × 1,25');
  });
  it('van 47,5 naar 45 gaat er per kant één 1,25 af, naar 42,5 de 2,5 af en een 1,25 op', () => {
    const row = exerciseById('barbell-row');
    const a = nextLoad(undefined, 47.5, row, profile)!;
    const b = nextLoad(a, 45, row, profile)!;
    expect(b.remove).toEqual([1.25]);
    expect(b.add).toEqual([]);
    const c = nextLoad(b, 42.5, row, profile)!;
    expect(c.remove).toEqual([2.5]);
    expect(c.add).toEqual([1.25]);
    expect(c.perSide).toEqual([10, 1.25]);
  });
  it('een stapel blijft zwaar binnen: van 22,5 naar 35 niet een 5 op een 1,25', () => {
    const row = exerciseById('barbell-row');
    const a = nextLoad(undefined, 22.5, row, profile)!;
    const b = nextLoad(a, 35, row, profile)!;
    expect(b.perSide).toEqual([5, 2.5]);
    expect(b.remove).toEqual([1.25]);
  });
  it('wat de schijven niet kunnen maken staat erbij', () => {
    const load = plateLoad(21, exerciseById('back-squat'), profile)!;
    expect(load.perSide).toEqual([]);
    expect(load.shortKg).toBe(0.5);
  });
  it('een onmogelijk of absurd gewicht rekent meteen, ook voor een hele oefening', () => {
    const squat = exerciseById('back-squat');
    const start = performance.now();
    const odd = plateLoad(61.3, squat, profile)!;
    expect(odd.shortKg).toBeGreaterThan(0);
    expect(odd.shortKg).toBeLessThan(Math.min(...profile.platesKg));
    const huge = plateLoad(2000.5, squat, profile)!;
    expect(huge.perSide.reduce((n, p) => n + p, 0)).toBeLessThanOrEqual(500);
    const [ex] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx());
    plateSteps({ ...ex, rows: ex.rows.map((r) => ({ ...r, weightKg: 999.9 })) }, profile);
    expect(performance.now() - start).toBeLessThan(200);
  });
  it('alleen voor een stang of een toestel met schijven', () => {
    expect(plateLoad(40, exerciseById('lat-pulldown'), profile)).toBeUndefined();
    expect(plateLoad(100, exerciseById('leg-press-plates'), profile)!.barKg).toBe(0);
  });
  it('per rij in volgorde, met de stang van het eerste werkgewicht', () => {
    const [ex] = planWorkout([slot('ex8', 'Barbell Back Squat', 3, '5-8')], ctx());
    const steps = plateSteps(ex, profile);
    expect(steps).toHaveLength(ex.rows.length);
    expect(steps.every((s) => s === undefined || s.barKg === steps.find(Boolean)!.barKg)).toBe(true);
  });
});

describe('ruilen', () => {
  it('zelfde spieren, de beweging eerst, nooit zichzelf', () => {
    const options = swapOptions(exerciseById('barbell-row'), profile);
    expect(options.length).toBeGreaterThan(2);
    expect(options.map((e) => e.id)).not.toContain('barbell-row');
    expect(options[0].pattern).toBe('pull_horizontal');
    for (const e of options) expect(e.primary.some((m) => ['lats', 'upper_back'].includes(m))).toBe(true);
  });
  it('zonder stang in je sportschool geen stangoefening, en niets wat al in de training zit', () => {
    const options = swapOptions(exerciseById('dumbbell-row'), { ...profile, barsKg: [] }, ['seated-cable-row']);
    expect(options.every((e) => e.resistance !== 'barbell')).toBe(true);
    expect(options.map((e) => e.id)).not.toContain('seated-cable-row');
  });
  it('een oefening die de lijst niet kent heeft geen ruilopties', () => {
    expect(swapOptions(undefined, profile)).toEqual([]);
  });
  it("bij gelijke score in de groep Zelfde spier, anders een oefening voorop die een spier met te weinig sets bedient, nooit boven een betere", () => {
    const serves = (e: { primary: string[]; secondary: string[] }) => [...e.primary, ...e.secondary].includes('calves');
    for (const id of ['bulgarian-split-squat', 'walking-lunge', 'goblet-squat', 'step-down', 'back-squat', 'leg-press']) {
      const current = exerciseById(id)!;
      const plain = swapGroups(current, profile, [], 50).other;
      const preferred = swapGroups(current, profile, [], 50, ['calves']).other;
      // Dezelfde keuzes, alleen anders op volgorde.
      expect([...preferred].map((e) => e.id).sort()).toEqual(plain.map((e) => e.id).sort());
      for (let i = 1; i < preferred.length; i++) {
        const a = preferred[i - 1];
        const b = preferred[i];
        expect(swapScore(current, a)).toBeGreaterThanOrEqual(swapScore(current, b));
        if (swapScore(current, a) === swapScore(current, b)) expect(serves(a) || !serves(b)).toBe(true);
      }
    }
    // Er is minstens één geval waarin de volgorde echt verandert. Met de bilspieren: de kuiten helpen bij deze
    // oefeningen nog maar licht mee (0,25, I-240 stap 1) en bedienen ze dus niet meer.
    const changed = ['bulgarian-split-squat', 'walking-lunge', 'goblet-squat', 'step-down', 'back-squat', 'leg-press'].some((id) => {
      const current = exerciseById(id)!;
      return swapGroups(current, profile, [], 50).other.map((e) => e.id).join() !== swapGroups(current, profile, [], 50, ['glutes']).other.map((e) => e.id).join();
    });
    expect(changed).toBe(true);
  });
  it('Barbell Bench Press: Dumbbell Bench Press is de eerste echte vervanger en Dips staat niet in die groep', () => {
    const g = swapGroups(exerciseById('bench-press'), profile);
    expect(g.same[0].exercise.id).toBe('dumbbell-bench-press');
    expect(g.same[0].reason).toBe('Zelfde beweging en spieren, met dumbbells.');
    expect(g.same.map((s) => s.exercise.id)).not.toContain('dip');
    expect(g.same.map((s) => s.exercise.id)).not.toContain('push-up');
    // De schuine persen delen sinds I-240 stap 1 borst, delts voor en triceps met dezelfde gewichten (AL-8) en
    // staan in de korte lijst voor dips en push-ups; in de hele lijst staan die er wel.
    expect(swapGroups(exerciseById('bench-press'), profile, [], 50).other.map((e) => e.id)).toEqual(expect.arrayContaining(['dip', 'push-up']));
    expect(swapOptions(exerciseById('bench-press'), profile).slice(0, g.same.length).map((e) => e.id)).toEqual(g.same.map((s) => s.exercise.id));
  });
  it('Barbell Bench Press: de korte lijst biedt ook schuin bankdrukken en close grip (I-260)', () => {
    const g = swapGroups(exerciseById('bench-press'), profile);
    const ids = [...g.same.map((s) => s.exercise.id), ...g.other.map((e) => e.id)];
    expect(ids).toEqual(expect.arrayContaining(['incline-bench-press', 'close-grip-bench-press']));
    expect(g.same.find((s) => s.exercise.id === 'close-grip-bench-press')?.reason).toBe('Zelfde beweging en spieren, met een smalle greep.');
  });
  it('Dips heeft alleen zijn eigen varianten van de ladder als echte vervanger', () => {
    const g = swapGroups(exerciseById('dip'), profile);
    expect(g.same.map((s) => s.exercise.id)).toEqual(['negative-dip', 'weighted-dip']);
    expect(g.other.length).toBeGreaterThan(0);
  });
  it('een ladderstap uit FAMILY_ONLY staat nooit in Zelfde spier, anders', () => {
    for (const ex of EXERCISES) {
      for (const e of swapGroups(ex, profile, [], 50).other) expect(FAMILY_ONLY.has(e.id), `${ex.id}: ${e.id}`).toBe(false);
    }
    expect(swapGroups(exerciseById('push-up'), profile).same[0].exercise.id).toBe('incline-push-up');
  });
  it('Hack Squat is een echte vervanger van de back squat; bij het rek bezet geen stangoefening zonder stang', () => {
    expect(swapGroups(exerciseById('back-squat'), profile).same.map((s) => s.exercise.id)).toContain('hack-squat');
    const g = swapGroups(exerciseById('back-squat'), { ...profile, barsKg: [] });
    expect([...g.same.map((s) => s.exercise), ...g.other].every((e) => e.resistance !== 'barbell')).toBe(true);
  });
  it('elke echte vervanger heeft een reden en geen gedachtestreepje', () => {
    for (const ex of EXERCISES) {
      for (const s of swapGroups(ex, profile, [], 50).same) {
        expect(s.reason).toMatch(/^Zelfde beweging en spieren/);
        expect(s.reason).not.toMatch(/[–—]/);
      }
    }
  });
  it('een oefening zonder familie valt terug op de oude lijst: geen echte vervangers, de rest op swapScore', () => {
    const { family: _family, ...bare } = exerciseById('bench-press')!;
    const g = swapGroups(bare, profile, [], 50);
    expect(g.same).toEqual([]);
    for (let i = 1; i < g.other.length; i++) expect(swapScore(bare, g.other[i - 1])).toBeGreaterThanOrEqual(swapScore(bare, g.other[i]));
    expect(g.other.map((e) => e.id)).toContain('dumbbell-bench-press');
  });
  it('elke oefening heeft een familie, en elke familie deelt een spier die elk lid bedient (gewicht minstens 0,5)', () => {
    expect(EXERCISES.filter((e) => !e.family).map((e) => e.id)).toEqual([]);
    const byFamily = new Map<string, typeof EXERCISES>();
    for (const e of EXERCISES) byFamily.set(e.family!, [...(byFamily.get(e.family!) ?? []), e]);
    for (const [family, members] of byFamily) {
      const shared = MUSCLE_GROUPS.filter((m) => members.every((x) => servesMuscle(x, m) || (x.primary.length + x.secondary.length === 0 && (x.light ?? []).includes(m))));
      expect(shared.length, family).toBeGreaterThan(0);
    }
  });
});

describe('de benen', () => {
  it('na een bergtocht zegt de regel waarvan je benen moe zijn', () => {
    expect(legDayLine('2026-10-15', { logs, templates, program, bodyKg: BODY })).toContain('bergtocht gisteren');
  });
  it('anders de beenindex in woorden', () => {
    expect(legDayLine('2026-09-17', { logs: [], templates, program, bodyKg: BODY })).toBe('Beenindex 0, fris.');
  });
});

describe('Lichter bij vermoeide benen', () => {
  const squat = () => slot('ex8', 'Barbell Back Squat', 4, '5-8', { rpe: 8 });
  const workRows = (ex: WorkoutExercise) => ex.rows.filter((r) => r.kind === 'work');

  it('zonder keuze verandert er niets aan de planning', () => {
    const a = planWorkout([squat()], ctx());
    const b = planWorkout([squat()], ctx({ ease: undefined }));
    expect(b).toEqual(a);
    expect(workRows(a[0])).toHaveLength(4);
  });

  it('met Lichter: een set minder, een lager of gelijk gewicht en de reden eronder', () => {
    const normal = planWorkout([squat()], ctx())[0];
    const eased = planWorkout([squat()], ctx({ ease: { how: 'standaard', because: 'spierpijn' } }))[0];
    expect(workRows(eased)).toHaveLength(3);
    expect(workRows(eased)[0].weightKg!).toBeLessThanOrEqual(workRows(normal)[0].weightKg!);
    expect(workRows(eased)[0].target.rir).toBeGreaterThanOrEqual(3);
    expect(eased.reason).toContain('Lichter door spierpijn: zeker 3 herhalingen over.');
  });

  it('alleen gewicht laat alle sets staan', () => {
    const eased = planWorkout([squat()], ctx({ ease: { how: 'alleen-gewicht', because: 'spierpijn' } }))[0];
    expect(workRows(eased)).toHaveLength(4);
  });

  it('bovenlichaam blijft zoals voorgeschreven, ook met Lichter', () => {
    const raise = slot('ex5', 'Lateral raises', 3, '12-15');
    expect(planWorkout([raise], ctx({ ease: { how: 'standaard', because: 'spierpijn' } }))).toEqual(planWorkout([raise], ctx()));
  });

  it('een oefening die vervalt staat er niet meer in', () => {
    const extra = slot('ex9', 'Walking Lunge', 3, '10', { priority: 'optional' });
    const out = planWorkout([squat(), extra], ctx({ ease: { how: 'standaard', because: 'spierpijn' } }));
    expect(out.map((e) => e.slot)).toEqual(['ex8']);
  });

  it('met spierpijn zijn de benen moe en blijft het gewicht gelijk', () => {
    const sore = { injuries: [{ id: 'n1', date: '2026-10-22', bodyPart: 'Quadriceps links', severity: 'licht' as const, kind: 'spierpijn' as const }], checkIns: [] };
    const tired = planWorkout([squat()], ctx({ sore }))[0];
    expect(tired.reason).toContain('spierpijn');
  });
});

describe('de regel op een beendag met een loop eerder vandaag', () => {
  const testRun = { id: 'tr', templateId: 'tpl_test_run', type: 'cardio' as const, completedDate: '2026-09-17', completedAt: '2026-09-17T09:00:00', variant: 'full' as const, durationMinutes: 25, rpe: 9, source: 'manual' as const };
  it('noemt de testloop van vanochtend en telt hem mee', () => {
    const line = legDayLine('2026-09-17', { logs: [testRun], templates, program, bodyKg: BODY });
    expect(line).toMatch(/^Je testloop van vanochtend telt nog mee\. Beenindex \d+, /);
  });
  it('met spierpijn staat het in de regel', () => {
    const sore = { injuries: [{ id: 'n1', date: '2026-09-17', bodyPart: 'Kuit rechts', severity: 'licht' as const, kind: 'spierpijn' as const }], checkIns: [] };
    expect(legDayLine('2026-09-17', { logs: [], templates, program, bodyKg: BODY, sore })).toBe('Je benen zijn nog moe van spierpijn. Zelfde gewicht, een herhaling minder is normaal.');
  });
});

describe('ladderstappen in Ruilen', () => {
  const profile = { barsKg: [20] } as unknown as Parameters<typeof swapGroups>[1];
  it('een ladderstap is alleen een echte vervanger voor wie op dezelfde ladder staat', () => {
    const ids = (from: string) => swapGroups(exerciseById(from), profile, [], 50).same.map((s) => s.exercise.id);
    expect(ids('pull-up')).toContain('weighted-pull-up');
    for (const from of ['chin-up', 'assisted-pull-up', 'lat-pulldown']) expect(ids(from)).not.toContain('weighted-pull-up');
  });
});

describe('de overige calisthenicsladders in Ruilen (F4f)', () => {
  const NEW_IDS = SKILL_LADDERS.filter((l) => !['push-up', 'pull-up', 'dip'].includes(l.id)).flatMap((l) => l.steps.map((s) => s.exerciseId));
  it('elke nieuwe stap heeft een familie, staat in FAMILY_ONLY en komt uit zijn plek op de ladder', () => {
    expect(NEW_IDS).toHaveLength(23);
    for (const id of NEW_IDS) {
      const e = exerciseById(id)!;
      expect(e.family, id).toBeTruthy();
      expect(FAMILY_ONLY.has(id), id).toBe(true);
      expect(e.ladder, id).toEqual(LADDER_PLACE.get(id));
    }
  });
  it('de squat op één been biedt alleen zijn eigen stappen als echte vervanger, en geen andere oefening biedt ze aan', () => {
    const same = (id: string) => swapGroups(exerciseById(id), profile).same.map((s) => s.exercise.id);
    expect(same('pistol-squat').sort()).toEqual(['assisted-pistol-squat', 'box-pistol-squat', 'skater-squat']);
    expect(same('l-sit').sort()).toEqual(['one-leg-l-sit', 'tuck-l-sit']);
    for (const id of ['back-squat', 'bulgarian-split-squat', 'push-up', 'dip', 'pull-up', 'overhead-press', 'hanging-leg-raise']) {
      for (const g of [swapGroups(exerciseById(id), profile)]) {
        const ids = [...g.same.map((s) => s.exercise.id), ...g.other.map((e) => e.id)];
        for (const n of NEW_IDS) expect(ids, `${id} biedt ${n}`).not.toContain(n);
      }
    }
  });
  it('een houding of herhalingen: de oefening weet het zelf, per kant alleen bij de squat op één been', () => {
    for (const id of NEW_IDS) {
      const e = exerciseById(id)!;
      const hold = /hold|l-sit|lever/.test(id);
      expect(e.measure === 'hold', id).toBe(hold);
      expect(e.perSide === true, id).toBe(/pistol|skater/.test(id));
    }
  });
});

describe('swapScore zonder primary (I-240 stap 1)', () => {
  it('telt een gedeelde kuit bij de zittende kuitheffing één keer, niet ook als helper', () => {
    const seated = exerciseById('seated-calf-raise')!;
    expect(seated.primary).toEqual([]);
    // 1 hoofdspier maal 3, geen helper, zelfde patroon 4, zelfde beenbelasting 1.
    expect(swapScore(seated, seated)).toBe(3 + 4 + 1);
  });
});
