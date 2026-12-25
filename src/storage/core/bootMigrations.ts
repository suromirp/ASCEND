// The opening steps that put stored data in order, in the fixed order of BOOT_MIGRATIONS. Apart from React, so that
// the replay test runs exactly the order of the app. A step that already ran for this version of the app is skipped
// after one read in `meta`; putting a backup back clears that memory (`applyBackupWrites`), so the steps also run
// over imported data. The caller holds the lock.

import { seedIfEmpty, syncTemplateAndScheduleDefinitions, ensureDefaultTemplates, restorePatternSessionsRemovedByPrescription, normalizePlannedSessionWeeks, MetaRepo } from './database';
import { migrateToGoalEngine, migrateStrengthProgramDefault, migrateGoalRouteProfiles, migrateGoalKinds } from '../goals/goalMigration';
import { syncGr5MilestoneDefinitions } from '../goals/goalMilestoneSync';
import { mergeDuplicateWeeklyPrescriptionLines } from '../planning/planLogCleanup';
import { releaseSystemMoves } from '../planning/systemMovesStep';
import { tidyOldProposals } from '../planning/proposalTidy';
import { migrateStartPointToHome } from '../route/places';
import { tidyDoubleMornings } from '../integrations/wellness';
import { restoreStrengthBlockGymNames } from '../forge/strengthBlockRename';
import { straightenBackupTime } from '../integrations/backupTime';
import { withTimeout } from '../../utils/withTimeout';
import type { BootRunResult } from './bootLock';
import { BOOT_FAILURES_KEY, noteBootOutcomes, type BootFailureRecord } from '../../engine/core/bootFailures';
import { BOOT_MIGRATIONS, BOOT_MIGRATIONS_KEY, BOOT_STEP_LIMIT_MS, migrationsToRun, recordAfter, type BootMigrationRecord } from '../../engine/core/bootWatch';

const STEPS: Record<string, () => Promise<unknown>> = {
  // A new device gets only the templates; the plan comes after the first questions, as a proposal.
  seedIfEmpty: () => seedIfEmpty({ withProgram: false }),
  migrateToGoalEngine,
  migrateGoalRouteProfiles,
  syncGr5MilestoneDefinitions,
  migrateStrengthProgramDefault,
  syncTemplateAndScheduleDefinitions,
  ensureDefaultTemplates,
  restorePatternSessionsRemovedByPrescription,
  normalizePlannedSessionWeeks,
  mergeDuplicateWeeklyPrescriptionLines,
  releaseSystemMoves,
  migrateGoalKinds,
  tidyOldProposals: () => tidyOldProposals(),
  tidyDoubleMornings,
  restoreKrachtblokGymNames: restoreStrengthBlockGymNames,
};

function currentBuild(): string {
  return typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
}

// A repair that builds on an earlier one waits a start when that one failed. Tidying sums old lines up, and a double
// line that was summed up can never be merged any more.
const WAITS_FOR: Record<string, string[]> = {
  tidyOldProposals: ['mergeDuplicateWeeklyPrescriptionLines'],
};

const TIMED_OUT = Symbol('timed out');
const FAILED = Symbol('failed');

export async function runBootMigrations(
  options: {
    onStep?: (id: string) => void;
    build?: string;
    stepLimitMs?: number;
    // For the tests: a step replaced by another function.
    overrides?: Record<string, () => Promise<unknown>>;
    // For the tests and the demo data: seed the whole default program, a goal and a planning. The app never sets
    // this.
    seedProgram?: boolean;
    // Asked before each step: true stops here because the page went out of view, so that the caller can let go of the
    // lock. The next run goes on from what `meta` says is done.
    shouldPause?: () => boolean;
    // Asked before each step: true when another window took the lock over. That window runs the rest.
    isCancelled?: () => boolean;
  } = {},
): Promise<BootRunResult> {
  const build = options.build ?? currentBuild();
  const limit = options.stepLimitMs ?? BOOT_STEP_LIMIT_MS;
  // The first read of the opening: a storage that does not answer hangs here, and the screen names this step.
  options.onStep?.(BOOT_MIGRATIONS_KEY);
  let record = await MetaRepo.get<BootMigrationRecord>(BOOT_MIGRATIONS_KEY);
  const skipped: string[] = [];
  const failed = new Set<string>();
  const succeeded: string[] = [];
  let repairsStopped = false;
  // The repair that went over its time and still runs. The caller keeps the lock until it is done, so that it never
  // writes plannedSessions at the same time as the planning sync.
  let pending: Promise<void> | undefined;
  for (const step of migrationsToRun(record, build)) {
    const run = options.overrides?.[step.id] ?? (step.id === 'seedIfEmpty' && options.seedProgram ? () => seedIfEmpty() : STEPS[step.id]);
    if (!run) continue;
    if (options.isCancelled?.()) return pending ? { skipped, cancelled: true, pending } : { skipped, cancelled: true };
    if (!repairsStopped && options.shouldPause?.()) return { skipped, paused: true };
    // After a repair that hangs, the other repairs wait for the next start: they partly write the same data, and the
    // hanging one may still be at work.
    if (!step.essential && (repairsStopped || WAITS_FOR[step.id]?.some((id) => failed.has(id)))) {
      skipped.push(step.id);
      continue;
    }
    options.onStep?.(step.id);
    if (step.essential) {
      await run();
    } else {
      let timer: ReturnType<typeof setTimeout> | undefined;
      // An error is not a hang: the step is over and writes nothing more. It does not count as done, so the next
      // start tries it again, and the repairs after it run as usual.
      const running = (async () => run())().catch((err: unknown) => {
        // A repair that fails must not keep the app from opening.
        console.error(`Opstartstap ${step.id} mislukt`, err);
        return FAILED;
      });
      const outcome = await Promise.race([
        running,
        new Promise<typeof TIMED_OUT>((resolve) => (timer = setTimeout(() => resolve(TIMED_OUT), limit))),
      ]);
      clearTimeout(timer);
      if (outcome === FAILED) {
        failed.add(step.id);
        skipped.push(step.id);
        continue;
      }
      if (outcome === TIMED_OUT) {
        console.warn(`Opstartstap ${step.id} niet afgerond; geopend zonder, volgende keer opnieuw.`);
        skipped.push(step.id);
        repairsStopped = true;
        pending = running.then(() => undefined);
        continue;
      }
    }
    record = recordAfter(record, build, step);
    await MetaRepo.set(BOOT_MIGRATIONS_KEY, record);
    succeeded.push(step.id);
  }
  // Not in the list of steps, because that remembers per version what ran and this one has to look at every start
  // until it worked. It is done once the old key is gone, and then costs one read. Storage that does not answer holds
  // the opening no longer than a repair does.
  const home = await withTimeout(migrateStartPointToHome(), limit).catch(() => 'failed' as const);
  if (home === 'failed') console.warn('Vast punt is nog niet Thuis geworden; de volgende start probeert het opnieuw.');
  // Not in the list either: the clock has nothing to do with the version of the app, so this looks at every start,
  // with one read.
  const backupTime = await withTimeout(straightenBackupTime(), limit).catch(() => 'failed' as const);
  if (backupTime === 'failed') console.warn('Laatste back-up is niet nagekeken; de volgende start probeert het opnieuw.');
  // A step that went over its time is not counted as failed, because it can still work.
  if (home === 'failed') failed.add('migrateStartPointToHome');
  else succeeded.push('migrateStartPointToHome');
  if (backupTime === 'failed') failed.add('straightenBackupTime');
  else succeeded.push('straightenBackupTime');
  await withTimeout(noteFailures([...failed], succeeded), limit).catch(() => undefined);
  return pending ? { skipped, pending } : { skipped };
}

async function noteFailures(failedIds: string[], succeededIds: string[]): Promise<void> {
  const before = await MetaRepo.get<BootFailureRecord>(BOOT_FAILURES_KEY);
  const next = noteBootOutcomes(before, { failed: failedIds, succeeded: succeededIds }, new Date().toISOString());
  if (next === before) return;
  if (next) await MetaRepo.set(BOOT_FAILURES_KEY, next);
  else await MetaRepo.delete(BOOT_FAILURES_KEY);
}

// For the test: the steps of BOOT_MIGRATIONS that have no function here.
export function missingBootSteps(): string[] {
  return BOOT_MIGRATIONS.map((m) => m.id).filter((id) => !STEPS[id]);
}
