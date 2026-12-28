// What opens when you tap a done training: the screen after a training, or the log sheet for what that screen does not
// handle (engine/history/done/doneLookBack.ts).

import { opensDoneScreen } from '../../engine/history/done/doneLookBack';
import type { SessionLog } from '../../models/training';
import { useAppData } from '../../state/AppDataContext';
import { DoneLookBack } from './done/DoneLookBack';
import { LogDetailSheet } from './LogDetailSheet';

export function LogView({ log, templateName, onClose }: { log: SessionLog; templateName: string; onClose: () => void }) {
  const { templates } = useAppData();
  const View = opensDoneScreen(log, templates) ? DoneLookBack : LogDetailSheet;
  return <View log={log} templateName={templateName} onClose={onClose} />;
}
