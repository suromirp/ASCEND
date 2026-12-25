// The short test on the log sheet of an easy run. Text only: zones do not change. Reads the stored series;
// until read, or when not read in time, nothing shows.

import { useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { strapExpected } from '../../engine/body/thresholdEstimate';
import { recordStrapWorn } from '../../engine/body/zoneUpdate';
import { withTimeout } from '../../utils/withTimeout';
import { Eyebrow } from '../core/ui';
import { TextButton } from '../core/TextButton';
import { useShortTestView } from './useShortTestView';

const SAVE_LIMIT_MS = 10_000;

export function ShortTestCard({ logId }: { logId: string }) {
  const { sessionLogs, settings, updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const view = useShortTestView(logId);
  if (!view) return null;
  const dim = { color: 'var(--color-ink-dim)' };
  const ink = { color: 'var(--color-ink)' };
  const askStrap = view.askStrap && strapExpected(sessionLogs, logId);

  async function strapWorn() {
    setBusy(true);
    setProblem(null);
    try {
      await withTimeout(updateSettings({ strapWorn: recordStrapWorn(settings.strapWorn, logId) }), SAVE_LIMIT_MS);
    } catch {
      setProblem('Bewaren lukte niet. Er is niets veranderd.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--color-card-border)' }} role="group" aria-label="Korte test" data-row="korte-test-log">
      <Eyebrow tone="var(--color-ink-dim)">Korte test</Eyebrow>
      {(view.word ?? view.count) && (
        <p className="mt-1 flex items-center gap-2 text-sm font-semibold" style={ink}>
          {view.word === 'Let op' && <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: 'var(--color-warning)' }} />}
          {view.word ?? view.count}
        </p>
      )}
      <p className="mt-1 text-xs leading-relaxed" style={view.word ? ink : dim}>{view.line}</p>
      <ul className="mt-2 flex flex-col gap-1">
        {view.facts.map((f) => <li key={f} className="text-xs leading-relaxed tabular-nums" style={dim}>{f}</li>)}
      </ul>
      {askStrap && <TextButton tone="dim" size="xs" disabled={busy} onClick={() => void strapWorn()}>Ik had hem wel om</TextButton>}
      {problem && <p className="text-xs" role="status" style={{ color: 'var(--color-warning)' }}>{problem}</p>}
    </div>
  );
}
