// ASCEND: de instelling Niveau bijhouden (Krachtblok-wizard fase 4b): Eén niveau (het advies) of Per onderdeel. Schrijft
// alleen de stand (engine/levelParts.ts#withLevelMode) via useLevelWrite: vers gelezen, met een tijdsgrens en een
// zichtbare uitkomst. Het blad blijft open; het vinkje verhuist als het gelukt is.
import { CHOICES } from '../../data/settingsChoices';
import { withLevelMode } from '../../engine/levelParts';
import { LEVEL_SAVE_FAILED, LEVEL_SAVE_SLOW } from '../../engine/levelSheet';
import { resolveLevelMode } from '../../engine/strengthLevel';
import type { LevelMode } from '../../engine/strengthSettings';
import { useAppData } from '../../state/AppDataContext';
import { ChoiceFromDef } from '../settings/groups/ChoiceFromDef';
import { useLevelWrite } from './useLevelWrite';

export function LevelModeSheet({ onClose }: { onClose: () => void }) {
  const { settings } = useAppData();
  const { busy, problem, write } = useLevelWrite();
  const mode = resolveLevelMode(settings.strengthModel?.levelMode);
  return (
    <ChoiceFromDef<LevelMode>
      def={CHOICES.niveauStand}
      value={mode}
      keepOpen
      onPick={(v) => { if (!busy && v !== mode) void write((model) => withLevelMode(model, v), () => undefined); }}
      onClose={onClose}
      footer={(
        <>
          {busy && <p className="st-hint" role="status">Even opslaan…</p>}
          {problem === 'failed' && <p className="st-hint warn" role="alert">{LEVEL_SAVE_FAILED}</p>}
          {problem === 'slow' && <p className="st-hint" role="status">{LEVEL_SAVE_SLOW}</p>}
        </>
      )}
    />
  );
}
