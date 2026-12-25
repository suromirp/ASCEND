// A training counted in gym A that was really done in gym B: what Forge asks in both gyms afterwards. Real storage,
// made-up gyms and trainings.

import { beforeEach, describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../data/defaultProgram';
import { exerciseById } from '../../data/exercises';
import { gymWeightMove, weightsOfLog, weightsOfWorkout, type GymWeightMove, type TrainingWeights } from '../../engine/forge/exercises/gymWeightMove';
import { usedKgFromLogs } from '../../engine/forge/exercises/learnedWeights';
import { usedBefore } from '../../engine/forge/program/strengthModel/readBasis';
import { DEFAULT_PROFILE, type GymProfile } from '../../engine/forge/program/strengthSettings/gymProfile';
import { normalizeStrengthSettings, resolveStrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettings';
import type { StrengthSettings } from '../../engine/forge/program/strengthSettings/strengthSettingsShape';
import { applyWeight } from '../../engine/forge/session/forgeInput';
import { planWorkout } from '../../engine/forge/session/forgeWorkout/planExercise';
import { tickRow } from '../../engine/forge/session/forgeWorkout/tickRow';
import type { WorkoutExercise } from '../../engine/forge/session/forgeWorkout/workoutRow';
import type { ExercisePrescription, SessionLog } from '../../models/training';
import { SessionLogsRepo, SettingsRepo, wipeAllData } from '../core/database';
import { correctGymNow, undoGymCorrectionNow } from './gymCorrection';
import { moveGymWeightsNow, rememberMachineWeight, seedLearnedWeightsNow, undoGymWeightMoveNow, type LearnedWeightsIo } from './learnedWeights';

const { templates, program } = buildDefaultProgramData();
const EX = 'seated-cable-row';
const machine = exerciseById(EX)!;
const slot: ExercisePrescription = { id: 'ex1', exerciseName: 'Seated Cable Row', sets: 3, reps: '8-12', priority: 'core' };
const AT = '2026-10-13T20:00:00.000Z';

const gym = (id: string, over: Partial<GymProfile> = {}): GymProfile => ({ ...DEFAULT_PROFILE, id, name: `Sportschool ${id.toUpperCase()}`, stackStepKg: 5, ...over });
const training = (id: string, date: string, gymProfileId: string | undefined, kgs: number[], exerciseId = EX): SessionLog => ({
  id, templateId: templates[0].id, type: 'strength', completedDate: date, completedAt: `${date}T18:00:00.000Z`, variant: 'full', durationMinutes: 50, source: 'manual', ...(gymProfileId ? { gymProfileId } : {}),
  strengthData: [{ exerciseId, exerciseName: exerciseById(exerciseId)!.name, sets: kgs.map((weightKg) => ({ reps: 10, weightKg, rir: 2, kind: 'work' as const })) }],
});
const OLD = [training('a1', '2026-10-01', 'a', [25, 30, 30]), training('a2', '2026-10-06', 'a', [30, 30, 30]), training('b1', '2026-10-02', 'b', [27, 27, 27])];
const WRONG = training('w1', '2026-10-13', 'a', [32, 32, 34]);

const model = async (): Promise<StrengthSettings> => (await SettingsRepo.get()).strengthModel!;
const logs = () => SessionLogsRepo.getAll();
const activate = async (id: string) => SettingsRepo.set({ strengthModel: normalizeStrengthSettings({ ...(await model()), activeProfileId: id }) });
const held = async (id: string) => (await model()).profiles!.find((p) => p.id === id)!.exerciseStandsKg?.[EX];
const used = async () => usedKgFromLogs(await logs(), machine, resolveStrengthSettings(await model()).profile.id);
const openMachine = async () => seedLearnedWeightsNow({ exercise: machine, remember: true, usedKg: await used() });

async function setup(all: SessionLog[], profiles = [gym('a'), gym('b')]) {
  await SettingsRepo.set({ strengthModel: { profiles, activeProfileId: 'a' } });
  for (const l of all) await SessionLogsRepo.put(l);
}
async function openedInB() {
  await activate('b');
  await openMachine();
  await activate('a');
}
/** The sets of the training are ticked while A is active, and the log is stored after that. */
async function trainInA(log = WRONG) {
  for (const set of log.strengthData![0].sets) await rememberMachineWeight({ exercise: machine, weightKg: set.weightKg, remember: true, usedKg: await used() });
  await SessionLogsRepo.put(log);
}
const proposal = async (weights: TrainingWeights, fromIds: string[], toId: string) => gymWeightMove(await model(), await logs(), weights, { fromIds, toId });
const logNow = async (id = 'w1') => (await logs()).find((l) => l.id === id)!;
async function accept(move: GymWeightMove | undefined) {
  const result = await moveGymWeightsNow(move!);
  if (result.kind !== 'saved') throw new Error('not saved');
  return result.undo;
}
async function plannedKg(gymId: string) {
  await activate(gymId);
  const settings = resolveStrengthSettings(await model());
  const all = await logs();
  const plan = planWorkout([slot], { logs: all, templates, program, bodyKg: 80, settings, date: '2026-10-20', modelOn: true })[0];
  return { offers: usedBefore({ sessions: [], date: '2026-10-20', settings, exercise: machine }), kg: plan.rows.filter((r) => r.kind === 'work').map((r) => r.weightKg!) };
}

beforeEach(async () => {
  await wipeAllData();
});

describe('Sportschool wijzigen after the training', () => {
  it('Akkoord moves the weights: neither gym asks a weight of the other any more, and the logs stay the same', async () => {
    await setup(OLD);
    await openedInB();
    await trainInA();
    await correctGymNow('w1', 'a', 'b', AT);
    // The fault: the wrong gym offers them, the right one does not know them.
    expect((await plannedKg('a')).offers).toEqual([25, 30, 32, 34]);
    expect((await plannedKg('b')).offers).toEqual([27]);
    const before = await logs();
    await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    expect(await logs()).toEqual(before);
    const [a, b] = [await plannedKg('a'), await plannedKg('b')];
    expect(a.offers).toEqual([25, 30]);
    expect(a.kg.some((kg) => kg === 32 || kg === 34)).toBe(false);
    expect(b.offers).toEqual([27, 32, 34]);
  });

  it('writes nothing before Akkoord', async () => {
    await setup(OLD);
    await trainInA();
    await correctGymNow('w1', 'a', 'b', AT);
    const before = await model();
    expect(await proposal(weightsOfLog(await logNow()), ['a'], 'b')).toBeDefined();
    expect(await model()).toEqual(before);
  });

  it('a gym that never opened the machine is read in along with the move', async () => {
    await setup(OLD);
    await trainInA();
    await correctGymNow('w1', 'a', 'b', AT);
    await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    expect(await held('a')).toEqual({ kg: [25, 30] });
    expect(await held('b')).toEqual({ kg: [27, 32, 34] });
  });

  it.each([['back to the first gym', 'a'], ['on to a third gym', 'c']])('after a move to a gym that never opened the machine, a correction %s loses nothing', async (_name, next) => {
    await setup(OLD, [gym('a'), gym('b'), gym('c', { exerciseStandsKg: { [EX]: { kg: [20] } } })]);
    await trainInA();
    await correctGymNow('w1', 'a', 'b', AT);
    await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    await accept(await proposal(weightsOfLog(await logNow()), ['b'], next));
    expect((await held(next))!.kg).toEqual(expect.arrayContaining([32, 34]));
    expect(await held('b')).toEqual({ kg: [27] });
  });

  it.each([['back to the first gym', 'a', [25, 32, 34]], ['on to a third gym', 'c', [20, 32, 34]]])('a weight the right gym makes with an add-on comes along %s', async (_name, next, kg) => {
    const holds = (list: number[]) => ({ exerciseStandsKg: { [EX]: { kg: list } } });
    await setup([], [gym('a', holds([25, 32, 34])), gym('b', { ...holds([30]), addOnKg: [2] }), gym('c', holds([20]))]);
    await SessionLogsRepo.put(WRONG);
    await correctGymNow('w1', 'a', 'b', AT);
    await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    expect(await held('a')).toEqual({ kg: [25] });
    await accept(await proposal(weightsOfLog(await logNow()), ['b'], next));
    expect(await held(next)).toEqual({ kg });
    expect(await held('b')).toEqual({ kg: [30] });
  });

  it.each([['back to the first gym', 'a', [25, 32]], ['on to a third gym', 'c', [20, 32]]])('a weight on a typed list of the right gym comes along %s', async (_name, next, kg) => {
    const holds = (list: number[]) => ({ exerciseStandsKg: { [EX]: { kg: list } } });
    await setup([], [gym('a', holds([25, 32])), gym('b', { exerciseWeightsKg: { [EX]: [20, 32, 40] } }), gym('c', holds([20]))]);
    await SessionLogsRepo.put(training('w1', '2026-10-13', 'a', [32]));
    await correctGymNow('w1', 'a', 'b', AT);
    await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    expect(await held('a')).toEqual({ kg: [25] });
    await accept(await proposal(weightsOfLog(await logNow()), ['b'], next));
    expect(await held(next)).toEqual({ kg });
    expect((await model()).profiles!.find((p) => p.id === 'b')!.exerciseWeightsKg).toEqual({ [EX]: [20, 32, 40] });
  });

  it('a gym that never opened the machine gets a weight the first gym made with an add-on', async () => {
    await setup([], [gym('a', { exerciseStandsKg: { [EX]: { kg: [70, 80] } }, addOnKg: [2] }), gym('b')]);
    await SessionLogsRepo.put(training('w1', '2026-10-13', 'a', [72, 80]));
    await correctGymNow('w1', 'a', 'b', AT);
    await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    expect(await held('a')).toEqual({ kg: [70] });
    expect(await held('b')).toEqual({ kg: [72, 80] });
  });

  it('nothing leaves the first gym and the right one never opened the machine: it still gets the weights, for a next correction', async () => {
    await setup([...OLD, training('a3', '2026-10-08', 'a', [32, 34])]);
    await trainInA();
    await correctGymNow('w1', 'a', 'b', AT);
    expect((await proposal(weightsOfLog(await logNow()), ['a'], 'b'))!.machines).toMatchObject([{ remove: [], add: [32, 34] }]);
  });

  it('Terugzetten of the move gives both gyms exactly what they had, also "never opened"', async () => {
    await setup(OLD);
    await trainInA();
    await correctGymNow('w1', 'a', 'b', AT);
    const before = await model();
    const undo = await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    expect(await model()).not.toEqual(before);
    expect((await undoGymWeightMoveNow(undo)).kind).toBe('saved');
    expect(await model()).toEqual(before);
  });

  it('Terugzetten leaves a weight that was learned after the move', async () => {
    await setup(OLD);
    await openedInB();
    await trainInA();
    await correctGymNow('w1', 'a', 'b', AT);
    const undo = await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    await activate('b');
    await rememberMachineWeight({ exercise: machine, weightKg: 41, remember: true });
    await undoGymWeightMoveNow(undo);
    expect(await held('a')).toEqual({ kg: [25, 30, 32, 34] });
    expect(await held('b')).toEqual({ kg: [27, 41] });
  });

  it('taking the correction back offers the way back, for a gym that read the machine in meanwhile', async () => {
    await setup(OLD);
    await trainInA();
    await correctGymNow('w1', 'a', 'b', AT);
    await accept(await proposal(weightsOfLog(await logNow()), ['a'], 'b'));
    await openedInB();
    expect(await held('b')).toEqual({ kg: [27, 32, 34] });
    await undoGymCorrectionNow('w1', AT);
    await accept(await proposal(weightsOfLog(await logNow()), ['b'], 'a'));
    expect(await held('a')).toEqual({ kg: [25, 30, 32, 34] });
    expect(await held('b')).toEqual({ kg: [27] });
  });

  it('a write that fails leaves both gyms as they were, and the next try works', async () => {
    await setup(OLD);
    await openedInB();
    await trainInA();
    const move = await proposal(weightsOfLog({ ...WRONG }), ['a'], 'b');
    const before = await model();
    const failing: LearnedWeightsIo = { read: model, write: () => Promise.reject(new Error('schijf vol')) };
    expect(await moveGymWeightsNow(move!, failing)).toMatchObject({ kind: 'failed' });
    expect(await moveGymWeightsNow(move!, { ...failing, read: () => Promise.reject(new Error('stuk')) })).toEqual({ kind: 'failed' });
    expect(await model()).toEqual(before);
    await accept(move);
    expect(await held('b')).toEqual({ kg: [27, 32, 34] });
  });
});

describe('Wisselen during the training', () => {
  async function tickInA(kgs: number[]): Promise<WorkoutExercise> {
    let ex = planWorkout([slot], { logs: await logs(), templates, program, bodyKg: 80, settings: resolveStrengthSettings(await model()), date: '2026-10-13', modelOn: true })[0];
    const ids = ex.rows.filter((r) => r.kind === 'work').map((r) => r.id);
    for (const [i, kg] of kgs.entries()) {
      ex = tickRow([applyWeight(ex, ids[i], kg, false)], 'ex1', ids[i], Date.parse(`2026-10-13T18:0${i}:00Z`)).workout[0];
      await rememberMachineWeight({ exercise: machine, weightKg: kg, remember: true, usedKg: await used() });
    }
    return ex;
  }

  it('the ticked sets move before the log is there, and a gym that never opened the machine keeps its own weights too', async () => {
    await setup(OLD);
    const ex = await tickInA([32, 34]);
    await activate('b');
    const move = await proposal(weightsOfWorkout([ex]), ['a'], 'b');
    expect(move!.machines).toMatchObject([{ remove: [{ profileId: 'a', kg: [32, 34] }], add: [32, 34] }]);
    await accept(move);
    // Opening the machine in B before Afronden may not lose them.
    await openMachine();
    expect(await held('a')).toEqual({ kg: [25, 30] });
    expect(await held('b')).toEqual({ kg: [27, 32, 34] });
  });

  it('sets you did not tick do not count', async () => {
    await setup(OLD);
    const ex = await tickInA([32]);
    expect(weightsOfWorkout([ex])).toEqual({ machines: [{ exerciseId: EX, kg: [32] }] });
  });
});

describe('which weights the proposal names', () => {
  const stored = (kg: number[], only = false) => ({ exerciseStandsKg: { [EX]: { kg, ...(only ? { only: true } : {}) } } });
  const named = (a: Partial<GymProfile>, b: Partial<GymProfile>, all: SessionLog[] = OLD, log: SessionLog = WRONG, over: Partial<StrengthSettings> = {}) =>
    gymWeightMove({ profiles: [gym('a', a), gym('b', b)], activeProfileId: 'a', ...over }, [...all, log], weightsOfLog(log), { fromIds: ['a'], toId: 'b' });

  it('a weight another training there used stays, and the right gym gets it too', () => {
    const move = named(stored([25, 30, 32, 34]), stored([27]), [...OLD, training('a3', '2026-10-08', 'a', [32])]);
    expect(move!.machines).toEqual([{ exerciseId: EX, name: machine.name, remove: [{ profileId: 'a', kg: [34] }], add: [32, 34], stays: [{ profileId: 'a', kg: [32] }] }]);
  });

  it('a training without a gym counts for every gym, so its weight stays', () => {
    expect(named(stored([32, 34]), stored([27]), [training('x', '2026-10-08', undefined, [32])])!.machines[0].remove).toEqual([{ profileId: 'a', kg: [34] }]);
  });

  it('a training corrected away from the first gym does not hold a weight there', () => {
    const other: SessionLog = { ...training('w0', '2026-10-09', 'a', [32]), gymCorrection: { wasGymProfileId: 'a', nowGymProfileId: 'b', at: AT } };
    expect(named(stored([32, 34]), stored([27]), [other])!.machines[0].remove).toEqual([{ profileId: 'a', kg: [32, 34] }]);
  });

  it('a weight you struck out never comes back', () => {
    expect(named(stored([30, 34]), stored([27]))!.machines[0]).toMatchObject({ remove: [{ profileId: 'a', kg: [34] }], add: [34] });
    expect(named(stored([30]), stored([27]))).toBeUndefined();
  });

  it('nothing to move: no proposal', () => {
    expect(named({}, stored([27]))).toBeUndefined();
    expect(named(stored([25, 30, 32, 34]), stored([27]), OLD, WRONG, { learnStands: false })).toBeUndefined();
    expect(gymWeightMove({ profiles: [gym('a', stored([32]))], activeProfileId: 'a' }, [WRONG], weightsOfLog(WRONG), { fromIds: ['a'], toId: 'gone' })).toBeUndefined();
  });

  it('nothing leaves a list you typed in before the machine weights, but the right gym gets what was used', () => {
    expect(named({ exerciseWeightsKg: { [EX]: [32, 34] } }, stored([27]))!.machines[0]).toMatchObject({ remove: [], add: [32, 34], stays: [{ profileId: 'a', kg: [32, 34] }] });
  });

  it('a weight the right gym refuses stays where it is: a full machine, quarter kilos and pounds', () => {
    const full = Array.from({ length: 39 }, (_, i) => 100 + i);
    expect(named(stored([32, 34]), stored(full))!.machines[0]).toMatchObject({ remove: [{ profileId: 'a', kg: [32] }], add: [32] });
    const odd = training('w1', '2026-10-13', 'a', [11.25, 20.41, 34]);
    for (const b of [stored([27]), {}]) expect(named(stored([11.25, 20.41, 34]), b, OLD, odd)!.machines[0].remove).toEqual([{ profileId: 'a', kg: [34] }]);
  });

  it('a weight stays when another training there used it with an add-on', () => {
    const wrong = training('w1', '2026-10-13', 'a', [70, 80]);
    const move = named({ ...stored([70, 80]), addOnKg: [2.3] }, stored([27]), [training('a4', '2026-10-08', 'a', [72.3])], wrong);
    expect(move!.machines[0]).toMatchObject({ remove: [{ profileId: 'a', kg: [80] }], add: [70, 80], stays: [{ profileId: 'a', kg: [70] }] });
  });

  it('a weight made with an add-on does not stay when the one below it leaves', () => {
    const log = training('w1', '2026-10-13', 'a', [30, 32]);
    expect(named({ ...stored([30]), addOnKg: [2] }, stored([27]), [], log)!.machines[0]).toMatchObject({ remove: [{ profileId: 'a', kg: [30] }], add: [30, 32], stays: [] });
  });

  it('a weight the right gym makes with an add-on may leave', () => {
    const move = named(stored([32, 34]), { ...stored([30]), addOnKg: [2] });
    expect(move!.machines[0]).toMatchObject({ remove: [{ profileId: 'a', kg: [32, 34] }], add: [34] });
  });

  it('straight back to the first gym: a weight the other gym had of its own is left alone', () => {
    const raw = { profiles: [gym('a', stored([30, 32, 34])), gym('b', stored([27, 32]))], activeProfileId: 'a' };
    expect(gymWeightMove(raw, [...OLD, WRONG], weightsOfLog(WRONG), { fromIds: ['b'], toId: 'a', onlyMissing: true })).toBeUndefined();
  });

  it('straight back: only what the first gym misses comes along', () => {
    const raw = { profiles: [gym('a', stored([30, 32])), gym('b', stored([27, 32, 41]))], activeProfileId: 'a' };
    const ticked = { machines: [{ exerciseId: EX, kg: [32, 41] }] };
    expect(gymWeightMove(raw, OLD, ticked, { fromIds: ['b'], toId: 'a', onlyMissing: true })!.machines).toMatchObject([{ remove: [{ profileId: 'b', kg: [41] }], add: [41] }]);
  });

  it('with three gyms each keeps or loses its own weights', () => {
    const raw = { profiles: [gym('a', stored([32])), gym('b', stored([32])), gym('c', stored([20]))], activeProfileId: 'a' };
    const log = training('w1', '2026-10-13', 'a', [32]);
    const move = gymWeightMove(raw, [training('b2', '2026-10-08', 'b', [32]), log], weightsOfLog(log), { fromIds: ['a', 'b'], toId: 'c' });
    expect(move!.machines[0]).toMatchObject({ remove: [{ profileId: 'a', kg: [32] }], add: [32], stays: [{ profileId: 'b', kg: [32] }] });
  });

  it('"Alleen deze standen" stays on in both gyms', async () => {
    await setup(OLD, [gym('a', stored([25, 30, 32, 34], true)), gym('b', stored([27], true))]);
    await SessionLogsRepo.put(WRONG);
    await accept(await proposal(weightsOfLog(WRONG), ['a'], 'b'));
    expect(await held('a')).toEqual({ kg: [25, 30], only: true });
    expect(await held('b')).toEqual({ kg: [27, 32, 34], only: true });
  });

  it('an exercise with "Dit was eigenlijk" counts as the corrected one', () => {
    const wrongName: SessionLog = { ...training('w1', '2026-10-13', 'a', [32], 'lat-pulldown'), exerciseCorrections: [{ entryIndex: 0, wasExerciseId: 'lat-pulldown', nowExerciseId: EX, at: AT }] };
    expect(weightsOfLog(wrongName).machines).toEqual([{ exerciseId: EX, kg: [32] }]);
  });

  it('a bar has no machine weights', () => {
    expect(weightsOfLog(training('w1', '2026-10-13', 'a', [60], 'back-squat')).machines).toEqual([]);
  });
});
