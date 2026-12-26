import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppData } from '../../state/AppDataContext';
import { Card, PrimaryButton, SecondaryButton, Eyebrow, SheetGrip } from '../core/ui';
import { Portal } from '../core/Portal';
import { useSheetClose } from '../../utils/useSheetClose';
import { formatDateNL, localDateOf } from '../../utils/dates';
import { isEmptyStart, restoreSafetyLines } from '../../engine/planning/freshStart';
import { importDiffLine, skippedLines } from '../../engine/integrations/importPreview';
import { webBackupFileAdapter } from '../../storage/integrations/backupFileAdapter';
import { openBackupText } from '../../storage/integrations/backupOpen';
import { buildImportPreview } from '../../storage/integrations/backupPreview';
import { createImportPlan, createPreImportSnapshot, applyImportPlan, restoreSnapshot } from '../../storage/integrations/backupApply';
import { defaultActionsForMode, defaultPlanPolicyForMode, CATEGORY_SUPPORTED_ACTIONS } from '../../storage/integrations/backupMerge';
import { getConnection } from '../../storage/integrations/externalActivities';
import { getHealthConnectState } from '../../storage/integrations/healthConnect';
import { INTERVALS_ADAPTER_ID } from '../../integrations/intervals/connection';
import { HEALTH_CONNECT_ADAPTER_ID } from '../../integrations/healthConnect';
import { appBackupFolder } from '../../integrations/backupFolder';
import { phoneText } from '../../text/phone';
import { backupErrorText } from '../../storage/integrations/backupMessage';
import {
  ALL_CATEGORIES,
  CATEGORY_LABEL,
  type NormalizedBackupData,
  type ImportMode,
  type CategoryAction,
  type PlanPolicy,
  type BackupDataCategory,
  type ImportPreview,
} from '../../storage/integrations/backupTypes';

type Step =
  | { kind: 'picking' }
  | { kind: 'where' }
  | { kind: 'mode'; backup: NormalizedBackupData }
  | { kind: 'options'; backup: NormalizedBackupData; categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>; planPolicy: PlanPolicy }
  | { kind: 'preview'; backup: NormalizedBackupData; mode: ImportMode; categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>; planPolicy: PlanPolicy; preview: ImportPreview }
  | { kind: 'applying' }
  | { kind: 'done'; snapshotId: string; unlinked: boolean }
  | { kind: 'undoing' }
  | { kind: 'undone' }
  | { kind: 'error'; message: string };

const MODE_LABEL: Record<ImportMode, string> = {
  full_restore: 'Volledig herstellen',
  merge: 'Gegevens samenvoegen',
  custom: 'Zelf kiezen',
};

const MODE_NOTE = (deviceEmpty: boolean): Record<ImportMode, string> => ({
  full_restore: deviceEmpty ? 'Zet planning, doelen en instellingen terug naar de stand van de back-up.' : 'Zet planning, doelen en instellingen terug naar de stand van de back-up. Trainingen worden nooit verwijderd.',
  merge: 'Voegt de back-up toe aan wat je nu al hebt. Bestaande gegevens blijven staan.',
  custom: 'Kies per onderdeel wat er met de back-up gebeurt.',
});

const ACTION_LABEL: Record<CategoryAction, string> = {
  keep_current: 'Huidige behouden',
  merge: 'Samenvoegen',
  replace: 'Vervangen door back-up',
  ignore: 'Negeren',
};

// The sources that bring trainings in by themselves; a file you read in needs no link.
const WATCH_SOURCES = [INTERVALS_ADAPTER_ID, HEALTH_CONNECT_ADAPTER_ID];

/** No source brings trainings in on this phone. Not readable counts as linked, so that nothing asks for nothing. */
async function noSourceLinked(): Promise<boolean> {
  try {
    const [intervals, health] = await Promise.all([getConnection(), getHealthConnectState()]);
    return !intervals && !health.enabled;
  } catch {
    return false;
  }
}

export function ImportWizard({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { refresh, program, plannedSessions, sessionLogs, trainingGoals } = useAppData();
  // Asked once, when the wizard opens: an empty app has nothing that can disappear.
  const [deviceEmpty] = useState(() => isEmptyStart({ programs: program ? 1 : 0, plannedSessions: plannedSessions.length, sessionLogs: sessionLogs.length, trainingGoals: trainingGoals.length }));
  const [inApp] = useState(() => appBackupFolder() !== null);
  const [step, setStep] = useState<Step>({ kind: inApp ? 'where' : 'picking' });
  const { closing, requestClose, sheetRef } = useSheetClose(onClose, 200, () => step.kind !== 'applying' && step.kind !== 'undoing');

  async function pickFile() {
    setStep({ kind: 'picking' });
    try {
      const file = await webBackupFileAdapter.pickBackupFile();
      if (!file) {
        if (inApp) setStep({ kind: 'where' });
        else requestClose();
        return;
      }
      const text = await file.readText();
      const backup = await openBackupText(text);
      setStep({ kind: 'mode', backup });
    } catch (err) {
      setStep({ kind: 'error', message: backupErrorText(err, 'Dit back-upbestand is niet te lezen. Kies een back-up die met deze app is gemaakt.') });
    }
  }

  // The user just asked to import, so in a browser it goes straight to the file picker. In the Android app the picker
  // opens in Downloads and cannot be sent elsewhere from here, so the wizard first says where the app puts its files.
  useEffect(() => {
    if (!inApp) void pickFile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function goToPreview(
    backup: NormalizedBackupData,
    mode: ImportMode,
    categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>,
    planPolicy: PlanPolicy,
  ) {
    const preview = await buildImportPreview(backup, categorySelections, planPolicy);
    setStep({ kind: 'preview', backup, mode, categorySelections, planPolicy, preview });
  }

  function chooseMode(backup: NormalizedBackupData, mode: ImportMode) {
    const planPolicy = defaultPlanPolicyForMode(mode);
    if (mode === 'custom') {
      setStep({ kind: 'options', backup, categorySelections: defaultActionsForMode(mode), planPolicy });
      return;
    }
    void goToPreview(backup, mode, defaultActionsForMode(mode), planPolicy);
  }

  async function confirmImport(
    backup: NormalizedBackupData,
    mode: ImportMode,
    categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>,
    planPolicy: PlanPolicy,
    preview: ImportPreview,
  ) {
    setStep({ kind: 'applying' });
    try {
      const snapshot = await createPreImportSnapshot(categorySelections.app_settings === 'replace' ? backup.settings : undefined);
      const conflicts = preview.diffByCategory.flatMap((d) => d.conflicts);
      const plan = createImportPlan(backup, mode, categorySelections, planPolicy, conflicts, snapshot.id);
      await applyImportPlan(backup, plan);
      await refresh();
      setStep({ kind: 'done', snapshotId: snapshot.id, unlinked: mode !== 'custom' && backup.sessionLogs.some((l) => WATCH_SOURCES.some((id) => l.externalId?.startsWith(`${id}:`))) && await noSourceLinked() });
    } catch (err) {
      setStep({ kind: 'error', message: backupErrorText(err, 'Importeren is mislukt. Er is niets gewijzigd.') });
    }
  }

  async function undoImport(snapshotId: string) {
    setStep({ kind: 'undoing' });
    try {
      await restoreSnapshot(snapshotId);
      await refresh();
      setStep({ kind: 'undone' });
    } catch (err) {
      setStep({ kind: 'error', message: backupErrorText(err, 'Ongedaan maken lukte niet. Probeer het nog eens, of zet een kopie terug onder Instellingen, De app.') });
    }
  }

  return (
    <Portal>
      <div
        className={`fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        onClick={step.kind === 'applying' || step.kind === 'undoing' ? undefined : requestClose}
      >
        <div
          ref={sheetRef}
          className={`relative max-h-[85vh] w-full max-w-md overflow-y-auto ${closing ? 'animate-sheet-out' : 'animate-sheet-in'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <SheetGrip />
          <Card className="rounded-b-none border-b-0 pb-6">
            <Eyebrow>Gegevens importeren</Eyebrow>

            {step.kind === 'where' && (
              <div className="mt-4 flex flex-col gap-4">
                <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{phoneText.backupWhere}</p>
                <PrimaryButton onClick={() => void pickFile()}>{phoneText.backupPick}</PrimaryButton>
              </div>
            )}

            {step.kind === 'picking' && (
              <p className="mt-4 text-sm" style={{ color: 'var(--color-ink-dim)' }}>
                Kies een back-upbestand van ASCEND…
              </p>
            )}

            {step.kind === 'mode' && (
              <div className="mt-4 flex flex-col gap-3">
                <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
                  Back-up van {formatDateNL(localDateOf(step.backup.createdAt))}
                  {step.backup.sourceBackupSchemaVersion === 0 && ' (oudere export)'}
                </p>
                {(['full_restore', 'merge', 'custom'] as ImportMode[]).map((mode) => (
                  <button
                    key={mode}
                    onClick={() => chooseMode(step.backup, mode)}
                    className="rounded-xl border p-3 text-left transition-all active:scale-[0.98]"
                    style={{ borderColor: 'var(--color-card-border)' }}
                  >
                    <p className="text-sm font-semibold" style={{ color: 'var(--color-ink)' }}>{MODE_LABEL[mode]}</p>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--color-ink-dim)' }}>{MODE_NOTE(deviceEmpty)[mode]}</p>
                  </button>
                ))}
              </div>
            )}

            {step.kind === 'options' && (
              <OptionsStep
                categorySelections={step.categorySelections}
                planPolicy={step.planPolicy}
                hasSchedule={step.backup.plannedSessions.length > 0}
                onChange={(categorySelections, planPolicy) => setStep({ ...step, categorySelections, planPolicy })}
                onNext={() => void goToPreview(step.backup, 'custom', step.categorySelections, step.planPolicy)}
                onBack={() => setStep({ kind: 'mode', backup: step.backup })}
              />
            )}

            {step.kind === 'preview' && (
              <PreviewStep
                deviceEmpty={deviceEmpty}
                preview={step.preview}
                onConfirm={() => void confirmImport(step.backup, step.mode, step.categorySelections, step.planPolicy, step.preview)}
                onBack={() =>
                  step.mode === 'custom'
                    ? setStep({ kind: 'options', backup: step.backup, categorySelections: step.categorySelections, planPolicy: step.planPolicy })
                    : setStep({ kind: 'mode', backup: step.backup })
                }
              />
            )}

            {step.kind === 'applying' && (
              <p className="mt-4 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Bezig met importeren…</p>
            )}

            {step.kind === 'done' && (
              <div className="mt-4 flex flex-col gap-4">
                <p className="text-sm" style={{ color: 'var(--color-success-text)' }}>Import gelukt.</p>
                {step.unlinked && (
                  <>
                    <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{phoneText.backupLinks}</p>
                    <SecondaryButton onClick={() => { requestClose(); window.setTimeout(() => navigate('/koppelen/horloge'), 280); }}>{phoneText.backupLinkButton}</SecondaryButton>
                  </>
                )}
                <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
                  Klopt er iets niet? Je kunt de import ongedaan maken. Dat kan later ook via Instellingen, De app.
                </p>
                <div className="flex gap-3">
                  <SecondaryButton onClick={() => void undoImport(step.snapshotId)}>Ongedaan maken</SecondaryButton>
                  <PrimaryButton onClick={requestClose}>Sluiten</PrimaryButton>
                </div>
              </div>
            )}

            {step.kind === 'undoing' && (
              <p className="mt-4 text-sm" style={{ color: 'var(--color-ink-dim)' }}>Bezig met terugzetten…</p>
            )}

            {step.kind === 'undone' && (
              <div className="mt-4 flex flex-col gap-4">
                <p className="text-sm" style={{ color: 'var(--color-ink)' }}>
                  Je gegevens staan weer zoals voor de import. Trainingen die je in de tussentijd hebt gelogd, zijn bewaard.
                </p>
                <PrimaryButton onClick={requestClose}>Sluiten</PrimaryButton>
              </div>
            )}

            {step.kind === 'error' && (
              <div className="mt-4 flex flex-col gap-4">
                <p className="text-sm" style={{ color: 'var(--color-danger-text)' }}>{step.message}</p>
                <PrimaryButton onClick={requestClose}>Sluiten</PrimaryButton>
              </div>
            )}
          </Card>
        </div>
      </div>
    </Portal>
  );
}

function OptionsStep({
  categorySelections,
  planPolicy,
  hasSchedule,
  onChange,
  onNext,
  onBack,
}: {
  categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>;
  planPolicy: PlanPolicy;
  hasSchedule: boolean;
  onChange: (categorySelections: Partial<Record<BackupDataCategory, CategoryAction>>, planPolicy: PlanPolicy) => void;
  onNext: () => void;
  onBack: () => void;
}) {
  const scheduleCategories = ALL_CATEGORIES.filter((c) => c !== 'planned_schedule');
  return (
    <div className="mt-4 flex flex-col gap-3">
      {scheduleCategories.map((category) => (
        <div key={category} className="flex items-center justify-between gap-3">
          <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{CATEGORY_LABEL[category]}</span>
          <select
            value={categorySelections[category] ?? 'keep_current'}
            onChange={(e) => onChange({ ...categorySelections, [category]: e.target.value as CategoryAction }, planPolicy)}
            className="rounded-lg border bg-transparent px-2 py-1.5 text-xs"
            style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
          >
            {CATEGORY_SUPPORTED_ACTIONS[category].map((action) => (
              <option key={action} value={action} style={{ background: 'var(--color-charcoal)' }}>
                {ACTION_LABEL[action]}
              </option>
            ))}
          </select>
        </div>
      ))}

      {hasSchedule && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm" style={{ color: 'var(--color-ink)' }}>{CATEGORY_LABEL.planned_schedule}</span>
          <select
            value={planPolicy}
            onChange={(e) => onChange(categorySelections, e.target.value as PlanPolicy)}
            className="rounded-lg border bg-transparent px-2 py-1.5 text-xs"
            style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}
          >
            <option value="keep_current_plan" style={{ background: 'var(--color-charcoal)' }}>Huidige planning behouden</option>
            <option value="restore_backup_plan" style={{ background: 'var(--color-charcoal)' }}>Planning uit back-up herstellen</option>
          </select>
        </div>
      )}

      <div className="mt-2 flex gap-3">
        <SecondaryButton onClick={onBack}>Terug</SecondaryButton>
        <PrimaryButton onClick={onNext}>Volgende</PrimaryButton>
      </div>
    </div>
  );
}

function PreviewStep({ preview, deviceEmpty, onConfirm, onBack }: { preview: ImportPreview; deviceEmpty: boolean; onConfirm: () => void; onBack: () => void }) {
  const totalConflicts = preview.diffByCategory.reduce((sum, d) => sum + d.conflicts.length, 0);
  const totalRemoved = preview.diffByCategory.reduce((sum, d) => sum + d.toRemove, 0);
  const { logsSinceBackup, skippedInvalid, skippedStreams } = preview.backupMeta;
  const shown = preview.diffByCategory.filter((d) => d.action !== 'keep_current' && d.action !== 'ignore' || d.missingInBackup || d.damaged);
  return (
    <div className="mt-4 flex flex-col gap-3">
      {preview.backupMeta.restoreDateWarning && (
        <p className="rounded-lg border p-2 text-xs" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-warning)' }}>
          {preview.backupMeta.restoreDateWarning}
        </p>
      )}
      {preview.backupMeta.fixedSportNote && (
        <p className="rounded-lg border p-2 text-xs" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>
          {preview.backupMeta.fixedSportNote}
        </p>
      )}
      {preview.backupMeta.skillGoalNote && (
        <p className="rounded-lg border p-2 text-xs" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>
          {preview.backupMeta.skillGoalNote}
        </p>
      )}
      {preview.backupMeta.placesNote && (
        <p className="rounded-lg border p-2 text-xs" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>
          {preview.backupMeta.placesNote}
        </p>
      )}
      {preview.backupMeta.ownSpotsNote && (
        <p className="rounded-lg border p-2 text-xs" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>
          {preview.backupMeta.ownSpotsNote}
        </p>
      )}
      {logsSinceBackup > 0 && (
        <p className="rounded-lg border p-2 text-xs" style={{ borderColor: 'var(--color-card-border)', color: 'var(--color-ink)' }}>
          Je hebt na deze back-up nog {logsSinceBackup} {logsSinceBackup === 1 ? 'training' : 'trainingen'} gelogd. Die blijven bewaard.
        </p>
      )}
      {skippedLines(skippedInvalid, skippedStreams).map((line) => (
        <p key={line} className="rounded-lg border p-2 text-xs" style={{ borderColor: 'var(--color-warning)', color: 'var(--color-warning)' }}>
          {line}
        </p>
      ))}
      <div className="flex flex-col gap-2">
        {shown.map((entry) => (
          <div key={entry.category} className="flex flex-col gap-0.5 text-xs">
            <span className="font-semibold" style={{ color: 'var(--color-ink)' }}>{CATEGORY_LABEL[entry.category]}</span>
            {entry.missingInBackup && !entry.damaged && (
              <span style={{ color: 'var(--color-ink-dim)' }}>Zit niet in deze back-up, blijft zoals het is</span>
            )}
            {entry.action !== 'keep_current' && entry.action !== 'ignore' && (
              <span style={{ color: 'var(--color-ink-dim)' }}>
                {importDiffLine(entry)}
              </span>
            )}
            {entry.damaged && (
              <span style={{ color: 'var(--color-warning)' }}>{phoneText.backupStays[entry.damaged]}</span>
            )}
            {entry.toRemove > 0 && (
              <span style={{ color: 'var(--color-danger-text)' }}>{entry.toRemove} verdwijnen, omdat ze niet in de back-up staan</span>
            )}
            {entry.conflicts.length > 0 && (
              <span style={{ color: 'var(--color-warning)' }}>{entry.conflicts.length} verschillen met wat je nu hebt. Jouw huidige versie blijft staan.</span>
            )}
          </div>
        ))}
        {shown.length === 0 && (
          <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>Er wordt niets geïmporteerd.</p>
        )}
      </div>
      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }}>
        {restoreSafetyLines(deviceEmpty).join(' ')}
      </p>
      {totalRemoved > 0 && (
        <p className="text-xs" style={{ color: 'var(--color-danger-text)' }}>
          Let op: in totaal verdwijnen {totalRemoved} onderdelen die nu op deze telefoon staan.
        </p>
      )}
      {totalConflicts > 0 && (
        <p className="text-xs" style={{ color: 'var(--color-warning)' }}>
          Bij {totalConflicts} {totalConflicts === 1 ? 'onderdeel' : 'onderdelen'} blijft jouw huidige versie staan.
        </p>
      )}
      <div className="mt-2 flex gap-3">
        <SecondaryButton onClick={onBack}>Terug</SecondaryButton>
        <PrimaryButton onClick={onConfirm}>Importeren</PrimaryButton>
      </div>
    </div>
  );
}
