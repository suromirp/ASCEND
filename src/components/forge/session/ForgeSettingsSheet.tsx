// The choices of Forge you want with a bar in your hands, in a sheet during the training. Each row is the same
// `SummaryRow` as on the settings page and reads the same declaration, so there is no second copy. The sheet never
// closes the training.

import { useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import { writeStrengthPatch, type StrengthPatch } from '../../../storage/forge/strengthPatchWrite';
import { CHOICES } from '../../../data/settingsChoices';
import { resolveExerciseArt } from '../../../engine/settings/exerciseArtSettings';
import { resolveStrengthSettings } from '../../../engine/forge/program/strengthSettings/strengthSettings';
import { useSettingsFacts } from '../../settings/useSettingsFacts';
import { BundleSheet } from '../../settings/groups/BundleSheet';
import { ChoiceFromDef } from '../../settings/groups/ChoiceFromDef';
import { SummaryRow } from '../../settings/groups/SummaryRow';

type Inner = 'forge-signaal' | 'forge-volume' | 'forge-plaatjes' | null;

export function ForgeSettingsSheet({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useAppData();
  const { facts } = useSettingsFacts();
  const s = resolveStrengthSettings(settings.strengthModel);
  // Writes only its own field on top of what is in the storage now. Then the screen takes over the storage, also when
  // writing failed, so that the switch shows the stored state.
  const save = (patch: StrengthPatch) => {
    writeStrengthPatch(patch).then(() => updateSettings({}), () => updateSettings({})).catch(() => undefined);
  };
  const [inner, setInner] = useState<Inner>(null);
  const closeInner = () => setInner(null);
  return (
    <>
      <BundleSheet eyebrow="Forge" title="Instellen" line="Wat je tijdens het trainen wilt kunnen wisselen. Alles staat ook bij Instellingen." onClose={onClose}>
        <SummaryRow id="forge-rust" title="Rusttimer vanzelf" facts={facts} onChange={(on) => save({ restAuto: on })} />
        <SummaryRow id="forge-signaal" title="Signaal als de rust om is" facts={facts} onClick={() => setInner('forge-signaal')} />
        <SummaryRow id="forge-volume" title="Volume van de rustbel" facts={facts} onClick={() => setInner('forge-volume')} />
        <SummaryRow id="forge-schijven" title="Schijven bij de set tonen" facts={facts} onChange={(on) => save({ showPlates: on })} />
        <SummaryRow id="forge-1rm" title="Geschatte 1RM tonen" facts={facts} onChange={(on) => save({ showOneRm: on })} />
        <SummaryRow id="forge-bijsturen" title="Bijsturen in de training" facts={facts} onChange={(on) => save({ adjustLive: on })} />
        <SummaryRow id="forge-uitleg-open" title="Uitleg standaard uitgeklapt" facts={facts} onChange={(on) => void updateSettings({ guideOpen: on })} />
        <SummaryRow id="forge-plaatjes" title="Plaatjes bij oefeningen" facts={facts} onClick={() => setInner('forge-plaatjes')} />
      </BundleSheet>
      {inner === 'forge-signaal' && <ChoiceFromDef def={CHOICES.restsignaal} value={s.restAlert} onPick={(v) => save({ restAlert: v })} onClose={closeInner} />}
      {inner === 'forge-volume' && <ChoiceFromDef def={CHOICES.rustvolume} value={s.restVolume} onPick={(v) => save({ restVolume: v })} onClose={closeInner} />}
      {inner === 'forge-plaatjes' && <ChoiceFromDef def={CHOICES.plaatjes} value={resolveExerciseArt(settings)} onPick={(v) => void updateSettings({ exerciseArt: v })} onClose={closeInner} />}
    </>
  );
}
