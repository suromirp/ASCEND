import { describe, expect, it } from 'vitest';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import { baseSlotsFor, forgeSlotsFor } from '../../../engine/forge/session/forgeSlots';
import type { StepSwaps } from '../../../engine/goals/stepSwaps';
import { styleChange, withStyleAccepted } from '../../../engine/planning/trainingStyle';
import { sessionStepSwaps, type WorkoutDraft } from './forgeDraft';

// A session that already runs keeps the exercises it opened with.
const UPPER_A = buildDefaultProgramData().templates.find((t) => t.id === 'tpl_upper_a')!;
const TODAY = '2026-11-20';

describe('a running Forge session does not change through a choice for calisthenics', () => {
  it('opened before Akkoord: after reload bench press is still there; the next time the ladder', () => {
    const opened = sessionStepSwaps(undefined, undefined);
    const draft = JSON.parse(JSON.stringify({ v: 1, savedAt: 1, startedAt: 1, column: 'target', stepSwaps: opened ?? null, exercises: [{ slot: 'ex2', rows: [{ done: true }] }] })) as WorkoutDraft;
    const c = styleChange({ template: UPPER_A, slots: baseSlotsFor(UPPER_A, {}, TODAY), model: {}, style: 'calisthenics', logs: [], today: TODAY })!;
    const model = withStyleAccepted<{ stepSwaps?: StepSwaps }>({}, c)!;
    const frozen = sessionStepSwaps(draft, model.stepSwaps);
    expect(forgeSlotsFor(UPPER_A, { ...model, stepSwaps: frozen }, TODAY)[0].exerciseName).toBe('Barbell Bench Press');
    expect(forgeSlotsFor(UPPER_A, { ...model, stepSwaps: sessionStepSwaps(undefined, model.stepSwaps) }, TODAY)[0].exerciseName).toBe('High Incline Push-Up');
  });
});
