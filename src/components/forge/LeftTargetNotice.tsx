// De melding bij Gelaten doel telt als antwoord (I-429, besluit docs/beslissingen/2026-12-14-gelaten-doel-telt-als-antwoord.md):
// één keer, alleen als er in je logs een set staat die hiermee nu anders telt. Forge leert dan ook van sets waar je het
// doel liet staan, dus je gewichten kunnen iets zakken. Alleen tekst; Begrepen bewaart alleen dat je het las.

import { useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { leftTargetAnswers } from '../../engine/assumedSets';
import { effectiveStrengthData } from '../../engine/exerciseCorrection';
import { resolveStrengthSettings } from '../../engine/strengthSettings';
import type { SessionLog } from '../../models/training';
import { withTimeout } from '../../utils/withTimeout';
import { TextButton } from '../TextButton';
import { Card, Eyebrow } from '../ui';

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
