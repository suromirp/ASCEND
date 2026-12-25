// Opening may never end in a black screen: first the screen says what it is doing, then it offers a way out and names
// the step that does not finish, so that the user can pass it on.

export type BootStep = 'migraties' | 'gegevens' | 'planning';

export type BootWatchStage = 'quiet' | 'slow' | 'stuck';

// "Toch openen" on the screen for a boot lock that stays taken: the next load takes the lock over (Web Locks steal)
// instead of waiting for it.
export const BOOT_STEAL_FLAG = 'ascend-steal-boot-lock';
export const BOOT_LOCK_BUSY_TEXT = 'Een ander ASCEND-venster houdt het opstarten vast, waarschijnlijk een tabblad in Chrome dat Android heeft gepauzeerd. Sluit ASCEND-tabbladen in Chrome, of tik op Toch openen: dan neemt deze app het over. Je gegevens blijven staan.';

// The flag is read and cleared in one go, so "Toch openen" counts for exactly one load. A flag that cannot be cleared
// is not used: every reload would steal again.
export type BootLockChoice = 'wait' | 'steal';
export function bootLockChoice(storage: { getItem: (key: string) => string | null; removeItem: (key: string) => void } | null | undefined): BootLockChoice {
  if (!storage) return 'wait';
  try {
    if (storage.getItem(BOOT_STEAL_FLAG) !== '1') return 'wait';
    storage.removeItem(BOOT_STEAL_FLAG);
    return 'steal';
  } catch {
    return 'wait';
  }
}

const BOOT_SLOW_MS = 6_000;
const BOOT_STUCK_MS = 20_000;

export function bootWatchStage(elapsedMs: number): BootWatchStage {
  if (elapsedMs >= BOOT_STUCK_MS) return 'stuck';
  if (elapsedMs >= BOOT_SLOW_MS) return 'slow';
  return 'quiet';
}

export function bootStepLine(step: BootStep): string {
  if (step === 'migraties') return 'Je gegevens worden klaargezet voor deze versie…';
  if (step === 'gegevens') return 'Je gegevens worden gelezen…';
  return 'Je planning wordt bijgewerkt…';
}

// For the migrations also the part that runs, so that "migraties" alone never has to be guessed at.
export function bootStepName(step: BootStep, migration?: string | null): string {
  if (step === 'migraties') {
    if (migration === BOOT_MIGRATIONS_KEY) return 'migraties, de eerste leesactie (welke onderdelen al klaar zijn)';
    const index = BOOT_MIGRATIONS.findIndex((m) => m.id === migration);
    if (index < 0) return 'migraties';
    return `migraties, onderdeel ${BOOT_MIGRATIONS[index].id} (${index + 1} van ${BOOT_MIGRATIONS.length})`;
  }
  if (step === 'gegevens') return 'gegevens lezen';
  return 'planning';
}

// The steps of storage/core/bootMigrations.ts, in the order in which they run. `essential`: the app cannot open
// correctly without it, so it has no time limit. The others are repairs: one that takes longer than
// `BOOT_STEP_LIMIT_MS` finishes on its own while opening goes on. `version`: raise it when the step itself changes,
// so that it runs again on every device, also within the same app version.

export interface BootMigration {
  id: string;
  essential: boolean;
  version: number;
}

export const BOOT_MIGRATIONS: readonly BootMigration[] = [
  { id: 'seedIfEmpty', essential: true, version: 1 },
  { id: 'migrateToGoalEngine', essential: true, version: 1 },
  { id: 'migrateGoalRouteProfiles', essential: true, version: 1 },
  { id: 'syncGr5MilestoneDefinitions', essential: false, version: 1 },
  { id: 'migrateStrengthProgramDefault', essential: false, version: 1 },
  { id: 'syncTemplateAndScheduleDefinitions', essential: true, version: 1 },
  { id: 'ensureDefaultTemplates', essential: true, version: 1 },
  { id: 'restorePatternSessionsRemovedByPrescription', essential: false, version: 1 },
  { id: 'normalizePlannedSessionWeeks', essential: false, version: 1 },
  { id: 'mergeDuplicateWeeklyPrescriptionLines', essential: false, version: 1 },
  // Old moves by the system count as the system's again.
  { id: 'releaseSystemMoves', essential: false, version: 1 },
  // Fills in the kind, details and importance of goals; the planning does not change.
  { id: 'migrateGoalKinds', essential: false, version: 1 },
  // Sums up old proposals that were decided; the planning does not change.
  { id: 'tidyOldProposals', essential: false, version: 1 },
  // One morning per day: a morning without a source goes away when there is an imported one for that day.
  { id: 'tidyDoubleMornings', essential: false, version: 1 },
  // Only the name and description of the strength block templates the app made.
  { id: 'restoreKrachtblokGymNames', essential: false, version: 1 },
];

// Steps that no longer run, but can still be in the memory of a device. Such a key in `done` does nothing, because
// `migrationsToRun` looks only at `BOOT_MIGRATIONS`. This one gave the strength block templates Dutch names, and
// `restoreStrengthBlockGymNames` puts the names back whether it ran or not.
export const RETIRED_BOOT_MIGRATIONS: readonly string[] = ['renameKrachtblokTemplates@1'];

export const BOOT_STEP_LIMIT_MS = 8_000;

// Stored in meta: which steps already ran for this app version. They stay skipped, without reading or writing, until
// the app version changes or a backup is put back (which clears it).
export const BOOT_MIGRATIONS_KEY = 'bootMigrations';
export interface BootMigrationRecord {
  build: string;
  done: string[];
}

function stepKey(step: BootMigration): string {
  return `${step.id}@${step.version}`;
}

// The steps that still have to run at this opening, in order.
export function migrationsToRun(record: BootMigrationRecord | undefined | null, build: string, steps: readonly BootMigration[] = BOOT_MIGRATIONS): BootMigration[] {
  const done = record && record.build === build && Array.isArray(record.done) ? new Set(record.done) : new Set<string>();
  return steps.filter((s) => !done.has(stepKey(s)));
}

export function recordAfter(record: BootMigrationRecord | undefined | null, build: string, step: BootMigration): BootMigrationRecord {
  const done = record && record.build === build && Array.isArray(record.done) ? record.done : [];
  const key = stepKey(step);
  return { build, done: done.includes(key) ? done : [...done, key] };
}

// One read in the storage with a time limit, for when opening hangs.
export type StorageProbe = 'answers' | 'silent';
export const STORAGE_PROBE_MS = 3_000;

// When the storage does not answer, nothing in this window can help: the user has to stop the other ASCEND.
export function bootStuckLines(step: BootStep, migration: string | null | undefined, probe: StorageProbe | null): string[] {
  const where = `Het openen blijft hangen bij de stap: ${bootStepName(step, migration)}.`;
  if (probe === 'silent') return [`Dit duurt te lang. ${where}`, ...storageSilentAdvice()];
  if (probe === 'answers') return [`Dit duurt te lang. ${where} De opslag antwoordt wel; tik op Opnieuw proberen, en geef de naam van de stap door als het blijft gebeuren.`];
  return [`Dit duurt te lang. ${where} Even kijken of de opslag nog antwoordt…`];
}

// Also used by the backup button.
export function storageSilentAdvice(): string[] {
  return [
    'De opslag antwoordt niet. Waarschijnlijk staat er nog een ander venster open, of is iets vastgelopen.',
    'Sluit alle ASCEND-tabbladen in Chrome en kies in je telefooninstellingen Apps, Chrome, Geforceerd stoppen. Open ASCEND daarna opnieuw. Je gegevens blijven staan.',
  ];
}

// `adviceShown`: the screen already explains that the storage does not answer.
export function backupFailedLines(probe: StorageProbe | null, adviceShown = false): string[] {
  if (probe === 'silent' && adviceShown) return ['De back-up lukt nu niet, om dezelfde reden: de opslag antwoordt niet.'];
  if (probe === 'silent') return ['De back-up lukt nu niet.', ...storageSilentAdvice()];
  return ['De back-up lukte niet. Tik eerst op Opnieuw proberen en maak daarna opnieuw een back-up.'];
}

// The order matters: first the data, then the app, and only then, in the background, the planning run. A run that
// does not finish can therefore not keep the screen black.
export async function runBoot(deps: {
  migrate: () => Promise<void>;
  load: () => Promise<void>;
  onStep: (step: BootStep) => void;
  onReady: () => void;
  background: () => Promise<void>;
}): Promise<void> {
  deps.onStep('migraties');
  await deps.migrate();
  deps.onStep('gegevens');
  await deps.load();
  deps.onStep('planning');
  deps.onReady();
  void deps.background().catch((err) => console.error('Planning op de achtergrond mislukt', err));
}
