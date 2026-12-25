// The setting Niveau bijhouden writes only the mode, never a line of the history. The sheet stays open and the tick
// moves once it is stored.
import { CHOICES } from '../../../data/settingsChoices';
import { withLevelMode } from '../../../engine/forge/program/levelParts';
import { LEVEL_SAVE_FAILED, LEVEL_SAVE_SLOW } from '../../../engine/forge/program/levelSheet';
import { resolveLevelMode } from '../../../engine/forge/program/strengthLevel';
import type { LevelMode } from '../../../engine/forge/program/strengthSettings/levelHistory';
import { useAppData } from '../../../state/AppDataContext';
import { ChoiceFromDef } from '../../settings/groups/ChoiceFromDef';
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
