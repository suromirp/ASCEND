import { useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { detectConsecutiveRestDays, buildConsecutiveRestFixProposal } from '../../engine/planning/scheduleAnomalies';
import { formatDateNL, todayISO } from '../../utils/dates';
import { Card, PrimaryButton, SecondaryButton, Eyebrow } from '../core/ui';

/**
 * Recomputed on every visit and never stored: a repaired schedule gives no proposal any more, and "Liever niet"
 * only hides the card until the next visit. `quiet` outlines "Akkoord", for a screen where the mint button belongs
 * to the mission.
 */
export function ScheduleAnomalyCard({ quiet = false }: { quiet?: boolean }) {
  const { plannedSessions, templateById, sessionLogs, goalEngineConfig, applyScheduleAnomalyFix } = useAppData();
  const [dismissed, setDismissed] = useState(false);
  const [applying, setApplying] = useState(false);

  const proposal = useMemo(() => {
    const runs = detectConsecutiveRestDays(plannedSessions, templateById, sessionLogs, todayISO());
    return buildConsecutiveRestFixProposal(runs, plannedSessions, templateById, goalEngineConfig.availability, sessionLogs);
  }, [plannedSessions, templateById, sessionLogs, goalEngineConfig.availability]);

  if (!proposal || dismissed) return null;

  async function handleApply() {
    setApplying(true);
    await applyScheduleAnomalyFix();
    setApplying(false);
  }

  return (
    <Card className="mx-attention flex flex-col gap-2">
      <Eyebrow>Opgevallen in je schema</Eyebrow>
      <p className="text-sm" style={{ color: 'var(--color-ink)' }}>{proposal.issue}.</p>
      <p className="text-xs leading-relaxed" style={{ color: 'var(--color-ink-dim)' }}>
        {proposal.changes[0]?.reason}
      </p>
      <div className="flex flex-col gap-1">
        {proposal.changes.map((c) => (
          <p key={c.plannedSessionId} className="text-xs" style={{ color: 'var(--color-status)' }}>
            {c.fromDate ? formatDateNL(c.fromDate) : ''}{c.fromDate && c.toDate ? ' naar ' : ''}{c.toDate ? formatDateNL(c.toDate) : ''}
          </p>
        ))}
      </div>
      <div className="mt-1 flex gap-3">
        <SecondaryButton onClick={() => setDismissed(true)} disabled={applying}>Liever niet</SecondaryButton>
        {quiet ? (
          <SecondaryButton onClick={() => void handleApply()} disabled={applying}>
            {applying ? 'Bezig…' : 'Akkoord'}
          </SecondaryButton>
        ) : (
          <PrimaryButton onClick={() => void handleApply()} disabled={applying}>
            {applying ? 'Bezig…' : 'Akkoord'}
          </PrimaryButton>
        )}
      </div>
    </Card>
  );
}
