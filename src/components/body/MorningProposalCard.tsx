// Shows when two of the three watch numbers are off on a day with a hard run, a test or a heavy leg day. The filled
// mint button stays on the mission card, so this one is outlined. An error in the calculation keeps the card silent.

import { useMemo, useState } from 'react';
import { useAppData } from '../../state/AppDataContext';
import { MORNING_LIGHTER_NOTE, morningProposal, morningProposalCause, morningProposalLine } from '../../engine/body/morningProposal';
import { signalOn } from '../../engine/settings/signalSettings';
import { todayISO } from '../../utils/dates';
import { ProposalSheet } from '../planning/ProposalSheet';
import { Card, SecondaryButton } from '../core/ui';
import { useTodayWatch } from '../integrations/useWellness';
import { useLegEase } from './useLegEase';
import { resolveLegEase } from '../../engine/settings/legEaseSettings';
import { effectiveTimeBudget } from '../../engine/week/timeBudget';

export function MorningProposalCard() {
  const { sessionLogs, plannedSessions, templates, program, settings, injuryNotes, goalEngineConfig, answeredAdviceIds, advice, influenceMove } = useAppData();
  // The leg card and the test proposal after "Wat speelde er" already speak for their training: then this card is
  // silent.
  const legCardId = useLegEase().state?.target.session.id;
  const influenceId = influenceMove?.cause.session.id;
  const today = todayISO();
  const { rule } = useTodayWatch(today);
  const [open, setOpen] = useState(false);
  const legEase = resolveLegEase(settings);
  const enabled = signalOn(settings, 'morningProposal') && signalOn(settings, 'morningRule');
  const found = useMemo(() => {
    try {
      const cause = morningProposalCause({
        today, rule, plannedSessions, templates, logs: sessionLogs, checkIns: settings.morningCheckIns, illnessEpisodes: settings.illnessEpisodes, enabled,
      });
      if (!cause) return undefined;
      const proposal = morningProposal({
        logs: sessionLogs, plannedSessions, templates, injuries: injuryNotes, program,
        dailyTimeBudget: effectiveTimeBudget(goalEngineConfig.availability, settings.restDay),
        sameDayPairingPreference: goalEngineConfig.strategy.sameDayPairingPreference,
        enabledSports: settings.enabledSports, respondedIds: answeredAdviceIds, asOf: today, illnessEpisodes: settings.illnessEpisodes,
        legEase, checkIns: settings.morningCheckIns,
      }, cause, new Set(advice.map((a) => a.id)));
      return proposal ? { cause, proposal } : undefined;
    } catch (err) {
      console.error('Voorstel bij een slechte ochtend: berekening mislukt:', err);
      return undefined;
    }
  }, [today, rule, plannedSessions, templates, sessionLogs, settings.morningCheckIns, settings.illnessEpisodes, settings.enabledSports, legEase, enabled, injuryNotes, program, goalEngineConfig, settings.restDay, answeredAdviceIds, advice]);
  if (!found || found.cause.session.id === legCardId || found.cause.session.id === influenceId) return null;
  return (
    <>
      <Card className="flex flex-col gap-3">
        <p className="text-sm leading-relaxed" style={{ color: 'var(--color-ink)' }}>{morningProposalLine(found.cause)}</p>
        <SecondaryButton className="w-full" onClick={() => setOpen(true)}>Voorstel bekijken</SecondaryButton>
      </Card>
      {open && (
        <ProposalSheet
          advice={found.proposal}
          eyebrow="Voorstel"
          summary={found.proposal.effect}
          notes={[MORNING_LIGHTER_NOTE]}
          notesTitle="Of lichter"
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
