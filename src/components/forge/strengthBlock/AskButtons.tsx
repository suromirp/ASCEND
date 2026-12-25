/**
 * Liever niet on the left, Akkoord on the right. Akkoord is the only filled button of the sheet or screen it stands
 * on.
 */
import { PrimaryButton } from '../../core/ui';
import { TextButton } from '../../core/TextButton';

export function AskButtons({ onNo, onYes, busy, yesOff }: { onNo: () => void; onYes: () => void; busy?: boolean; yesOff?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <TextButton tone="dim" onClick={onNo} disabled={busy}>Liever niet</TextButton>
      <PrimaryButton fullWidth={false} onClick={onYes} disabled={busy || yesOff}>{busy ? 'Bezig…' : 'Akkoord'}</PrimaryButton>
    </div>
  );
}
