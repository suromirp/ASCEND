// The proposal to move machine weights after another gym was chosen. Nothing is written before "Akkoord", and the
// state lives here so that turning a page of the training does not bring back a proposal you left.

import { useMemo, useState } from 'react';
import { gymWeightMove, moveIsStored, type GymChange, type GymWeightMove, type GymWeightMoveUndo, type TrainingWeights } from '../../../engine/forge/exercises/gymWeightMove';
import { OTHER_GYM_NAME } from '../../../engine/forge/exercises/gymDevice';
import { allProfiles } from '../../../engine/forge/exercises/machineWeights';
import { useAppData } from '../../../state/AppDataContext';
import { moveGymWeightsNow, undoGymWeightMoveNow } from '../../../storage/forge/learnedWeights';
import { useLearnedWeightsIo } from './useLearnedWeights';

export interface MovedTraining {
  training: TrainingWeights;
  change: GymChange;
}

type Step = 'open' | 'moved' | 'undone' | 'left';

interface Progress {
  key: string;
  step: Step;
  /** What was agreed, because the settings no longer hold a proposal as soon as it is written. */
  move?: GymWeightMove;
  undo?: GymWeightMoveUndo;
  busy?: boolean;
  failed?: boolean;
}

export interface GymWeightMoveView {
  move: GymWeightMove;
  step: Exclude<Step, 'left'>;
  busy: boolean;
  failed: boolean;
  nameOf: (profileId: string) => string;
  accept: () => void;
  leave: () => void;
  takeBack: () => void;
}

/** `training`: the weights that still count, when they can change while the proposal stands. */
export function useGymWeightMove(moved: MovedTraining | undefined, training = moved?.training): GymWeightMoveView | undefined {
  const { settings, sessionLogs } = useAppData();
  const io = useLearnedWeightsIo();
  // Another gym or another set is another proposal, which starts open again.
  const key = JSON.stringify(moved ?? null);
  const [stored, setStored] = useState<Progress>({ key, step: 'open' });
  const input = JSON.stringify(moved && training ? { ...moved, training } : null);
  const open = useMemo(() => {
    const m = JSON.parse(input) as MovedTraining | null;
    return m ? gymWeightMove(settings.strengthModel, sessionLogs, m.training, m.change) : undefined;
  }, [input, settings.strengthModel, sessionLogs]);
  const current: Progress = stored.key === key ? stored : { key, step: 'open' };
  // A write that took too long can still land, and then the way back belongs there.
  const landed = current.step === 'open' && current.failed && current.undo && moveIsStored(settings.strengthModel, current.undo);
  const now: Progress = landed ? { ...current, step: 'moved', move: current.undo?.move, failed: false } : current;
  const move = now.move ?? open;
  if (!move || now.step === 'left') return undefined;

  // A late answer about an earlier proposal does not touch the one on the screen.
  const settle = (next: Omit<Progress, 'key'>) => setStored((was) => (was.key === key ? { key, ...next } : was));

  async function accept() {
    if (!move || now.busy) return;
    setStored({ key, step: 'open', move, busy: true });
    const result = await moveGymWeightsNow(move, io);
    settle(result.kind === 'saved' ? { step: 'moved', move, undo: result.undo } : { step: 'open', undo: result.undo, failed: true });
  }

  async function takeBack() {
    if (!now.undo || now.busy) return;
    setStored({ ...now, busy: true, failed: false });
    const result = await undoGymWeightMoveNow(now.undo, io);
    settle(result.kind === 'saved' ? { step: 'undone', move: now.move } : { step: 'moved', move: now.move, undo: now.undo, failed: true });
  }

  const names = new Map(allProfiles(settings.strengthModel).map((p) => [p.id, p.name]));
  return {
    move,
    step: now.step,
    busy: !!now.busy,
    failed: !!now.failed,
    nameOf: (id) => names.get(id) ?? OTHER_GYM_NAME,
    accept: () => void accept(),
    leave: () => setStored({ key, step: 'left' }),
    takeBack: () => void takeBack(),
  };
}
