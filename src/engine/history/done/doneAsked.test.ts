import { describe, expect, it } from 'vitest';
import { askedDone, type AskedInput } from './doneAsked';
import { buildDefaultProgramData } from '../../../data/defaultProgram';
import type { ExerciseSetLog } from '../../../models/sessionMeasures';
import type { PlannedSession, SessionLog } from '../../../models/training';
import { resolveStrengthSettings } from '../../forge/program/strengthSettings/strengthSettings';
import { lightRow, lightPlanOn, withLightWeek } from '../../forge/program/lightWeek';
import { forgeShown } from '../../forge/session/forgeShown';
import { planWorkout } from '../../forge/session/forgeWorkout/planExercise';

// Everything here is made up. A Wednesday.
const TODAY = '2026-10-21';
const { templates, program } = buildDefaultProgramData();

// What Forge puts in the log when every row is ticked: a stretch by the clock is never in it.
function allTicked(templateId: string, settings: AskedInput['settings']): { log: SessionLog; input: AskedInput } {
  const template = templates.find((t) => t.id === templateId);
  if (!template) throw new Error(templateId);
  const row: PlannedSession = { id: 'p1', templateId, scheduledDate: TODAY, weekStartDate: '2026-10-19', status: 'planned', order: 0 };
  const model = settings.strengthModel;
  const { slots } = forgeShown({ template, date: TODAY, variant: 'full', program, settings, logs: [], row, week: { plannedSessionId: row.id, planned: [row], templates, today: TODAY } }).capped;
  const light = lightPlanOn(model, TODAY, program);
  const workout = planWorkout(slots, { logs: [], templates, program, bodyKg: 75, settings: resolveStrengthSettings(model), date: TODAY, modelOn: true, ...(light ? { light } : {}) });
  const strengthData: ExerciseSetLog[] = workout.filter((e) => !e.timed).map((e) => ({ exerciseId: e.exerciseId, exerciseName: e.name, sets: e.rows.map((r) => ({ reps: 8, kind: r.kind, rowId: r.id })) }));
  const log: SessionLog = { id: 'l1', templateId, plannedSessionId: 'p1', type: 'strength', completedDate: TODAY, completedAt: `${TODAY}T10:00:00Z`, variant: 'full', durationMinutes: 50, source: 'manual', strengthData };
  return { log, input: { log, logs: [log], today: TODAY, plannedSessions: [row], templates, program, strategies: [], goals: [], goalMilestones: [], settings } };
}

describe('the asked sets are the ones Forge opened with', () => {
  const lightWeek = withLightWeek(undefined, 'b1', lightRow({ weekStart: '2026-10-19', setsFactor: 0.5, from: 'blokeinde', at: `${TODAY}T06:00:00Z` })!);
  const cases: [string, AskedInput['settings']][] = [['the advice', {}], ['a time limit', { forgeCapStrength: 45, forgeCapLegs: 45 }], ['a light week', { strengthModel: lightWeek }]];
  for (const id of ['tpl_upper_a', 'tpl_lower_a', 'tpl_full_body', 'tpl_bodyweight']) {
    it.each(cases)(`${id}: every row ticked is everything, with %s`, (_, settings) => {
      const { log, input } = allTicked(id, settings);
      const all = askedDone(input);
      expect(all?.total).toBeGreaterThan(1);
      expect(all?.full).toBe(all?.total);
      // One work set less in the first exercise.
      const [first, ...rest] = log.strengthData ?? [];
      const less: SessionLog = { ...log, strengthData: [{ ...first, sets: first.sets.slice(0, -1) }, ...rest] };
      expect(askedDone({ ...input, log: less })?.full).toBe((all?.total ?? 0) - 1);
    });
  }
  it('is not known when the settings changed after Forge opened', () => {
    const { input } = allTicked('tpl_upper_a', {});
    // An exercise added since then, which is in neither the log nor what was left out.
    expect(askedDone({ ...input, settings: { strengthModel: { addedExercises: { tpl_upper_a: ['plank'] } } } })).toBeUndefined();
    expect(askedDone({ ...input, settings: { strengthModel: lightWeek } })).toBeUndefined();
    // "Lichter" asked fewer sets, and may have been switched off since.
    const [first, ...rest] = input.log.strengthData ?? [];
    const log: SessionLog = { ...input.log, strengthData: [{ ...first, sets: first.sets.slice(0, -1) }, ...rest] };
    const legEaseDays = [{ date: TODAY, plannedSessionId: 'p1', choice: 'lichter' }] as unknown as AskedInput['settings']['legEaseDays'];
    expect(askedDone({ ...input, log, settings: { legEaseDays } })).toBeUndefined();
  });
  it('is not known without a planned training, or from another app', () => {
    const { log, input } = allTicked('tpl_upper_a', {});
    expect(askedDone({ ...input, log: { ...log, plannedSessionId: undefined } })).toBeUndefined();
    expect(askedDone({ ...input, log: { ...log, source: 'macrofactor' } })).toBeUndefined();
  });
});
