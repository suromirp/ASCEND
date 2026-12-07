// ASCEND: het blad Je niveau (Krachtblok-wizard fase 4, ontwerp 4.5). Het niveau van nu en waar het op rust, drie rijen
// (Beginner, Gevorderd, Ervaren) met een vinkje bij de gekozen, en Annuleren. Een andere keuze schrijft één regel met
// bron zelf (engine/strengthLevel.ts#chooseLevel); er wordt nooit een regel herschreven. Een keuze heeft een
// tijdsgrens en een zichtbare uitkomst. Geopend vanaf stap 1 van de Krachtblok-pagina en uit Instellingen.
import { useMemo, useState } from 'react';
import type { StrengthLevel } from '../../data/goalGrowth';
import { LEVEL_SAVE_FAILED, LEVEL_SAVE_MS, LEVEL_TITLE, levelSheetView } from '../../engine/levelSheet';
import { chooseLevel } from '../../engine/strengthLevel';
import { useAppData } from '../../state/AppDataContext';
import { todayISO } from '../../utils/dates';
import { withTimeout } from '../../utils/withTimeout';
import { TextButton } from '../TextButton';
import { ChoiceList, Sheet } from '../settings/Sheet';

export function LevelSheet({ onClose }: { onClose: () => void }) {
  const { settings, sessionLogs, updateSettings } = useAppData();
  const today = todayISO();
  const view = useMemo(() => levelSheetView({ settings: settings.strengthModel, logs: sessionLogs, today }), [settings.strengthModel, sessionLogs, today]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function pick(level: StrengthLevel, close: () => void) {
    if (busy) return;
    if (level === view.level) { close(); return; }
    setBusy(true);
    setFailed(false);
    try {
      await withTimeout(updateSettings({ strengthModel: chooseLevel(settings.strengthModel, level, todayISO(), 'zelf') }), LEVEL_SAVE_MS);
      close();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet eyebrow="Kracht" title={LEVEL_TITLE} line={view.reason} onClose={onClose}>
      {(close) => (
        <>
          <ChoiceList<StrengthLevel>
            label="Je ervaring met krachttraining"
            options={view.rows.map((r) => ({ value: r.level, label: r.label, note: r.note }))}
            value={view.level}
            onPick={(level) => void pick(level, close)}
          />
          <p className="st-hint">{view.line} {view.when}</p>
          {busy && <p className="st-hint" role="status">Even opslaan…</p>}
          {failed && <p className="st-hint warn" role="alert">{LEVEL_SAVE_FAILED}</p>}
          <div className="mt-1 flex justify-center">
            <TextButton tone="dim" disabled={busy} onClick={close}>Annuleren</TextButton>
          </div>
        </>
      )}
    </Sheet>
  );
}
