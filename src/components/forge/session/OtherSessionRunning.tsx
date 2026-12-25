// One session at a time: the sheet you get when you start a training while another one runs. After removing the old
// one, the new training starts.

import type { SessionState } from '../../../utils/forgeSessionStore';
import { SessionChoiceSheet } from './SessionChoiceSheet';
import { useLeftSession } from './useForgeSession';

export function OtherSessionRunning({ session, onClose, onDiscarded }: { session: SessionState; onClose: () => void; onDiscarded: () => void }) {
  const left = useLeftSession(session);
  return <SessionChoiceSheet session={session} {...(left ? { left } : {})} onClose={onClose} onDiscarded={onDiscarded} />;
}
