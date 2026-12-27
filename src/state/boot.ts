// Opening the app: the boot steps once per page, under the lock of storage/core/bootLock.ts, and the step the
// opening screen shows.

import { useEffect } from 'react';
import { runBootMigrations } from '../storage/core/bootMigrations';
import { runBootUnderLock } from '../storage/core/bootLock';
import { describeStorageError } from '../storage/core/storageError';
import { storageIsOpen, whenStorageOpen } from '../storage/core/lifecycle';
import { SHOW_SPLASH } from '../utils/updateFlag';
import { trackWork } from '../utils/appBusy';
import { resolveMotion, splashMinimumMs } from '../engine/settings/motionSettings';
import { syncWatchActivities } from '../storage/integrations/externalActivities';
import { syncHealthConnect } from '../storage/integrations/healthConnect';
import { ensureRecentTestEfforts } from '../storage/history/activityDetail';
import { ensureZone2Pieces } from '../storage/running/zone2Pieces';
import { ensureRunGround } from '../storage/running/runGround';
import { ensureHrTime } from '../storage/history/hrTime';
import { syncWatchWorkouts } from '../storage/integrations/watchWorkouts';
import { syncSourceAnchors } from '../storage/integrations/sourceAnchors';
import { bootLockChoice, runBoot, type BootStep } from '../engine/core/bootWatch';
import { requestPersistentStorage } from '../storage/core/persistence';
import { onDatabaseBlocked } from '../storage/core/database';
import type { Dispatch, SetStateAction } from 'react';
import { notificationPort } from '../integrations/notifications';
import { REST_NOTICE_ID } from '../engine/core/deviceNotices';

// The boot runs once per page load. StrictMode mounts effects twice in development; two concurrent
// seedIfEmpty() calls both saw an empty database and seeded it twice. One shared promise makes the second wait.
let bootMigrations: Promise<void> | null = null;
let backgroundPlanningStarted = false;
// The migration step that runs, for the watch on the opening screen: never just "migraties".
let bootMigrationId: string | null = null;
export function currentBootMigration(): string | null {
  return bootMigrationId;
}
export const bootMigrationListeners = new Set<(id: string) => void>();
function noteBootMigration(id: string) {
  bootMigrationId = id;
  bootMigrationListeners.forEach((fn) => fn(id));
}


// Web Locks serialize the boot across windows: a fresh install opened in two tabs would seed twice, and boot
// migrations write sessions and templates on every opening. So a window never runs them without the lock. If
// another holds it for over 10 s (a frozen background tab), this window says so, with "Opnieuw proberen",
// instead of a black screen or a parallel run.
// The lock is asked only while the page is in view, released when it leaves view between two steps, and kept
// until a repair that overran is done (storage/core/bootLock.ts).
// Resolves when the boot steps are really done, slow repair included; the planning sync waits for it, so it
// never writes the plan at the same time.
let settledBoot: Promise<void> = Promise.resolve();
export function bootSettled(): Promise<void> {
  return settledBoot;
}
function sessionStorageOrNull(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}
function runBootMigrationsOnce(): Promise<void> {
  if (!bootMigrations) {
    const { ready, settled } = runBootUnderLock({
      locks: typeof navigator !== 'undefined' ? navigator.locks : undefined,
      whenOpen: whenStorageOpen,
      isOpen: storageIsOpen,
      run: (shouldPause, isCancelled) => runBootMigrations({ onStep: noteBootMigration, shouldPause, isCancelled }),
      // "Toch openen" (lock stays taken): this one load takes the lock over (2026-10-22-open-anyway.md).
      steal: bootLockChoice(sessionStorageOrNull()) === 'steal',
    });
    settledBoot = settled;
    bootMigrations = ready.then(
      (skipped) => {
        if (skipped.length > 0) console.warn('Opstartstappen overgeslagen tot de volgende keer', skipped);
      },
      (err: unknown) => {
        // "Opnieuw proberen" in the same page asks for the lock again.
        bootMigrations = null;
        throw err;
      },
    );
  }
  return bootMigrations;
}

// Back in the app (it stayed open in the background): sync intervals.icu, then Health Connect. Both keep their
// own rhythm (at most once per 15 minutes; Health Connect rests half an hour after an error), so this is cheap. App
// level, so it also runs when you return on another tab than Vandaag.
export function resumeSync(): Promise<void> {
  return trackWork(
    bootSettled()
      .then(() => syncWatchActivities())
      .catch(() => undefined)
      .then(() => syncHealthConnect())
      .then(() => undefined, () => undefined),
  );
}

export function useResumeSync() {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') void resumeSync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}

// Data first, then the app, then planning in the background.
export function useBoot(deps: {
  setLoading: Dispatch<SetStateAction<boolean>>;
  setBootError: Dispatch<SetStateAction<string | null>>;
  setBootStep: Dispatch<SetStateAction<BootStep>>;
  loadState: () => Promise<void>;
  refresh: (fromOtherWindow?: boolean) => Promise<void>;
  runWeeklyPrescriptionBuild: () => Promise<void>;
  runStrengthReviewCheck: () => Promise<void>;
}) {
  const { setLoading, setBootError, setBootStep, loadState, refresh, runWeeklyPrescriptionBuild, runStrengthReviewCheck } = deps;
  useEffect(() => {
    (async () => {
      // A rest notice from a previous run (app closed or restarted mid-rest) is cancelled on opening. A rest still
      // running is scheduled again by Forge (useRestNotice.ts).
      const notices = notificationPort();
      // Do not await: a notice port that does not answer must not hold up opening; this call precedes Forge's.
      if (notices.timed) void notices.cancel([REST_NOTICE_ID], { shown: true }).catch(() => undefined);
      // The splash entrance finishes at 2.2 s in "Normaal" and 0.8 s in "Rustig"; "Uit" is still at once
      // (engine/settings/motionSettings.ts#splashMinimumMs). A warm load can finish in ms, so the floor keeps the
      // sequence visible; loading never waits for the animation. Only the first open of the day shows the splash,
      // otherwise there is no minimum.
      const splashMotion = resolveMotion({ motion: document.documentElement.dataset.motion });
      const minSplashDuration = new Promise((resolve) => setTimeout(resolve, SHOW_SPLASH ? splashMinimumMs(splashMotion) : 0));
      const stopBlockedNotice = onDatabaseBlocked(() =>
        setBootError('Een ander venster heeft nog een oudere versie open. Sluit dat venster om de update af te ronden.'),
      );
      // Data first, then the app, then the planning run in the background (engine/core/bootWatch.ts#runBoot), so a run
      // that does not finish can never keep the screen black.
      const background = async () => {
        // Once per page load, like the migrations.
        if (backgroundPlanningStarted) return;
        backgroundPlanningStarted = true;
        // A repair from the opening that still runs writes the plan too: start when it is done.
        await bootSettled();
        // One after the other: the sync of today first, then the steps below, each reading what the one before wrote and
        // ending in a refresh that runs the sync and week check again. Each on its own, so one failure does not stop
        // the next.
        // Tests of the last 60 days that still lack their best 5 km: read once, refresh when one was added.
        const readRecentTestEfforts = async () => {
          if (await ensureRecentTestEfforts()) await refresh();
        };
        // Older runs with a kept series get stable pieces for pace at zone 2 (derived, added once): after the syncs,
        // only the 12 weeks the trend reads, newest first, with a budget per opening.
        const readZone2Pieces = async () => {
          if (await ensureZone2Pieces()) await refresh();
        };
        // Runs whose track the source still has get their share of paved and unpaved, a few per opening.
        const readRunGround = async () => {
          if (await ensureRunGround()) await refresh();
        };
        // Trainings with a kept series get their seconds per heart rate the same way.
        const readHrTime = async () => {
          if (await ensureHrTime()) await refresh();
        };
        // Threshold and maximum held by your source, and resting heart rate from your mornings: before the workouts go
        // to your watch, so an adjusted maximum goes in the same round.
        const readSourceAnchors = async () => {
          if ((await syncSourceAnchors()).changed) await refresh();
        };
        for (const [name, step] of [['planning sync', () => refresh()], ['strength review', runStrengthReviewCheck], ['weekly prescription', runWeeklyPrescriptionBuild], ['watch activities', syncWatchActivities], ['health connect', () => syncHealthConnect()], ['best 5 km of recent tests', readRecentTestEfforts], ['source anchors', readSourceAnchors], ['watch workouts', syncWatchWorkouts], ['stable pieces of runs', readZone2Pieces], ['ground of runs', readRunGround], ['time per heart rate', readHrTime]] as const) {
          try {
            await step();
          } catch (err) {
            console.error(`Background planning (${name}) failed`, err);
          }
        }
      };
      let ready = false;
      try {
        await Promise.all([
          runBoot({
            migrate: runBootMigrationsOnce,
            load: loadState,
            onStep: setBootStep,
            onReady: () => {
              ready = true;
            },
            // After the splash, so planning does not slow opening.
            background: () => trackWork(minSplashDuration.then(background)),
          }),
          minSplashDuration,
        ]);
      } catch (err) {
        setBootError(describeStorageError(err));
        setLoading(false);
        return;
      } finally {
        stopBlockedNotice();
      }
      if (!ready) return;
      setBootError(null);
      setLoading(false);
      void requestPersistentStorage();
    })();
  }, [refresh, loadState, runStrengthReviewCheck, runWeeklyPrescriptionBuild, setLoading, setBootStep, setBootError]);
}
