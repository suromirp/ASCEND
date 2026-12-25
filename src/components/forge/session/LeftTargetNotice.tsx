// Told once, and only when a set in your logs now counts differently: Forge also learns from sets where you left the
// aim as it was, so your weights can drop a little. Only text; "Begrepen" only stores that you read it.

import { useMemo, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { leftTargetAnswers } from '../../../engine/forge/session/assumedSets';
import { effectiveStrengthData } from '../../../engine/forge/exercises/exerciseCorrection';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import type { SessionLog } from '../../../models/training';
import { withTimeout } from '../../../utils/withTimeout';
import { TextButton } from '../../core/TextButton';
import { Card, Eyebrow } from '../../core/ui';

const LIMIT_MS = 10_000;

export function LeftTargetNotice({ logs }: { logs: SessionLog[] }) {
  const { settings, updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const s = resolveStrengthSettings(settings.strengthModel);
  const any = useMemo(() => logs.some((l) => (effectiveStrengthData(l) ?? []).some((e) => e.sets.some(leftTargetAnswers))), [logs]);
  if (!s.enabled || !s.leftCounts || settings.strengthModel?.leftNoticeSeen || !any) return null;
  const seen = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await withTimeout(updateSettings({ strengthModel: { ...settings.strengthModel, leftNoticeSeen: true } }), LIMIT_MS);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card className="flex flex-col gap-2" data-testid="forge-gelaten-doel-melding">
      <Eyebrow>Het bolletje</Eyebrow>
      <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>Forge leert nu ook van sets waar je het doel liet staan. Je gewichten kunnen iets zakken.</p>
      {failed && <p className="text-sm leading-snug" role="alert" style={{ color: 'var(--color-warning)' }}>Bewaren lukte niet. Probeer het opnieuw.</p>}
      <div className="flex items-center gap-3">
        <TextButton tone="ink" disabled={busy} onClick={() => void seen()}>Begrepen</TextButton>
      </div>
    </Card>
  );
}
