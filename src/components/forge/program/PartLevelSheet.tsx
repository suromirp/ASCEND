// The second sheet of your level, for one part. It says what the level rests on: the number of trainings from the
// same function as the engine, the last milestone and the next step.
import { useMemo } from 'react';
import type { StrengthLevel } from '../../../data/goalGrowth';
import type { StrengthPart } from '../../../data/strengthMilestones';
import { PART_FAILED, PART_SHEET_WHEN, partSheetView } from '../../../engine/forge/program/levelParts';
import { LEVEL_SAVE_FAILED, LEVEL_SAVE_SLOW } from '../../../engine/forge/program/levelSheet';
import { milestoneInputFrom } from '../../../engine/forge/program/milestonesSheet';
import { chooseLevel } from '../../../engine/forge/program/strengthLevel';
import { useAppData } from '../../../state/AppDataContext';
import { todayISO } from '../../../utils/dates';
import { TextButton } from '../../core/TextButton';
import { SecondaryButton } from '../../core/ui';
import { ChoiceList, Sheet } from '../../settings/Sheet';
import { useLevelWrite } from './useLevelWrite';
import { useStrengthMilestones } from './useStrengthMilestones';

const INK = { color: 'var(--color-ink)' };

export function PartLevelSheet({ part, onClose, above = false }: { part: StrengthPart; onClose: () => void; above?: boolean }) {
  const { settings, sessionLogs, strengthProgramStrategies } = useAppData();
  const { state, retry } = useStrengthMilestones();
  const { busy, problem, write } = useLevelWrite();
  const today = todayISO();
  const view = useMemo(() => {
    const input = milestoneInputFrom({ logs: sessionLogs, settings, strategies: strengthProgramStrategies, today });
    return partSheetView({ part, settings: settings.strengthModel, logs: sessionLogs, rows: state.phase === 'ready' ? state.rows : undefined, weights: input.weights, figure: input.figure, today });
  }, [part, settings, sessionLogs, strengthProgramStrategies, state, today]);

  // Read fresh and only one line added, with this part.
  function pick(level: StrengthLevel, close: () => void) {
    if (busy) return;
    void write((model) => chooseLevel(model, level, todayISO(), 'zelf', part), close);
  }

  return (
    <Sheet eyebrow={view.eyebrow} title={view.title} onClose={onClose} above={above}>
      {(close) => (
        <>
          <div className="mb-3 flex flex-col gap-1.5">
            {view.facts.map((f) => <p key={f} className="text-sm leading-snug" style={INK}>{f}</p>)}
            {!view.empty && state.phase === 'loading' && (
              <div className="flex flex-col gap-2" aria-busy="true" aria-label="Je mijlpalen laden">
                {[0, 1].map((i) => <div key={i} className="h-5 rounded-lg" style={{ background: 'var(--color-track)' }} />)}
              </div>
            )}
            {!view.empty && state.phase === 'failed' && (
              <div className="flex flex-col items-start gap-2">
                <p className="text-sm leading-snug" role="alert" style={INK}>{PART_FAILED}</p>
                <SecondaryButton onClick={retry}>Opnieuw proberen</SecondaryButton>
              </div>
            )}
          </div>
          <ChoiceList<StrengthLevel>
            label={`Je niveau, ${view.title.toLowerCase()}`}
            options={view.rows.map((r) => ({ value: r.level, label: r.label, note: r.note }))}
            value={view.level}
            onPick={(level) => pick(level, close)}
          />
          <p className="st-hint">{PART_SHEET_WHEN}</p>
          {busy && <p className="st-hint" role="status">Even opslaan…</p>}
          {problem === 'failed' && <p className="st-hint warn" role="alert">{LEVEL_SAVE_FAILED}</p>}
          {problem === 'slow' && <p className="st-hint" role="status">{LEVEL_SAVE_SLOW}</p>}
          <div className="mt-1 flex justify-center">
            <TextButton tone="dim" disabled={busy} onClick={close}>Annuleren</TextButton>
          </div>
        </>
      )}
    </Sheet>
  );
}
