import type { SessionLog, SessionTemplate } from '../../models/training';
import type { SetLog } from '../../models/sessionMeasures';
import { resolveEffectiveStressProfile } from '../body/stressProfile';
import { isWorkSet } from '../forge/session/workSets';
import { lowestTopRir, nameKey, type MacroFactorWorkout } from './macrofactorImport';

/**
 * Only when the legs carry real load do the reps in reserve mean something for the leg index (engine/body/legFatigue.ts
 * reads strengthRir as RPE = 10 - RIR).
 */
export function isLegSession(template: SessionTemplate): boolean {
  const load = resolveEffectiveStressProfile(template).lowerBodyLoad;
  return load === 'moderate' || load === 'heavy';
}

/** The rest of the app uses the scale 0 to 4, where 4 means "4 of meer". */
export function strengthRirFor(workout: MacroFactorWorkout, template: SessionTemplate): number | undefined {
  if (!isLegSession(template)) return undefined;
  const rir = lowestTopRir(workout);
  return rir === undefined ? undefined : Math.min(4, Math.max(0, rir));
}

const slug = (s: string) => nameKey(s).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/**
 * An exercise with the same name in the template keeps the id of that exercise, so that the progression chart finds it.
 */
export function strengthDataFor(workout: MacroFactorWorkout, template: SessionTemplate): NonNullable<SessionLog['strengthData']> {
  const byName = new Map((template.exercises ?? []).map((e) => [nameKey(e.exerciseName), e.id]));
  const used = new Set<string>();
  return workout.exercises.map((exercise) => {
    const known = byName.get(nameKey(exercise.name));
    const exerciseId = known && !used.has(known) ? known : `mf_${slug(exercise.name)}`;
    used.add(exerciseId);
    return {
      exerciseId,
      exerciseName: exercise.name,
      sets: (exercise.loggedSets ?? exercise.sets).map(
        (s): SetLog => ({
          reps: s.reps,
          ...(s.weightKg !== undefined ? { weightKg: s.weightKg } : {}),
          ...(s.rir !== undefined ? { rir: s.rir } : {}),
          ...(s.kind === 'warmup' ? { kind: 'warmup' as const } : {}),
        }),
      ),
    };
  });
}

/**
 * A stored set without a weight against a negative one in the file: the help on an assisted machine that an older
 * import did not keep. Counts as an empty field.
 */
export const isMissingHelp = (stored: number | undefined, file: number | undefined): boolean => stored === undefined && file !== undefined && file < 0;

/**
 * The working sets with reps and weight only, to find out whether a log already holds what the file holds. A negative
 * weight that `reference` lacks is left out, so that it is no difference. The exercise id is left out too: it is a link
 * to a template slot and changes when the template exercise gets another name.
 */
export function legacySetShape(data: SessionLog['strengthData'], reference?: SessionLog['strengthData']): unknown {
  return data?.map(({ exerciseId: _id, ...e }, ei) => {
    const refWork = reference?.[ei]?.sets.filter(isWorkSet);
    return {
      ...e,
      sets: e.sets.filter(isWorkSet).map((s, si) => {
        const keep = s.weightKg !== undefined && !(refWork && si < refWork.length && isMissingHelp(refWork[si].weightKg, s.weightKg));
        return keep ? { reps: s.reps, weightKg: s.weightKg } : { reps: s.reps };
      }),
    };
  });
}
