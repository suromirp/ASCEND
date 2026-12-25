import { writeStrengthPatch, type StrengthPatch } from '../../storage/forge/strengthPatchWrite';
import { useAppData } from '../../state/AppDataContext';

// Writes only its own field on what is in storage now, so forgePlan and the level rules stay. The empty patch then
// makes the screen take over the storage. When the write fails the screen still reads what is there, so the switch
// visibly jumps back; `failed` says it in a notice too.
export function useStrengthSave(): (patch: StrengthPatch, failed?: string) => void {
  const { updateSettings, showFailure } = useAppData();
  return (patch, failed) => {
    writeStrengthPatch(patch).then(() => updateSettings({}), () => {
      if (failed) showFailure('Niet opgeslagen.', failed);
      return updateSettings({});
    }).catch(() => undefined);
  };
}
