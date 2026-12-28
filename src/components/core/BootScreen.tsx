// The screen while the app opens. It never stays black: the stages are in engine/core/bootWatch.ts, and once stuck a
// short read checks whether the storage answers at all.

import { useEffect, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { backupFailedLines, bootStepLine, bootStuckLines, bootWatchStage, type StorageProbe } from '../../engine/core/bootWatch';
import { BACKUP_BUSY_TEXT, backupOutcomeText } from '../../engine/integrations/manualBackup';
import { probeStorage } from '../../storage/core/storageProbe';
import { playOpeningSound } from '../../utils/openingSound';
import { AscendSplashLogo } from './AscendSplashLogo';
import { PrimaryButton, SecondaryButton } from './ui';

export function BootScreen({ splash }: { splash: boolean }) {
  const { bootStep, bootMigration, exportData } = useAppData();
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [backup, setBackup] = useState<'idle' | 'busy' | 'done' | 'failed'>('idle');
  const [backupText, setBackupText] = useState<string | null>(null);
  const [backupProbe, setBackupProbe] = useState<StorageProbe | null>(null);
  const [probe, setProbe] = useState<StorageProbe | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (splash) void playOpeningSound();
  }, [splash]);
  const stage = bootWatchStage(now - started);

  // Asked again every 15 s once stuck, so that the screen follows when the other ASCEND lets go of the storage.
  const stuck = stage === 'stuck';
  useEffect(() => {
    if (!stuck) return;
    let alive = true;
    const ask = () => void probeStorage().then((result) => alive && setProbe(result));
    ask();
    const timer = setInterval(ask, 15_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [stuck]);

  // On later openings of the day an empty frame for the first second, the time IndexedDB usually needs; then the
  // small logo.
  if (!splash && now - started < 1_000) return <div className="flex-1" style={{ background: 'var(--color-bg)' }} />;

  async function makeBackup() {
    setBackup('busy');
    setBackupText(null);
    setBackupProbe(null);
    // The short test comes first: when the storage does not answer a backup cannot be made either, and the user hears
    // that within seconds.
    const before = await probeStorage();
    if (before === 'silent') {
      setProbe('silent');
      setBackupProbe('silent');
      setBackup('failed');
      return;
    }
    try {
      // Has a time limit of its own (storage/integrations/manualBackup.ts#runManualBackup).
      const result = await exportData();
      if (result.status === 'failed') setBackupProbe(await probeStorage());
      const text = backupOutcomeText(result);
      setBackupText(text && result.status === 'downloaded' ? `${text} Bewaar het bestand op een veilige plek.` : text);
      setBackup(result.status === 'failed' ? 'failed' : result.status === 'cancelled' || result.status === 'ready' ? 'idle' : 'done');
    } catch {
      setBackupProbe(await probeStorage());
      setBackup('failed');
    }
  }

  const stuckLines = bootStuckLines(bootStep, bootMigration, probe);
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-10 text-center">
      <AscendSplashLogo size={stage === 'stuck' || !splash ? 120 : 200} />
      <p className="text-xs" style={{ color: 'var(--color-ink-dim)' }} role="status">
        {stage === 'quiet' ? 'De klim wordt voorbereid…' : bootStepLine(bootStep)}
      </p>
      {stage === 'stuck' && (
        <div className="mt-2 flex w-full max-w-xs flex-col gap-2">
          {stuckLines.map((line) => (
            <p key={line} className="text-sm leading-snug" style={{ color: 'var(--color-ink)' }}>
              {line}
            </p>
          ))}
          <PrimaryButton onClick={() => window.location.reload()}>Opnieuw proberen</PrimaryButton>
          <SecondaryButton onClick={() => void makeBackup()} disabled={backup === 'busy'}>
            {backup === 'busy' ? 'Back-up wordt gemaakt…' : 'Back-up maken'}
          </SecondaryButton>
          {backup === 'idle' && backupText && <p className="text-xs" role="status" style={{ color: 'var(--color-ink)' }}>{backupText}</p>}
          {backup === 'busy' && <p className="text-xs" role="status" style={{ color: 'var(--color-ink-dim)' }}>{BACKUP_BUSY_TEXT}</p>}
          {backup === 'done' && <p className="text-xs" role="status" style={{ color: 'var(--color-success-text)' }}>{backupText ?? 'De back-up is gemaakt.'}</p>}
          {backup === 'failed' && (
            <div role="status" className="flex flex-col gap-1">
              {(backupText && backupProbe !== 'silent' ? [backupText] : backupFailedLines(backupProbe, probe === 'silent')).map((line) => (
                <p key={line} className="text-xs" style={{ color: 'var(--color-warning)' }}>
                  {line}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
