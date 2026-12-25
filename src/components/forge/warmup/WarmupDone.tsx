import { PrimaryButton } from '../../core/ui';

// Only the button: the counter at 2 of 2 says the rest.
export function WarmupDone({ onDone }: { onDone: () => void }) {
  return (
    <div className="mx-row-in">
      <PrimaryButton onClick={onDone}>Klaar</PrimaryButton>
    </div>
  );
}
