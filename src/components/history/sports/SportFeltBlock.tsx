// How heavy a counted sport felt, in the log sheet. Without an answer it says what ASCEND assumed. A choice only sets
// the effort on the log, the same way as "Hoe ging het?" after a training from the watch.

import { useState } from 'react';
import type { SessionLog } from '../../../models/training';
import { useAppData } from '../../../state/AppDataContext';
import { anySportDefinition } from '../../../data/sports';
import { canCorrectValues } from '../../../engine/history/valueCorrection';
import { sportOfLog } from '../../../engine/history/sportOfLog';
import { FELT_LABEL, FELT_RPE, feltWordOf, mayAskFelt, sessionLoad, type FeltWord } from '../../../engine/planning/sessionLoad';
import { resolveSportCounting, sportCounts } from '../../../engine/history/sportRole';
import { logValuesText } from '../../../text/logValues';
import { FeltChoice } from './FeltChoice';

export function SportFeltBlock({ log }: { log: SessionLog }) {
  const { settings, setLogFeedback } = useAppData();
  const [saving, setSaving] = useState(false);
  // Also for an older log that only names its sport in the templateId.
  const countedSport = sportOfLog(log).countedSport;
  if (!countedSport) return null;
  const def = anySportDefinition(countedSport);
  if (!sportCounts(settings, countedSport)) {
    return <p className="mt-3 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{`Telt niet mee: je koos Negeren voor ${def.label.toLowerCase()}.`}</p>;
  }
  const load = sessionLoad(log, def.typicalIntensity);
  // Your own answer is fixed: only shown, never overwritten.
  if (!mayAskFelt(log)) {
    return <p className="mt-3 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{`Hoe zwaar voelde het: ${FELT_LABEL[feltWordOf(log.rpe!)].toLowerCase()}.`}</p>;
  }
  const assumed = FELT_LABEL[feltWordOf(load.rpe - 1)].toLowerCase();
  // With the question off it only shows what ASCEND assumed.
  if (!resolveSportCounting(settings.sportCounting).askFelt) {
    return <p className="mt-3 text-sm" style={{ color: 'var(--color-ink-dim)' }}>{`Aangenomen: ${assumed}.`}</p>;
  }
  async function pick(word: FeltWord) {
    if (saving || !mayAskFelt(log)) return;
    setSaving(true);
    try {
      await setLogFeedback(log.id, { rpe: FELT_RPE[word], onlyIfOpen: true });
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="mt-4">
      <FeltChoice
        value={undefined}
        onPick={(w) => void pick(w)}
        note={logValuesText.assumed(assumed, !canCorrectValues(log))}
      />
    </div>
  );
}
