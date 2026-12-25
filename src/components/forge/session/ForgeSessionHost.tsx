import { useEffect, useState } from 'react';
import { useAppData } from '../../../state/AppDataContext';
import type { SessionVariant } from '../../../models/training';
import { clearOpenRequest, openRequestFinishes, readSession, rememberTrainingReturn, trainingReturn } from '../../../utils/forgeSessionStore';
import { ForgeWorkout } from './forgeWorkout/ForgeWorkout';

/**
 * Opens the full screen of Forge on the running session. The training and the day are read once when it opens, so
 * that the session does not change its training while this screen is open, also not after "Afronden".
 */
export default function ForgeSessionHost() {
  const { templates, program, loading } = useAppData();
  // Without a running session: the training you came from when you jumped to the settings.
  const [pointer] = useState(() => readSession()?.pointer ?? trainingReturn());
  // The way back is now used or not needed, so it is always cleared. This comes after reading, to stay pure in
  // StrictMode.
  useEffect(() => rememberTrainingReturn(undefined), []);
  // "Afronden" from the sheet of a training that was left: Forge opens on finishing at once.
  const [finish] = useState(openRequestFinishes);
  const template = pointer ? templates.find((t) => t.id === pointer.templateId) : undefined;
  useEffect(() => {
    // No training left to open: the request lapses, but not while the data is still loading.
    if (loading) return;
    if (!pointer || !template) clearOpenRequest();
  }, [loading, pointer, template]);
  if (!pointer || !template) return null;
  return (
    <ForgeWorkout
      template={template}
      plannedSessionId={pointer.plannedSessionId}
      scheduledDate={pointer.scheduledDate}
      program={program}
      initialVariant={(pointer.variant as SessionVariant | undefined) ?? 'full'}
      startAtForm={finish}
      onClose={clearOpenRequest}
    />
  );
}
