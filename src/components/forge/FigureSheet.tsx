// ASCEND: het kleine blad waar je man of vrouw kiest voor je tilmijlpalen (Krachtblok-wizard fase 4, ontwerp 4.4 en
// E4.5a). Het vult de bestaande instelling Figuur en geen ander veld; het figuur op Lichaam verandert dus mee, en het
// blad zegt dat. Een keuze heeft een tijdsgrens en een zichtbare uitkomst; Niet nu schrijft niets.
import { useState } from 'react';
import { FIGURE_SAVE_FAILED, FIGURE_SHEET_LINE } from '../../engine/milestonesSheet';
import { useAppData } from '../../state/AppDataContext';
import { withTimeout } from '../../utils/withTimeout';
import { TextButton } from '../TextButton';
import { ChoiceList, Sheet } from '../settings/Sheet';
import type { Figure } from '../../engine/figureSettings';

const SAVE_MS = 8000;

export function FigureSheet({ onClose }: { onClose: () => void }) {
  const { updateSettings } = useAppData();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function pick(figure: Figure, close: () => void) {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await withTimeout(updateSettings({ figure }), SAVE_MS);
      close();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet eyebrow="Kracht" title="Ben je een man of een vrouw?" line={FIGURE_SHEET_LINE} onClose={onClose}>
      {(close) => (
        <>
          <ChoiceList<Figure>
            label="Man of vrouw"
            options={[{ value: 'man', label: 'Man' }, { value: 'vrouw', label: 'Vrouw' }]}
            value={undefined}
            onPick={(figure) => void pick(figure, close)}
          />
          {busy && <p className="st-hint" role="status">Even opslaan…</p>}
          {failed && <p className="st-hint warn" role="alert">{FIGURE_SAVE_FAILED}</p>}
          <div className="mt-1 flex justify-center">
            <TextButton tone="dim" disabled={busy} onClick={close}>Niet nu</TextButton>
          </div>
        </>
      )}
    </Sheet>
  );
}
