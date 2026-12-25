import { useMemo, useState } from 'react';
import { influenceMoveLine, influenceMoveSummary, morningNumber } from '../../../engine/planning/influenceProposal';
import { excludedMornings } from '../../../engine/planning/influence';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import { ProposalSheet } from '../ProposalSheet';
import { Card, SecondaryButton } from '../../core/ui';
import { useRecoveryMetrics } from '../../../state/useRecoveryMetrics';

/**
 * Offers to move a test after an evening with many drinks, or with weed on the day itself. The button is outlined
 * because the mint one belongs to the mission card.
 */

export function InfluenceMoveCard() {
  const { influenceMove, settings, templates } = useAppData();
  const metrics = useRecoveryMetrics();
  const [open, setOpen] = useState(false);
  const today = todayISO();
  const morning = useMemo(() => morningNumber(today, metrics, excludedMornings(settings.influences)), [today, metrics, settings.influences]);
  if (!influenceMove) return null;
  const { advice, cause, targetDate } = influenceMove;
  const summary = influenceMoveSummary(cause, morning, targetDate);
  return (
    <>
      <Card className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>
          {influenceMoveLine(cause, templates.find((t) => t.id === cause.session.templateId)?.name)}
        </p>
        <SecondaryButton className="w-full" onClick={() => setOpen(true)}>Voorstel bekijken</SecondaryButton>
      </Card>
      {open && (
        <ProposalSheet
          advice={advice}
          eyebrow="Voorstel"
          summary={summary}
          notes={['Je tempo\'s blijven zoals ze zijn tot de test.']}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
