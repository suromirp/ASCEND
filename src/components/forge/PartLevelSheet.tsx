// ASCEND: het tweede blad van je niveau, per onderdeel (Krachtblok-wizard fase 4b, ontwerp 4.8; E4b.3, E4b.4, E4b.8). Titel
// Bovenlichaam of Benen en bil; wat het niveau draagt (het aantal trainingen van dat onderdeel uit dezelfde functie als
// de motor, de laatst gehaalde mijlpaal en de volgende stap), drie rijen met een vinkje, en Annuleren. Een keuze schrijft
// één regel met dat onderdeel en bron zelf, vers gelezen, met een tijdsgrens en een zichtbare uitkomst. Het blad rekent
// niets zelf (engine/levelParts.ts). Laden toont twee grijze rijen; een fout zegt het en biedt Opnieuw proberen.
import { useMemo } from 'react';
import type { StrengthLevel } from '../../data/goalGrowth';
import type { StrengthPart } from '../../data/strengthMilestones';
import { PART_FAILED, PART_SHEET_WHEN, partSheetView } from '../../engine/levelParts';
import { LEVEL_SAVE_FAILED, LEVEL_SAVE_SLOW } from '../../engine/levelSheet';
import { milestoneInputFrom } from '../../engine/milestonesSheet';
import { chooseLevel } from '../../engine/strengthLevel';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { TextButton } from '../TextButton';
import { SecondaryButton } from '../ui';
import { ChoiceList, Sheet } from '../settings/Sheet';
import { useLevelWrite } from './useLevelWrite';
import { useStrengthMilestones } from './useStrengthMilestones';

const INK = { color: 'var(--color-ink)' };

export function PartLevelSheet({ part, onClose }: { part: StrengthPart; onClose: () => void }) {
  const { settings, sessionLogs, strengthProgramStrategies } = useAppData();
  const { state, retry } = useStrengthMilestones();
  const { busy, problem, write } = useLevelWrite();
  const today = todayISO();
  const view = useMemo(() => {
    const input = milestoneInputFrom({ logs: sessionLogs, settings, strategies: strengthProgramStrategies, today });
    return partSheetView({ part, settings: settings.strengthModel, logs: sessionLogs, rows: state.phase === 'ready' ? state.rows : undefined, weights: input.weights, figure: input.figure, today });
  }, [part, settings, sessionLogs, strengthProgramStrategies, state, today]);

  // Vers gelezen en alleen een regel erbij met dit onderdeel (storage/strengthLevelWrite.ts).
  function pick(level: StrengthLevel, close: () => void) {
    if (busy) return;
    void write((model) => chooseLevel(model, level, todayISO(), 'zelf', part), close);
  }

  return (
    <Sheet eyebrow={view.eyebrow} title={view.title} onClose={onClose}>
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
