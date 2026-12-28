import { describe, expect, it } from 'vitest';
import { EXERCISES } from '../../../data/exercises';
import { loadMusclesOf } from '../../../data/loadMuscles';
import { setsBefore } from '../session/forgeCrossFatigue';
import { muscleShare } from '../session/muscleShare';
import type { ExercisePrescription } from '../../../models/training';
import { exerciseOrder, inDoingOrder, inFixedOrder } from './exerciseOrder';
import { COMPOUND } from './fillWeek';
import { FOCUS_LEVEL_GROUPS } from './strengthSettings/focusLevels';
import { weekFromRules } from './weekFromRules';

const by = (id: string) => EXERCISES.find((e) => e.id === id)!;
const big = (id: string) => COMPOUND.has(by(id).pattern);
const order = (ids: string[]) => exerciseOrder(ids.map(by)).map((i) => ids[i]);
const slot = (id: string): ExercisePrescription => ({ id: `kb_${id}`, exerciseName: by(id).name, sets: 3, reps: '6-10', priority: 'accessory' });

describe('the order of the exercises', () => {
  it('puts a back exercise between two presses', () => {
    expect(order(['machine-chest-press', 'dumbbell-bench-press', 'lat-pulldown', 'chest-supported-row', 'rear-delt-fly', 'standing-calf-raise']))
      .toEqual(['machine-chest-press', 'lat-pulldown', 'dumbbell-bench-press', 'chest-supported-row', 'standing-calf-raise', 'rear-delt-fly']);
  });
  it('takes a small exercise for it when no big one is left', () => {
    expect(order(['machine-chest-press', 'lat-pulldown', 'chest-supported-row', 'lateral-raise', 'dumbbell-preacher-curl'])).toEqual(['machine-chest-press', 'lat-pulldown', 'lateral-raise', 'chest-supported-row', 'dumbbell-preacher-curl']);
  });
  it('puts a small one between two leg exercises, also when more big ones follow', () => {
    const now = order(['chest-supported-row', 'leg-press', 'goblet-squat', 'glute-bridge', 'rear-delt-fly', 'standing-calf-raise', 'lateral-raise', 'overhead-triceps-extension']);
    const legs = ['leg-press', 'goblet-squat', 'glute-bridge'];
    expect(now.slice(1).filter((id, i) => legs.includes(id) && legs.includes(now[i])), now.join()).toEqual([]);
  });
  it('leaves two big ones together rather than tire a helper first', () => {
    expect(order(['machine-chest-press', 'dumbbell-bench-press', 'overhead-triceps-extension'])).toEqual(['machine-chest-press', 'dumbbell-bench-press', 'overhead-triceps-extension']);
    expect(order(['leg-press', 'hack-squat', 'romanian-deadlift', 'leg-extension', 'seated-leg-curl'])).toEqual(['leg-press', 'hack-squat', 'romanian-deadlift', 'leg-extension', 'seated-leg-curl']);
  });
  it('opens with the first big exercise, also when arms have the emphasis', () => {
    expect(order(['dumbbell-preacher-curl', 'lat-pulldown', 'chest-supported-row'])).toEqual(['lat-pulldown', 'chest-supported-row', 'dumbbell-preacher-curl']);
  });
  it('copes with nothing, one, only small ones, and more than it counts through', () => {
    expect(order([])).toEqual([]);
    expect(order(['lateral-raise'])).toEqual(['lateral-raise']);
    expect(order(['standing-calf-raise', 'lateral-raise'])).toEqual(['standing-calf-raise', 'lateral-raise']);
    const many = EXERCISES.slice(0, 13).map((e) => e.id);
    expect(order(many)).toEqual(many);
  });
});

describe('the slots of a training', () => {
  const slots = ['machine-chest-press', 'dumbbell-bench-press', 'lat-pulldown'].map(slot);
  const ids = (list: ExercisePrescription[]) => list.map((s) => s.id);
  it('gives a training of the block the order to do them in, and leaves its own list alone', () => {
    expect(ids(inDoingOrder('tpl_kb_blok_1_1', slots))).toEqual(['kb_machine-chest-press', 'kb_lat-pulldown', 'kb_dumbbell-bench-press']);
    expect(ids(slots)).toEqual(['kb_machine-chest-press', 'kb_dumbbell-bench-press', 'kb_lat-pulldown']);
  });
  it('leaves any other training, and one with an unknown exercise, as it is', () => {
    expect(inDoingOrder('tpl_upper_a', slots)).toEqual(slots);
    const odd = [...slots, { ...slots[0], id: 'x', exerciseName: 'Iets heel anders' }];
    expect(inDoingOrder('tpl_kb_blok_1_1', odd)).toEqual(odd);
  });
  it('keeps the order a session opened with, and puts what came later at the end', () => {
    expect(ids(inFixedOrder(slots, ['kb_lat-pulldown', 'gone', 'kb_machine-chest-press']))).toEqual(['kb_lat-pulldown', 'kb_machine-chest-press', 'kb_dumbbell-bench-press']);
    expect(inFixedOrder(slots, undefined)).toEqual(slots);
  });
  it('puts no trunk work before a hinge', () => {
    expect(order(['leg-press', 'romanian-deadlift', 'cable-crunch'])).toEqual(['leg-press', 'romanian-deadlift', 'cable-crunch']);
  });
});

describe('every week the rules make', () => {
  const trainings: string[][] = [];
  for (const days of [2, 3, 4, 5]) for (const layout of ['auto', 'push_pull_lower'] as const) for (const group of FOCUS_LEVEL_GROUPS) {
    for (const d of weekFromRules({ days, minutes: 75, aim: 'hypertrofie', levels: { [group]: 'meer' }, layout, repsFollowAim: true }).days) trainings.push(order(d.slots.map((s) => s.id.split(':').at(-1)!)));
  }
  it('opens with a big exercise when there is one, and never tires a helper first', () => {
    expect(trainings.length).toBeGreaterThan(100);
    for (const ids of trainings) {
      if (ids.some(big)) expect(big(ids[0]), ids.join()).toBe(true);
      ids.forEach((id, i) => {
        if (big(id)) return;
        for (const later of ids.slice(i + 1).filter(big)) {
          const needed = loadMusclesOf(by(later));
          expect(loadMusclesOf(by(id)).primary.some((m) => [...needed.primary, ...needed.secondary].includes(m)), ids.join()).toBe(false);
        }
      });
    }
  });
  it('has two big ones for the same muscle side by side only when nothing else could stand there', () => {
    const share = (a: string, b: string) => Math.max(muscleShare(by(a), by(b)), muscleShare(by(b), by(a)));
    const tires = (small: string, later: string[]) => later.filter(big).some((id) => {
      const needed = loadMusclesOf(by(id));
      return loadMusclesOf(by(small)).primary.some((m) => m === 'core' || [...needed.primary, ...needed.secondary].includes(m));
    });
    for (const ids of trainings) {
      const pairs = ids.slice(1).map((id, i) => [ids[i], id]).filter(([a, b]) => big(a) && big(b) && share(a, b) === 1);
      for (const [a, b] of pairs) {
        const at = ids.indexOf(b);
        const between = ids.slice(at + 1).filter((x) => share(a, x) === 0 && share(x, b) === 0 && (big(x) || !tires(x, ids.slice(at))));
        // A big one that is needed further on, between two others, is no use here.
        const free = between.filter((x) => { const k = ids.indexOf(x); return !big(x) || k === ids.length - 1 || share(ids[k - 1], ids[k + 1]) < 1; });
        expect(free, ids.join()).toEqual([]);
      }
    }
  });
  it('leaves the hard sets before a big exercise what they were when only big ones trade places', () => {
    const was = ['machine-chest-press', 'dumbbell-bench-press', 'lat-pulldown', 'chest-supported-row'];
    const before = (ids: string[], id: string) => setsBefore(by(id), ids.slice(0, ids.indexOf(id)).map((x) => ({ exercise: by(x), hard: 4 })));
    const now = order(was);
    expect(now).not.toEqual(was);
    for (const id of was) expect(before(now, id), id).toBe(before(was, id));
  });
});
